import * as THREE from '../clays/vendor/three.module.min.js';
import { GLTFLoader } from '../clays/vendor/GLTFLoader.js';

/**
 * Rigged, animated 3D range assistant (Mint CC0 anime-gamer-girl, recoloured to
 * silver hair & white top, 18.8k tris, 17 bones).
 *
 * Root-motion-correct walking: movement speed is locked to STRIDE_WALK * PACE_WALK * legHeight
 * so feet plant on the ground with zero sliding.
 * Falls back cleanly to a Y-locked billboard if GLB loading fails.
 */
const STRIDE_WALK = 0.81;
const PACE_WALK = 1.7;
const FADE = 0.24;
const TARGET_HEIGHT = 1.68;

const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _q1 = new THREE.Quaternion();
const _invQ = new THREE.Quaternion();
const _ray = new THREE.Raycaster();
const _euler = new THREE.Euler();

function makeShadowTex() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 6, 64, 64, 60);
  grad.addColorStop(0, 'rgba(0,0,0,0.48)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.22)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeBubble() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 192;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.68, 0.255),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, side: THREE.DoubleSide })
  );
  mesh.visible = false;
  mesh.renderOrder = 4;
  function draw(text) {
    const g = canvas.getContext('2d');
    g.clearRect(0, 0, 512, 192);
    g.fillStyle = '#fffaf2';
    g.strokeStyle = '#1d2b33';
    g.lineWidth = 8;
    g.beginPath();
    g.roundRect(10, 10, 492, 134, 38);
    g.fill();
    g.stroke();
    g.beginPath();
    g.moveTo(232, 142); g.lineTo(256, 184); g.lineTo(280, 142);
    g.fillStyle = '#fffaf2';
    g.fill();
    g.fillStyle = '#1d2b33';
    g.font = 'italic 900 54px Arial, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, 256, 78, 456);
    tex.needsUpdate = true;
  }
  return { mesh, draw };
}

export class RangeAssistant3D {
  /**
   * @param {object} opts
   * @param {THREE.Object3D} opts.parent - Container (e.g. rangeRoot or scene)
   * @param {string} opts.modelUrl - URL to assistant-3d.glb
   * @param {string} [opts.fallbackHandUrl] - Optional billboard fallback URL
   * @param {string} [opts.fallbackWatchUrl] - Optional billboard fallback URL
   * @param {THREE.Object3D} [opts.propPistol] - 3D pistol mesh she holds out during offering
   * @param {() => THREE.Vector3} opts.getOfferPos - Local position when offering pistol
   * @param {() => THREE.Vector3} opts.getWatchPos - Local position when watching
   * @param {() => THREE.Vector3} [opts.getTargetLookPos] - Downrange target position she glances at
   * @param {string} [opts.storageKey='lane07-assistant']
   */
  constructor(opts) {
    this.opts = opts;
    this.parent = opts.parent;
    this.storageKey = opts.storageKey || 'lane07-assistant';
    this.enabled = this._loadPref();
    this.phase = 'offering'; // 'offering' | 'walking' | 'watching'
    this.clock = 0;
    this.bubbleT = 0;
    this.bubbleDur = 2.4;
    this.offerArmBlend = 1; // 1 when holding pistol out, fades to 0 as she walks away
    this.walkSpeed = 1.12; // updated from measured leg height once GLB loads
    this.currentSpeed = 0;
    this.lastFootSpeed = 0;
    this.glanceTimer = 3.0;
    this.glanceTarget = 0; // 0 = player, 1 = targets
    this.glanceBlend = 0;
    this.ready = false;
    this.usingFallback = false;

    this.group = new THREE.Group();
    this.group.name = 'assistant3D';
    this.parent.add(this.group);

    this.shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(0.66, 0.50).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: makeShadowTex(), transparent: true, depthWrite: false })
    );
    this.shadow.position.y = 0.006;
    this.shadow.renderOrder = 1;
    this.parent.add(this.shadow);

    this.bubble = makeBubble();
    this.parent.add(this.bubble.mesh);

    // Prop pistol holder attached near her hands
    this.propHolder = new THREE.Group();
    this.propHolder.position.set(0.0, 1.24, 0.34);
    this.group.add(this.propHolder);
    if (opts.propPistol) {
      this.propHolder.add(opts.propPistol);
    }

    // Bones & animation
    this.model = null;
    this.mixer = null;
    this.actions = new Map();
    this.activeAction = null;
    this.activeName = null;
    this.oneshotPlaying = false;
    this.bones = {};
    this.meshes = [];

    // Fallback billboard (only created if GLB load fails)
    this.fallbackGroup = null;
    this.fallbackHand = null;
    this.fallbackWatch = null;

    this.reset();
    this._loadModel(opts.modelUrl);
  }

  _loadPref() {
    try { return localStorage.getItem(this.storageKey) !== 'off'; } catch (_) { return true; }
  }

  setEnabled(on) {
    this.enabled = Boolean(on);
    try { localStorage.setItem(this.storageKey, this.enabled ? 'on' : 'off'); } catch (_) {}
    this.group.visible = this.enabled;
    this.shadow.visible = this.enabled;
    if (!this.enabled) this.bubble.mesh.visible = false;
    if (this.enabled) this.reset();
  }

  isOffering() {
    return this.enabled && this.phase === 'offering';
  }

  async _loadModel(url) {
    const loader = new GLTFLoader();
    try {
      const gltf = await loader.loadAsync(url);
      this.model = gltf.scene;
      // Measure native height and scale to TARGET_HEIGHT (~1.68 m)
      this.model.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(this.model);
      const nativeH = Math.max(0.5, box.max.y - box.min.y);
      const scale = TARGET_HEIGHT / nativeH;
      this.model.scale.setScalar(scale);
      this.model.position.y = -box.min.y * scale;

      this.model.traverse((n) => {
        if (n.isMesh) {
          n.castShadow = true;
          n.receiveShadow = true;
          n.frustumCulled = false;
          if (n.material) {
            n.material.roughness = Math.max(0.45, n.material.roughness || 0.7);
          }
          this.meshes.push(n);
        }
        if (n.isBone) {
          this.bones[n.name] = n;
        }
      });

      this.group.add(this.model);

      // AnimationMixer
      this.mixer = new THREE.AnimationMixer(this.model);
      for (const clip of gltf.animations) {
        const act = this.mixer.clipAction(clip);
        this.actions.set(clip.name, act);
      }
      this.mixer.addEventListener('finished', () => {
        this.oneshotPlaying = false;
        if (this.phase === 'walking') this._play('walk', true, PACE_WALK);
        else this._play('idle-a', true, 1.0);
      });

      // Measure leg height in idle pose to lock ground speed to stride (zero foot sliding!)
      this._play('idle-a', true, 1.0);
      this.mixer.update(0.001);
      this.group.updateMatrixWorld(true);
      const hips = this.bones.Hips;
      if (hips) {
        hips.getWorldPosition(_v1);
        this.group.getWorldPosition(_v2);
        const legH = Math.max(0.65, _v1.y - _v2.y);
        this.walkSpeed = STRIDE_WALK * PACE_WALK * legH;
      }

      this.ready = true;
      if (this.phase === 'walking') {
        this._play('walk', true, PACE_WALK);
      }
    } catch (err) {
      console.warn('3D assistant GLB failed, using billboard fallback:', err);
      this._initFallback();
    }
  }

  _initFallback() {
    if (!this.opts.fallbackHandUrl) return;
    this.usingFallback = true;
    this.fallbackGroup = new THREE.Group();
    const mk = (url, aspect) => {
      const tex = new THREE.TextureLoader().load(url);
      tex.colorSpace = THREE.SRGBColorSpace;
      const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.35, side: THREE.DoubleSide });
      const m = new THREE.Mesh(new THREE.PlaneGeometry(TARGET_HEIGHT * aspect, TARGET_HEIGHT), mat);
      m.position.y = TARGET_HEIGHT * 0.5;
      this.meshes.push(m);
      return m;
    };
    this.fallbackHand = mk(this.opts.fallbackHandUrl, 431 / 1024);
    this.fallbackWatch = mk(this.opts.fallbackWatchUrl || this.opts.fallbackHandUrl, 303 / 1024);
    this.fallbackWatch.visible = false;
    this.fallbackGroup.add(this.fallbackHand, this.fallbackWatch);
    this.group.add(this.fallbackGroup);
    this.propHolder.visible = false;
    this.ready = true;
  }

  _play(name, loop = true, timeScale = 1.0, fade = FADE) {
    if (!this.mixer) return;
    const next = this.actions.get(name) || this.actions.get('idle-a');
    if (!next) return;
    if (this.activeAction === next && this.activeName === name) {
      next.timeScale = timeScale;
      return;
    }
    next.reset();
    next.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, loop ? Infinity : 1);
    next.clampWhenFinished = !loop;
    next.timeScale = timeScale;
    next.enabled = true;
    next.setEffectiveWeight(1);
    next.play();
    if (this.activeAction && this.activeAction !== next) {
      this.activeAction.crossFadeTo(next, fade, false);
    }
    this.activeAction = next;
    this.activeName = name;
  }

  reset() {
    this.phase = 'offering';
    this.offerArmBlend = 1;
    this.currentSpeed = 0;
    this.oneshotPlaying = false;
    this.bubbleT = 0;
    this.bubble.mesh.visible = false;
    const p = this.opts.getOfferPos();
    this.group.position.copy(p);
    this.shadow.position.set(p.x, 0.006, p.z);
    this.group.visible = this.enabled;
    this.shadow.visible = this.enabled;
    this.propHolder.visible = !this.usingFallback;
    if (this.fallbackHand && this.fallbackWatch) {
      this.fallbackHand.visible = true;
      this.fallbackWatch.visible = false;
    }
    if (this.ready && !this.usingFallback) {
      this._play('idle-a', true, 1.0, 0.15);
    }
  }

  /** Trigger pistol handover -> she lowers arms, turns, and walks to watchPos */
  handover() {
    if (!this.isOffering()) return false;
    this.phase = 'walking';
    this.propHolder.visible = false;
    if (this.fallbackHand && this.fallbackWatch) {
      this.fallbackHand.visible = false;
      this.fallbackWatch.visible = true;
    }
    if (this.ready && !this.usingFallback) {
      this._play('walk', true, PACE_WALK, 0.2);
    }
    return true;
  }

  /** Reaction animation + optional floating speech bubble */
  react(text, anim = 'cheer-two-arms', dur = 2.4) {
    if (!this.enabled || this.phase === 'offering') return;
    if (text) {
      this.bubble.draw(text);
      this.bubble.mesh.visible = true;
      this.bubbleT = dur;
      this.bubbleDur = dur;
    }
    if (this.ready && !this.usingFallback && this.phase === 'watching' && this.actions.has(anim)) {
      this.oneshotPlaying = true;
      this._play(anim, false, 1.15, 0.2);
    }
  }

  /** World position of the pistol she is holding out (for VR reach check) */
  getHeldPistolWorldPos(out) {
    this.group.updateMatrixWorld(true);
    return this.propHolder.getWorldPosition(out);
  }

  /** Raycast test from a world ray (VR controller or pointer) against her meshes */
  rayHits(originWorld, dirWorld, maxDist = 7) {
    if (!this.enabled || !this.group.visible) return false;
    _ray.set(originWorld, dirWorld);
    _ray.far = maxDist;
    if (this.meshes.length > 0) {
      return _ray.intersectObjects(this.meshes, false).length > 0;
    }
    // Fallback bounding-cylinder check while GLB is still loading
    this.group.getWorldPosition(_v1);
    _v1.y += 0.95;
    const toA = _v1.sub(originWorld);
    const proj = toA.dot(dirWorld);
    if (proj < 0 || proj > maxDist) return false;
    const perpSq = toA.lengthSq() - proj * proj;
    return perpSq < 0.35 * 0.35;
  }

  /**
   * Per-frame update.
   * @param {number} dt - delta seconds
   * @param {THREE.Vector3} camLocalPos - camera position in parent's local space
   */
  update(dt, camLocalPos) {
    this.clock += dt;
    if (!this.enabled) return;

    if (this.phase === 'offering') {
      const targetPos = this.opts.getOfferPos();
      this.group.position.copy(targetPos);
      // Face the player smoothly
      const desiredYaw = Math.atan2(camLocalPos.x - this.group.position.x, camLocalPos.z - this.group.position.z);
      this.group.rotation.y = this._dampAngle(this.group.rotation.y, desiredYaw, 8, dt);
      this.offerArmBlend = Math.min(1, this.offerArmBlend + dt * 5);
      this.currentSpeed = 0;
    } else if (this.phase === 'walking') {
      this.offerArmBlend = Math.max(0, this.offerArmBlend - dt * 5);
      const dest = this.opts.getWatchPos();
      const dx = dest.x - this.group.position.x;
      const dz = dest.z - this.group.position.z;
      const dist = Math.hypot(dx, dz);

      if (dist < 0.04) {
        this.group.position.set(dest.x, 0, dest.z);
        this.phase = 'watching';
        this.currentSpeed = 0;
        if (this.ready && !this.usingFallback) {
          this._play('idle-a', true, 1.0, 0.25);
        }
      } else {
        // Turn toward direction of travel while walking
        const travelYaw = Math.atan2(dx, dz);
        this.group.rotation.y = this._dampAngle(this.group.rotation.y, travelYaw, 9, dt);
        // Move at exact walkSpeed (stride-locked, zero sliding!)
        const step = Math.min(dist, this.walkSpeed * dt);
        this.group.position.x += (dx / dist) * step;
        this.group.position.z += (dz / dist) * step;
        this.group.position.y = 0;
        this.currentSpeed = step / Math.max(dt, 1e-4);
        if (this.ready && !this.usingFallback && this.activeName !== 'walk') {
          this._play('walk', true, PACE_WALK, 0.2);
        }
      }
    } else {
      // Watching: idle at watchPos, facing player, occasionally glancing at targets
      this.offerArmBlend = Math.max(0, this.offerArmBlend - dt * 5);
      this.currentSpeed = 0;
      const dest = this.opts.getWatchPos();
      this.group.position.lerp(dest, Math.min(1, dt * 6));
      this.group.position.y = 0;
      const playerYaw = Math.atan2(camLocalPos.x - this.group.position.x, camLocalPos.z - this.group.position.z);
      this.group.rotation.y = this._dampAngle(this.group.rotation.y, playerYaw, 4.5, dt);

      this.glanceTimer -= dt;
      if (this.glanceTimer <= 0) {
        this.glanceTarget = this.glanceTarget > 0.5 ? 0 : 1;
        this.glanceTimer = this.glanceTarget > 0.5 ? (2.0 + Math.random() * 2.0) : (3.0 + Math.random() * 3.5);
      }
      this.glanceBlend += (this.glanceTarget - this.glanceBlend) * Math.min(1, dt * 3.2);
    }

    // Advance skeletal animation
    if (this.mixer) {
      this.mixer.update(dt);
    }

    // Procedural handover arm pose (blended over idle-a while offering)
    if (this.ready && !this.usingFallback && this.offerArmBlend > 0.005) {
      const b = this.offerArmBlend;
      const rUp = this.bones.RightUpperArm;
      const rLo = this.bones.RightLowerArm;
      const lUp = this.bones.LeftUpperArm;
      const lLo = this.bones.LeftLowerArm;
      if (rUp && rLo && lUp && lLo) {
        // Bring both arms gently forward to present the pistol at chest height
        rUp.rotation.x = THREE.MathUtils.lerp(rUp.rotation.x, -0.78, b);
        rUp.rotation.y = THREE.MathUtils.lerp(rUp.rotation.y, 0.24, b);
        rUp.rotation.z = THREE.MathUtils.lerp(rUp.rotation.z, 0.22, b);
        rLo.rotation.x = THREE.MathUtils.lerp(rLo.rotation.x, -0.55, b);

        lUp.rotation.x = THREE.MathUtils.lerp(lUp.rotation.x, -0.78, b);
        lUp.rotation.y = THREE.MathUtils.lerp(lUp.rotation.y, -0.24, b);
        lUp.rotation.z = THREE.MathUtils.lerp(lUp.rotation.z, -0.22, b);
        lLo.rotation.x = THREE.MathUtils.lerp(lLo.rotation.x, -0.55, b);
      }
      // Keep propHolder nicely positioned between her two hands
      if (this.bones.RightHand && this.bones.LeftHand) {
        this.group.updateMatrixWorld(true);
        this.bones.RightHand.getWorldPosition(_v1);
        this.bones.LeftHand.getWorldPosition(_v2);
        _v1.add(_v2).multiplyScalar(0.5);
        this.group.worldToLocal(_v1);
        this.propHolder.position.set(_v1.x, _v1.y + 0.08, _v1.z + 0.16);
      }
    }

    // Subtle head glance toward downrange targets while watching
    if (this.ready && !this.usingFallback && this.phase === 'watching' && this.bones.Head && this.opts.getTargetLookPos) {
      const tp = this.opts.getTargetLookPos();
      const targetYaw = Math.atan2(tp.x - this.group.position.x, tp.z - this.group.position.z);
      let rel = targetYaw - this.group.rotation.y;
      while (rel > Math.PI) rel -= Math.PI * 2;
      while (rel < -Math.PI) rel += Math.PI * 2;
      const clamped = THREE.MathUtils.clamp(rel, -0.75, 0.75);
      this.bones.Head.rotation.y += clamped * this.glanceBlend * 0.85;
    }

    // Keep contact shadow locked under her feet
    this.shadow.position.set(this.group.position.x, 0.006, this.group.position.z);

    // Update speech bubble
    if (this.bubbleT > 0) {
      this.bubbleT -= dt;
      this.bubble.mesh.visible = this.bubbleT > 0;
      this.bubble.mesh.position.set(this.group.position.x, TARGET_HEIGHT + 0.24, this.group.position.z);
      this.bubble.mesh.rotation.y = Math.atan2(camLocalPos.x - this.group.position.x, camLocalPos.z - this.group.position.z);
      const pop = THREE.MathUtils.clamp((this.bubbleDur - this.bubbleT) / 0.16, 0.2, 1);
      this.bubble.mesh.scale.setScalar(pop);
    }
  }

  _dampAngle(cur, target, rate, dt) {
    let diff = target - cur;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    return cur + diff * (1 - Math.exp(-rate * dt));
  }

  getWalkMetrics() {
    return {
      ready: this.ready,
      usingFallback: this.usingFallback,
      phase: this.phase,
      activeAnim: this.activeName,
      expectedWalkSpeed: Number(this.walkSpeed.toFixed(3)),
      currentSpeed: Number(this.currentSpeed.toFixed(3)),
      strideRatio: this.walkSpeed > 0 ? Number((this.currentSpeed / this.walkSpeed).toFixed(3)) : 0
    };
  }
}
