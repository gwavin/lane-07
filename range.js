import * as THREE from './clays/vendor/three.module.min.js';

// ============================================================================
// LANE 07 — High-Detail 10 m ISSF Air Pistol Range (WebXR + Desktop + Touch)
// ============================================================================

const STORAGE_KEY = 'lane07_hd_scores_v1';
const PREFS_KEY = 'lane07_hd_prefs_v1';

// ISSF 10 m Air Pistol Target official dimensions (in metres)
// Card: 170 x 170 mm; Black aiming mark (rings 7–10): 59.5 mm diameter
// Ring 10: 11.5 mm, Inner-10: 5.0 mm, Ring 1: 155.5 mm, Pellet: 4.5 mm
const TARGET_CARD_SIZE = 0.170;
const PELLET_RADIUS = 0.00225;
const RING_RADII = [
  0.00575, // 10 (11.5 mm dia)
  0.01375, // 9  (27.5 mm)
  0.02175, // 8  (43.5 mm)
  0.02975, // 7  (59.5 mm — edge of black aiming area)
  0.03775, // 6  (75.5 mm)
  0.04575, // 5  (91.5 mm)
  0.05375, // 4  (107.5 mm)
  0.06175, // 3  (123.5 mm)
  0.06975, // 2  (139.5 mm)
  0.07775  // 1  (155.5 mm)
];
const INNER_TEN_RADIUS = 0.0025;
const TARGET_DISTANCE = 10.0;
const TARGET_HEIGHT = 1.40;

// ============================================================================
// Persistence (High scores, series history, preferences)
// ============================================================================
function loadScores() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const d = JSON.parse(raw);
      return {
        best1x: Number(d.best1x) || 0,
        best3x: Number(d.best3x) || 0,
        history: Array.isArray(d.history) ? d.history.slice(0, 10) : []
      };
    }
  } catch (_) {}
  return { best1x: 0, best3x: 0, history: [] };
}
function saveScores(data) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(data)); } catch (_) {}
}
function loadPrefs() {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (raw) {
      const d = JSON.parse(raw);
      return {
        hand: d.hand === 'left' ? 'left' : 'right',
        gripPitchDeg: Number.isFinite(d.gripPitchDeg) ? THREE.MathUtils.clamp(d.gripPitchDeg, -45, 45) : -14,
        scale: d.scale === 3 ? 3 : 1
      };
    }
  } catch (_) {}
  return { hand: 'right', gripPitchDeg: -14, scale: 1 };
}
function savePrefs(p) {
  try { localStorage.setItem(PREFS_KEY, JSON.stringify(p)); } catch (_) {}
}

const scoreStore = loadScores();
const prefs = loadPrefs();

// ============================================================================
// Procedural Canvas Textures (Concrete, Oak, Acoustic Panels, ISSF Target)
// ============================================================================
function makeConcreteTexture() {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#474f54';
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 6500; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = 58 + Math.floor(Math.random() * 34);
    ctx.fillStyle = 'rgba(' + v + ',' + (v + 4) + ',' + (v + 7) + ',0.32)';
    ctx.fillRect(x, y, 2 + Math.random() * 4, 2 + Math.random() * 4);
  }
  // Subtle expansion joint seams
  ctx.strokeStyle = 'rgba(20,26,30,0.45)';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, 510, 510);
  ctx.beginPath(); ctx.moveTo(0, 256); ctx.lineTo(512, 256); ctx.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5, 7);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeWoodTexture(base = '#6f4b2e', grain = '#4a301b') {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 512, 256);
  for (let y = 0; y < 256; y += 2) {
    ctx.strokeStyle = grain;
    ctx.globalAlpha = 0.08 + Math.random() * 0.14;
    ctx.beginPath();
    ctx.moveTo(0, y);
    for (let x = 0; x <= 512; x += 32) {
      ctx.lineTo(x, y + Math.sin(x * 0.02 + y * 0.08) * 2.5);
    }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeAcousticPanelTexture() {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#2d373d';
  ctx.fillRect(0, 0, 512, 512);
  // Vertical acoustic wood slats over dark felt
  for (let x = 0; x < 512; x += 24) {
    ctx.fillStyle = '#1b2226';
    ctx.fillRect(x, 0, 7, 512);
    ctx.fillStyle = '#5f4936';
    ctx.fillRect(x + 7, 0, 15, 512);
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.fillRect(x + 7, 0, 2, 512);
  }
  // Horizontal panel seam + subtle AO at bottom/top
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, 'rgba(0,0,0,0.35)');
  grad.addColorStop(0.12, 'rgba(0,0,0,0)');
  grad.addColorStop(0.88, 'rgba(0,0,0,0)');
  grad.addColorStop(1, 'rgba(0,0,0,0.42)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeLaneSignTexture(num, highlight) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = highlight ? '#172832' : '#121c22';
  ctx.fillRect(0, 0, 256, 128);
  ctx.strokeStyle = highlight ? '#ff682e' : '#3a4c56';
  ctx.lineWidth = highlight ? 8 : 4;
  ctx.strokeRect(4, 4, 248, 120);
  ctx.fillStyle = highlight ? '#ff682e' : '#8da1ab';
  ctx.font = '700 22px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('LANE', 128, 38);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 66px Arial, sans-serif';
  ctx.fillText(num, 128, 104);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Draw an authentic ISSF 10 m Air Pistol Target card onto any 2D canvas
function drawISSFTarget(ctx, size, hits = [], zoomToBlack = false) {
  const cx = size / 2;
  const cy = size / 2;
  const viewSpan = zoomToBlack ? 0.115 : TARGET_CARD_SIZE; // metres across canvas
  const pxPerM = size / viewSpan;

  // Buff/cream ISSF paper card background
  ctx.fillStyle = '#ede3c9';
  ctx.fillRect(0, 0, size, size);
  // Subtle paper fiber grain
  ctx.strokeStyle = 'rgba(70,58,40,0.08)';
  ctx.lineWidth = Math.max(1, size * 0.004);
  ctx.strokeRect(size * 0.015, size * 0.015, size * 0.97, size * 0.97);

  // Black aiming mark (Ring 7 outer radius = 29.75 mm -> 59.5 mm dia)
  const blackR = RING_RADII[3] * pxPerM;
  ctx.fillStyle = '#181b1e';
  ctx.beginPath();
  ctx.arc(cx, cy, blackR, 0, Math.PI * 2);
  ctx.fill();

  // Scoring rings 1 through 10
  for (let i = 0; i < RING_RADII.length; i++) {
    const r = RING_RADII[i] * pxPerM;
    const inBlack = i <= 3;
    ctx.strokeStyle = inBlack ? 'rgba(235,227,205,0.85)' : 'rgba(28,32,36,0.88)';
    ctx.lineWidth = Math.max(1, size * 0.0028);
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Inner 10 (X-ring) 5.0 mm dia
  ctx.strokeStyle = 'rgba(235,227,205,0.65)';
  ctx.lineWidth = Math.max(1, size * 0.002);
  ctx.beginPath();
  ctx.arc(cx, cy, INNER_TEN_RADIUS * pxPerM, 0, Math.PI * 2);
  ctx.stroke();

  // Ring numbers 1..8 on all four axes (ISSF convention: 9 & 10 unnumbered)
  const fontPx = Math.max(9, Math.round(0.0046 * pxPerM));
  ctx.font = '700 ' + fontPx + 'px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let ring = 1; ring <= 8; ring++) {
    const idx = 10 - ring;
    const rMid = ((RING_RADII[idx] + RING_RADII[idx - 1]) * 0.5) * pxPerM;
    ctx.fillStyle = ring >= 7 ? '#ece3cb' : '#1b2024';
    const label = String(ring);
    ctx.fillText(label, cx, cy - rMid);
    ctx.fillText(label, cx, cy + rMid);
    ctx.fillText(label, cx - rMid, cy);
    ctx.fillText(label, cx + rMid, cy);
  }

  // Pellet holes
  const holeR = Math.max(2.2, PELLET_RADIUS * pxPerM);
  hits.forEach((h, idx) => {
    const hx = cx + h.x * pxPerM;
    const hy = cy - h.y * pxPerM;
    const isLatest = idx === hits.length - 1;
    if (zoomToBlack) {
      // Electronic monitor style: bright colored marker with shot number
      ctx.fillStyle = isLatest ? '#ffffff' : (h.whole >= 10 ? '#ffd166' : '#ff682e');
      ctx.beginPath(); ctx.arc(hx, hy, holeR * 1.15, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#091217';
      ctx.lineWidth = Math.max(1.5, size * 0.005);
      ctx.stroke();
    } else {
      // Realistic punched paper pellet hole with torn dark halo
      ctx.fillStyle = 'rgba(20,16,12,0.55)';
      ctx.beginPath(); ctx.arc(hx, hy, holeR * 1.32, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#090b0d';
      ctx.beginPath(); ctx.arc(hx, hy, holeR * 0.96, 0, Math.PI * 2); ctx.fill();
      if (isLatest) {
        ctx.strokeStyle = 'rgba(255,104,46,0.75)';
        ctx.lineWidth = Math.max(1.5, size * 0.004);
        ctx.beginPath(); ctx.arc(hx, hy, holeR * 1.65, 0, Math.PI * 2); ctx.stroke();
      }
    }
  });
}

// ============================================================================
// WebAudio Synthesizer (Air Pistol Pop, Paper Strike, Carrier Motor, Hall)
// ============================================================================
class RangeAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.noise = null;
    this.ambGain = null;
    this.motorOsc = null;
    this.motorGain = null;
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
      this._startAmbience();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  }
  _startAmbience() {
    if (!this.ctx || !this.noise) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 180;
    const g = this.ctx.createGain();
    g.gain.value = this.muted ? 0 : 0.014;
    src.connect(lp); lp.connect(g); g.connect(this.ctx.destination);
    src.start();
    this.ambGain = g;
  }
  setMuted(m) {
    this.muted = m;
    if (this.ambGain && this.ctx) {
      this.ambGain.gain.setTargetAtTime(m ? 0 : 0.014, this.ctx.currentTime, 0.05);
    }
  }
  playAirPistolPop() {
    if (this.muted || !this.ctx || !this.noise) return;
    const now = this.ctx.currentTime;
    // 1. Crisp mechanical sear click
    const click = this.ctx.createOscillator();
    click.type = 'triangle';
    click.frequency.setValueAtTime(1900, now);
    click.frequency.exponentialRampToValueAtTime(420, now + 0.016);
    const gc = this.ctx.createGain();
    gc.gain.setValueAtTime(0.24, now);
    gc.gain.exponentialRampToValueAtTime(0.001, now + 0.02);
    click.connect(gc); gc.connect(this.ctx.destination);
    click.start(now); click.stop(now + 0.022);

    // 2. Compressed-air PCP sharp 'POP-PFFT'
    const pop = this.ctx.createBufferSource();
    pop.buffer = this.noise;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1650, now);
    bp.frequency.exponentialRampToValueAtTime(520, now + 0.08);
    bp.Q.value = 0.9;
    const gp = this.ctx.createGain();
    gp.gain.setValueAtTime(0.55, now);
    gp.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
    pop.connect(bp); bp.connect(gp); gp.connect(this.ctx.destination);
    pop.start(now); pop.stop(now + 0.11);

    // 3. Subtle indoor hall slap echo
    const tail = this.ctx.createBufferSource();
    tail.buffer = this.noise;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 680;
    const gt = this.ctx.createGain();
    gt.gain.setValueAtTime(0.001, now);
    gt.gain.linearRampToValueAtTime(0.09, now + 0.045);
    gt.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
    tail.connect(lp); lp.connect(gt); gt.connect(this.ctx.destination);
    tail.start(now); tail.stop(now + 0.36);
  }
  playPelletImpact(onCard, isTen) {
    if (this.muted || !this.ctx || !this.noise) return;
    const now = this.ctx.currentTime + 0.058; // ~58 ms for 10 m @ 170 m/s
    // Paper snap
    const snap = this.ctx.createBufferSource();
    snap.buffer = this.noise;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'bandpass'; hp.frequency.value = onCard ? 2400 : 1200; hp.Q.value = 1.4;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(onCard ? 0.28 : 0.16, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
    snap.connect(hp); hp.connect(g); g.connect(this.ctx.destination);
    snap.start(now); snap.stop(now + 0.055);

    // Steel bullet trap thwack behind card
    const trap = this.ctx.createOscillator();
    trap.type = 'sine';
    trap.frequency.setValueAtTime(isTen ? 580 : 340, now + 0.01);
    trap.frequency.exponentialRampToValueAtTime(140, now + 0.09);
    const gt = this.ctx.createGain();
    gt.gain.setValueAtTime(0.16, now + 0.01);
    gt.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    trap.connect(gt); gt.connect(this.ctx.destination);
    trap.start(now + 0.01); trap.stop(now + 0.12);
  }
  setCarrierMotor(running) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (running && !this.muted) {
      if (!this.motorOsc) {
        const osc = this.ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.value = 118;
        const lp = this.ctx.createBiquadFilter();
        lp.type = 'lowpass'; lp.frequency.value = 380;
        const g = this.ctx.createGain();
        g.gain.value = 0.0001;
        osc.connect(lp); lp.connect(g); g.connect(this.ctx.destination);
        osc.start();
        this.motorOsc = osc;
        this.motorGain = g;
      }
      this.motorGain.gain.setTargetAtTime(0.045, now, 0.06);
    } else if (this.motorGain) {
      this.motorGain.gain.setTargetAtTime(0.0001, now, 0.05);
    }
  }
}

const audio = new RangeAudio();

// ============================================================================
// DOM References
// ============================================================================
const canvas = document.getElementById('view');
const modeBtn = document.getElementById('modeBtn');
const scaleBtn = document.getElementById('scaleBtn');
const carrierBtn = document.getElementById('carrierBtn');
const handBtn = document.getElementById('handBtn');
const soundBtn = document.getElementById('soundBtn');
const wavesEl = document.getElementById('waves');
const infoBtn = document.getElementById('infoBtn');
const fullBtn = document.getElementById('fullBtn');
const pickBtn = document.getElementById('pickBtn');
const pickText = document.getElementById('pickText');
const vrBtn = document.getElementById('vrBtn');
const vrLabel = document.getElementById('vrLabel');
const countEl = document.getElementById('count');
const scoreEl = document.getElementById('score');
const outEl = document.getElementById('out');
const lastEl = document.getElementById('last');
const bestHudEl = document.getElementById('bestHud');
const plotCanvas = document.getElementById('plot');
const plotCtx = plotCanvas.getContext('2d');
const marksEl = document.getElementById('marks');
const tipsEl = document.getElementById('tips');
const flashEl = document.getElementById('flash');
const modal = document.getElementById('modal');
const modalTitle = document.getElementById('modalTitle');
const modalCopy = document.getElementById('modalCopy');
const closeBtn = document.getElementById('closeBtn');
const resumeBtn = document.getElementById('resumeBtn');
const restartBtn = document.getElementById('restartBtn');

// ============================================================================
// Three.js Renderer, Scene & Rig (Quest 2 72 fps optimised)
// ============================================================================
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.06;
renderer.xr.enabled = true;
renderer.shadowMap.enabled = false;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x11191f);
scene.fog = new THREE.Fog(0x11191f, 15, 28);

const rangeRoot = new THREE.Group();
scene.add(rangeRoot);

const playerRig = new THREE.Group();
scene.add(playerRig);

const camera = new THREE.PerspectiveCamera(56, window.innerWidth / window.innerHeight, 0.04, 50);
camera.position.set(0, 1.56, 0.32);
playerRig.add(camera);

// Smart limited lighting: 1 Hemisphere + 1 Range Overhead Directional + 1 Target Accent Light
const hemi = new THREE.HemisphereLight(0xf6f9fc, 0x394952, 1.18);
rangeRoot.add(hemi);

const mainLight = new THREE.DirectionalLight(0xfff6ea, 1.32);
mainLight.position.set(1.5, 4.2, 2.0);
rangeRoot.add(mainLight);

const targetLight = new THREE.PointLight(0xfffaf0, 3.2, 7.5, 1.4);
targetLight.position.set(0, 2.35, -9.25);
rangeRoot.add(targetLight);

// ============================================================================
// Build High-Detail Indoor 10 m Air Pistol Range
// ============================================================================
const concreteTex = makeConcreteTexture();
const oakTex = makeWoodTexture('#7c5534', '#4e331c');
const walnutTex = makeWoodTexture('#5a341c', '#361d0e');
const acousticTex = makeAcousticPanelTexture();

const floorMat = new THREE.MeshStandardMaterial({ map: concreteTex, roughness: 0.88, metalness: 0.05 });
const wallMat = new THREE.MeshStandardMaterial({ map: acousticTex, roughness: 0.82, metalness: 0.05 });
const ceilingMat = new THREE.MeshLambertMaterial({ color: 0x1c2429 });
const baffleMat = new THREE.MeshLambertMaterial({ color: 0x2b363d });
const dividerMat = new THREE.MeshStandardMaterial({ map: oakTex, roughness: 0.72, metalness: 0.06 });
const steelMat = new THREE.MeshStandardMaterial({ color: 0x3b454c, roughness: 0.42, metalness: 0.65 });
const darkSteelMat = new THREE.MeshStandardMaterial({ color: 0x1e2428, roughness: 0.45, metalness: 0.6 });
const rubberMat = new THREE.MeshLambertMaterial({ color: 0x1a1f22 });
const ledMat = new THREE.MeshBasicMaterial({ color: 0xfff8eb });
const accentMat = new THREE.MeshBasicMaterial({ color: 0xff682e });

// 1. Hall Shell (Floor, Ceiling, Side Walls, Back Wall, Bullet Trap Backstop)
{
  // Floor (10 m wide x 15 m deep)
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(10.5, 15.5), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, -4.6);
  rangeRoot.add(floor);

  // Firing line orange stripe at z = -0.55
  const fireLine = new THREE.Mesh(new THREE.PlaneGeometry(9.2, 0.06), accentMat);
  fireLine.rotation.x = -Math.PI / 2;
  fireLine.position.set(0, 0.003, -0.55);
  rangeRoot.add(fireLine);

  // Ceiling
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(10.5, 15.5), ceilingMat);
  ceil.rotation.x = Math.PI / 2;
  ceil.position.set(0, 3.25, -4.6);
  rangeRoot.add(ceil);

  // Acoustic side walls
  const leftWall = new THREE.Mesh(new THREE.PlaneGeometry(15.5, 3.25), wallMat);
  leftWall.rotation.y = Math.PI / 2;
  leftWall.position.set(-5.2, 1.625, -4.6);
  rangeRoot.add(leftWall);

  const rightWall = new THREE.Mesh(new THREE.PlaneGeometry(15.5, 3.25), wallMat);
  rightWall.rotation.y = -Math.PI / 2;
  rightWall.position.set(5.2, 1.625, -4.6);
  rangeRoot.add(rightWall);

  // Rear wall behind shooter
  const rearWall = new THREE.Mesh(new THREE.PlaneGeometry(10.5, 3.25), wallMat);
  rearWall.rotation.y = Math.PI;
  rearWall.position.set(0, 1.625, 3.1);
  rangeRoot.add(rearWall);

  // Downrange concrete backstop wall behind targets
  const backWall = new THREE.Mesh(new THREE.PlaneGeometry(10.5, 3.25), new THREE.MeshLambertMaterial({ color: 0x2a3338 }));
  backWall.position.set(0, 1.625, -10.85);
  rangeRoot.add(backWall);

  // Continuous angled steel pellet backstop trough at z = -10.45
  const backstop = new THREE.Mesh(new THREE.BoxGeometry(9.6, 1.15, 0.35), darkSteelMat);
  backstop.position.set(0, 1.40, -10.52);
  backstop.rotation.x = 0.22;
  rangeRoot.add(backstop);

  // Bright LED light valance running across the 10 m target line
  const targetValance = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.14, 0.28), darkSteelMat);
  targetValance.position.set(0, 2.38, -9.75);
  rangeRoot.add(targetValance);
  const targetStrip = new THREE.Mesh(new THREE.BoxGeometry(9.4, 0.03, 0.12), ledMat);
  targetStrip.position.set(0, 2.30, -9.75);
  rangeRoot.add(targetStrip);
}

// 2. Instanced Ceiling Ballistic Baffles & LED Light Strips (2 draw calls!)
{
  const baffleCount = 6;
  const baffleGeo = new THREE.BoxGeometry(10.2, 0.42, 0.10);
  const baffles = new THREE.InstancedMesh(baffleGeo, baffleMat, baffleCount);
  const ledGeo = new THREE.BoxGeometry(8.8, 0.035, 0.08);
  const leds = new THREE.InstancedMesh(ledGeo, ledMat, baffleCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < baffleCount; i++) {
    const z = -1.2 - i * 1.55;
    dummy.position.set(0, 2.98, z);
    dummy.rotation.set(0.24, 0, 0);
    dummy.updateMatrix();
    baffles.setMatrixAt(i, dummy.matrix);
    dummy.position.set(0, 2.79, z + 0.12);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    leds.setMatrixAt(i, dummy.matrix);
  }
  rangeRoot.add(baffles, leds);
}

// 3. Shooting Booths (Lanes 05, 06, 07, 08, 09) — Instanced Dividers, Rails & Neighboring Targets
const LANE_WIDTH = 1.60;
const LANE_X = [-3.2, -1.6, 0, 1.6, 3.2];
const LANE_NUMS = ['05', '06', '07', '08', '09'];

{
  // Booth dividers between lanes (6 dividers)
  const divGeo = new THREE.BoxGeometry(0.055, 2.15, 1.45);
  const dividers = new THREE.InstancedMesh(divGeo, dividerMat, 6);
  const frameGeo = new THREE.BoxGeometry(0.07, 2.18, 0.06);
  const posts = new THREE.InstancedMesh(frameGeo, steelMat, 6);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < 6; i++) {
    const x = -4.0 + i * LANE_WIDTH;
    dummy.position.set(x, 1.075, -0.15);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    dividers.setMatrixAt(i, dummy.matrix);
    dummy.position.set(x, 1.09, -0.88);
    dummy.updateMatrix();
    posts.setMatrixAt(i, dummy.matrix);
  }
  rangeRoot.add(dividers, posts);

  // Overhead steel carrier rails for all 5 lanes
  const railGeo = new THREE.BoxGeometry(0.035, 0.045, 9.8);
  const rails = new THREE.InstancedMesh(railGeo, steelMat, 5);
  for (let i = 0; i < 5; i++) {
    dummy.position.set(LANE_X[i], 2.16, -5.35);
    dummy.updateMatrix();
    rails.setMatrixAt(i, dummy.matrix);
  }
  rangeRoot.add(rails);

  // Lane number signs overhead at firing line
  const signGeo = new THREE.PlaneGeometry(0.46, 0.23);
  LANE_X.forEach((x, idx) => {
    const sign = new THREE.Mesh(signGeo, new THREE.MeshBasicMaterial({ map: makeLaneSignTexture(LANE_NUMS[idx], idx === 2) }));
    sign.position.set(x, 2.26, -2.55);
    rangeRoot.add(sign);
  });

  // Neighboring lanes' benches & static ISSF targets for depth & realism
  const nBenchGeo = new THREE.BoxGeometry(1.36, 0.06, 0.54);
  const nBenches = new THREE.InstancedMesh(nBenchGeo, dividerMat, 4);
  const nTargetCanvas = document.createElement('canvas');
  nTargetCanvas.width = 256; nTargetCanvas.height = 256;
  drawISSFTarget(nTargetCanvas.getContext('2d'), 256, []);
  const nTargetTex = new THREE.CanvasTexture(nTargetCanvas);
  nTargetTex.colorSpace = THREE.SRGBColorSpace;
  const nTargetMat = new THREE.MeshBasicMaterial({ map: nTargetTex });
  const nTargetGeo = new THREE.PlaneGeometry(TARGET_CARD_SIZE, TARGET_CARD_SIZE);
  const nTargets = new THREE.InstancedMesh(nTargetGeo, nTargetMat, 4);
  let k = 0;
  LANE_X.forEach((x, idx) => {
    if (idx === 2) return;
    dummy.position.set(x, 0.96, -0.56);
    dummy.updateMatrix();
    nBenches.setMatrixAt(k, dummy.matrix);
    dummy.position.set(x, TARGET_HEIGHT, -TARGET_DISTANCE);
    dummy.updateMatrix();
    nTargets.setMatrixAt(k, dummy.matrix);
    k++;
  });
  rangeRoot.add(nBenches, nTargets);
}

// 4. Lane 07 Booth Bench, Rubber Mat, Pellet Tin, Pistol Rest & Electronic Scoring Monitor
const boothGroup = new THREE.Group();
rangeRoot.add(boothGroup);

const benchGroup = new THREE.Group();
benchGroup.position.set(0, 0.96, -0.52);
boothGroup.add(benchGroup);

{
  // Oak bench top + steel support legs
  const top = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.055, 0.56), dividerMat);
  benchGroup.add(top);
  const legGeo = new THREE.BoxGeometry(0.05, 0.95, 0.05);
  [-0.66, 0.66].forEach((lx) => {
    const leg = new THREE.Mesh(legGeo, darkSteelMat);
    leg.position.set(lx, -0.49, 0.12);
    benchGroup.add(leg);
  });

  // Dark textured shooting mat
  const mat = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.012, 0.42), rubberMat);
  mat.position.set(0.02, 0.033, 0.02);
  benchGroup.add(mat);

  // Open .177 pellet tin (brushed aluminum + orange band)
  const tin = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.018, 20), steelMat);
  tin.position.set(0.36, 0.048, 0.06);
  benchGroup.add(tin);
  const tinLid = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.008, 20), accentMat);
  tinLid.position.set(0.43, 0.042, 0.09);
  benchGroup.add(tinLid);

  // Wooden pistol rest cradle
  const rest = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.045, 0.14), new THREE.MeshLambertMaterial({ color: 0x3b2616 }));
  rest.position.set(0.11, 0.052, 0.02);
  benchGroup.add(rest);
}

// Electronic SIUS-style Booth Monitor (512 x 512 live canvas)
const monCanvas = document.createElement('canvas');
monCanvas.width = 512; monCanvas.height = 512;
const monCtx = monCanvas.getContext('2d');
const monTex = new THREE.CanvasTexture(monCanvas);
monTex.colorSpace = THREE.SRGBColorSpace;

const monitorGroup = new THREE.Group();
monitorGroup.position.set(-0.56, 0.34, -0.14);
monitorGroup.rotation.y = 0.42;
monitorGroup.rotation.x = -0.12;
benchGroup.add(monitorGroup);

{
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.018, 0.34, 10), darkSteelMat);
  arm.position.set(0, -0.18, -0.02);
  monitorGroup.add(arm);
  const bezel = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.36, 0.028), darkSteelMat);
  monitorGroup.add(bezel);
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.325, 0.325), new THREE.MeshBasicMaterial({ map: monTex }));
  screen.position.z = 0.016;
  monitorGroup.add(screen);
}

// ============================================================================
// Lane 07 Motorized Target Carrier & Live ISSF Target Card
// ============================================================================
const targetCanvas = document.createElement('canvas');
targetCanvas.width = 1024; targetCanvas.height = 1024;
const targetCtx = targetCanvas.getContext('2d');
const targetTex = new THREE.CanvasTexture(targetCanvas);
targetTex.colorSpace = THREE.SRGBColorSpace;
targetTex.anisotropy = renderer.capabilities.getMaxAnisotropy();

const carrierGroup = new THREE.Group();
carrierGroup.position.set(0, 0, -TARGET_DISTANCE);
rangeRoot.add(carrierGroup);

const targetCardMesh = new THREE.Mesh(
  new THREE.PlaneGeometry(TARGET_CARD_SIZE, TARGET_CARD_SIZE),
  new THREE.MeshBasicMaterial({ map: targetTex })
);
targetCardMesh.position.set(0, TARGET_HEIGHT, 0);
carrierGroup.add(targetCardMesh);

const targetBacking = new THREE.Mesh(
  new THREE.BoxGeometry(TARGET_CARD_SIZE + 0.02, TARGET_CARD_SIZE + 0.02, 0.018),
  darkSteelMat
);
targetBacking.position.set(0, TARGET_HEIGHT, -0.012);
carrierGroup.add(targetBacking);

{
  // Overhead wheeled trolley & vertical hanger rod
  const trolley = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.22), steelMat);
  trolley.position.set(0, 2.13, 0);
  carrierGroup.add(trolley);
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.65, 8), steelMat);
  rod.position.set(0, 1.80, -0.012);
  carrierGroup.add(rod);
  const clip = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.025, 0.03), accentMat);
  clip.position.set(0, 1.50, -0.005);
  carrierGroup.add(clip);
}

// ============================================================================
// Detailed Match Air Pistol (Steyr LP10 / Walther LP500 style)
// ============================================================================
function buildMatchPistol() {
  const root = new THREE.Group();

  const gripMat = new THREE.MeshStandardMaterial({ map: walnutTex, roughness: 0.78, metalness: 0.05 });
  const alloyMat = new THREE.MeshStandardMaterial({ color: 0xb9c4ca, roughness: 0.30, metalness: 0.78 });
  const shroudMat = new THREE.MeshStandardMaterial({ color: 0x1e2428, roughness: 0.38, metalness: 0.65 });
  const cylMat = new THREE.MeshStandardMaterial({ color: 0x205270, roughness: 0.28, metalness: 0.72 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xd9b355, roughness: 0.35, metalness: 0.8 });
  const sightMat = new THREE.MeshBasicMaterial({ color: 0x111518 });
  const orangeBeadMat = new THREE.MeshBasicMaterial({ color: 0xff682e });
  const whiteDotMat = new THREE.MeshBasicMaterial({ color: 0xf4f7f9 });

  // Ergonomic match walnut grip with flared palm shelf
  const gripMain = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.118, 0.054), gripMat);
  gripMain.position.set(0, -0.044, 0.014);
  gripMain.rotation.x = 0.22;
  root.add(gripMain);

  const palmShelf = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.016, 0.064), gripMat);
  palmShelf.position.set(0, -0.098, 0.025);
  palmShelf.rotation.x = 0.14;
  root.add(palmShelf);

  // Brushed aluminum receiver & breech
  const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.042, 0.145), alloyMat);
  receiver.position.set(0, 0.024, -0.038);
  root.add(receiver);

  // Trigger guard & match trigger blade
  const guard = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.006, 0.058), shroudMat);
  guard.position.set(0, -0.022, -0.044);
  root.add(guard);
  const trigger = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.024, 0.008), brassMat);
  trigger.position.set(0, -0.007, -0.038);
  trigger.rotation.x = -0.18;
  root.add(trigger);

  // Precision matte-black barrel shroud (-Z is forward)
  const barrel = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.024, 0.235), shroudMat);
  barrel.position.set(0, 0.033, -0.215);
  root.add(barrel);

  // Compensator muzzle brake with twin vertical vents
  const comp = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.028, 0.048), alloyMat);
  comp.position.set(0, 0.033, -0.348);
  root.add(comp);

  // Anodized blue compressed-air PCP cylinder under barrel + brass manometer gauge
  const cylGeo = new THREE.CylinderGeometry(0.0155, 0.0155, 0.215, 16);
  cylGeo.rotateX(Math.PI / 2);
  const cyl = new THREE.Mesh(cylGeo, cylMat);
  cyl.position.set(0, 0.004, -0.195);
  root.add(cyl);
  const gauge = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.01, 14).rotateX(Math.PI / 2), brassMat);
  gauge.position.set(0, 0.004, -0.305);
  root.add(gauge);

  // True Match Open Iron Sights (sight line at y = 0.056)
  // Rear sight housing with crisp central notch (2.8 mm gap between blades)
  const rearBase = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.010, 0.018), sightMat);
  rearBase.position.set(0, 0.046, 0.022);
  root.add(rearBase);
  const rearL = new THREE.Mesh(new THREE.BoxGeometry(0.010, 0.012, 0.006), sightMat);
  rearL.position.set(-0.0085, 0.054, 0.028);
  const rearR = new THREE.Mesh(new THREE.BoxGeometry(0.010, 0.012, 0.006), sightMat);
  rearR.position.set(0.0085, 0.054, 0.028);
  root.add(rearL, rearR);
  // Subtle white reference dots on rear sight ears
  const dotGeo = new THREE.BoxGeometry(0.0022, 0.0022, 0.001);
  const dotL = new THREE.Mesh(dotGeo, whiteDotMat); dotL.position.set(-0.0085, 0.054, 0.0315);
  const dotR = new THREE.Mesh(dotGeo, whiteDotMat); dotR.position.set(0.0085, 0.054, 0.0315);
  root.add(dotL, dotR);

  // Tall front sight blade with bright orange top tip (aligned level with rear notch at y = 0.056)
  const frontBlade = new THREE.Mesh(new THREE.BoxGeometry(0.0038, 0.014, 0.012), sightMat);
  frontBlade.position.set(0, 0.052, -0.352);
  root.add(frontBlade);
  const frontTip = new THREE.Mesh(new THREE.BoxGeometry(0.0040, 0.0034, 0.0125), orangeBeadMat);
  frontTip.position.set(0, 0.0585, -0.352);
  root.add(frontTip);

  // Exact sight-line muzzle reference (straight line through sights -> target)
  const muzzle = new THREE.Object3D();
  muzzle.position.set(0, 0.058, -0.365);
  root.add(muzzle);

  // Compressed-air vapor puff mesh
  const puffMat = new THREE.MeshBasicMaterial({ color: 0xe6f2f8, transparent: true, opacity: 0, depthWrite: false });
  const puff = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 6), puffMat);
  puff.position.set(0, 0.036, -0.385);
  root.add(puff);

  return { root, muzzle, puff, puffMat };
}

const pistolMount = new THREE.Group();
const pistol = buildMatchPistol();
pistolMount.add(pistol.root);
rangeRoot.add(pistolMount);

// Procedural gloved hands for VR (matching CLIFFTOP's clear visual feedback)
function buildVRHand(hand) {
  const g = new THREE.Group();
  const side = hand === 'left' ? -1 : 1;
  const col = hand === 'left' ? 0x48c6d9 : 0xff8a4c;
  const mat = new THREE.MeshLambertMaterial({ color: col, emissive: col, emissiveIntensity: 0.16 });
  const cuff = new THREE.MeshLambertMaterial({ color: 0x22323c });
  const palm = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 8), mat);
  palm.scale.set(0.95, 0.65, 1.25);
  palm.position.set(0.005 * side, -0.025, 0.02);
  g.add(palm);
  const wrist = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.030, 0.07, 10).rotateX(Math.PI / 2), cuff);
  wrist.position.set(0.006 * side, -0.035, 0.08);
  g.add(wrist);
  g.visible = false;
  return g;
}
const vrHands = { left: buildVRHand('left'), right: buildVRHand('right') };
rangeRoot.add(vrHands.left, vrHands.right);

// ============================================================================
// Game State
// ============================================================================
const state = {
  mode: 'match', // 'match' (10 shots) | 'sighters' (unlimited)
  targetScale: prefs.scale, // 1 or 3
  dominantHand: prefs.hand, // 'right' | 'left'
  gripPitchDeg: prefs.gripPitchDeg,
  shots: [],
  aiming: false,
  isVR: false,
  recoil: 0,
  puffTimer: 0,
  carrierZ: -TARGET_DISTANCE,
  carrierTargetZ: -TARGET_DISTANCE,
  carrierInspect: false,
  twoHandBlend: 0,
  // Desktop aiming
  aimYaw: 0,
  aimPitch: 0,
  zoomSight: false,
  touchDragging: false,
  touchMoved: false,
  lastTouchX: 0,
  lastTouchY: 0
};

// ============================================================================
// ISSF Scoring Math (Inward Gauging + Decimal 0.0 to 10.9)
// ============================================================================
function evaluateShot(localX, localY) {
  // Divide by targetScale so 3x practice scales all ring radii identically
  const x = localX / state.targetScale;
  const y = localY / state.targetScale;
  const dist = Math.hypot(x, y);
  // Inward gauging: subtract pellet radius (2.25 mm) to find innermost touched ring
  const edgeDist = Math.max(0, dist - PELLET_RADIUS);

  let whole = 0;
  let decimal = 0.0;
  let innerTen = false;

  if (edgeDist <= RING_RADII[9]) {
    for (let i = 0; i < RING_RADII.length; i++) {
      if (edgeDist <= RING_RADII[i]) {
        whole = 10 - i;
        const outer = RING_RADII[i];
        const inner = i === 0 ? 0 : RING_RADII[i - 1];
        const frac = THREE.MathUtils.clamp((outer - edgeDist) / Math.max(1e-6, outer - inner), 0, 0.999);
        const tenth = Math.min(9, Math.floor(frac * 10));
        decimal = Number((whole + tenth * 0.1).toFixed(1));
        if (i === 0 && edgeDist <= INNER_TEN_RADIUS) innerTen = true;
        break;
      }
    }
  }
  return { x, y, whole, decimal, innerTen };
}

// ============================================================================
// Target, Monitor & HUD Redraw
// ============================================================================
function applyTargetScale() {
  targetCardMesh.scale.setScalar(state.targetScale);
  targetBacking.scale.set(state.targetScale, state.targetScale, 1);
  scaleBtn.textContent = state.targetScale === 1 ? '1× ISSF' : '3× Practice';
}

function redrawTargetCard() {
  drawISSFTarget(targetCtx, targetCanvas.width, state.shots, false);
  targetTex.needsUpdate = true;
}

function redrawMonitorAndPlot() {
  // 1. Desktop HUD mini plot
  drawISSFTarget(plotCtx, plotCanvas.width, state.shots, true);

  // 2. Booth Electronic SIUS-style Monitor (512 x 512)
  const c = monCtx;
  c.fillStyle = '#0b161d';
  c.fillRect(0, 0, 512, 512);
  c.fillStyle = '#ff682e';
  c.fillRect(0, 0, 512, 10);

  // Header
  c.fillStyle = '#ffffff';
  c.font = 'italic 900 30px Arial, sans-serif';
  c.textAlign = 'left';
  c.fillText('LANE 07', 20, 48);
  c.fillStyle = '#8faab5';
  c.font = '700 18px Arial, sans-serif';
  c.textAlign = 'right';
  c.fillText((state.mode === 'match' ? 'MATCH' : 'SIGHTERS') + ' · ' + state.targetScale + '×', 492, 46);
  c.textAlign = 'left';

  // Zoomed electronic target plot on left half
  c.save();
  c.translate(20, 68);
  drawISSFTarget(c, 286, state.shots, true);
  c.restore();

  // Right-column telemetry
  const totalDec = state.shots.reduce((a, b) => a + b.decimal, 0);
  const totalWhole = state.shots.reduce((a, b) => a + b.whole, 0);
  const last = state.shots[state.shots.length - 1];

  c.fillStyle = '#8faab5';
  c.font = '700 16px Arial, sans-serif';
  c.fillText('LAST SHOT', 324, 92);
  c.fillStyle = last && last.whole >= 10 ? '#ffd166' : '#ffffff';
  c.font = '900 54px Arial, sans-serif';
  c.fillText(last ? last.decimal.toFixed(1) : '—', 324, 148);
  if (last && last.innerTen) {
    c.fillStyle = '#ff682e';
    c.font = '800 20px Arial, sans-serif';
    c.fillText('INNER 10 ★', 324, 178);
  }

  c.fillStyle = '#8faab5';
  c.font = '700 16px Arial, sans-serif';
  c.fillText('TOTAL', 324, 224);
  c.fillStyle = '#ffffff';
  c.font = '900 44px Arial, sans-serif';
  c.fillText(totalDec.toFixed(1), 324, 272);
  c.fillStyle = '#93acb6';
  c.font = '700 18px Arial, sans-serif';
  c.fillText('INT: ' + totalWhole + (state.mode === 'match' ? ' / 100' : ''), 324, 302);

  // Shot count & footer bar
  c.fillStyle = '#132630';
  c.fillRect(20, 376, 472, 114);
  c.fillStyle = '#ff682e';
  c.font = '800 20px Arial, sans-serif';
  const shotText = state.mode === 'match'
    ? ('SERIES: ' + state.shots.length + ' / 10 SHOTS')
    : ('SIGHTERS: ' + state.shots.length + ' SHOTS');
  c.fillText(shotText, 36, 412);
  c.fillStyle = '#cfe0e7';
  c.font = '600 17px Arial, sans-serif';
  c.fillText('A/X: Scale or New Series  ·  B/Y: Re-centre', 36, 448);
  c.fillText('Stick Up/Down: Grip angle (' + state.gripPitchDeg + '°)', 36, 476);
  monTex.needsUpdate = true;
}

function updateHUD() {
  const totalDec = state.shots.reduce((a, b) => a + b.decimal, 0);
  const totalWhole = state.shots.reduce((a, b) => a + b.whole, 0);
  const n = state.shots.length;

  if (state.mode === 'match') {
    countEl.textContent = 'MATCH · SHOT ' + String(Math.min(n + 1, 10)).padStart(2, '0') + ' / 10';
    outEl.textContent = '/ 109.0 (' + totalWhole + '/100)';
  } else {
    countEl.textContent = 'SIGHTERS · ' + n + ' SHOTS';
    outEl.textContent = 'warm-up';
  }
  scoreEl.textContent = totalDec.toFixed(1);
  modeBtn.textContent = state.mode === 'match' ? 'Match · 10' : 'Sighters';
  handBtn.textContent = state.dominantHand === 'left' ? 'VR: Left' : 'VR: Right';
  carrierBtn.classList.toggle('active', state.carrierInspect);

  const best = state.targetScale === 1 ? scoreStore.best1x : scoreStore.best3x;
  bestHudEl.textContent = 'Best (' + state.targetScale + '×): ' + (best > 0 ? best.toFixed(1) : '—');

  // 10-shot progress marks
  marksEl.innerHTML = '';
  const slots = state.mode === 'match' ? 10 : Math.max(10, n);
  for (let i = 0; i < Math.min(slots, 10); i++) {
    const b = document.createElement('b');
    if (i < n) {
      b.className = state.shots[i].whole >= 10 ? 'done ten' : 'done';
    }
    marksEl.appendChild(b);
  }

  const last = state.shots[n - 1];
  if (last) {
    lastEl.textContent = 'Last: ' + last.decimal.toFixed(1) + (last.innerTen ? ' ★ (Inner 10)' : (' (' + last.whole + ')'));
  } else {
    lastEl.textContent = state.mode === 'sighters' ? 'Sighters — unlimited warm-up' : 'Ready on Lane 07';
  }

  redrawTargetCard();
  redrawMonitorAndPlot();
}

let flashTimerId = null;
function showFlash(text, isTen = false) {
  flashEl.textContent = text;
  flashEl.className = 'show' + (isTen ? ' ten' : '');
  clearTimeout(flashTimerId);
  flashTimerId = setTimeout(() => { flashEl.className = ''; }, 950);
}

// ============================================================================
// Series Control & Firing
// ============================================================================
function newSeries(silent = false) {
  if (modal.open) modal.close();
  state.shots = [];
  state.carrierInspect = false;
  state.carrierTargetZ = -TARGET_DISTANCE;
  updateHUD();
  if (assistant.enabled) assistantReset();
  if (!silent) showFlash(state.mode === 'match' ? 'New 10-shot series' : 'Fresh sighter card');
}

function toggleTargetScale() {
  if (state.mode === 'match' && state.shots.length > 0 && state.shots.length < 10) {
    showFlash('Finish or restart series to change target size');
    return;
  }
  state.targetScale = state.targetScale === 1 ? 3 : 1;
  prefs.scale = state.targetScale;
  savePrefs(prefs);
  applyTargetScale();
  newSeries(true);
  showFlash(state.targetScale === 1 ? '1× Standard ISSF target' : '3× Practice target');
}

function toggleMode() {
  state.mode = state.mode === 'match' ? 'sighters' : 'match';
  newSeries(true);
  showFlash(state.mode === 'match' ? 'Match mode (10 shots)' : 'Sighters mode (unlimited)');
}

function toggleCarrierInspect() {
  audio.unlock();
  state.carrierInspect = !state.carrierInspect;
  state.carrierTargetZ = state.carrierInspect ? -1.45 : -TARGET_DISTANCE;
  updateHUD();
}

const _rayOrigin = new THREE.Vector3();
const _rayQuat = new THREE.Quaternion();
const _rayDir = new THREE.Vector3();
const _hitWorld = new THREE.Vector3();
const _hitLocal = new THREE.Vector3();
const _planeNormal = new THREE.Vector3(0, 0, 1);
const _targetWorldPos = new THREE.Vector3();

function firePistol() {
  if (assistantOffering()) return;
  if (state.carrierInspect) {
    showFlash('Send target back to 10 m before firing');
    return;
  }
  if (state.mode === 'match' && state.shots.length >= 10) {
    showSeriesResults();
    return;
  }

  pistolMount.updateMatrixWorld(true);
  pistol.muzzle.getWorldPosition(_rayOrigin);
  pistol.muzzle.getWorldQuaternion(_rayQuat);
  _rayDir.set(0, 0, -1).applyQuaternion(_rayQuat).normalize();

  state.recoil = 1.0;
  state.puffTimer = 0.14;
  audio.playAirPistolPop();
  pulseVRFire();

  // Intersect straight sight-line with the target card plane in rangeRoot space
  targetCardMesh.getWorldPosition(_targetWorldPos);
  _planeNormal.set(0, 0, 1).applyQuaternion(rangeRoot.quaternion).normalize();
  const denom = _rayDir.dot(_planeNormal);
  let shot = { x: 0.9, y: 0.9, whole: 0, decimal: 0.0, innerTen: false };
  let onCard = false;

  if (Math.abs(denom) > 1e-5) {
    const t = _targetWorldPos.clone().sub(_rayOrigin).dot(_planeNormal) / denom;
    if (t > 0.2 && t < 25) {
      _hitWorld.copy(_rayOrigin).addScaledVector(_rayDir, t);
      _hitLocal.copy(_hitWorld);
      targetCardMesh.worldToLocal(_hitLocal);
      // targetCardMesh is already scaled by targetScale, so unscale back to metres on card
      const cardX = _hitLocal.x * state.targetScale;
      const cardY = _hitLocal.y * state.targetScale;
      const half = (TARGET_CARD_SIZE * state.targetScale) * 0.5;
      if (Math.abs(cardX) <= half && Math.abs(cardY) <= half) {
        onCard = true;
        shot = evaluateShot(cardX, cardY);
      }
    }
  }

  audio.playPelletImpact(onCard, shot.whole >= 10);
  state.shots.push(shot);
  updateHUD();

  if (shot.decimal >= 10.0) assistantSay(shot.innerTen ? 'Inner ten! Wow!' : 'Nice ten!');

  if (shot.whole >= 10) {
    showFlash(shot.decimal.toFixed(1) + (shot.innerTen ? ' ★ INNER 10!' : ' — TEN!'), true);
  } else if (shot.whole > 0) {
    showFlash(shot.decimal.toFixed(1));
  } else {
    showFlash('Miss (0.0)');
  }

  if (state.mode === 'match' && state.shots.length === 10) {
    recordSeriesScore();
    const seriesTotal = state.shots.reduce((a, b) => a + b.decimal, 0);
    if (seriesTotal >= 90) setTimeout(() => assistantSay('Great series!', 3.2), 900);
    if (!state.isVR) setTimeout(showSeriesResults, 520);
  }
}

function recordSeriesScore() {
  const totalDec = Number(state.shots.reduce((a, b) => a + b.decimal, 0).toFixed(1));
  const totalWhole = state.shots.reduce((a, b) => a + b.whole, 0);
  if (state.targetScale === 1 && totalDec > scoreStore.best1x) scoreStore.best1x = totalDec;
  if (state.targetScale === 3 && totalDec > scoreStore.best3x) scoreStore.best3x = totalDec;
  scoreStore.history.unshift({
    dec: totalDec,
    whole: totalWhole,
    scale: state.targetScale,
    at: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  });
  scoreStore.history = scoreStore.history.slice(0, 8);
  saveScores(scoreStore);
  updateHUD();
}

function showSeriesResults() {
  if (state.aiming) setDesktopAiming(false);
  const totalDec = state.shots.reduce((a, b) => a + b.decimal, 0);
  const totalWhole = state.shots.reduce((a, b) => a + b.whole, 0);
  const innerTens = state.shots.filter((s) => s.innerTen).length;
  const best = state.targetScale === 1 ? scoreStore.best1x : scoreStore.best3x;

  modalTitle.textContent = 'Series Complete — ' + totalDec.toFixed(1);
  const grid = state.shots.map((s, i) =>
    '<span class="' + (s.whole >= 10 ? 'ten' : '') + '"><small>#' + (i + 1) + '</small>' + s.decimal.toFixed(1) + '</span>'
  ).join('');
  const histHtml = scoreStore.history.length ? (
    '<div class="hist-list"><strong>Recent series</strong>' +
    scoreStore.history.slice(0, 5).map((h) =>
      '<div class="hist-row"><span>' + h.scale + '× · ' + h.at + '</span><strong>' + h.dec.toFixed(1) + ' (' + h.whole + '/100)</strong></div>'
    ).join('') + '</div>'
  ) : '';

  modalCopy.innerHTML =
    '<p>Whole-ring score: <strong>' + totalWhole + ' / 100</strong> · Inner 10s: <strong>' + innerTens + '</strong> · Best (' + state.targetScale + '×): <strong>' + best.toFixed(1) + '</strong></p>' +
    '<div id="results">' + grid + '</div>' + histHtml;
  resumeBtn.textContent = 'Inspect card';
  restartBtn.textContent = 'New series';
  resumeBtn.onclick = () => { modal.close(); if (!state.carrierInspect) toggleCarrierInspect(); };
  restartBtn.onclick = () => newSeries();
  if (!modal.open) modal.showModal();
}

// ============================================================================
// WebXR Controllers (One-Handed + Optional Two-Handed Support + Grip Angle)
// ============================================================================
const controllers = [renderer.xr.getController(0), renderer.xr.getController(1)];
const controllerMeta = [
  { handedness: null, inputSource: null, prevButtons: [], prevStickY: 0 },
  { handedness: null, inputSource: null, prevButtons: [], prevStickY: 0 }
];

function ctrlReady(idx) {
  return idx !== null && idx !== undefined && Boolean(controllerMeta[idx].inputSource) && controllers[idx].visible;
}
function getMainCtrlIdx() {
  for (let i = 0; i < 2; i++) if (controllerMeta[i].handedness === state.dominantHand && ctrlReady(i)) return i;
  for (let i = 0; i < 2; i++) if (ctrlReady(i)) return i;
  return null;
}
function getSupportCtrlIdx(mainIdx) {
  if (mainIdx === null) return null;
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
  const mainIdx = getMainCtrlIdx();
  pulseCtrl(mainIdx, 0.55, 45);
  if (state.twoHandBlend > 0.1) pulseCtrl(getSupportCtrlIdx(mainIdx), 0.30, 35);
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
    if (assistantHandleVRTrigger(idx)) return;
    if (state.mode === 'match' && state.shots.length >= 10) {
      newSeries();
      return;
    }
    firePistol();
  });
  ctrl.addEventListener('squeezestart', () => {
    // Squeezing side grip on the other controller swaps dominant hand smoothly
    const h = controllerMeta[idx].handedness;
    if (h && h !== state.dominantHand) {
      state.dominantHand = h;
      prefs.hand = h;
      savePrefs(prefs);
      monitorGroup.position.x = h === 'left' ? 0.56 : -0.56;
      monitorGroup.rotation.y = h === 'left' ? -0.42 : 0.42;
      pulseCtrl(idx, 0.25, 30);
      updateHUD();
    }
  });
});

function recenterBoothToHeadset() {
  const camPos = new THREE.Vector3();
  const camDir = new THREE.Vector3();
  camera.getWorldPosition(camPos);
  camera.getWorldDirection(camDir);
  rangeRoot.position.set(camPos.x, 0, camPos.z);
  rangeRoot.rotation.y = Math.atan2(-camDir.x, -camDir.z);
  benchGroup.position.y = THREE.MathUtils.clamp(camPos.y - 0.60, 0.65, 1.18);
  showFlash('Booth re-centred');
}

function pollVRButtons() {
  for (let i = 0; i < 2; i++) {
    const gp = controllerMeta[i].inputSource && controllerMeta[i].inputSource.gamepad;
    if (!gp || !gp.buttons) continue;
    const prev = controllerMeta[i].prevButtons;
    const a = Boolean(gp.buttons[4] && gp.buttons[4].pressed);
    const b = Boolean(gp.buttons[5] && gp.buttons[5].pressed);
    const stickPress = Boolean(gp.buttons[3] && gp.buttons[3].pressed);
    const stickY = (gp.axes && gp.axes[3]) || 0;

    if (a && !prev[4]) {
      if (state.mode === 'match' && state.shots.length >= 10) newSeries();
      else if (state.shots.length === 0) toggleTargetScale();
      else toggleCarrierInspect();
    }
    if (b && !prev[5]) {
      recenterBoothToHeadset();
    }
    if (stickPress && !prev[3]) {
      toggleMode();
    }
    if (Math.abs(stickY) > 0.7 && Math.abs(controllerMeta[i].prevStickY) <= 0.7) {
      state.gripPitchDeg = THREE.MathUtils.clamp(state.gripPitchDeg - 2 * Math.sign(stickY), -45, 45);
      prefs.gripPitchDeg = state.gripPitchDeg;
      savePrefs(prefs);
      redrawMonitorAndPlot();
    }
    prev[3] = stickPress; prev[4] = a; prev[5] = b;
    controllerMeta[i].prevStickY = stickY;
  }
}

// ============================================================================
// Desktop & Touch Controls
// ============================================================================
function setDesktopAiming(on) {
  state.aiming = on;
  document.body.classList.toggle('aim', on);
  pickText.textContent = on ? 'Lower pistol' : 'Pick up pistol';
  tipsEl.innerHTML = on
    ? 'Align the <strong>orange front sight</strong> in the rear notch · <strong>Click/Tap</strong> to shoot · <strong>Z</strong> zoom · <strong>R</strong> inspect card · <strong>Space</strong> lower'
    : 'ISSF 10 m indoor range · Decimal scoring (0.0–10.9) · Press <strong>Pick up pistol</strong> or <strong>Enter VR</strong>';
}

function updateDesktopAim(clientX, clientY) {
  const nx = (clientX / window.innerWidth) * 2 - 1;
  const ny = (clientY / window.innerHeight) * 2 - 1;
  const sens = state.zoomSight ? 0.085 : 0.16;
  state.aimYaw = THREE.MathUtils.clamp(-nx * sens, -0.32, 0.32);
  state.aimPitch = THREE.MathUtils.clamp(-ny * sens * 0.78, -0.22, 0.24);
}

canvas.addEventListener('pointermove', (e) => {
  if (state.isVR || !state.aiming) return;
  if (e.pointerType === 'touch') {
    if (!state.touchDragging) return;
    const dx = e.clientX - state.lastTouchX;
    const dy = e.clientY - state.lastTouchY;
    if (Math.hypot(dx, dy) > 3) state.touchMoved = true;
    state.lastTouchX = e.clientX; state.lastTouchY = e.clientY;
    const sens = state.zoomSight ? 0.0005 : 0.001;
    state.aimYaw = THREE.MathUtils.clamp(state.aimYaw - dx * sens, -0.32, 0.32);
    state.aimPitch = THREE.MathUtils.clamp(state.aimPitch - dy * sens, -0.22, 0.24);
  } else {
    updateDesktopAim(e.clientX, e.clientY);
  }
});

canvas.addEventListener('pointerdown', (e) => {
  if (state.isVR) return;
  audio.unlock();
  if (assistantOffering()) { assistantHandover(null); return; }
  if (!state.aiming) return;
  if (e.pointerType === 'touch') {
    state.touchDragging = true; state.touchMoved = false;
    state.lastTouchX = e.clientX; state.lastTouchY = e.clientY;
    return;
  }
  if (e.button === 0) {
    updateDesktopAim(e.clientX, e.clientY);
    firePistol();
  }
});

canvas.addEventListener('pointerup', (e) => {
  if (e.pointerType === 'touch' && state.touchDragging) {
    state.touchDragging = false;
    if (!state.touchMoved && state.aiming) firePistol();
  }
});

window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  if (e.code === 'Space') {
    if (!modal.open) { e.preventDefault(); setDesktopAiming(!state.aiming); }
  } else if (e.code === 'Escape') {
    if (modal.open) modal.close(); else if (state.aiming) setDesktopAiming(false);
  } else if (e.code === 'KeyR') {
    toggleCarrierInspect();
  } else if (e.code === 'KeyZ') {
    state.zoomSight = !state.zoomSight;
    showFlash(state.zoomSight ? 'Sight zoom ON' : 'Sight zoom OFF');
  } else if (e.code === 'KeyM') {
    toggleSound();
  }
});

// ============================================================================
// UI Buttons & WebXR Session
// ============================================================================
pickBtn.addEventListener('click', () => {
  audio.unlock();
  if (assistantOffering()) { assistantHandover(null); return; }
  setDesktopAiming(!state.aiming);
});
document.getElementById('assistantBtn').addEventListener('click', () => { audio.unlock(); setAssistantEnabled(!assistant.enabled); });
modeBtn.addEventListener('click', () => { audio.unlock(); toggleMode(); });
scaleBtn.addEventListener('click', () => { audio.unlock(); toggleTargetScale(); });
carrierBtn.addEventListener('click', () => toggleCarrierInspect());
handBtn.addEventListener('click', () => {
  state.dominantHand = state.dominantHand === 'right' ? 'left' : 'right';
  prefs.hand = state.dominantHand;
  savePrefs(prefs);
  monitorGroup.position.x = state.dominantHand === 'left' ? 0.56 : -0.56;
  monitorGroup.rotation.y = state.dominantHand === 'left' ? -0.42 : 0.42;
  updateHUD();
});

function toggleSound() {
  audio.unlock();
  audio.setMuted(!audio.muted);
  wavesEl.style.opacity = audio.muted ? '0.18' : '1';
}
soundBtn.addEventListener('click', toggleSound);

fullBtn.addEventListener('click', () => {
  if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
  else document.exitFullscreen?.().catch(() => {});
});

infoBtn.addEventListener('click', () => {
  modalTitle.textContent = 'Lane 07 — Controls & ISSF Scoring';
  modalCopy.innerHTML =
    '<p><strong>Meta Quest 2 (VR):</strong> Aim with your chosen trigger hand (squeeze the other controller\'s side grip to swap hands, or bring your support hand close to the grip to steady two-handed). Pull <strong>Trigger</strong> to shoot, <strong>Thumbstick up/down</strong> to tune grip angle, <strong>A/X</strong> to switch scale / inspect / new series, <strong>B/Y</strong> to re-centre the booth, and <strong>Thumbstick press</strong> to toggle Match / Sighters.</p>' +
    '<p><strong>Desktop &amp; Touch:</strong> Select <strong>Pick up pistol</strong>, align the orange front sight blade level in the rear notch, and <strong>Click / Tap</strong> to shoot. Press <strong>Z</strong> for sight zoom, <strong>R</strong> to run the target carrier in/out, and <strong>Space</strong> to lower the pistol.</p>' +
    '<p><strong>ISSF Scoring:</strong> Official 10 m air pistol dimensions (59.5 mm black bullseye, 11.5 mm 10-ring, 4.5 mm inward-gauged pellet). Decimal scoring runs 0.0–10.9 (max 109.0 for 10 shots). Switch to 3× Practice anytime before shot 1.</p>';
  resumeBtn.textContent = 'Got it';
  restartBtn.textContent = 'New series';
  resumeBtn.onclick = () => modal.close();
  restartBtn.onclick = () => newSeries();
  modal.showModal();
});
closeBtn.addEventListener('click', () => modal.close());

let xrSession = null;
async function checkXR() {
  if (!navigator.xr || !navigator.xr.isSessionSupported) { vrLabel.textContent = 'VR Unavailable'; vrBtn.disabled = true; return; }
  try {
    if (!(await navigator.xr.isSessionSupported('immersive-vr'))) { vrLabel.textContent = 'VR Unavailable'; vrBtn.disabled = true; }
  } catch (_) { vrLabel.textContent = 'VR Unavailable'; vrBtn.disabled = true; }
}
checkXR();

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
    setTimeout(recenterBoothToHeadset, 150);
    if (assistant.enabled) assistantReset();
    session.addEventListener('end', () => {
      xrSession = null; state.isVR = false;
      vrHands.left.visible = false; vrHands.right.visible = false;
      rangeRoot.position.set(0, 0, 0); rangeRoot.rotation.set(0, 0, 0);
      benchGroup.position.y = 0.96;
      document.getElementById('hud').hidden = false;
      vrLabel.textContent = 'Enter VR';
    });
  } catch (_) {
    showFlash('Could not start VR');
  }
});

// ============================================================================
// Main Animation & Physics Loop
// ============================================================================
const _pPos = new THREE.Vector3();
const _pQuat = new THREE.Quaternion();

// ============================================================================
// Range assistant (anime billboard)
// ============================================================================
const ASSISTANT_KEY = 'lane07-assistant';
function loadAssistantPref() {
  try { return localStorage.getItem(ASSISTANT_KEY) !== 'off'; } catch (_) { return true; }
}
const assistant = {
  enabled: loadAssistantPref(),
  phase: 'offering', // offering | walking | watching
  t: 0,
  walkT: 0,
  bubbleT: 0,
  side: 1,
  clock: 0
};
const ASSISTANT_H = 1.70; // plane height; figure spans ~1013/1024 of it => ~1.68 m
const assistantGroup = new THREE.Group();
assistantGroup.name = 'assistant';
rangeRoot.add(assistantGroup);

function makeAssistantPlane(url, aspect) {
  const tex = new THREE.TextureLoader().load(url);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const mat = new THREE.MeshBasicMaterial({
    map: tex, transparent: true, alphaTest: 0.35, side: THREE.DoubleSide, depthWrite: true
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(ASSISTANT_H * aspect, ASSISTANT_H), mat);
  // feet sit ~6 px above the bottom of the 1024 px image
  mesh.position.y = ASSISTANT_H * (0.5 - 6 / 1024);
  return mesh;
}
const assistantHand = makeAssistantPlane('./assets/assistant-handing.webp', 431 / 1024);
const assistantWatch = makeAssistantPlane('./assets/assistant-watching.webp', 303 / 1024);
assistantGroup.add(assistantHand, assistantWatch);

// Soft contact shadow
function makeShadowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 4, 64, 64, 62);
  grad.addColorStop(0, 'rgba(0,0,0,0.55)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.28)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const assistantShadow = new THREE.Mesh(
  new THREE.PlaneGeometry(0.62, 0.46).rotateX(-Math.PI / 2),
  new THREE.MeshBasicMaterial({ map: makeShadowTexture(), transparent: true, depthWrite: false })
);
assistantShadow.position.y = 0.004;
assistantShadow.renderOrder = 1;
rangeRoot.add(assistantShadow);

// Speech bubble
const bubbleCanvas = document.createElement('canvas');
bubbleCanvas.width = 512; bubbleCanvas.height = 200;
const bubbleTex = new THREE.CanvasTexture(bubbleCanvas);
bubbleTex.colorSpace = THREE.SRGBColorSpace;
function drawBubble(text) {
  const g = bubbleCanvas.getContext('2d');
  g.clearRect(0, 0, 512, 200);
  g.fillStyle = '#fffaf2';
  g.strokeStyle = '#1d2b33';
  g.lineWidth = 8;
  g.beginPath();
  g.roundRect(10, 10, 492, 140, 40);
  g.fill(); g.stroke();
  g.beginPath();
  g.moveTo(230, 148); g.lineTo(256, 192); g.lineTo(282, 148);
  g.fillStyle = '#fffaf2'; g.fill();
  g.fillStyle = '#1d2b33';
  g.font = 'italic 900 64px Arial, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, 256, 82);
  bubbleTex.needsUpdate = true;
}
const assistantBubble = new THREE.Mesh(
  new THREE.PlaneGeometry(0.62, 0.24),
  new THREE.MeshBasicMaterial({ map: bubbleTex, transparent: true, depthWrite: false, side: THREE.DoubleSide })
);
assistantBubble.visible = false;
assistantBubble.renderOrder = 3;
rangeRoot.add(assistantBubble);

// VR toggle button on the side divider
const toggleCanvas = document.createElement('canvas');
toggleCanvas.width = 256; toggleCanvas.height = 96;
const toggleTex = new THREE.CanvasTexture(toggleCanvas);
toggleTex.colorSpace = THREE.SRGBColorSpace;
function drawToggle() {
  const g = toggleCanvas.getContext('2d');
  g.fillStyle = assistant.enabled ? '#ff682e' : '#22343d';
  g.fillRect(0, 0, 256, 96);
  g.strokeStyle = '#ffffffaa'; g.lineWidth = 6; g.strokeRect(3, 3, 250, 90);
  g.fillStyle = '#fff';
  g.font = '900 34px Arial, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('ASSISTANT: ' + (assistant.enabled ? 'ON' : 'OFF'), 128, 50);
  toggleTex.needsUpdate = true;
}
const assistantToggleBtn = new THREE.Mesh(
  new THREE.PlaneGeometry(0.26, 0.0975),
  new THREE.MeshBasicMaterial({ map: toggleTex, side: THREE.DoubleSide })
);
rangeRoot.add(assistantToggleBtn);
drawToggle();

const _aCam = new THREE.Vector3();
const _aP = new THREE.Vector3();
const _aDir = new THREE.Vector3();
const _aQ = new THREE.Quaternion();
const _aInv = new THREE.Quaternion();
const _aRay = new THREE.Raycaster();
const _pistolInHands = new THREE.Vector3();

function assistantSide() { return state.dominantHand === 'left' ? -1 : 1; }
function offerPos(out) {
  const s = assistantSide();
  // pistol is held out on the image's left; stand her on the player's dominant side so it reaches toward centre
  return out.set(s * 0.50, 0, -1.05);
}
function watchPos(out) {
  const s = assistantSide();
  return out.set(s * 0.66, 0, 1.95);
}
function placeToggle() {
  const s = assistantSide();
  assistantToggleBtn.position.set(s * 0.785, 1.30, -0.35);
  assistantToggleBtn.rotation.y = s > 0 ? -Math.PI / 2 : Math.PI / 2;
}

// Pistol centre in the handing image: ~ (95, 205) px of 431x1024
function pistolOfferWorld(out) {
  const w = ASSISTANT_H * 431 / 1024;
  const lx = (95 / 431 - 0.5) * w;
  const ly = assistantHand.position.y + (0.5 - 205 / 1024) * ASSISTANT_H;
  out.set(lx, ly, 0).applyQuaternion(assistantGroup.quaternion).add(assistantGroup.position);
  return out;
}

function assistantReset() {
  assistant.phase = 'offering';
  assistant.walkT = 0;
  assistant.bubbleT = 0;
  assistantBubble.visible = false;
  offerPos(assistantGroup.position);
  assistantHand.visible = true;
  assistantWatch.visible = false;
  assistantHand.material.opacity = 1;
  assistantWatch.material.opacity = 1;
  applyAssistantVisibility();
}
function applyAssistantVisibility() {
  const on = assistant.enabled;
  assistantGroup.visible = on;
  assistantShadow.visible = on;
  if (!on) assistantBubble.visible = false;
  pistolMount.visible = !(on && assistant.phase === 'offering');
}
function setAssistantEnabled(on, announce = true) {
  assistant.enabled = on;
  try { localStorage.setItem(ASSISTANT_KEY, on ? 'on' : 'off'); } catch (_) {}
  const btn = document.getElementById('assistantBtn');
  if (btn) { btn.textContent = 'Assistant: ' + (on ? 'On' : 'Off'); btn.setAttribute('aria-pressed', String(on)); }
  drawToggle();
  if (on) assistantReset(); else applyAssistantVisibility();
  if (announce) showFlash(on ? 'Range assistant on' : 'Range assistant off');
}

function playHandoverSound() {
  try {
    const ctx = audio.ctx;
    if (!ctx || audio.muted) return;
    const t = ctx.currentTime;
    [660, 990].forEach((f, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t + i * 0.07);
      g.gain.exponentialRampToValueAtTime(0.18, t + i * 0.07 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.07 + 0.16);
      o.connect(g).connect(ctx.destination);
      o.start(t + i * 0.07); o.stop(t + i * 0.07 + 0.18);
    });
  } catch (_) {}
}

function assistantOffering() { return assistant.enabled && assistant.phase === 'offering'; }

function assistantHandover(ctrlIdx) {
  if (!assistantOffering()) return false;
  assistant.phase = 'walking';
  assistant.walkT = 0;
  pistolMount.visible = true;
  playHandoverSound();
  if (state.isVR) {
    if (ctrlIdx !== undefined && ctrlIdx !== null) pulseCtrl(ctrlIdx, 0.6, 60);
    else { pulseCtrl(0, 0.6, 60); pulseCtrl(1, 0.6, 60); }
  }
  showFlash('Pistol received');
  return true;
}

function assistantSay(text, dur = 2.4) {
  if (!assistant.enabled || assistant.phase === 'offering') return;
  drawBubble(text);
  assistantBubble.visible = true;
  assistant.bubbleT = dur;
}

function cameraLocal(out) {
  const cam = renderer.xr.isPresenting ? renderer.xr.getCamera() : camera;
  cam.getWorldPosition(out);
  _aInv.copy(rangeRoot.quaternion).invert();
  return out.sub(rangeRoot.position).applyQuaternion(_aInv);
}

// Returns true if the ray from controller idx hits the assistant
function controllerHitsAssistant(idx) {
  const ctrl = controllers[idx];
  ctrl.getWorldPosition(_aP);
  ctrl.getWorldQuaternion(_aQ);
  _aDir.set(0, 0, -1).applyQuaternion(_aQ);
  _aRay.set(_aP, _aDir);
  _aRay.far = 6;
  const hits = _aRay.intersectObjects([assistantHand, assistantWatch], false);
  return hits.some((h) => h.object.visible && sampleAlpha(h) > 0.4);
}
const _alphaCanvas = document.createElement('canvas');
function sampleAlpha(hit) {
  if (!hit.uv || !hit.object.material.map || !hit.object.material.map.image) return 1;
  const img = hit.object.material.map.image;
  if (!_alphaCanvas._img || _alphaCanvas._img !== img) {
    _alphaCanvas.width = img.width; _alphaCanvas.height = img.height;
    _alphaCanvas.getContext('2d', { willReadFrequently: true }).drawImage(img, 0, 0);
    _alphaCanvas._img = img;
  }
  const x = Math.floor(hit.uv.x * img.width), y = Math.floor((1 - hit.uv.y) * img.height);
  return _alphaCanvas.getContext('2d').getImageData(x, y, 1, 1).data[3] / 255;
}
function controllerHitsToggle(idx) {
  const ctrl = controllers[idx];
  ctrl.getWorldPosition(_aP);
  ctrl.getWorldQuaternion(_aQ);
  _aDir.set(0, 0, -1).applyQuaternion(_aQ);
  _aRay.set(_aP, _aDir);
  _aRay.far = 4;
  return _aRay.intersectObject(assistantToggleBtn, false).length > 0;
}

// Called from VR selectstart. Returns true if the trigger was consumed.
function assistantHandleVRTrigger(idx) {
  if (!state.isVR) return false;
  if (controllerHitsToggle(idx)) { setAssistantEnabled(!assistant.enabled); pulseCtrl(idx, 0.3, 30); return true; }
  if (!assistantOffering()) return false;
  if (controllerHitsAssistant(idx)) assistantHandover(idx);
  return true; // pistol not in hand yet
}

function updateAssistant(dt) {
  assistant.clock += dt;
  placeToggle();
  if (!assistant.enabled) return;
  cameraLocal(_aCam);

  if (assistant.phase === 'offering') {
    offerPos(_aP);
    assistantGroup.position.copy(_aP);
    assistantGroup.rotation.y = Math.atan2(_aCam.x - assistantGroup.position.x, _aCam.z - assistantGroup.position.z);
    assistantGroup.updateMatrixWorld(true);
    if (state.isVR) {
      pistolOfferWorld(_pistolInHands);
      for (let i = 0; i < 2; i++) {
        if (!ctrlReady(i)) continue;
        controllers[i].getWorldPosition(_aP);
        _aInv.copy(rangeRoot.quaternion).invert();
        _aP.sub(rangeRoot.position).applyQuaternion(_aInv);
        if (_aP.distanceTo(_pistolInHands) < 0.35) { assistantHandover(i); break; }
      }
    }
  } else if (assistant.phase === 'walking') {
    assistant.walkT += dt;
    const fade = THREE.MathUtils.clamp(assistant.walkT / 0.6, 0, 1);
    assistantHand.visible = fade < 1;
    assistantWatch.visible = true;
    assistantHand.material.transparent = true;
    assistantWatch.material.transparent = true;
    assistantHand.material.opacity = 1 - fade;
    assistantWatch.material.opacity = fade;
    assistantHand.material.alphaTest = 0.05;
    assistantWatch.material.alphaTest = 0.05;
    const k = THREE.MathUtils.clamp((assistant.walkT - 0.4) / 2.2, 0, 1);
    const e = k * k * (3 - 2 * k);
    offerPos(_aP); watchPos(_aDir);
    assistantGroup.position.lerpVectors(_aP, _aDir, e);
    if (k > 0 && k < 1) assistantGroup.position.y = Math.abs(Math.sin(k * Math.PI * 5)) * 0.025;
    else assistantGroup.position.y = 0;
    if (k >= 1 && fade >= 1) {
      assistant.phase = 'watching';
      assistantHand.material.opacity = 1;
      assistantWatch.material.opacity = 1;
      assistantHand.material.alphaTest = 0.35;
      assistantWatch.material.alphaTest = 0.35;
    }
  } else {
    watchPos(_aP);
    assistantGroup.position.copy(_aP);
    assistantGroup.position.y = Math.sin(assistant.clock * 1.6) * 0.004;
  }

  // Y-locked billboard facing the camera
  assistantGroup.rotation.y = Math.atan2(_aCam.x - assistantGroup.position.x, _aCam.z - assistantGroup.position.z);
  assistantShadow.position.set(assistantGroup.position.x, 0.004, assistantGroup.position.z);

  if (assistant.bubbleT > 0) {
    assistant.bubbleT -= dt;
    assistantBubble.visible = assistant.bubbleT > 0;
    assistantBubble.position.set(assistantGroup.position.x, assistantGroup.position.y + 1.86, assistantGroup.position.z);
    assistantBubble.rotation.y = assistantGroup.rotation.y;
    const pop = THREE.MathUtils.clamp((2.4 - assistant.bubbleT) / 0.18, 0.2, 1);
    assistantBubble.scale.setScalar(pop);
  }
  pistolMount.visible = !(assistant.phase === 'offering');
}

assistantReset();

const _sPos = new THREE.Vector3();
const _invRoot = new THREE.Quaternion();
const _pitchQ = new THREE.Quaternion();
const _xAxis = new THREE.Vector3(1, 0, 0);
const _steadyQuat = new THREE.Quaternion();

let lastTime = performance.now();

function updateFrame(dt) {
  // Smooth recoil & compressed-air vapor puff
  state.recoil = Math.max(0, state.recoil - dt * 7.5);
  if (state.puffTimer > 0) {
    state.puffTimer = Math.max(0, state.puffTimer - dt);
    const f = state.puffTimer / 0.14;
    pistol.puffMat.opacity = f * 0.45;
    pistol.puff.scale.setScalar(1 + (1 - f) * 2.6);
  } else {
    pistol.puffMat.opacity = 0;
  }

  // Target carrier movement along overhead rail
  const carrierDiff = state.carrierTargetZ - state.carrierZ;
  if (Math.abs(carrierDiff) > 0.01) {
    const step = Math.sign(carrierDiff) * Math.min(Math.abs(carrierDiff), dt * 3.8);
    state.carrierZ += step;
    carrierGroup.position.z = state.carrierZ;
    audio.setCarrierMotor(true);
  } else {
    state.carrierZ = state.carrierTargetZ;
    carrierGroup.position.z = state.carrierZ;
    audio.setCarrierMotor(false);
  }

  if (state.isVR) {
    pollVRButtons();
    _invRoot.copy(rangeRoot.quaternion).invert();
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

    const mainIdx = getMainCtrlIdx();
    const supIdx = getSupportCtrlIdx(mainIdx);
    if (mainIdx !== null) {
      controllers[mainIdx].getWorldPosition(_pPos);
      controllers[mainIdx].getWorldQuaternion(_pQuat);
      pistolMount.position.copy(_pPos).sub(rangeRoot.position).applyQuaternion(_invRoot);
      _pitchQ.setFromAxisAngle(_xAxis, THREE.MathUtils.degToRad(state.gripPitchDeg));
      _pQuat.multiply(_pitchQ);
      pistolMount.quaternion.copy(_invRoot).multiply(_pQuat);

      // Optional two-handed steadying when support hand is brought close to the pistol grip
      let engaged = false;
      if (supIdx !== null) {
        controllers[supIdx].getWorldPosition(_sPos);
        const dist = _sPos.distanceTo(_pPos);
        if (dist < 0.24) {
          engaged = true;
          // Smoothly damp micro-jitter when two hands cradle the grip
          _steadyQuat.copy(pistolMount.quaternion);
        }
      }
      const targetB = engaged ? 1 : 0;
      state.twoHandBlend += (targetB - state.twoHandBlend) * (1 - Math.exp(-dt * 12));
      if (state.twoHandBlend > 0.05) {
        pistolMount.quaternion.slerp(_steadyQuat, 0.35 * state.twoHandBlend);
      }
    } else {
      // Resting on bench when no controller tracked yet
      pistolMount.position.set(0.11, benchGroup.position.y + 0.11, -0.50);
      pistolMount.rotation.set(0, -0.18, 0.06);
    }
  } else {
    // Desktop / touch camera & iron-sight alignment
    const targetFov = (state.aiming && state.zoomSight) ? 28 : (state.aiming ? 44 : 56);
    if (Math.abs(camera.fov - targetFov) > 0.05) {
      camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, Math.min(1, dt * 10));
      camera.updateProjectionMatrix();
    }

    if (state.aiming) {
      // Eye aligns straight down the iron sights (y = 1.40 matches target center!)
      camera.position.lerp(new THREE.Vector3(0, TARGET_HEIGHT + 0.002, 0.22), Math.min(1, dt * 10));
      camera.rotation.order = 'YXZ';
      camera.rotation.y = THREE.MathUtils.lerp(camera.rotation.y, state.aimYaw * 0.45, Math.min(1, dt * 14));
      camera.rotation.x = THREE.MathUtils.lerp(camera.rotation.x, state.aimPitch * 0.45, Math.min(1, dt * 14));

      // Natural subtle breathing sway (tiny, realistic match hold)
      const t = performance.now() * 0.0014;
      const swayX = Math.sin(t * 1.3) * 0.0012;
      const swayY = Math.cos(t * 0.9) * 0.0015;
      pistolMount.position.set(swayX, TARGET_HEIGHT - 0.056 + swayY, -0.30);
      pistolMount.rotation.order = 'YXZ';
      pistolMount.rotation.y = state.aimYaw + swayX * 0.8;
      pistolMount.rotation.x = state.aimPitch + swayY * 0.8;
    } else {
      camera.position.lerp(new THREE.Vector3(0, 1.56, 0.34), Math.min(1, dt * 6));
      camera.rotation.order = 'YXZ';
      const idleT = performance.now() * 0.0003;
      camera.rotation.y = THREE.MathUtils.lerp(camera.rotation.y, Math.sin(idleT) * 0.05, Math.min(1, dt * 5));
      camera.rotation.x = THREE.MathUtils.lerp(camera.rotation.x, -0.09, Math.min(1, dt * 5));
      // Pistol resting neatly on the oak bench cradle
      pistolMount.position.set(0.11, benchGroup.position.y + 0.115, -0.50);
      pistolMount.rotation.set(0.04, -0.26, 0.08);
    }
  }

  // Smooth recoil muzzle flip & settle
  pistol.root.rotation.x = state.recoil * 0.11;
  pistol.root.position.z = state.isVR ? 0 : state.recoil * 0.014;

  updateAssistant(dt);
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
monitorGroup.position.x = state.dominantHand === 'left' ? 0.56 : -0.56;
monitorGroup.rotation.y = state.dominantHand === 'left' ? -0.42 : 0.42;
applyTargetScale();
updateHUD();
setAssistantEnabled(assistant.enabled, false);
