import * as THREE from '../clays/vendor/three.module.min.js';

/**
 * 12 Outdoor Target Systems for Lane 08 (1911 Outdoor Steel):
 *  1. plateRack       - 6 round/square reactive steel plates (classic Lane 08)
 *  2. pepperPoppers   - 5 tapered steel poppers that fall back
 *  3. duelingTree     - 6 hinged paddles swinging 180 deg left <-> right
 *  4. texasStar       - 5-plate spinning wheel with real off-balance torque physics
 *  5. ipsc            - USPSA/IPSC cardboard silhouettes (A/C/D) + white No-Shoots
 *  6. bullseye        - NRA B-8 25 m precision paper target with X/10..5 rings
 *  7. spinner         - Balanced top/bottom steel spinner that flips 360 deg
 *  8. bowlingPins     - 5 bowling pins on a timber table that topple & fly off
 *  9. claysBalloons   - Balloons & orange clay targets on a stake line
 * 10. movingRail      - Gliding rail target + pendulum swinger
 * 11. bobber          - Timed pop-up silhouette with exposure window
 * 12. steelChallenge  - 5-plate Steel Challenge stage with red Stop Plate
 * Plus composite bays: reactiveFun and ipscStage.
 */

const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();

// Shared materials
const matSteelDark = new THREE.MeshStandardMaterial({ color: 0x262e34, roughness: 0.55, metalness: 0.72 });
const matSteelWhite = new THREE.MeshStandardMaterial({ color: 0xecf0f2, roughness: 0.42, metalness: 0.35 });
const matSteelOrange = new THREE.MeshStandardMaterial({ color: 0xff6b2c, roughness: 0.42, metalness: 0.32 });
const matSteelRed = new THREE.MeshStandardMaterial({ color: 0xd92b2b, roughness: 0.40, metalness: 0.35 });
const matSteelYellow = new THREE.MeshStandardMaterial({ color: 0xf4c430, roughness: 0.42, metalness: 0.32 });
const matWood = new THREE.MeshStandardMaterial({ color: 0x7c5533, roughness: 0.85, metalness: 0.04 });
const matPinWhite = new THREE.MeshStandardMaterial({ color: 0xf8f6f0, roughness: 0.25, metalness: 0.05 });
const matPinStripe = new THREE.MeshStandardMaterial({ color: 0xc92222, roughness: 0.35, metalness: 0.05 });
const matClay = new THREE.MeshStandardMaterial({ color: 0xff5a1f, roughness: 0.6, metalness: 0.05 });

function makeIPSCTexture(noShoot = false) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 384;
  const g = c.getContext('2d');
  g.fillStyle = noShoot ? '#f4f6f8' : '#c69e6e';
  g.fillRect(0, 0, 256, 384);
  // Subtle cardboard grain
  g.fillStyle = noShoot ? 'rgba(0,0,0,0.03)' : 'rgba(60,35,10,0.05)';
  for (let i = 0; i < 400; i++) g.fillRect(Math.random() * 256, Math.random() * 384, 3, 2);

  g.strokeStyle = noShoot ? '#c42b2b' : '#7a5934';
  g.lineWidth = 3;
  // Outer border
  g.strokeRect(4, 4, 248, 376);
  if (noShoot) {
    g.strokeStyle = '#c42b2b';
    g.lineWidth = 10;
    g.beginPath();
    g.moveTo(48, 90); g.lineTo(208, 290);
    g.moveTo(208, 90); g.lineTo(48, 290);
    g.stroke();
    g.fillStyle = '#c42b2b';
    g.font = '900 28px Arial';
    g.textAlign = 'center';
    g.fillText('NO-SHOOT', 128, 344);
  } else {
    // C zone
    g.strokeRect(36, 78, 184, 246);
    // A zone (body)
    g.strokeRect(76, 114, 104, 152);
    // Head A zone
    g.strokeRect(94, 14, 68, 46);
    g.fillStyle = '#6b4a26';
    g.font = 'bold 24px Arial';
    g.textAlign = 'center';
    g.fillText('A', 128, 195);
    g.fillText('C', 56, 195);
    g.fillText('D', 18, 195);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeB8Texture() {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#efe7d2';
  g.fillRect(0, 0, 512, 512);
  const cx = 256, cy = 256;
  // B-8: 9, 10, X are black; 8, 7, 6, 5 are buff
  const rings = [
    { r: 240, fill: '#efe7d2', stroke: '#333', label: '5' },
    { r: 204, fill: '#efe7d2', stroke: '#333', label: '6' },
    { r: 168, fill: '#efe7d2', stroke: '#333', label: '7' },
    { r: 132, fill: '#efe7d2', stroke: '#333', label: '8' },
    { r: 96,  fill: '#181c1f', stroke: '#eee', label: '9' },
    { r: 58,  fill: '#181c1f', stroke: '#eee', label: '10' },
    { r: 28,  fill: '#181c1f', stroke: '#ddd', label: 'X' }
  ];
  for (const ring of rings) {
    g.beginPath();
    g.arc(cx, cy, ring.r, 0, Math.PI * 2);
    g.fillStyle = ring.fill;
    g.fill();
    g.lineWidth = 2;
    g.strokeStyle = ring.stroke;
    g.stroke();
  }
  g.font = 'bold 16px Arial';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  for (const ring of rings) {
    if (ring.label === 'X') continue;
    g.fillStyle = ring.fill === '#181c1f' ? '#ddd' : '#333';
    g.fillText(ring.label, cx, cy - ring.r + 16);
    g.fillText(ring.label, cx, cy + ring.r - 16);
  }
  g.fillStyle = '#ddd';
  g.fillText('X', cx, cy);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const ipscTex = makeIPSCTexture(false);
const ipscNoShootTex = makeIPSCTexture(true);
const b8Tex = makeB8Texture();

function makeImpactHole(localPos, parent) {
  const m = new THREE.Mesh(
    new THREE.CircleGeometry(0.011, 8),
    new THREE.MeshBasicMaterial({ color: 0x0a0a0a })
  );
  m.position.copy(localPos);
  m.position.z += 0.004;
  parent.add(m);
  return m;
}

function makeSplashParticles(worldPos, color, count, pool) {
  for (let i = 0; i < count; i++) {
    const m = new THREE.Mesh(
      new THREE.BoxGeometry(0.025, 0.025, 0.025),
      new THREE.MeshBasicMaterial({ color })
    );
    m.position.copy(worldPos);
    const vel = new THREE.Vector3(
      (Math.random() - 0.5) * 4.2,
      1.2 + Math.random() * 3.0,
      (Math.random() - 0.5) * 3.2
    );
    pool.push({ mesh: m, vel, life: 0.75 + Math.random() * 0.4 });
  }
}

export class TargetBay {
  constructor(parent) {
    this.parent = parent;
    this.root = new THREE.Group();
    this.parent.add(this.root);
    this.hitMeshes = [];
    this.updaters = [];
    this.particles = [];
    this.particleGroup = new THREE.Group();
    this.parent.add(this.particleGroup);
    this.stageTotal = 0;
    this.stageRemaining = 0;
    this.stopPlateHit = false;
    this.currentStyle = 'plateRack';
    this.currentDist = 15;
  }

  clear() {
    while (this.root.children.length) this.root.remove(this.root.children[0]);
    while (this.particleGroup.children.length) this.particleGroup.remove(this.particleGroup.children[0]);
    this.hitMeshes = [];
    this.updaters = [];
    this.particles = [];
    this.stageTotal = 0;
    this.stageRemaining = 0;
    this.stopPlateHit = false;
  }

  spawnParticles(worldPos, color, count = 12) {
    const added = [];
    makeSplashParticles(worldPos, color, count, added);
    for (const p of added) {
      this.particleGroup.add(p.mesh);
      this.particles.push(p);
    }
  }

  registerHit(mesh, handler) {
    mesh.userData.onHit = handler;
    this.hitMeshes.push(mesh);
  }

  setup(style, dist = 15) {
    this.clear();
    this.currentStyle = style;
    this.currentDist = dist;
    const z = -dist;

    if (style === 'plateRack' || style === 'classic') {
      this._buildPlateRack(0, z, 6);
    } else if (style === 'pepperPoppers') {
      this._buildPepperPoppers(0, z, 5);
    } else if (style === 'duelingTree') {
      this._buildDuelingTree(0, z);
    } else if (style === 'texasStar') {
      this._buildTexasStar(0, z);
    } else if (style === 'ipsc') {
      this._buildIPSCGroup(0, z);
    } else if (style === 'bullseye') {
      this._buildBullseye(0, z);
    } else if (style === 'spinner') {
      this._buildSpinner(0, z);
    } else if (style === 'bowlingPins') {
      this._buildBowlingPins(0, z);
    } else if (style === 'claysBalloons') {
      this._buildClaysBalloons(0, z);
    } else if (style === 'movingRail') {
      this._buildMovingRail(0, z);
    } else if (style === 'bobber') {
      this._buildBobber(0, z);
    } else if (style === 'steelChallenge') {
      this._buildSteelChallenge(z);
    } else if (style === 'ipscStage') {
      this._buildIPSCGroup(-1.2, z);
      this._buildPepperPoppers(2.2, z - 2, 2);
      this._buildBobber(3.6, z - 1);
    } else if (style === 'reactiveFun') {
      this._buildTexasStar(-3.4, z - 2);
      this._buildDuelingTree(-1.1, z);
      this._buildBowlingPins(1.3, z + 2);
      this._buildSpinner(3.4, z - 1);
      this._buildClaysBalloons(0, z - 5);
      this._buildMovingRail(0, z - 8);
    }
  }

  // 1. Plate Rack (6 reactive steel plates, alternating round & square)
  _buildPlateRack(cx, cz, count = 6) {
    const g = new THREE.Group();
    g.position.set(cx, 0, cz);
    const width = count * 0.48 + 0.35;
    // Steel crossbeam & legs
    const beam = new THREE.Mesh(new THREE.BoxGeometry(width, 0.09, 0.12), matSteelDark);
    beam.position.y = 1.08;
    beam.castShadow = true;
    g.add(beam);
    for (const sx of [-width * 0.46, width * 0.46]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.12, 0.08), matSteelDark);
      leg.position.set(sx, 0.56, 0);
      leg.castShadow = true;
      g.add(leg);
    }

    for (let i = 0; i < count; i++) {
      const px = (i - (count - 1) * 0.5) * 0.46;
      const hinge = new THREE.Group();
      hinge.position.set(px, 1.13, 0);
      const isSquare = i % 2 === 1;
      const geo = isSquare
        ? new THREE.BoxGeometry(0.21, 0.21, 0.022)
        : new THREE.CylinderGeometry(0.115, 0.115, 0.022, 20).rotateX(Math.PI / 2);
      const mat = i === count - 1 ? matSteelOrange.clone() : matSteelWhite.clone();
      const plate = new THREE.Mesh(geo, mat);
      plate.position.y = 0.14;
      plate.castShadow = true;
      hinge.add(plate);
      g.add(hinge);

      const st = { fallen: false, ang: 0, vel: 0 };
      this.stageTotal++;
      this.stageRemaining++;
      this.registerHit(plate, (hitPt) => {
        if (st.fallen) return { hit: true, sound: 'steel', points: 0, label: 'Already down' };
        st.fallen = true;
        st.vel = -10.5;
        this.stageRemaining = Math.max(0, this.stageRemaining - 1);
        this.spawnParticles(hitPt, 0xffe082, 8);
        return { hit: true, sound: 'steel', points: 10, label: 'Plate #' + (i + 1) + ' DOWN!', good: true, stageDone: this.stageRemaining === 0 };
      });
      this.updaters.push((dt) => {
        if (st.fallen && st.ang > -Math.PI * 0.52) {
          st.vel -= 22 * dt;
          st.ang = Math.max(-Math.PI * 0.52, st.ang + st.vel * dt);
          hinge.rotation.x = st.ang;
        }
      });
    }
    this.root.add(g);
  }

  // 2. Pepper Poppers
  _buildPepperPoppers(cx, cz, count = 5) {
    const g = new THREE.Group();
    g.position.set(cx, 0, cz);
    const shape = new THREE.Shape();
    shape.moveTo(-0.08, 0); shape.lineTo(0.08, 0);
    shape.lineTo(0.07, 0.65); shape.lineTo(0.14, 0.72);
    shape.absarc(0, 0.86, 0.14, -Math.PI * 0.3, Math.PI * 1.3, false);
    shape.lineTo(-0.07, 0.65); shape.closePath();
    const popGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.024, bevelEnabled: false });

    for (let i = 0; i < count; i++) {
      const px = (i - (count - 1) * 0.5) * 0.75;
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.05, 0.36), matSteelDark);
      base.position.set(px, 0.025, 0);
      g.add(base);
      const hinge = new THREE.Group();
      hinge.position.set(px, 0.05, 0);
      const pop = new THREE.Mesh(popGeo, i % 2 === 0 ? matSteelYellow.clone() : matSteelWhite.clone());
      pop.castShadow = true;
      hinge.add(pop);
      g.add(hinge);

      const st = { fallen: false, ang: 0, vel: 0 };
      this.stageTotal++;
      this.stageRemaining++;
      this.registerHit(pop, (hitPt) => {
        if (st.fallen) return { hit: true, sound: 'steel', points: 0, label: 'Popper down' };
        st.fallen = true;
        st.vel = -5.5;
        this.stageRemaining = Math.max(0, this.stageRemaining - 1);
        this.spawnParticles(hitPt, 0xffd166, 8);
        return { hit: true, sound: 'steel', points: 10, label: 'Pepper Popper!', good: true, stageDone: this.stageRemaining === 0 };
      });
      this.updaters.push((dt) => {
        if (st.fallen && st.ang > -Math.PI * 0.48) {
          st.vel -= 16 * dt;
          st.ang = Math.max(-Math.PI * 0.48, st.ang + st.vel * dt);
          hinge.rotation.x = st.ang;
        }
      });
    }
    this.root.add(g);
  }

  // 3. Dueling Tree (6 paddles swinging 180 deg left <-> right)
  _buildDuelingTree(cx, cz) {
    const g = new THREE.Group();
    g.position.set(cx, 0, cz);
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.85, 0.08), matSteelDark);
    post.position.y = 0.925; post.castShadow = true;
    g.add(post);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.06, 0.6), matSteelDark);
    foot.position.y = 0.03; g.add(foot);

    for (let i = 0; i < 6; i++) {
      const py = 0.42 + i * 0.24;
      const hinge = new THREE.Group();
      hinge.position.set(0, py, 0);
      const side = i % 2 === 0 ? 1 : -1;
      hinge.rotation.y = side > 0 ? 0 : Math.PI;
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.03, 0.025), matSteelDark);
      arm.position.x = 0.08;
      const paddle = new THREE.Mesh(
        new THREE.CylinderGeometry(0.095, 0.095, 0.022, 18).rotateX(Math.PI / 2),
        side > 0 ? matSteelOrange.clone() : matSteelWhite.clone()
      );
      paddle.position.x = 0.20;
      paddle.castShadow = true;
      hinge.add(arm, paddle);
      g.add(hinge);

      const st = { targetY: side > 0 ? 0 : Math.PI, curY: side > 0 ? 0 : Math.PI };
      this.stageTotal++;
      this.stageRemaining++;
      let flippedOnce = false;
      this.registerHit(paddle, (hitPt) => {
        st.targetY = st.targetY < 1.5 ? Math.PI : 0;
        if (!flippedOnce) { flippedOnce = true; this.stageRemaining = Math.max(0, this.stageRemaining - 1); }
        this.spawnParticles(hitPt, 0xff9f43, 8);
        return { hit: true, sound: 'steel', points: 10, label: 'Dueling paddle flipped!', good: true };
      });
      this.updaters.push((dt) => {
        st.curY += (st.targetY - st.curY) * Math.min(1, dt * 11);
        hinge.rotation.y = st.curY;
      });
    }
    this.root.add(g);
  }

  // 4. Texas Star (5-plate spinning wheel with real centre-of-mass gravity torque!)
  _buildTexasStar(cx, cz) {
    const g = new THREE.Group();
    g.position.set(cx, 0, cz);
    const stand = new THREE.Mesh(new THREE.BoxGeometry(0.09, 1.35, 0.09), matSteelDark);
    stand.position.set(0, 0.675, -0.08); stand.castShadow = true;
    g.add(stand);
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.06, 0.7), matSteelDark);
    base.position.set(0, 0.03, -0.08); g.add(base);

    const wheel = new THREE.Group();
    wheel.position.set(0, 1.35, 0);
    g.add(wheel);

    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.06, 16).rotateX(Math.PI / 2), matSteelDark);
    wheel.add(hub);

    const radius = 0.56;
    const arms = [];
    for (let i = 0; i < 5; i++) {
      const a0 = (i / 5) * Math.PI * 2 + Math.PI / 2;
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.035, radius, 0.025), matSteelDark);
      spoke.position.set(Math.cos(a0) * radius * 0.5, Math.sin(a0) * radius * 0.5, -0.015);
      spoke.rotation.z = a0 - Math.PI / 2;
      wheel.add(spoke);

      const plate = new THREE.Mesh(
        new THREE.CylinderGeometry(0.11, 0.11, 0.024, 18).rotateX(Math.PI / 2),
        matSteelWhite.clone()
      );
      plate.position.set(Math.cos(a0) * radius, Math.sin(a0) * radius, 0.015);
      plate.castShadow = true;
      wheel.add(plate);

      const arm = { angle: a0, alive: true, mesh: plate };
      arms.push(arm);
      this.stageTotal++;
      this.stageRemaining++;
      this.registerHit(plate, (hitPt) => {
        if (!arm.alive) return { hit: false };
        arm.alive = false;
        plate.visible = false;
        this.stageRemaining = Math.max(0, this.stageRemaining - 1);
        // Kick wheel slightly from bullet impact
        star.omega += (Math.cos(arm.angle + star.theta) >= 0 ? -1.4 : 1.4);
        this.spawnParticles(hitPt, 0xffffff, 10);
        return { hit: true, sound: 'steel', points: 15, label: 'Star plate (' + this.stageRemaining + ' left)', good: true, stageDone: this.stageRemaining === 0 };
      });
    }

    const star = { theta: 0, omega: 0.25 };
    this.updaters.push((dt) => {
      // Torque from remaining plates under gravity: tau = -sum(m * g * r * cos(angle + theta))
      let torque = 0;
      let count = 0;
      for (const a of arms) {
        if (!a.alive) continue;
        count++;
        torque -= Math.cos(a.angle + star.theta) * 5.2;
      }
      const inertia = Math.max(0.6, count * 0.45 + 0.35);
      star.omega += (torque / inertia) * dt;
      star.omega *= Math.exp(-dt * 0.45);
      star.theta += star.omega * dt;
      wheel.rotation.z = star.theta;
    });
    this.root.add(g);
  }

  // 5. IPSC / USPSA Cardboard Targets + White No-Shoots
  _buildIPSCGroup(cx, cz) {
    const g = new THREE.Group();
    g.position.set(cx, 0, cz);
    const placements = [
      { x: -1.4, z: 0, noShoot: false },
      { x: -1.05, z: 0.16, noShoot: true },
      { x: 0, z: -0.6, noShoot: false },
      { x: 1.35, z: 0.1, noShoot: false },
      { x: 1.7, z: 0.24, noShoot: true }
    ];
    for (const pl of placements) {
      const holder = new THREE.Group();
      holder.position.set(pl.x, 0, pl.z);
      for (const sx of [-0.18, 0.18]) {
        const stick = new THREE.Mesh(new THREE.BoxGeometry(0.035, 1.45, 0.035), matWood);
        stick.position.set(sx, 0.725, -0.02);
        holder.add(stick);
      }
      const board = new THREE.Mesh(
        new THREE.BoxGeometry(0.46, 0.75, 0.015),
        new THREE.MeshStandardMaterial({ map: pl.noShoot ? ipscNoShootTex : ipscTex, roughness: 0.9 })
      );
      board.position.y = 1.35;
      board.castShadow = true;
      holder.add(board);
      g.add(holder);

      if (!pl.noShoot) {
        this.stageTotal += 2; // 2 hits per IPSC target
        this.stageRemaining += 2;
      }
      let hitsOnTarget = 0;
      this.registerHit(board, (hitPt) => {
        const local = board.worldToLocal(hitPt.clone());
        makeImpactHole(local, board);
        this.spawnParticles(hitPt, pl.noShoot ? 0xff5555 : 0xc69e6e, 6);
        if (pl.noShoot) {
          return { hit: true, sound: 'paper', points: -10, label: 'NO-SHOOT PENALTY (-10)', bad: true };
        }
        // Score A / C / D zones from local coordinates on 0.46 x 0.75 board
        const nx = Math.abs(local.x) / 0.23; // 0..1
        const ny = (local.y + 0.375) / 0.75; // 0 (bottom) .. 1 (top)
        let zone = 'D', pts = 1;
        if ((nx < 0.38 && ny > 0.32 && ny < 0.72) || (nx < 0.27 && ny > 0.82)) { zone = 'A'; pts = 5; }
        else if (nx < 0.72 && ny > 0.16 && ny < 0.80) { zone = 'C'; pts = 3; }
        hitsOnTarget++;
        if (hitsOnTarget <= 2) this.stageRemaining = Math.max(0, this.stageRemaining - 1);
        return { hit: true, sound: 'paper', points: pts, label: 'IPSC ' + zone + '-Zone (+' + pts + ')', good: zone === 'A', stageDone: this.stageRemaining === 0 };
      });
    }
    this.root.add(g);
  }

  // 6. NRA B-8 Bullseye Paper Target
  _buildBullseye(cx, cz) {
    const g = new THREE.Group();
    g.position.set(cx, 0, cz);
    for (const sx of [-0.28, 0.28]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.045, 1.75, 0.045), matWood);
      post.position.set(sx, 0.875, -0.02);
      g.add(post);
    }
    const size = 0.54;
    const card = new THREE.Mesh(
      new THREE.BoxGeometry(size, size, 0.014),
      new THREE.MeshStandardMaterial({ map: b8Tex, roughness: 0.92 })
    );
    card.position.y = 1.42;
    card.castShadow = true;
    g.add(card);

    this.stageTotal = 10;
    this.stageRemaining = 10;
    this.registerHit(card, (hitPt) => {
      const local = card.worldToLocal(hitPt.clone());
      makeImpactHole(local, card);
      const r = Math.hypot(local.x, local.y) / (size * 0.5); // 0..1
      let pts = 0, label = 'Miss';
      if (r <= 28 / 256) { pts = 10; label = '10-X! Bullseye!'; }
      else if (r <= 58 / 256) { pts = 10; label = '10 Ring!'; }
      else if (r <= 96 / 256) { pts = 9; label = '9 Ring'; }
      else if (r <= 132 / 256) { pts = 8; label = '8 Ring'; }
      else if (r <= 168 / 256) { pts = 7; label = '7 Ring'; }
      else if (r <= 204 / 256) { pts = 6; label = '6 Ring'; }
      else if (r <= 240 / 256) { pts = 5; label = '5 Ring'; }
      this.stageRemaining = Math.max(0, this.stageRemaining - 1);
      return { hit: true, sound: 'paper', points: pts, label, good: pts >= 10, isX: r <= 28 / 256, stageDone: this.stageRemaining === 0 };
    });
    this.root.add(g);
  }

  // 7. Steel Spinner (flips 360 deg when hit repeatedly)
  _buildSpinner(cx, cz) {
    const g = new THREE.Group();
    g.position.set(cx, 0, cz);
    for (const sx of [-0.36, 0.36]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.45, 0.06), matSteelDark);
      leg.position.set(sx, 0.725, 0); leg.castShadow = true;
      g.add(leg);
    }
    const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.76, 10).rotateZ(Math.PI / 2), matSteelDark);
    axle.position.y = 1.15;
    g.add(axle);

    const rotor = new THREE.Group();
    rotor.position.y = 1.15;
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.76, 0.025), matSteelDark);
    const topP = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.024, 18).rotateX(Math.PI / 2), matSteelOrange.clone());
    topP.position.y = 0.34;
    const botP = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.125, 0.024, 18).rotateX(Math.PI / 2), matSteelWhite.clone());
    botP.position.y = -0.34;
    rotor.add(bar, topP, botP);
    g.add(rotor);

    const sp = { ang: 0, omega: 0, flips: 0 };
    this.stageTotal++;
    this.stageRemaining++;
    const hitPaddle = (sign) => (hitPt) => {
      sp.omega += sign * 6.8;
      this.spawnParticles(hitPt, 0xffd166, 9);
      return { hit: true, sound: 'steel', points: 10, label: 'Spinner HIT!', good: true };
    };
    this.registerHit(topP, hitPaddle(-1));
    this.registerHit(botP, hitPaddle(1));

    this.updaters.push((dt) => {
      // Bottom paddle is heavier -> restoring gravity torque
      sp.omega -= Math.sin(sp.ang) * 9.5 * dt;
      sp.omega *= Math.exp(-dt * 0.65);
      const prev = sp.ang;
      sp.ang += sp.omega * dt;
      if (Math.floor(Math.abs(sp.ang) / (Math.PI * 2)) > Math.floor(Math.abs(prev) / (Math.PI * 2))) {
        sp.flips++;
        this.stageRemaining = Math.max(0, this.stageRemaining - 1);
      }
      rotor.rotation.x = sp.ang;
    });
    this.root.add(g);
  }

  // 8. Bowling Pins on a Table (5 pins that topple & fly off!)
  _buildBowlingPins(cx, cz) {
    const g = new THREE.Group();
    g.position.set(cx, 0, cz);
    const tblTop = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.08, 0.9), matWood);
    tblTop.position.y = 0.92; tblTop.castShadow = true; tblTop.receiveShadow = true;
    g.add(tblTop);
    for (const sx of [-0.92, 0.92]) {
      for (const sz of [-0.36, 0.36]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.92, 0.08), matWood);
        leg.position.set(sx, 0.46, sz);
        g.add(leg);
      }
    }

    const pts = [
      new THREE.Vector2(0.0, 0), new THREE.Vector2(0.036, 0), new THREE.Vector2(0.060, 0.11),
      new THREE.Vector2(0.056, 0.20), new THREE.Vector2(0.028, 0.28), new THREE.Vector2(0.038, 0.35),
      new THREE.Vector2(0.024, 0.38), new THREE.Vector2(0.0, 0.385)
    ];
    const pinGeo = new THREE.LatheGeometry(pts, 14);

    for (let i = 0; i < 5; i++) {
      const px = (i - 2) * 0.38;
      const pinG = new THREE.Group();
      pinG.position.set(px, 0.96, 0.18);
      const pin = new THREE.Mesh(pinGeo, matPinWhite);
      pin.castShadow = true;
      const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.031, 0.031, 0.024, 14), matPinStripe);
      stripe.position.y = 0.275;
      pinG.add(pin, stripe);
      g.add(pinG);

      const st = { alive: true, vel: new THREE.Vector3(), rotVel: new THREE.Vector3() };
      this.stageTotal++;
      this.stageRemaining++;
      this.registerHit(pin, (hitPt) => {
        if (!st.alive) return { hit: true, sound: 'pin', points: 0, label: 'Pin hit again' };
        st.alive = false;
        st.vel.set((Math.random() - 0.5) * 1.4, 1.8 + Math.random() * 0.8, -4.5 - Math.random() * 1.5);
        st.rotVel.set(-9 - Math.random() * 4, (Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6);
        this.stageRemaining = Math.max(0, this.stageRemaining - 1);
        this.spawnParticles(hitPt, 0xffffff, 6);
        return { hit: true, sound: 'pin', points: 10, label: 'Bowling Pin OFF!', good: true, stageDone: this.stageRemaining === 0 };
      });
      this.updaters.push((dt) => {
        if (!st.alive && pinG.position.y > 0.06) {
          st.vel.y -= 9.8 * dt;
          pinG.position.addScaledVector(st.vel, dt);
          pinG.rotation.x += st.rotVel.x * dt;
          pinG.rotation.y += st.rotVel.y * dt;
          pinG.rotation.z += st.rotVel.z * dt;
          if (pinG.position.y < 0.06) pinG.position.y = 0.06;
        }
      });
    }
    this.root.add(g);
  }

  // 9. Clays & Balloons on a Stake Line
  _buildClaysBalloons(cx, cz) {
    const g = new THREE.Group();
    g.position.set(cx, 0, cz);
    const balloonColors = [0xff3b3b, 0xffd166, 0x38bdf8, 0x4ade80, 0xc084fc, 0xff7849];
    for (let i = 0; i < 6; i++) {
      const px = (i - 2.5) * 0.72;
      const stake = new THREE.Mesh(new THREE.BoxGeometry(0.035, 1.35, 0.035), matWood);
      stake.position.set(px, 0.675, 0);
      g.add(stake);

      const isBalloon = i % 2 === 0;
      const col = balloonColors[i % balloonColors.length];
      let target;
      if (isBalloon) {
        target = new THREE.Mesh(
          new THREE.SphereGeometry(0.13, 14, 12),
          new THREE.MeshStandardMaterial({ color: col, roughness: 0.25, metalness: 0.05 })
        );
        target.scale.set(0.92, 1.15, 0.92);
        target.position.set(px, 1.50, 0);
      } else {
        target = new THREE.Mesh(
          new THREE.CylinderGeometry(0.11, 0.10, 0.03, 18).rotateX(Math.PI / 2),
          matClay
        );
        target.position.set(px, 1.36, 0.03);
      }
      target.castShadow = true;
      g.add(target);

      const st = { alive: true, phase: i * 1.1 };
      this.stageTotal++;
      this.stageRemaining++;
      this.registerHit(target, (hitPt) => {
        if (!st.alive) return { hit: false };
        st.alive = false;
        target.visible = false;
        this.stageRemaining = Math.max(0, this.stageRemaining - 1);
        this.spawnParticles(hitPt, isBalloon ? col : 0xff5a1f, 16);
        return {
          hit: true,
          sound: isBalloon ? 'pop' : 'clay',
          points: 10,
          label: isBalloon ? 'Balloon POP!' : 'Clay SHATTER!',
          good: true,
          stageDone: this.stageRemaining === 0
        };
      });
      if (isBalloon) {
        this.updaters.push((dt, t) => {
          if (st.alive) {
            target.position.x = px + Math.sin(t * 2.2 + st.phase) * 0.045;
            target.position.y = 1.50 + Math.cos(t * 1.7 + st.phase) * 0.025;
          }
        });
      }
    }
    this.root.add(g);
  }

  // 10. Moving Rail Target + Pendulum Swinger
  _buildMovingRail(cx, cz) {
    const g = new THREE.Group();
    g.position.set(cx, 0, cz);
    // Horizontal rail
    const rail = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.07, 0.07), matSteelDark);
    rail.position.y = 1.95; g.add(rail);
    for (const sx of [-2.75, 2.75]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.0, 0.08), matSteelDark);
      post.position.set(sx, 1.0, 0); g.add(post);
    }

    // Gliding carrier
    const carrier = new THREE.Group();
    carrier.position.set(0, 1.48, 0);
    const mover = new THREE.Mesh(
      new THREE.CylinderGeometry(0.15, 0.15, 0.024, 20).rotateX(Math.PI / 2),
      matSteelOrange.clone()
    );
    mover.castShadow = true;
    const hanger = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.48, 0.02), matSteelDark);
    hanger.position.y = 0.24;
    carrier.add(mover, hanger);
    g.add(carrier);

    // Pendulum swinger
    const pivot = new THREE.Group();
    pivot.position.set(0, 1.95, 0.28);
    const rod = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.85, 0.02), matSteelDark);
    rod.position.y = -0.425;
    const swingPlate = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.30, 0.022),
      matSteelYellow.clone()
    );
    swingPlate.position.y = -0.86;
    pivot.add(rod, swingPlate);
    g.add(pivot);

    this.stageTotal += 2;
    this.stageRemaining += 2;
    let moverFlash = 0, swingFlash = 0;
    let moverHit = false, swingHit = false;
    this.registerHit(mover, (hitPt) => {
      moverFlash = 0.25;
      if (!moverHit) { moverHit = true; this.stageRemaining = Math.max(0, this.stageRemaining - 1); }
      this.spawnParticles(hitPt, 0xffd166, 10);
      return { hit: true, sound: 'steel', points: 15, label: 'Mover HIT!', good: true };
    });
    this.registerHit(swingPlate, (hitPt) => {
      swingFlash = 0.25;
      if (!swingHit) { swingHit = true; this.stageRemaining = Math.max(0, this.stageRemaining - 1); }
      this.spawnParticles(hitPt, 0xffe082, 10);
      return { hit: true, sound: 'steel', points: 15, label: 'Swinger HIT!', good: true };
    });

    this.updaters.push((dt, t) => {
      carrier.position.x = Math.sin(t * 1.15) * 2.2;
      pivot.rotation.z = Math.sin(t * 1.85) * 0.62;
      if (moverFlash > 0) { moverFlash -= dt; mover.material.emissive.setHex(moverFlash > 0 ? 0xffaa00 : 0x000000); }
      if (swingFlash > 0) { swingFlash -= dt; swingPlate.material.emissive.setHex(swingFlash > 0 ? 0xffaa00 : 0x000000); }
    });
    this.root.add(g);
  }

  // 11. Pop-Up Bobber (timed exposure window)
  _buildBobber(cx, cz) {
    const g = new THREE.Group();
    g.position.set(cx, 0, cz);
    const wall = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.05, 0.16), matWood);
    wall.position.set(0, 0.525, 0.12); wall.castShadow = true;
    g.add(wall);

    const lifter = new THREE.Group();
    lifter.position.set(0, 0.55, 0);
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.62, 0.018),
      new THREE.MeshStandardMaterial({ map: ipscTex, roughness: 0.9 })
    );
    board.position.y = 0.31;
    lifter.add(board);
    g.add(lifter);

    const st = { timer: 1.0, up: true, hits: 0 };
    this.stageTotal += 2;
    this.stageRemaining += 2;
    this.registerHit(board, (hitPt) => {
      if (!st.up) return { hit: false };
      const local = board.worldToLocal(hitPt.clone());
      makeImpactHole(local, board);
      st.hits++;
      if (st.hits <= 2) this.stageRemaining = Math.max(0, this.stageRemaining - 1);
      this.spawnParticles(hitPt, 0xffd166, 8);
      return { hit: true, sound: 'paper', points: 15, label: 'Bobber HIT!', good: true, stageDone: this.stageRemaining === 0 };
    });
    this.updaters.push((dt) => {
      st.timer -= dt;
      if (st.timer <= 0) {
        st.up = !st.up;
        st.timer = st.up ? 2.4 : 1.7;
      }
      const targetY = st.up ? 1.02 : 0.42;
      lifter.position.y += (targetY - lifter.position.y) * Math.min(1, dt * 12);
    });
    this.root.add(g);
  }

  // 12. Steel Challenge (4 white plates + 1 red Stop Plate)
  _buildSteelChallenge(cz) {
    const layout = [
      { x: -2.4, y: 1.38, r: 0.14, stop: false },
      { x: -1.1, y: 1.52, r: 0.12, stop: false },
      { x:  1.1, y: 1.52, r: 0.12, stop: false },
      { x:  2.4, y: 1.38, r: 0.14, stop: false },
      { x:  0.0, y: 1.30, r: 0.15, stop: true  }
    ];
    for (let i = 0; i < layout.length; i++) {
      const p = layout[i];
      const g = new THREE.Group();
      g.position.set(p.x, 0, cz + (p.stop ? -1.5 : 0));
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.06, p.y, 0.06), matSteelDark);
      post.position.y = p.y * 0.5;
      g.add(post);
      const plate = new THREE.Mesh(
        new THREE.CylinderGeometry(p.r, p.r, 0.024, 22).rotateX(Math.PI / 2),
        p.stop ? matSteelRed.clone() : matSteelWhite.clone()
      );
      plate.position.set(0, p.y, 0.04);
      plate.castShadow = true;
      g.add(plate);
      this.root.add(g);

      let hit = false;
      let flash = 0;
      this.stageTotal++;
      this.stageRemaining++;
      this.registerHit(plate, (hitPt) => {
        flash = 0.25;
        if (!hit) {
          hit = true;
          this.stageRemaining = Math.max(0, this.stageRemaining - 1);
          plate.material.color.setHex(p.stop ? 0x991b1b : 0x6ee7b7);
        }
        this.spawnParticles(hitPt, p.stop ? 0xff4444 : 0xffe082, 10);
        if (p.stop) {
          this.stopPlateHit = true;
          return {
            hit: true, sound: 'steel', points: 20,
            label: this.stageRemaining === 0 ? 'STOP PLATE — CLEAN RUN!' : 'STOP PLATE! (' + this.stageRemaining + ' missed)',
            good: this.stageRemaining === 0,
            stageDone: true
          };
        }
        return { hit: true, sound: 'steel', points: 10, label: 'Steel #' + (i + 1), good: true };
      });
      this.updaters.push((dt) => {
        if (flash > 0) {
          flash -= dt;
          plate.material.emissive.setHex(flash > 0 ? 0xffaa00 : 0x000000);
        }
      });
    }
  }

  raycastHit(raycaster) {
    const hits = raycaster.intersectObjects(this.hitMeshes, false);
    for (const h of hits) {
      if (!h.object.visible) continue;
      const fn = h.object.userData.onHit;
      if (fn) {
        const res = fn(h.point);
        if (res && res.hit) return { ...res, point: h.point };
      }
    }
    return null;
  }

  update(dt, elapsed) {
    for (const fn of this.updaters) fn(dt, elapsed);
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particleGroup.remove(p.mesh);
        this.particles.splice(i, 1);
      } else {
        p.vel.y -= 9.8 * dt;
        p.mesh.position.addScaledVector(p.vel, dt);
        p.mesh.rotation.x += 8 * dt;
        p.mesh.rotation.y += 6 * dt;
      }
    }
  }
}
