import * as THREE from '../clays/vendor/three.module.min.js';
import { RangeAssistant3D } from '../assets/assistant-3d.js';
import { TargetBay } from './targets.js';

const PREFS_KEY = 'lane08-outdoor-prefs-v1';
const SCORES_KEY = 'lane08-outdoor-scores-v1';
const MAG_CAPACITY = 8;

function loadPrefs() {
  try {
    const d = JSON.parse(localStorage.getItem(PREFS_KEY) || '{}');
    return {
      hand: d.hand === 'left' ? 'left' : 'right',
      gripPitchDeg: Number.isFinite(d.gripPitchDeg) ? THREE.MathUtils.clamp(d.gripPitchDeg, -45, 45) : -12
    };
  } catch (_) { return { hand: 'right', gripPitchDeg: -12 }; }
}
function savePrefs(p) { try { localStorage.setItem(PREFS_KEY, JSON.stringify(p)); } catch (_) {} }
function loadScores() {
  try { return JSON.parse(localStorage.getItem(SCORES_KEY) || '{}'); } catch (_) { return {}; }
}
function saveScores(s) { try { localStorage.setItem(SCORES_KEY, JSON.stringify(s)); } catch (_) {} }

const prefs = loadPrefs();
const bestStore = loadScores();

// ============================================================================
// Outdoor WebAudio (.45 ACP + Hill Echo + Target Impacts + Reload + Brass)
// ============================================================================
class OutdoorAudio {
  constructor() {
    this.ctx = null;
    this.noise = null;
    this.muted = false;
  }
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      const len = this.ctx.sampleRate * 2;
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.noise = buf;
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  }
  setMuted(m) { this.muted = Boolean(m); }

  play1911Shot() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    // 1. Sharp supersonic crack + muzzle blast
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.setValueAtTime(1150, t); bp.Q.value = 0.7;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.65, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    src.connect(bp).connect(g).connect(this.ctx.destination);
    src.start(t); src.stop(t + 0.24);

    // 2. .45 ACP low-end thump
    const osc = this.ctx.createOscillator();
    const og = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(155, t);
    osc.frequency.exponentialRampToValueAtTime(38, t + 0.14);
    og.gain.setValueAtTime(0.55, t);
    og.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    osc.connect(og).connect(this.ctx.destination);
    osc.start(t); osc.stop(t + 0.18);

    // 3. Outdoor hill/berm slapback echo (left & right delayed reflections)
    [0.14, 0.31].forEach((delay, idx) => {
      const es = this.ctx.createBufferSource();
      es.buffer = this.noise;
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass'; lp.frequency.value = idx === 0 ? 780 : 480;
      const eg = this.ctx.createGain();
      eg.gain.setValueAtTime(0.0001, t + delay);
      eg.gain.linearRampToValueAtTime(idx === 0 ? 0.16 : 0.08, t + delay + 0.02);
      eg.gain.exponentialRampToValueAtTime(0.001, t + delay + 0.34);
      const pan = this.ctx.createStereoPanner ? this.ctx.createStereoPanner() : null;
      if (pan) {
        pan.pan.value = idx === 0 ? -0.45 : 0.5;
        es.connect(lp).connect(eg).connect(pan).connect(this.ctx.destination);
      } else {
        es.connect(lp).connect(eg).connect(this.ctx.destination);
      }
      es.start(t + delay); es.stop(t + delay + 0.38);
    });
  }

  playImpact(kind = 'steel') {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + 0.04;
    if (kind === 'steel') {
      [1480, 2320, 3180].forEach((f, i) => {
        const o = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        o.type = i === 0 ? 'triangle' : 'sine';
        o.frequency.value = f * (0.97 + Math.random() * 0.06);
        g.gain.setValueAtTime(0.18 / (i + 1), t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.48 - i * 0.1);
        o.connect(g).connect(this.ctx.destination);
        o.start(t); o.stop(t + 0.5);
      });
    } else if (kind === 'pop') {
      const s = this.ctx.createBufferSource(); s.buffer = this.noise;
      const hp = this.ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 1600;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.32, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
      s.connect(hp).connect(g).connect(this.ctx.destination);
      s.start(t); s.stop(t + 0.09);
    } else if (kind === 'pin' || kind === 'clay') {
      const o = this.ctx.createOscillator(); const g = this.ctx.createGain();
      o.type = 'square'; o.frequency.setValueAtTime(kind === 'pin' ? 420 : 980, t);
      o.frequency.exponentialRampToValueAtTime(160, t + 0.09);
      g.gain.setValueAtTime(0.18, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
      o.connect(g).connect(this.ctx.destination); o.start(t); o.stop(t + 0.11);
    } else {
      const s = this.ctx.createBufferSource(); s.buffer = this.noise;
      const lp = this.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 600;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.18, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
      s.connect(lp).connect(g).connect(this.ctx.destination);
      s.start(t); s.stop(t + 0.08);
    }
  }

  playDryClick() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator(); const g = this.ctx.createGain();
    o.type = 'square'; o.frequency.setValueAtTime(1800, t); o.frequency.exponentialRampToValueAtTime(600, t + 0.025);
    g.gain.setValueAtTime(0.12, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.03);
    o.connect(g).connect(this.ctx.destination); o.start(t); o.stop(t + 0.035);
  }

  playReload() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    // Mag seat clack + slide rack metallic zip
    [0, 0.16, 0.24].forEach((dt, i) => {
      const o = this.ctx.createOscillator(); const g = this.ctx.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(i === 0 ? 320 : i === 1 ? 820 : 1240, t + dt);
      o.frequency.exponentialRampToValueAtTime(180, t + dt + 0.055);
      g.gain.setValueAtTime(0.22, t + dt); g.gain.exponentialRampToValueAtTime(0.001, t + dt + 0.06);
      o.connect(g).connect(this.ctx.destination); o.start(t + dt); o.stop(t + dt + 0.065);
    });
  }

  playBrassTink() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator(); const g = this.ctx.createGain();
    o.type = 'sine'; o.frequency.value = 4200 + Math.random() * 1400;
    g.gain.setValueAtTime(0.035, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    o.connect(g).connect(this.ctx.destination); o.start(t); o.stop(t + 0.055);
  }

  playBeep() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator(); const g = this.ctx.createGain();
    o.type = 'sine'; o.frequency.value = 2100;
    g.gain.setValueAtTime(0.2, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    o.connect(g).connect(this.ctx.destination); o.start(t); o.stop(t + 0.24);
  }

  playChime() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    [660, 990].forEach((f, i) => {
      const o = this.ctx.createOscillator(); const g = this.ctx.createGain();
      o.type = 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t + i * 0.07);
      g.gain.exponentialRampToValueAtTime(0.15, t + i * 0.07 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.07 + 0.16);
      o.connect(g).connect(this.ctx.destination);
      o.start(t + i * 0.07); o.stop(t + i * 0.07 + 0.18);
    });
  }
}

const audio = new OutdoorAudio();

// ============================================================================
// Procedural PBR Textures (Gravel, Grass, Berm Dirt, Timber, Walnut Grip)
// ============================================================================
function makeGravelTex() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#7e7a72'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2400; i++) {
    const v = 90 + Math.floor(Math.random() * 85);
    g.fillStyle = 'rgb(' + v + ',' + (v - 4) + ',' + (v - 10) + ')';
    g.fillRect(Math.random() * 256, Math.random() * 256, 2 + Math.random() * 3, 2 + Math.random() * 3);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(8, 5);
  return t;
}

function makeGrassTex() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#4e7538'; g.fillRect(0, 0, 256, 256);
  // Subtle mowed stripes
  g.fillStyle = 'rgba(255,255,255,0.045)';
  g.fillRect(0, 0, 128, 256);
  for (let i = 0; i < 2200; i++) {
    const r = 60 + Math.floor(Math.random() * 40);
    const gr = 95 + Math.floor(Math.random() * 55);
    const b = 38 + Math.floor(Math.random() * 26);
    g.fillStyle = 'rgb(' + r + ',' + gr + ',' + b + ')';
    g.fillRect(Math.random() * 256, Math.random() * 256, 2, 4);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(16, 28);
  return t;
}

function makeBermTex() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#826749'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1800; i++) {
    const v = 90 + Math.floor(Math.random() * 55);
    g.fillStyle = 'rgb(' + (v + 18) + ',' + v + ',' + (v - 22) + ')';
    g.fillRect(Math.random() * 256, Math.random() * 256, 3 + Math.random() * 4, 2 + Math.random() * 3);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(10, 3);
  return t;
}

function makeWalnutCheckeredTex() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#5a3319'; g.fillRect(0, 0, 128, 128);
  g.strokeStyle = '#331908'; g.lineWidth = 2;
  for (let i = -128; i < 256; i += 8) {
    g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 128, 128); g.stroke();
    g.beginPath(); g.moveTo(i + 128, 0); g.lineTo(i, 128); g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeSignTex(text, bg = '#13222a', fg = '#ffd166') {
  const c = document.createElement('canvas'); c.width = 256; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, 256, 128);
  g.strokeStyle = fg; g.lineWidth = 8; g.strokeRect(6, 6, 244, 116);
  g.fillStyle = fg; g.font = '900 58px Arial, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, 128, 66);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeSkyDome() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 256;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, '#1e66b3');
  grad.addColorStop(0.42, '#5ca2df');
  grad.addColorStop(0.54, '#b8dcf0');
  grad.addColorStop(0.58, '#ddecf2');
  grad.addColorStop(1.0, '#6a7c58');
  g.fillStyle = grad; g.fillRect(0, 0, 64, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(
    new THREE.SphereGeometry(190, 24, 16),
    new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false })
  );
}

// ============================================================================
// Renderer, Scene & Sunny Outdoor Range
// ============================================================================
const canvas = document.getElementById('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
renderer.xr.enabled = true;

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xc6dfee, 38, 175);
scene.add(makeSkyDome());

// Warm sun + sky hemisphere lighting
const hemi = new THREE.HemisphereLight(0x9ad0f8, 0x5d5740, 0.95);
scene.add(hemi);

const sun = new THREE.DirectionalLight(0xfff4d6, 1.95);
sun.position.set(26, 42, 18);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
sun.shadow.camera.near = 5;
sun.shadow.camera.far = 110;
sun.shadow.camera.left = -22;
sun.shadow.camera.right = 22;
sun.shadow.camera.top = 22;
sun.shadow.camera.bottom = -28;
sun.shadow.bias = -0.0005;
scene.add(sun);

// Visible sun disc
const sunDisc = new THREE.Mesh(
  new THREE.CircleGeometry(7, 20),
  new THREE.MeshBasicMaterial({ color: 0xfff8dc, fog: false })
);
sunDisc.position.set(60, 95, -90);
sunDisc.lookAt(0, 0, 0);
scene.add(sunDisc);

const playerRig = new THREE.Group();
const camera = new THREE.PerspectiveCamera(56, window.innerWidth / window.innerHeight, 0.04, 240);
camera.position.set(0, 1.58, 0.42);
playerRig.add(camera);
scene.add(playerRig);

const rangeRoot = new THREE.Group();
scene.add(rangeRoot);

// Ground: grass range + gravel firing line
const grassFloor = new THREE.Mesh(
  new THREE.PlaneGeometry(180, 190).rotateX(-Math.PI / 2),
  new THREE.MeshStandardMaterial({ map: makeGrassTex(), roughness: 0.95 })
);
grassFloor.position.set(0, -0.01, -40);
grassFloor.receiveShadow = true;
rangeRoot.add(grassFloor);

const gravelPad = new THREE.Mesh(
  new THREE.PlaneGeometry(16, 7.5).rotateX(-Math.PI / 2),
  new THREE.MeshStandardMaterial({ map: makeGravelTex(), roughness: 0.96 })
);
gravelPad.position.set(0, 0.002, 0.6);
gravelPad.receiveShadow = true;
rangeRoot.add(gravelPad);

// Firing line white strip
const lineStrip = new THREE.Mesh(
  new THREE.PlaneGeometry(14, 0.10).rotateX(-Math.PI / 2),
  new THREE.MeshBasicMaterial({ color: 0xf4f4f0 })
);
lineStrip.position.set(0, 0.006, -0.75);
rangeRoot.add(lineStrip);

// Covered timber shooting pavilion & oak bench
const matTimber = new THREE.MeshStandardMaterial({ color: 0x6b472b, roughness: 0.85 });
const matOak = new THREE.MeshStandardMaterial({ color: 0x8d5b34, roughness: 0.72 });
const matRoof = new THREE.MeshStandardMaterial({ color: 0x3b4952, roughness: 0.62, metalness: 0.35 });

const shelter = new THREE.Group();
for (const px of [-4.2, -1.5, 1.5, 4.2]) {
  for (const pz of [-0.95, 2.55]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 3.05, 0.16), matTimber);
    post.position.set(px, 1.525, pz); post.castShadow = true; post.receiveShadow = true;
    shelter.add(post);
  }
}
const roof = new THREE.Mesh(new THREE.BoxGeometry(9.4, 0.12, 4.3), matRoof);
roof.position.set(0, 3.12, 0.8); roof.rotation.x = 0.06; roof.castShadow = true;
shelter.add(roof);
rangeRoot.add(shelter);

// Oak shooting bench + ammo box + ear-pro prop
const benchGroup = new THREE.Group();
benchGroup.position.set(0, 0.94, -0.58);
const benchTop = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.07, 0.62), matOak);
benchTop.castShadow = true; benchTop.receiveShadow = true;
benchGroup.add(benchTop);
const benchMat = new THREE.Mesh(
  new THREE.BoxGeometry(0.95, 0.012, 0.44),
  new THREE.MeshStandardMaterial({ color: 0x1b252b, roughness: 0.9 })
);
benchMat.position.set(0, 0.04, 0.02);
benchGroup.add(benchMat);
for (const lx of [-0.78, 0.78]) {
  const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.94, 0.46), matTimber);
  leg.position.set(lx, -0.47, 0);
  benchGroup.add(leg);
}
// .45 ACP ammo box on bench
const ammoBox = new THREE.Mesh(
  new THREE.BoxGeometry(0.15, 0.075, 0.095),
  new THREE.MeshStandardMaterial({ color: 0x3b4d30, roughness: 0.75 })
);
ammoBox.position.set(0.56, 0.072, -0.08);
ammoBox.rotation.y = -0.22;
benchGroup.add(ammoBox);
rangeRoot.add(benchGroup);

// Earth berms (left, right, and massive 56 m backstop berm)
const matBerm = new THREE.MeshStandardMaterial({ map: makeBermTex(), roughness: 0.98 });
const backBerm = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 7.5, 42, 8).rotateZ(Math.PI / 2), matBerm);
backBerm.position.set(0, 2.2, -59);
backBerm.receiveShadow = true;
rangeRoot.add(backBerm);

for (const sx of [-13.5, 13.5]) {
  const sideBerm = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 4.2, 66, 6).rotateX(Math.PI / 2), matBerm);
  sideBerm.position.set(sx, 1.3, -29);
  sideBerm.receiveShadow = true;
  rangeRoot.add(sideBerm);
}

// Timber overhead safety baffles
for (const bz of [-12, -26, -40]) {
  const bGroup = new THREE.Group();
  bGroup.position.set(0, 0, bz);
  const plank = new THREE.Mesh(new THREE.BoxGeometry(20, 1.15, 0.22), matTimber);
  plank.position.y = 4.65; plank.castShadow = true;
  bGroup.add(plank);
  for (const bx of [-9.6, 9.6]) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.26, 5.2, 0.26), matTimber);
    p.position.set(bx, 2.6, 0);
    bGroup.add(p);
  }
  rangeRoot.add(bGroup);
}

// Distance markers (7, 10, 15, 25, 50 m) along left berm edge
for (const d of [7, 10, 15, 25, 50]) {
  const mg = new THREE.Group();
  mg.position.set(-7.6, 0, -d);
  const post = new THREE.Mesh(new THREE.BoxGeometry(0.09, 1.15, 0.09), matTimber);
  post.position.y = 0.575;
  const board = new THREE.Mesh(
    new THREE.BoxGeometry(0.75, 0.38, 0.05),
    new THREE.MeshBasicMaterial({ map: makeSignTex(d + ' m') })
  );
  board.position.set(0, 1.05, 0.04);
  board.rotation.y = 0.25;
  mg.add(post, board);
  rangeRoot.add(mg);
}

// Animated wind flags
const windFlags = [];
for (const [fx, fz] of [[6.8, -10], [7.2, -25], [-7.2, -38]]) {
  const fg = new THREE.Group();
  fg.position.set(fx, 0, fz);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 2.6, 8), new THREE.MeshStandardMaterial({ color: 0xd0d6da, metalness: 0.5, roughness: 0.4 }));
  pole.position.y = 1.3;
  const flag = new THREE.Mesh(
    new THREE.PlaneGeometry(0.68, 0.28, 6, 1),
    new THREE.MeshStandardMaterial({ color: 0xff5a26, side: THREE.DoubleSide, roughness: 0.7 })
  );
  flag.position.set(0.35, 2.42, 0);
  fg.add(pole, flag);
  rangeRoot.add(fg);
  windFlags.push({ mesh: flag, phase: fz * 0.2 });
}

// Rolling distant hills
const matHill = new THREE.MeshStandardMaterial({ color: 0x4b7444, roughness: 0.96 });
[
  [-45, -18, -95, 55, 28, 40],
  [25, -16, -110, 70, 34, 48],
  [78, -20, -85, 50, 26, 45],
  [-85, -20, -55, 48, 22, 55]
].forEach(([x, y, z, sx, sy, sz]) => {
  const h = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10), matHill);
  h.position.set(x, y, z); h.scale.set(sx, sy, sz);
  rangeRoot.add(h);
});

// Instanced pine trees lining the berms & hills (2 draw calls total!)
{
  const treeCoords = [];
  for (let i = 0; i < 64; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const tx = side * (16 + Math.random() * 26);
    const tz = 8 - Math.random() * 88;
    const sc = 0.8 + Math.random() * 0.9;
    treeCoords.push([tx, tz, sc]);
  }
  for (let i = 0; i < 36; i++) {
    const tx = -42 + Math.random() * 84;
    const tz = -66 - Math.random() * 22;
    const sc = 1.0 + Math.random() * 1.1;
    treeCoords.push([tx, tz, sc]);
  }
  const trunks = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.16, 0.24, 2.2, 7),
    new THREE.MeshStandardMaterial({ color: 0x523925, roughness: 0.95 }),
    treeCoords.length
  );
  const crowns = new THREE.InstancedMesh(
    new THREE.ConeGeometry(1.45, 4.8, 8),
    new THREE.MeshStandardMaterial({ color: 0x2c572b, roughness: 0.9 }),
    treeCoords.length
  );
  const dummy = new THREE.Object3D();
  treeCoords.forEach(([x, z, sc], i) => {
    dummy.position.set(x, 1.1 * sc, z);
    dummy.scale.set(sc, sc, sc);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);
    dummy.position.set(x, 3.6 * sc, z);
    dummy.updateMatrix();
    crowns.setMatrixAt(i, dummy.matrix);
  });
  rangeRoot.add(trunks, crowns);
}

// Instanced drifting clouds
const cloudGroup = new THREE.Group();
{
  const cGeo = new THREE.SphereGeometry(1, 10, 8);
  const cMat = new THREE.MeshBasicMaterial({ color: 0xfafcff, transparent: true, opacity: 0.88, fog: false });
  for (let i = 0; i < 14; i++) {
    const cg = new THREE.Group();
    cg.position.set(-70 + Math.random() * 140, 26 + Math.random() * 14, -30 - Math.random() * 90);
    for (let k = 0; k < 4; k++) {
      const puff = new THREE.Mesh(cGeo, cMat);
      puff.position.set((k - 1.5) * 2.4, Math.random() * 1.1, (Math.random() - 0.5) * 1.8);
      puff.scale.set(2.8 + Math.random() * 2.0, 1.3 + Math.random() * 0.7, 2.0 + Math.random() * 1.2);
      cg.add(puff);
    }
    cloudGroup.add(cg);
  }
  scene.add(cloudGroup);
}

// ============================================================================
// Detailed M1911A1 .45 ACP Pistol (with reciprocating slide, hammer & sights)
// ============================================================================
const walnutTex = makeWalnutCheckeredTex();

function build1911Model() {
  const root = new THREE.Group();
  const matBlued = new THREE.MeshStandardMaterial({ color: 0x262c32, roughness: 0.34, metalness: 0.82 });
  const matStainless = new THREE.MeshStandardMaterial({ color: 0xbac2c8, roughness: 0.25, metalness: 0.88 });
  const matGrip = new THREE.MeshStandardMaterial({ map: walnutTex, roughness: 0.75, metalness: 0.05 });
  const matDotWhite = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
  const matDotOrange = new THREE.MeshBasicMaterial({ color: 0xff5a1f });

  // Frame & dust cover
  const frame = new THREE.Mesh(new THREE.BoxGeometry(0.029, 0.024, 0.165), matBlued);
  frame.position.set(0, 0.015, -0.055);
  root.add(frame);

  // Grip frame (classic 1911 18-degree rake)
  const grip = new THREE.Group();
  grip.position.set(0, -0.042, 0.012);
  grip.rotation.x = 0.31;
  const gripCore = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.112, 0.046), matBlued);
  grip.add(gripCore);
  for (const sx of [-0.0155, 0.0155]) {
    const panel = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.094, 0.038), matGrip);
    panel.position.set(sx, 0.002, 0);
    grip.add(panel);
  }
  // Beavertail grip safety
  const beaver = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.055, 0.016), matBlued);
  beaver.position.set(0, 0.036, 0.024);
  grip.add(beaver);
  // Mag baseplate
  const magBase = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.012, 0.044), matStainless);
  magBase.position.set(0, -0.060, 0);
  grip.add(magBase);
  root.add(grip);

  // Trigger guard & trigger
  const guardBot = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.006, 0.052), matBlued);
  guardBot.position.set(0, -0.024, -0.038);
  const guardFront = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.034, 0.006), matBlued);
  guardFront.position.set(0, -0.008, -0.063);
  const trigger = new THREE.Mesh(new THREE.BoxGeometry(0.010, 0.020, 0.012), matStainless);
  trigger.position.set(0, -0.006, -0.032);
  root.add(guardBot, guardFront, trigger);

  // Barrel & bushing
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.0085, 0.0085, 0.145, 14).rotateX(Math.PI / 2), matStainless);
  barrel.position.set(0, 0.040, -0.105);
  const bore = new THREE.Mesh(new THREE.CircleGeometry(0.0058, 12), new THREE.MeshBasicMaterial({ color: 0x050505 }));
  bore.position.set(0, 0.040, -0.1785);
  bore.rotation.y = Math.PI;
  root.add(barrel, bore);

  // Reciprocating Slide group
  const slide = new THREE.Group();
  const slideBody = new THREE.Mesh(new THREE.BoxGeometry(0.030, 0.030, 0.212), matBlued);
  slideBody.position.set(0, 0.040, -0.066);
  slide.add(slideBody);
  // Rounded top profile
  const slideTop = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.212, 12).rotateX(Math.PI / 2), matBlued);
  slideTop.scale.set(1, 0.55, 1);
  slideTop.position.set(0, 0.054, -0.066);
  slide.add(slideTop);
  // Ejection port cutout accent
  const port = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.014, 0.036), matStainless);
  port.position.set(0.0145, 0.045, -0.058);
  slide.add(port);

  // Rear 2-dot iron sight
  for (const sx of [-0.0065, 0.0065]) {
    const ear = new THREE.Mesh(new THREE.BoxGeometry(0.0055, 0.009, 0.010), matBlued);
    ear.position.set(sx, 0.063, 0.025);
    const dot = new THREE.Mesh(new THREE.CircleGeometry(0.0017, 8), matDotWhite);
    dot.position.set(sx, 0.0635, 0.0305);
    slide.add(ear, dot);
  }
  // Front orange-dot blade sight
  const frontBlade = new THREE.Mesh(new THREE.BoxGeometry(0.0036, 0.010, 0.012), matBlued);
  frontBlade.position.set(0, 0.0635, -0.162);
  const frontDot = new THREE.Mesh(new THREE.CircleGeometry(0.0018, 8), matDotOrange);
  frontDot.position.set(0, 0.0645, -0.1558);
  slide.add(frontBlade, frontDot);
  root.add(slide);

  // Exposed hammer
  const hammer = new THREE.Mesh(new THREE.BoxGeometry(0.009, 0.022, 0.014), matStainless);
  hammer.position.set(0, 0.044, 0.045);
  hammer.rotation.x = 0.55;
  root.add(hammer);

  // Muzzle & ejection port anchors
  const muzzle = new THREE.Object3D();
  muzzle.position.set(0, 0.040, -0.185);
  root.add(muzzle);

  const ejectPort = new THREE.Object3D();
  ejectPort.position.set(0.018, 0.048, -0.056);
  root.add(ejectPort);

  // Muzzle flash star
  const flashMat = new THREE.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
  const flash = new THREE.Group();
  flash.position.copy(muzzle.position);
  for (let i = 0; i < 3; i++) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(0.11, 0.04), flashMat);
    p.rotation.z = (i * Math.PI) / 3;
    flash.add(p);
  }
  root.add(flash);

  return { root, slide, hammer, muzzle, ejectPort, flash, flashMat };
}

const pistolMount = new THREE.Group();
const pistol = build1911Model();
pistolMount.add(pistol.root);
rangeRoot.add(pistolMount);

// VR gloved hands
function buildVRHand(hand) {
  const g = new THREE.Group();
  const col = hand === 'left' ? 0x48c6d9 : 0xff9b42;
  const mat = new THREE.MeshStandardMaterial({ color: col, roughness: 0.65 });
  const palm = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 8), mat);
  palm.scale.set(0.95, 0.65, 1.25);
  palm.position.set(0, -0.025, 0.02);
  g.add(palm);
  g.visible = false;
  return g;
}
const vrHands = { left: buildVRHand('left'), right: buildVRHand('right') };
rangeRoot.add(vrHands.left, vrHands.right);

// ============================================================================
// Ejecting Brass Casings Pool
// ============================================================================
const brassPool = [];
const brassGeo = new THREE.CylinderGeometry(0.0058, 0.0058, 0.023, 8);
const brassMat = new THREE.MeshStandardMaterial({ color: 0xd9a841, roughness: 0.3, metalness: 0.88 });
const brassGroup = new THREE.Group();
rangeRoot.add(brassGroup);

function ejectBrass() {
  const wp = new THREE.Vector3();
  const wq = new THREE.Quaternion();
  pistol.ejectPort.getWorldPosition(wp);
  pistol.ejectPort.getWorldQuaternion(wq);
  const invR = rangeRoot.quaternion.clone().invert();
  wp.sub(rangeRoot.position).applyQuaternion(invR);

  const m = new THREE.Mesh(brassGeo, brassMat);
  m.position.copy(wp);
  brassGroup.add(m);
  const rightDir = new THREE.Vector3(1.6 + Math.random() * 0.8, 1.5 + Math.random() * 0.7, 0.4 + Math.random() * 0.6).applyQuaternion(wq).applyQuaternion(invR);
  brassPool.push({ mesh: m, vel: rightDir, rot: new THREE.Vector3(18, 24, 14), bounced: false, life: 6.0 });
  if (brassPool.length > 24) {
    const old = brassPool.shift();
    brassGroup.remove(old.mesh);
  }
}

// ============================================================================
// Scoreboard Monitor on Bench & VR Kiosk Toggle Panel
// ============================================================================
const monCanvas = document.createElement('canvas');
monCanvas.width = 512; monCanvas.height = 320;
const monTex = new THREE.CanvasTexture(monCanvas);
monTex.colorSpace = THREE.SRGBColorSpace;
const monGroup = new THREE.Group();
const monFrame = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.36, 0.03), new THREE.MeshStandardMaterial({ color: 0x162127, roughness: 0.5 }));
const monScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.32), new THREE.MeshBasicMaterial({ map: monTex }));
monScreen.position.z = 0.017;
monGroup.add(monFrame, monScreen);
monGroup.position.set(-0.62, 1.18, -0.58);
monGroup.rotation.y = 0.38;
rangeRoot.add(monGroup);

// VR Panel on right shelter post: Assistant On/Off + Reset
const vrPanelCanvas = document.createElement('canvas');
vrPanelCanvas.width = 256; vrPanelCanvas.height = 96;
const vrPanelTex = new THREE.CanvasTexture(vrPanelCanvas);
vrPanelTex.colorSpace = THREE.SRGBColorSpace;
const vrAssistantPanel = new THREE.Mesh(
  new THREE.PlaneGeometry(0.32, 0.12),
  new THREE.MeshBasicMaterial({ map: vrPanelTex, side: THREE.DoubleSide })
);
vrAssistantPanel.position.set(1.38, 1.38, -0.82);
vrAssistantPanel.rotation.y = -0.55;
rangeRoot.add(vrAssistantPanel);

// ============================================================================
// Target Bay & 3D Animated Assistant
// ============================================================================
const targetBay = new TargetBay(rangeRoot);

const state = {
  mode: 'free',
  targetStyle: 'plateRack',
  distance: 15,
  dominantHand: prefs.hand,
  gripPitchDeg: prefs.gripPitchDeg,
  mag: MAG_CAPACITY,
  score: 0,
  xCount: 0,
  shotsFired: 0,
  hits: 0,
  runActive: false,
  runStartMs: 0,
  runElapsed: 0,
  splits: [],
  lastShotMs: 0,
  stageCompleted: false,
  aiming: false,
  isVR: false,
  recoil: 0,
  slideBack: 0,
  flashTimer: 0,
  twoHandBlend: 0,
  aimYaw: 0,
  aimPitch: 0,
  zoomSight: false,
  touchDragging: false,
  touchMoved: false,
  lastTouchX: 0,
  lastTouchY: 0,
  beltReloadCooldown: 0
};

// Build a 3D 1911 prop for the assistant to hold out!
const prop1911 = build1911Model().root;
prop1911.rotation.set(0.15, Math.PI * 0.45, 0.08);

const _offerV = new THREE.Vector3();
const _watchV = new THREE.Vector3();
const _lookTargetV = new THREE.Vector3();

const assistant = new RangeAssistant3D({
  parent: rangeRoot,
  modelUrl: '../assets/assistant-3d.glb',
  fallbackHandUrl: '../assets/assistant-handing.webp',
  fallbackWatchUrl: '../assets/assistant-watching.webp',
  propPistol: prop1911,
  storageKey: 'lane07-assistant',
  getOfferPos: () => {
    const s = state.dominantHand === 'left' ? -1 : 1;
    return _offerV.set(s * 0.62, 0, -1.25);
  },
  getWatchPos: () => {
    const s = state.dominantHand === 'left' ? -1 : 1;
    return _watchV.set(s * 1.45, 0, 1.55);
  },
  getTargetLookPos: () => _lookTargetV.set(0, 1.35, -state.distance)
});

function drawVRPanel() {
  const g = vrPanelCanvas.getContext('2d');
  g.fillStyle = assistant.enabled ? '#ff682e' : '#1b2b33';
  g.fillRect(0, 0, 256, 96);
  g.strokeStyle = '#ffffffaa'; g.lineWidth = 6; g.strokeRect(3, 3, 250, 90);
  g.fillStyle = '#fff'; g.font = '900 32px Arial';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('ASSISTANT: ' + (assistant.enabled ? 'ON' : 'OFF'), 128, 50);
  vrPanelTex.needsUpdate = true;
}
drawVRPanel();

// ============================================================================
// HUD & Stage Control
// ============================================================================
const modeSel = document.getElementById('modeSel');
const targetSel = document.getElementById('targetSel');
const distSel = document.getElementById('distSel');
const modeLabel = document.getElementById('modeLabel');
const timerVal = document.getElementById('timerVal');
const scoreEl = document.getElementById('score');
const outEl = document.getElementById('out');
const lastEl = document.getElementById('last');
const bestHud = document.getElementById('bestHud');
const splitsEl = document.getElementById('splits');
const magBars = Array.from(document.querySelectorAll('#magRow b'));
const magText = document.getElementById('magText');
const flashEl = document.getElementById('flash');
const pickBtn = document.getElementById('pickBtn');
const pickText = document.getElementById('pickText');
const reloadBtn = document.getElementById('reloadBtn');
const vrBtn = document.getElementById('vrBtn');
const vrLabel = document.getElementById('vrLabel');
const assistantBtn = document.getElementById('assistantBtn');
const handBtn = document.getElementById('handBtn');
const soundBtn = document.getElementById('soundBtn');
const modal = document.getElementById('modal');
const modalTitle = document.getElementById('modalTitle');
const modalCopy = document.getElementById('modalCopy');
const resumeBtn = document.getElementById('resumeBtn');
const restartBtn = document.getElementById('restartBtn');
const tipsEl = document.getElementById('tips');

let flashTimerId = null;
function showFlash(text, cls = '') {
  flashEl.textContent = text;
  flashEl.className = 'show' + (cls ? ' ' + cls : '');
  clearTimeout(flashTimerId);
  flashTimerId = setTimeout(() => { flashEl.className = ''; }, 1050);
}

function scoreKey() {
  return state.mode === 'free' ? ('free:' + state.targetStyle + ':' + state.distance) : state.mode;
}

function updateHUD() {
  const modeNames = {
    free: 'FREE RANGE',
    classic: 'CLASSIC RACK',
    steelChallenge: 'STEEL CHALLENGE',
    ipscStage: 'IPSC STAGE',
    bullseye: 'BULLSEYE SLOW FIRE',
    reactiveFun: 'REACTIVE FUN BAY'
  };
  modeLabel.textContent = (modeNames[state.mode] || state.mode) + ' · ' + state.distance + ' M';
  timerVal.textContent = state.runElapsed.toFixed(2) + ' s';
  scoreEl.textContent = String(state.score);
  if (state.mode === 'bullseye') outEl.textContent = '/ 100 (' + state.xCount + 'X)';
  else if (state.mode === 'ipscStage') {
    const hf = state.runElapsed > 0.1 ? (Math.max(0, state.score) / state.runElapsed).toFixed(2) : '0.00';
    outEl.textContent = 'pts · HF ' + hf;
  } else outEl.textContent = 'pts (' + targetBay.stageRemaining + ' left)';

  magBars.forEach((b, i) => b.classList.toggle('empty', i >= state.mag));
  magText.textContent = state.mag + ' / ' + MAG_CAPACITY;
  handBtn.textContent = 'VR: ' + (state.dominantHand === 'left' ? 'Left' : 'Right');
  assistantBtn.textContent = 'Assistant: ' + (assistant.enabled ? 'On' : 'Off');
  assistantBtn.setAttribute('aria-pressed', String(assistant.enabled));
  targetSel.disabled = state.mode !== 'free';

  const best = bestStore[scoreKey()];
  if (best) {
    if (best.time !== undefined) bestHud.textContent = 'Best: ' + best.time.toFixed(2) + ' s';
    else if (best.hf !== undefined) bestHud.textContent = 'Best HF: ' + best.hf.toFixed(2);
    else if (best.score !== undefined) bestHud.textContent = 'Best: ' + best.score + ' pts';
  } else {
    bestHud.textContent = 'Best: —';
  }
  splitsEl.textContent = state.splits.length ? 'Splits: ' + state.splits.slice(-5).map((s) => s.toFixed(2) + 's').join(' · ') : '';

  // Update 3D bench monitor
  const g = monCanvas.getContext('2d');
  g.fillStyle = '#0a1419'; g.fillRect(0, 0, 512, 320);
  g.strokeStyle = '#ffb332'; g.lineWidth = 4; g.strokeRect(8, 8, 496, 304);
  g.fillStyle = '#ffb332'; g.font = 'italic 900 32px Arial';
  g.fillText('LANE 08 · 1911 OUTDOOR', 26, 52);
  g.fillStyle = '#9cb8c2'; g.font = '700 20px Arial';
  g.fillText(modeLabel.textContent, 26, 86);
  g.fillStyle = '#ffffff'; g.font = '900 68px Arial';
  g.fillText(state.score + ' pts', 26, 168);
  g.fillStyle = '#ffd166'; g.font = '900 42px Arial';
  g.fillText(state.runElapsed.toFixed(2) + ' s', 310, 164);
  g.fillStyle = '#d8e7ec'; g.font = '700 22px Arial';
  g.fillText('MAG: ' + state.mag + ' / ' + MAG_CAPACITY + '   LEFT: ' + targetBay.stageRemaining, 26, 224);
  g.fillStyle = '#8fa8b2'; g.font = '600 18px Arial';
  g.fillText(lastEl.textContent.slice(0, 44), 26, 272);
  monTex.needsUpdate = true;
}

function startRun(resetAssistant = true) {
  if (modal.open) modal.close();
  state.mag = MAG_CAPACITY;
  state.score = 0;
  state.xCount = 0;
  state.shotsFired = 0;
  state.hits = 0;
  state.runActive = false;
  state.runElapsed = 0;
  state.splits = [];
  state.stageCompleted = false;
  state.slideBack = 0;

  let style = state.targetStyle;
  if (state.mode === 'classic') { style = 'plateRack'; state.distance = 12; }
  else if (state.mode === 'steelChallenge') { style = 'steelChallenge'; }
  else if (state.mode === 'ipscStage') { style = 'ipscStage'; }
  else if (state.mode === 'bullseye') { style = 'bullseye'; }
  else if (state.mode === 'reactiveFun') { style = 'reactiveFun'; }

  targetBay.setup(style, state.distance);
  if (resetAssistant && assistant.enabled) assistant.reset();
  pistolMount.visible = !assistant.isOffering();
  lastEl.textContent = assistant.isOffering() ? 'Take the 1911 from the assistant' : 'Ready — pull trigger to start timer';
  updateHUD();
}

function reloadMag(ctrlIdx = null) {
  if (state.mag >= MAG_CAPACITY) {
    showFlash('Magazine full (8 / 8)');
    return;
  }
  state.mag = MAG_CAPACITY;
  state.slideBack = 0;
  audio.playReload();
  if (state.isVR) {
    if (ctrlIdx !== null) pulseCtrl(ctrlIdx, 0.45, 55);
    else { pulseCtrl(0, 0.4, 45); pulseCtrl(1, 0.4, 45); }
  }
  lastEl.textContent = 'Reloaded 8-round .45 ACP mag';
  showFlash('RELOADED (8 / 8)', 'good');
  updateHUD();
}

function doHandover(ctrlIdx = null) {
  if (!assistant.isOffering()) return false;
  assistant.handover();
  pistolMount.visible = true;
  audio.playChime();
  if (state.isVR) {
    if (ctrlIdx !== null) pulseCtrl(ctrlIdx, 0.6, 65);
    else { pulseCtrl(0, 0.6, 65); pulseCtrl(1, 0.6, 65); }
  }
  lastEl.textContent = '1911 in hand — aim downrange!';
  showFlash('1911 received', 'good');
  updateHUD();
  return true;
}

function completeStage() {
  if (state.stageCompleted) return;
  state.stageCompleted = true;
  state.runActive = false;
  const key = scoreKey();
  const prev = bestStore[key] || {};
  let summary = '';

  if (state.mode === 'classic' || state.mode === 'steelChallenge') {
    if (prev.time === undefined || state.runElapsed < prev.time) {
      bestStore[key] = { time: state.runElapsed, score: state.score };
      saveScores(bestStore);
    }
    summary = 'Stage time: ' + state.runElapsed.toFixed(2) + ' s';
    assistant.react(state.runElapsed < 8 ? 'Blazing fast!' : 'Clean rack!', 'cheer-two-arms', 3.0);
  } else if (state.mode === 'ipscStage') {
    const hf = Number((Math.max(0, state.score) / Math.max(0.2, state.runElapsed)).toFixed(2));
    if (prev.hf === undefined || hf > prev.hf) {
      bestStore[key] = { hf, score: state.score, time: state.runElapsed };
      saveScores(bestStore);
    }
    summary = 'Hit Factor: ' + hf.toFixed(2) + ' (' + state.score + ' pts / ' + state.runElapsed.toFixed(2) + ' s)';
    assistant.react(hf >= 4.0 ? 'Great Hit Factor!' : 'Stage clear!', 'cheer-two-arms', 3.0);
  } else {
    if (prev.score === undefined || state.score > prev.score) {
      bestStore[key] = { score: state.score };
      saveScores(bestStore);
    }
    summary = 'Final score: ' + state.score + ' pts';
    assistant.react(state.score >= 80 ? 'Awesome shooting!' : 'Target cleared!', 'cheer-two-arms', 3.0);
  }

  lastEl.textContent = 'CLEAR! ' + summary;
  showFlash('STAGE CLEAR · ' + state.runElapsed.toFixed(2) + ' s', 'good');
  updateHUD();

  if (!state.isVR) {
    if (state.aiming) setDesktopAiming(false);
    modalTitle.textContent = 'Stage Complete';
    const avgSplit = state.splits.length ? (state.splits.reduce((a, b) => a + b, 0) / state.splits.length).toFixed(2) + ' s' : '—';
    modalCopy.innerHTML =
      '<p>' + summary + '</p>' +
      '<div class="stat-grid">' +
      '<div><small>Score</small><strong>' + state.score + '</strong></div>' +
      '<div><small>Time</small><strong>' + state.runElapsed.toFixed(2) + 's</strong></div>' +
      '<div><small>Avg Split</small><strong>' + avgSplit + '</strong></div>' +
      '</div>';
    resumeBtn.textContent = 'Close';
    modal.showModal();
  }
}

// ============================================================================
// Firing & Ballistics
// ============================================================================
const _rayOrigin = new THREE.Vector3();
const _rayQuat = new THREE.Quaternion();
const _rayDir = new THREE.Vector3();
const _fireRay = new THREE.Raycaster();

function fire1911() {
  if (assistant.isOffering()) return;
  if (state.mag <= 0) {
    audio.playDryClick();
    showFlash('EMPTY — Press R or reach to belt to reload!', 'bad');
    lastEl.textContent = 'Slide locked back — Reload!';
    return;
  }

  const now = performance.now();
  if (!state.runActive && !state.stageCompleted) {
    state.runActive = true;
    state.runStartMs = now;
    state.lastShotMs = now;
    audio.playBeep();
  } else if (state.runActive) {
    state.splits.push((now - state.lastShotMs) / 1000);
    state.lastShotMs = now;
  }

  state.mag--;
  state.shotsFired++;
  state.recoil = 1.0;
  state.slideBack = state.mag === 0 ? 1.0 : 0.95;
  state.flashTimer = 0.045;
  audio.play1911Shot();
  ejectBrass();
  pulseVRFire();

  pistolMount.updateMatrixWorld(true);
  pistol.muzzle.getWorldPosition(_rayOrigin);
  pistol.muzzle.getWorldQuaternion(_rayQuat);
  _rayDir.set(0, 0, -1).applyQuaternion(_rayQuat).normalize();
  _fireRay.set(_rayOrigin, _rayDir);
  _fireRay.far = 90;

  const res = targetBay.raycastHit(_fireRay);
  if (res) {
    state.hits++;
    state.score += res.points || 0;
    if (res.isX) state.xCount++;
    audio.playImpact(res.sound || 'steel');
    lastEl.textContent = res.label;
    showFlash(res.label, res.bad ? 'bad' : (res.good ? 'good' : ''));
    if (res.good && Math.random() < 0.35 && !res.stageDone) {
      assistant.react(res.isX ? 'Bullseye X!' : 'Nice shot!', 'greeting', 2.0);
    }
    if (res.stageDone) {
      state.runElapsed = (now - state.runStartMs) / 1000;
      completeStage();
    }
  } else {
    // Berm dust splash
    const bermT = (-55 - _rayOrigin.z) / Math.min(-0.01, _rayDir.z);
    if (bermT > 2 && bermT < 80) {
      const dustPt = _rayOrigin.clone().addScaledVector(_rayDir, bermT);
      targetBay.spawnParticles(dustPt, 0x9b8262, 5);
    }
    lastEl.textContent = 'Miss';
  }
  updateHUD();
}

// ============================================================================
// VR Controllers, Haptics, Two-Handed Steadying & Belt Reload
// ============================================================================
const controllers = [renderer.xr.getController(0), renderer.xr.getController(1)];
const controllerMeta = [
  { handedness: null, inputSource: null, prevButtons: [], prevStickY: 0 },
  { handedness: null, inputSource: null, prevButtons: [], prevStickY: 0 }
];
const _tmpP = new THREE.Vector3();
const _tmpQ = new THREE.Quaternion();
const _tmpD = new THREE.Vector3();
const _tmpRay = new THREE.Raycaster();

function ctrlReady(i) { return Boolean(controllerMeta[i].inputSource && controllers[i].visible); }
function getMainCtrlIdx() {
  for (let i = 0; i < 2; i++) if (ctrlReady(i) && controllerMeta[i].handedness === state.dominantHand) return i;
  for (let i = 0; i < 2; i++) if (ctrlReady(i)) return i;
  return null;
}
function getSupportCtrlIdx(mainIdx) {
  for (let i = 0; i < 2; i++) if (i !== mainIdx && ctrlReady(i)) return i;
  return null;
}
function pulseCtrl(idx, intensity, ms) {
  if (idx === null || idx === undefined) return;
  const gp = controllerMeta[idx].inputSource && controllerMeta[idx].inputSource.gamepad;
  if (!gp) return;
  try {
    if (gp.hapticActuators && gp.hapticActuators[0]) gp.hapticActuators[0].pulse(intensity, ms);
    else if (gp.vibrationActuator && gp.vibrationActuator.playEffect) {
      gp.vibrationActuator.playEffect('dual-rumble', { duration: ms, strongMagnitude: intensity, weakMagnitude: intensity }).catch(() => {});
    }
  } catch (_) {}
}
function pulseVRFire() {
  if (!state.isVR) return;
  const m = getMainCtrlIdx();
  pulseCtrl(m, 0.72, 55);
  if (state.twoHandBlend > 0.1) pulseCtrl(getSupportCtrlIdx(m), 0.35, 40);
}

controllers.forEach((ctrl, idx) => {
  playerRig.add(ctrl);
  ctrl.addEventListener('connected', (e) => {
    controllerMeta[idx].handedness = e.data.handedness || (idx === 0 ? 'right' : 'left');
    controllerMeta[idx].inputSource = e.data;
    controllerMeta[idx].prevButtons = [];
  });
  ctrl.addEventListener('disconnected', () => {
    controllerMeta[idx].handedness = null;
    controllerMeta[idx].inputSource = null;
    controllerMeta[idx].prevButtons = [];
  });
  ctrl.addEventListener('selectstart', () => {
    audio.unlock();
    if (!state.isVR) return;
    ctrl.getWorldPosition(_tmpP);
    ctrl.getWorldQuaternion(_tmpQ);
    _tmpD.set(0, 0, -1).applyQuaternion(_tmpQ).normalize();

    // Check VR Assistant Toggle Panel
    _tmpRay.set(_tmpP, _tmpD); _tmpRay.far = 5;
    if (_tmpRay.intersectObject(vrAssistantPanel, false).length > 0) {
      assistant.setEnabled(!assistant.enabled);
      pistolMount.visible = !assistant.isOffering();
      drawVRPanel();
      pulseCtrl(idx, 0.3, 30);
      updateHUD();
      return;
    }

    if (assistant.isOffering()) {
      if (assistant.rayHits(_tmpP, _tmpD, 6)) doHandover(idx);
      return;
    }

    if (state.stageCompleted) {
      startRun(false);
      return;
    }
    fire1911();
  });
  ctrl.addEventListener('squeezestart', () => {
    const h = controllerMeta[idx].handedness;
    if (h && h !== state.dominantHand) {
      state.dominantHand = h;
      prefs.hand = h; savePrefs(prefs);
      pulseCtrl(idx, 0.25, 30);
      updateHUD();
    }
  });
});

function pollVRButtons(dt) {
  state.beltReloadCooldown = Math.max(0, state.beltReloadCooldown - dt);
  for (let i = 0; i < 2; i++) {
    const gp = controllerMeta[i].inputSource && controllerMeta[i].inputSource.gamepad;
    if (!gp || !gp.buttons) continue;
    const prev = controllerMeta[i].prevButtons;
    const a = Boolean(gp.buttons[4] && gp.buttons[4].pressed);
    const b = Boolean(gp.buttons[5] && gp.buttons[5].pressed);
    const stickPress = Boolean(gp.buttons[3] && gp.buttons[3].pressed);
    const stickY = (gp.axes && gp.axes[3]) || 0;

    if (a && !prev[4]) startRun(false);
    if (b && !prev[5]) reloadMag(i);
    if (stickPress && !prev[3]) {
      const modes = ['free', 'classic', 'steelChallenge', 'ipscStage', 'bullseye', 'reactiveFun'];
      state.mode = modes[(modes.indexOf(state.mode) + 1) % modes.length];
      modeSel.value = state.mode;
      startRun(false);
    }
    if (Math.abs(stickY) > 0.7 && Math.abs(controllerMeta[i].prevStickY) <= 0.7) {
      state.gripPitchDeg = THREE.MathUtils.clamp(state.gripPitchDeg - 2 * Math.sign(stickY), -45, 45);
      prefs.gripPitchDeg = state.gripPitchDeg; savePrefs(prefs);
    }
    prev[3] = stickPress; prev[4] = a; prev[5] = b;
    controllerMeta[i].prevStickY = stickY;
  }

  // Reach-to-belt reload in VR: drop either controller below hip height when mag < full
  if (state.mag < MAG_CAPACITY && state.beltReloadCooldown <= 0 && !assistant.isOffering()) {
    const cam = renderer.xr.isPresenting ? renderer.xr.getCamera() : camera;
    cam.getWorldPosition(_tmpP);
    const beltY = _tmpP.y - 0.62;
    for (let i = 0; i < 2; i++) {
      if (!ctrlReady(i)) continue;
      controllers[i].getWorldPosition(_tmpD);
      if (_tmpD.y < beltY && Math.hypot(_tmpD.x - _tmpP.x, _tmpD.z - _tmpP.z) < 0.45) {
        state.beltReloadCooldown = 1.4;
        reloadMag(i);
        break;
      }
    }
  }
}

// ============================================================================
// Desktop & Touch Controls
// ============================================================================
function setDesktopAiming(on) {
  state.aiming = on;
  document.body.classList.toggle('aim', on);
  pickText.textContent = on ? 'Lower 1911' : 'Pick up 1911';
  tipsEl.innerHTML = on
    ? 'Align the <strong>orange front dot</strong> between the rear dots · <strong>Click/Tap</strong> fire · <strong>R</strong> reload · <strong>Z</strong> zoom · <strong>N</strong> reset · <strong>Space</strong> lower'
    : 'M1911A1 .45 ACP Outdoor Range · Take the pistol from the assistant, or press <strong>Pick up 1911</strong> / <strong>Enter VR</strong>';
}

function updateDesktopAim(cx, cy) {
  const nx = (cx / window.innerWidth) * 2 - 1;
  const ny = (cy / window.innerHeight) * 2 - 1;
  const sens = state.zoomSight ? 0.14 : 0.34;
  state.aimYaw = THREE.MathUtils.clamp(-nx * sens, -0.58, 0.58);
  state.aimPitch = THREE.MathUtils.clamp(-ny * sens * 0.62, -0.28, 0.30);
}

canvas.addEventListener('pointermove', (e) => {
  if (state.isVR || !state.aiming) return;
  if (e.pointerType === 'touch') {
    if (!state.touchDragging) return;
    const dx = e.clientX - state.lastTouchX, dy = e.clientY - state.lastTouchY;
    if (Math.hypot(dx, dy) > 3) state.touchMoved = true;
    state.lastTouchX = e.clientX; state.lastTouchY = e.clientY;
    const sens = state.zoomSight ? 0.0008 : 0.0016;
    state.aimYaw = THREE.MathUtils.clamp(state.aimYaw - dx * sens, -0.58, 0.58);
    state.aimPitch = THREE.MathUtils.clamp(state.aimPitch - dy * sens, -0.28, 0.30);
  } else {
    updateDesktopAim(e.clientX, e.clientY);
  }
});

canvas.addEventListener('pointerdown', (e) => {
  if (state.isVR) return;
  audio.unlock();
  if (assistant.isOffering()) { doHandover(null); return; }
  if (!state.aiming) return;
  if (e.pointerType === 'touch') {
    state.touchDragging = true; state.touchMoved = false;
    state.lastTouchX = e.clientX; state.lastTouchY = e.clientY;
    return;
  }
  if (e.button === 0) { updateDesktopAim(e.clientX, e.clientY); fire1911(); }
});

canvas.addEventListener('pointerup', (e) => {
  if (e.pointerType === 'touch' && state.touchDragging) {
    state.touchDragging = false;
    if (!state.touchMoved && state.aiming) fire1911();
  }
});

window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  if (e.code === 'Space') {
    if (!modal.open) {
      e.preventDefault();
      if (assistant.isOffering()) doHandover(null);
      else setDesktopAiming(!state.aiming);
    }
  } else if (e.code === 'KeyR') { audio.unlock(); reloadMag(); }
  else if (e.code === 'KeyN') { audio.unlock(); startRun(false); }
  else if (e.code === 'KeyZ') { state.zoomSight = !state.zoomSight; }
  else if (e.code === 'KeyM') { audio.setMuted(!audio.muted); soundBtn.style.opacity = audio.muted ? '0.45' : '1'; }
  else if (e.code === 'Escape') { if (modal.open) modal.close(); else if (state.aiming) setDesktopAiming(false); }
});

// UI bindings
modeSel.addEventListener('change', () => { state.mode = modeSel.value; startRun(false); });
targetSel.addEventListener('change', () => { state.targetStyle = targetSel.value; startRun(false); });
distSel.addEventListener('change', () => { state.distance = Number(distSel.value); startRun(false); });
document.getElementById('resetBtn').addEventListener('click', () => { audio.unlock(); startRun(false); });
reloadBtn.addEventListener('click', () => { audio.unlock(); reloadMag(); });
pickBtn.addEventListener('click', () => {
  audio.unlock();
  if (assistant.isOffering()) { doHandover(null); setDesktopAiming(true); return; }
  setDesktopAiming(!state.aiming);
});
handBtn.addEventListener('click', () => {
  state.dominantHand = state.dominantHand === 'right' ? 'left' : 'right';
  prefs.hand = state.dominantHand; savePrefs(prefs);
  updateHUD();
});
assistantBtn.addEventListener('click', () => {
  audio.unlock();
  assistant.setEnabled(!assistant.enabled);
  pistolMount.visible = !assistant.isOffering();
  drawVRPanel();
  updateHUD();
});
soundBtn.addEventListener('click', () => {
  audio.unlock(); audio.setMuted(!audio.muted);
  soundBtn.style.opacity = audio.muted ? '0.45' : '1';
});
document.getElementById('infoBtn').addEventListener('click', () => {
  modalTitle.textContent = 'Lane 08 · 1911 Outdoor Range';
  modalCopy.innerHTML =
    '<p><strong>VR (Meta Quest):</strong> Reach to take the 1911 from the assistant (or point &amp; pull trigger). Trigger fires, bring your off-hand near the grip for two-handed steadying, squeeze off-hand grip to swap handedness. <strong>B/Y</strong> or reach down to your belt to reload. <strong>A/X</strong> resets targets, <strong>Thumbstick press</strong> cycles modes, <strong>Thumbstick up/down</strong> adjusts grip angle.</p>' +
    '<p><strong>Desktop / Touch:</strong> Click the assistant or <strong>Pick up 1911</strong>. Aim with mouse/drag, click/tap to shoot, <strong>R</strong> to reload, <strong>Z</strong> to zoom sights, <strong>N</strong> to reset targets, <strong>Space</strong> to lower.</p>';
  resumeBtn.textContent = 'Got it';
  modal.showModal();
});
document.getElementById('fullBtn').addEventListener('click', () => {
  if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
  else document.exitFullscreen?.().catch(() => {});
});
document.getElementById('closeBtn').addEventListener('click', () => modal.close());
resumeBtn.addEventListener('click', () => modal.close());
restartBtn.addEventListener('click', () => startRun(false));

// WebXR Session
let xrSession = null;
if (navigator.xr) {
  navigator.xr.isSessionSupported('immersive-vr').then((ok) => {
    if (!ok) { vrBtn.disabled = true; vrLabel.textContent = 'VR Unavailable'; }
  }).catch(() => { vrBtn.disabled = true; vrLabel.textContent = 'VR Unavailable'; });
} else {
  vrBtn.disabled = true; vrLabel.textContent = 'VR Unavailable';
}
vrBtn.addEventListener('click', async () => {
  audio.unlock();
  if (xrSession) { await xrSession.end(); return; }
  if (!navigator.xr) return;
  try {
    const session = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor', 'bounded-floor'] });
    xrSession = session;
    state.isVR = true;
    setDesktopAiming(false);
    document.getElementById('hud').hidden = true;
    renderer.xr.setReferenceSpaceType('local-floor');
    await renderer.xr.setSession(session);
    if (typeof renderer.xr.setFoveation === 'function') renderer.xr.setFoveation(0.35);
    vrLabel.textContent = 'Exit VR';
    if (assistant.enabled) assistant.reset();
    pistolMount.visible = !assistant.isOffering();
    session.addEventListener('end', () => {
      xrSession = null; state.isVR = false;
      vrHands.left.visible = false; vrHands.right.visible = false;
      document.getElementById('hud').hidden = false;
      vrLabel.textContent = 'Enter VR';
    });
  } catch (_) {}
});

// ============================================================================
// Frame Loop
// ============================================================================
const _pPos = new THREE.Vector3();
const _pQuat = new THREE.Quaternion();
const _sPos = new THREE.Vector3();
const _camLocal = new THREE.Vector3();
const _heldPos = new THREE.Vector3();
const _invRoot = new THREE.Quaternion();
const _pitchQ = new THREE.Quaternion();
const _xAxis = new THREE.Vector3(1, 0, 0);
const _steadyQ = new THREE.Quaternion();

let lastTime = performance.now();
let elapsed = 0;

function updateFrame(dt) {
  elapsed += dt;

  // Stage timer
  if (state.runActive) {
    state.runElapsed = (performance.now() - state.runStartMs) / 1000;
    timerVal.textContent = state.runElapsed.toFixed(2) + ' s';
  }

  // Wind flags & drifting clouds
  for (const wf of windFlags) {
    wf.mesh.rotation.y = Math.sin(elapsed * 3.8 + wf.phase) * 0.24;
  }
  for (const cg of cloudGroup.children) {
    cg.position.x += dt * 0.45;
    if (cg.position.x > 85) cg.position.x = -85;
  }

  // Target physics & particles
  targetBay.update(dt, elapsed);

  // Brass casing physics
  for (let i = brassPool.length - 1; i >= 0; i--) {
    const b = brassPool[i];
    b.life -= dt;
    if (b.life <= 0) {
      brassGroup.remove(b.mesh);
      brassPool.splice(i, 1);
      continue;
    }
    if (b.mesh.position.y > 0.012 || b.vel.y > 0) {
      b.vel.y -= 9.8 * dt;
      b.mesh.position.addScaledVector(b.vel, dt);
      b.mesh.rotation.x += b.rot.x * dt;
      b.mesh.rotation.y += b.rot.y * dt;
      if (b.mesh.position.y <= 0.012) {
        b.mesh.position.y = 0.012;
        if (!b.bounced) {
          b.bounced = true;
          b.vel.y = Math.abs(b.vel.y) * 0.32;
          b.vel.x *= 0.45; b.vel.z *= 0.45;
          b.rot.multiplyScalar(0.35);
          audio.playBrassTink();
        } else {
          b.vel.set(0, 0, 0);
          b.rot.set(0, 0, 0);
        }
      }
    }
  }

  // 1911 recoil, slide cycling & slide-lock on empty
  state.recoil = Math.max(0, state.recoil - dt * 7.2);
  if (state.mag > 0) {
    state.slideBack = Math.max(0, state.slideBack - dt * 14.0);
  } else {
    state.slideBack = THREE.MathUtils.lerp(state.slideBack, 0.85, Math.min(1, dt * 18));
  }
  pistol.slide.position.z = state.slideBack * 0.044;
  pistol.hammer.rotation.x = state.slideBack > 0.2 ? 0.92 : 0.55;
  pistol.root.rotation.x = state.recoil * 0.20;
  pistol.root.position.z = state.isVR ? 0 : state.recoil * 0.022;

  if (state.flashTimer > 0) {
    state.flashTimer = Math.max(0, state.flashTimer - dt);
    pistol.flashMat.opacity = (state.flashTimer / 0.045) * 0.92;
    pistol.flash.rotation.z += dt * 40;
  } else {
    pistol.flashMat.opacity = 0;
  }

  // Update 3D Assistant (stride-locked walking + handover + glances)
  const activeCam = renderer.xr.isPresenting ? renderer.xr.getCamera() : camera;
  activeCam.getWorldPosition(_camLocal);
  _invRoot.copy(rangeRoot.quaternion).invert();
  _camLocal.sub(rangeRoot.position).applyQuaternion(_invRoot);
  assistant.update(dt, _camLocal);
  pistolMount.visible = !assistant.isOffering();

  // VR vs Desktop positioning
  if (state.isVR) {
    pollVRButtons(dt);
    vrHands.left.visible = false;
    vrHands.right.visible = false;
    controllers.forEach((ctrl, i) => {
      const h = controllerMeta[i].handedness;
      const vis = vrHands[h];
      if (vis && ctrlReady(i)) {
        ctrl.getWorldPosition(_pPos);
        ctrl.getWorldQuaternion(_pQuat);
        vis.position.copy(_pPos).sub(rangeRoot.position).applyQuaternion(_invRoot);
        vis.quaternion.copy(_invRoot).multiply(_pQuat);
        vis.visible = true;
      }
    });

    // VR reach-to-handover check
    if (assistant.isOffering()) {
      assistant.getHeldPistolWorldPos(_heldPos);
      for (let i = 0; i < 2; i++) {
        if (!ctrlReady(i)) continue;
        controllers[i].getWorldPosition(_pPos);
        if (_pPos.distanceTo(_heldPos) < 0.38) {
          doHandover(i);
          break;
        }
      }
    }

    const mainIdx = getMainCtrlIdx();
    const supIdx = getSupportCtrlIdx(mainIdx);
    if (mainIdx !== null) {
      controllers[mainIdx].getWorldPosition(_pPos);
      controllers[mainIdx].getWorldQuaternion(_pQuat);
      pistolMount.position.copy(_pPos).sub(rangeRoot.position).applyQuaternion(_invRoot);
      _pitchQ.setFromAxisAngle(_xAxis, THREE.MathUtils.degToRad(state.gripPitchDeg));
      _pQuat.multiply(_pitchQ);
      pistolMount.quaternion.copy(_invRoot).multiply(_pQuat);

      let engaged = false;
      if (supIdx !== null) {
        controllers[supIdx].getWorldPosition(_sPos);
        if (_sPos.distanceTo(_pPos) < 0.25) {
          engaged = true;
          _steadyQ.copy(pistolMount.quaternion);
        }
      }
      state.twoHandBlend += ((engaged ? 1 : 0) - state.twoHandBlend) * (1 - Math.exp(-dt * 12));
      if (state.twoHandBlend > 0.05) pistolMount.quaternion.slerp(_steadyQ, 0.35 * state.twoHandBlend);
    } else {
      pistolMount.position.set(0.10, benchGroup.position.y + 0.08, -0.54);
      pistolMount.rotation.set(0, -0.25, 0.06);
    }
  } else {
    const targetFov = (state.aiming && state.zoomSight) ? 28 : (state.aiming ? 44 : 56);
    if (Math.abs(camera.fov - targetFov) > 0.05) {
      camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, Math.min(1, dt * 10));
      camera.updateProjectionMatrix();
    }
    if (state.aiming) {
      camera.position.lerp(new THREE.Vector3(0, 1.44, 0.24), Math.min(1, dt * 10));
      camera.rotation.order = 'YXZ';
      camera.rotation.y = THREE.MathUtils.lerp(camera.rotation.y, state.aimYaw * 0.52, Math.min(1, dt * 14));
      camera.rotation.x = THREE.MathUtils.lerp(camera.rotation.x, state.aimPitch * 0.52, Math.min(1, dt * 14));
      pistolMount.position.set(0, 1.376, -0.26);
      pistolMount.rotation.order = 'YXZ';
      pistolMount.rotation.y = state.aimYaw;
      pistolMount.rotation.x = state.aimPitch;
    } else {
      camera.position.lerp(new THREE.Vector3(0, 1.58, 0.48), Math.min(1, dt * 6));
      camera.rotation.order = 'YXZ';
      camera.rotation.y = THREE.MathUtils.lerp(camera.rotation.y, Math.sin(elapsed * 0.3) * 0.03, Math.min(1, dt * 5));
      camera.rotation.x = THREE.MathUtils.lerp(camera.rotation.x, -0.08, Math.min(1, dt * 5));
      pistolMount.position.set(0.10, benchGroup.position.y + 0.08, -0.54);
      pistolMount.rotation.set(0.05, -0.26, 0.08);
    }
  }
}

renderer.setAnimationLoop(() => {
  const now = performance.now();
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  updateFrame(dt);
  renderer.render(scene, camera);
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// Init
startRun(true);
