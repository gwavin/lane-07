import * as THREE from './vendor/three.module.min.js';

// ============================================================================
// CLIFFTOP — Mayo Coast Clay Pigeon Shooting (WebXR + Desktop + Touch)
// ============================================================================

const MODES = {
  trap: {
    id: 'trap',
    name: 'Trap',
    short: 'TRAP',
    totalClays: 25,
    timed: false,
    desc: '25 clays going away from the cliff-top trap house. Up to 2 shots per clay.'
  },
  skeet: {
    id: 'skeet',
    name: 'Skeet',
    short: 'SKEET',
    totalClays: 25,
    timed: false,
    desc: '25 crossing clays from High & Low houses across 5 stations, including doubles.'
  },
  flurry: {
    id: 'flurry',
    name: 'Flurry',
    short: 'FLURRY',
    duration: 60,
    timed: true,
    desc: '60-second rapid flurry of singles and doubles from all three trap houses.'
  }
};

const MODE_ORDER = ['trap', 'skeet', 'flurry'];
const STORAGE_KEY = 'clifftop_highscores_v1';

// 15 singles + 5 doubles = 25 clays across 5 stations
function buildSkeetSequence() {
  return [
    { type: 'high', station: 1 }, { type: 'low', station: 1 }, { type: 'double', station: 1 },
    { type: 'high', station: 2 }, { type: 'low', station: 2 }, { type: 'double', station: 2 },
    { type: 'high', station: 3 }, { type: 'low', station: 3 }, { type: 'high', station: 3 }, { type: 'low', station: 3 },
    { type: 'high', station: 4 }, { type: 'low', station: 4 }, { type: 'double', station: 4 },
    { type: 'high', station: 5 }, { type: 'low', station: 5 }, { type: 'double', station: 5 },
    { type: 'high', station: 3 }, { type: 'low', station: 4 }, { type: 'double', station: 3 }, { type: 'high', station: 5 }
  ];
}

// ============================================================================
// High Scores (localStorage)
// ============================================================================
function loadHighScores() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        trap: Number(parsed.trap) || 0,
        skeet: Number(parsed.skeet) || 0,
        flurry: Number(parsed.flurry) || 0
      };
    }
  } catch (_) {}
  return { trap: 0, skeet: 0, flurry: 0 };
}

function saveHighScores(scores) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(scores));
  } catch (_) {}
}

let highScores = loadHighScores();

// ============================================================================
// Procedural WebAudio Engine
// ============================================================================
class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.noiseBuffer = null;
    this.windGain = null;
  }

  unlock() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this._createNoiseBuffer();
      this._startAmbientWind();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  _createNoiseBuffer() {
    const sr = this.ctx.sampleRate;
    const len = sr * 2;
    const buf = this.ctx.createBuffer(1, len, sr);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this.noiseBuffer = buf;
  }

  _startAmbientWind() {
    if (!this.ctx || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 340;
    filter.Q.value = 0.7;
    const gain = this.ctx.createGain();
    gain.gain.value = this.muted ? 0 : 0.032;
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start();
    this.windGain = gain;
  }

  setMuted(m) {
    this.muted = m;
    if (this.windGain && this.ctx) {
      this.windGain.gain.setTargetAtTime(m ? 0 : 0.032, this.ctx.currentTime, 0.08);
    }
  }

  playShot() {
    if (this.muted || !this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;

    const crack = this.ctx.createBufferSource();
    crack.buffer = this.noiseBuffer;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.setValueAtTime(1100, now);
    hp.frequency.exponentialRampToValueAtTime(240, now + 0.22);
    hp.Q.value = 0.65;
    const g1 = this.ctx.createGain();
    g1.gain.setValueAtTime(0.75, now);
    g1.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    crack.connect(hp); hp.connect(g1); g1.connect(this.ctx.destination);
    crack.start(now); crack.stop(now + 0.3);

    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(135, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.16);
    const g2 = this.ctx.createGain();
    g2.gain.setValueAtTime(0.62, now);
    g2.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
    osc.connect(g2); g2.connect(this.ctx.destination);
    osc.start(now); osc.stop(now + 0.2);

    const echo = this.ctx.createBufferSource();
    echo.buffer = this.noiseBuffer;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 460;
    const g3 = this.ctx.createGain();
    g3.gain.setValueAtTime(0.001, now);
    g3.gain.linearRampToValueAtTime(0.14, now + 0.08);
    g3.gain.exponentialRampToValueAtTime(0.001, now + 0.72);
    echo.connect(lp); lp.connect(g3); g3.connect(this.ctx.destination);
    echo.start(now); echo.stop(now + 0.75);
  }

  playPull(speakWord = true) {
    if (this.muted || !this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(95, now + 0.09);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(g); g.connect(this.ctx.destination);
    osc.start(now); osc.stop(now + 0.12);

    const snap = this.ctx.createBufferSource();
    snap.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1800;
    bp.Q.value = 2.0;
    const gs = this.ctx.createGain();
    gs.gain.setValueAtTime(0.16, now);
    gs.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    snap.connect(bp); bp.connect(gs); gs.connect(this.ctx.destination);
    snap.start(now); snap.stop(now + 0.08);

    if (speakWord && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        if (!window.speechSynthesis.speaking) {
          const u = new SpeechSynthesisUtterance('Pull!');
          u.rate = 1.25; u.pitch = 0.95; u.volume = 0.55;
          window.speechSynthesis.speak(u);
        }
      } catch (_) {}
    }
  }

  playClayBreak() {
    if (this.muted || !this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;

    const n = this.ctx.createBufferSource();
    n.buffer = this.noiseBuffer;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 2100;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.32, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
    n.connect(hp); hp.connect(g); g.connect(this.ctx.destination);
    n.start(now); n.stop(now + 0.19);

    [1520, 2180].forEach((freq, idx) => {
      const o = this.ctx.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(freq, now + idx * 0.025);
      o.frequency.exponentialRampToValueAtTime(freq * 0.55, now + idx * 0.025 + 0.07);
      const go = this.ctx.createGain();
      go.gain.setValueAtTime(0.14, now + idx * 0.025);
      go.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.025 + 0.08);
      o.connect(go); go.connect(this.ctx.destination);
      o.start(now + idx * 0.025); o.stop(now + idx * 0.025 + 0.09);
    });
  }

  playMiss() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(210, now);
    o.frequency.exponentialRampToValueAtTime(115, now + 0.18);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    o.connect(g); g.connect(this.ctx.destination);
    o.start(now); o.stop(now + 0.22);
  }

  playReload() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    [0, 0.11].forEach((offset, i) => {
      const o = this.ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.setValueAtTime(i === 0 ? 440 : 620, now + offset);
      o.frequency.exponentialRampToValueAtTime(180, now + offset + 0.045);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.13, now + offset);
      g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.055);
      o.connect(g); g.connect(this.ctx.destination);
      o.start(now + offset); o.stop(now + offset + 0.06);
    });
  }

  playDryClick() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    o.type = 'square';
    o.frequency.setValueAtTime(820, now);
    o.frequency.exponentialRampToValueAtTime(260, now + 0.025);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.08, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.03);
    o.connect(g); g.connect(this.ctx.destination);
    o.start(now); o.stop(now + 0.035);
  }
}

const audio = new SoundEngine();

// ============================================================================
// DOM References
// ============================================================================
const canvas = document.getElementById('view');
const descEl = document.getElementById('desc');
const bestLineEl = document.getElementById('bestLine');
const startBtn = document.getElementById('startBtn');
const vrBtn = document.getElementById('vrBtn');
const vrLabel = document.getElementById('vrLabel');
const pullBtn = document.getElementById('pullBtn');
const endBtn = document.getElementById('endBtn');
const aidBtn = document.getElementById('aidBtn');
const soundBtn = document.getElementById('soundBtn');
const wavesEl = document.getElementById('waves');
const infoBtn = document.getElementById('infoBtn');
const flashEl = document.getElementById('flash');
const reticleEl = document.getElementById('reticle');
const modePills = Array.from(document.querySelectorAll('.mode-pill'));

const modeHudEl = document.getElementById('modeHud');
const scoreEl = document.getElementById('score');
const outEl = document.getElementById('out');
const subLabelEl = document.getElementById('subLabel');
const timerValEl = document.getElementById('timerVal');
const shell0El = document.getElementById('shell0');
const shell1El = document.getElementById('shell1');
const statusRowEl = document.getElementById('statusRow');
const bestHudEl = document.getElementById('bestHud');

const dialog = document.getElementById('dialog');
const newBestBadge = document.getElementById('newBestBadge');
const dialogTitle = document.getElementById('dialogTitle');
const dialogBody = document.getElementById('dialogBody');
const dialogPrimary = document.getElementById('dialogPrimary');
const dialogSecondary = document.getElementById('dialogSecondary');

// ============================================================================
// Three.js Scene & Renderer
// ============================================================================
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance'
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
renderer.xr.enabled = true;
renderer.shadowMap.enabled = false;

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0xd89464, 0.0024);

const playerRig = new THREE.Group();
scene.add(playerRig);

const camera = new THREE.PerspectiveCamera(64, window.innerWidth / window.innerHeight, 0.08, 600);
camera.position.set(0, 1.64, 0);
playerRig.add(camera);

const hemiLight = new THREE.HemisphereLight(0xffe4c4, 0x3b5946, 1.15);
scene.add(hemiLight);

const sunLight = new THREE.DirectionalLight(0xffb56b, 1.75);
sunLight.position.set(-48, 22, -95);
scene.add(sunLight);

const fillLight = new THREE.DirectionalLight(0x88b8db, 0.65);
fillLight.position.set(35, 28, 40);
scene.add(fillLight);

// ============================================================================
// Mayo Coast Golden-Hour Environment (Quest 2 Performant)
// ============================================================================
const SUN_DIR = new THREE.Vector3(-0.38, 0.175, -0.908).normalize();

// 1. Golden-hour sky dome (1 draw call)
const skyVert = [
  'varying vec3 vDir;',
  'void main() {',
  '  vDir = position;',
  '  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);',
  '}'
].join('\n');

const skyFrag = [
  'uniform vec3 uSunDir;',
  'varying vec3 vDir;',
  'float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }',
  'float noise(vec2 p) {',
  '  vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);',
  '  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);',
  '}',
  'void main() {',
  '  vec3 d = normalize(vDir);',
  '  float h = max(d.y, 0.0);',
  '  vec3 horizon = vec3(0.99, 0.68, 0.42);',
  '  vec3 mid = vec3(0.36, 0.56, 0.72);',
  '  vec3 zenith = vec3(0.05, 0.16, 0.31);',
  '  vec3 col = mix(horizon, mid, smoothstep(0.0, 0.30, h));',
  '  col = mix(col, zenith, smoothstep(0.18, 0.82, h));',
  '  if (d.y < 0.0) col = mix(horizon, vec3(0.10, 0.23, 0.32), smoothstep(0.0, -0.18, d.y));',
  '  if (d.y > 0.03) {',
  '    vec2 uv = d.xz / (d.y + 0.22) * 1.4;',
  '    float n = noise(uv * 2.0) * 0.6 + noise(uv * 4.5 + 3.1) * 0.4;',
  '    float cloud = smoothstep(0.56, 0.82, n) * smoothstep(0.03, 0.22, d.y) * smoothstep(0.75, 0.25, d.y);',
  '    vec3 cloudCol = mix(vec3(0.98, 0.74, 0.52), vec3(1.0, 0.89, 0.76), max(dot(d, uSunDir), 0.0));',
  '    col = mix(col, cloudCol, cloud * 0.38);',
  '  }',
  '  float sunDot = max(dot(d, uSunDir), 0.0);',
  '  col += vec3(0.85, 0.46, 0.18) * pow(sunDot, 12.0) * 0.55;',
  '  col += vec3(1.0, 0.82, 0.52) * pow(sunDot, 140.0) * 0.75;',
  '  col += vec3(1.0, 0.96, 0.85) * smoothstep(0.9986, 0.9994, sunDot) * 1.2;',
  '  gl_FragColor = vec4(col, 1.0);',
  '}'
].join('\n');

const skyGeo = new THREE.SphereGeometry(420, 32, 20);
const skyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide,
  depthWrite: false,
  uniforms: { uSunDir: { value: SUN_DIR } },
  vertexShader: skyVert,
  fragmentShader: skyFrag
});
scene.add(new THREE.Mesh(skyGeo, skyMat));

// 2. Atlantic Ocean below the cliff (1 draw call, animated shimmer)
const oceanVert = [
  'varying vec3 vWorld;',
  'void main() {',
  '  vec4 wp = modelMatrix * vec4(position, 1.0);',
  '  vWorld = wp.xyz;',
  '  gl_Position = projectionMatrix * viewMatrix * wp;',
  '}'
].join('\n');

const oceanFrag = [
  'uniform float uTime;',
  'uniform vec3 uSunDir;',
  'varying vec3 vWorld;',
  'void main() {',
  '  vec3 viewDir = normalize(cameraPosition - vWorld);',
  '  float dist = length(vWorld.xz);',
  '  float w1 = sin(vWorld.x * 0.17 + uTime * 1.1 + vWorld.z * 0.09);',
  '  float w2 = cos(vWorld.z * 0.23 - uTime * 0.85 - vWorld.x * 0.07);',
  '  vec3 n = normalize(vec3((w1 + w2) * 0.045, 1.0, (w2 - w1) * 0.045));',
  '  vec3 deep = vec3(0.05, 0.20, 0.30);',
  '  vec3 shallow = vec3(0.10, 0.33, 0.42);',
  '  float fresnel = pow(1.0 - max(dot(viewDir, n), 0.0), 3.0);',
  '  vec3 col = mix(deep, shallow, fresnel * 0.65);',
  '  vec3 refl = reflect(-uSunDir, n);',
  '  float spec = pow(max(dot(viewDir, refl), 0.0), 48.0);',
  '  col += vec3(1.0, 0.76, 0.42) * spec * 1.15;',
  '  float cliffDist = abs(vWorld.z + 34.0 + sin(vWorld.x * 0.08) * 5.0);',
  '  float foam = smoothstep(4.5, 0.6, cliffDist) * smoothstep(65.0, 18.0, abs(vWorld.x));',
  '  float foamWave = 0.5 + 0.5 * sin(uTime * 1.6 + vWorld.x * 0.3);',
  '  col = mix(col, vec3(0.92, 0.88, 0.82), foam * (0.28 + 0.22 * foamWave));',
  '  float fogF = 1.0 - exp(-pow(dist * 0.0024, 2.0));',
  '  col = mix(col, vec3(0.85, 0.58, 0.39), clamp(fogF, 0.0, 0.92));',
  '  gl_FragColor = vec4(col, 1.0);',
  '}'
].join('\n');

const oceanGeo = new THREE.PlaneGeometry(760, 760, 1, 1);
oceanGeo.rotateX(-Math.PI / 2);
const oceanMat = new THREE.ShaderMaterial({
  uniforms: { uTime: { value: 0 }, uSunDir: { value: SUN_DIR } },
  vertexShader: oceanVert,
  fragmentShader: oceanFrag
});
const ocean = new THREE.Mesh(oceanGeo, oceanMat);
ocean.position.y = -25;
scene.add(ocean);

// 3. Sculpted Mayo Cliff Promontory
function buildCliffTerrain() {
  const geo = new THREE.PlaneGeometry(130, 105, 48, 40);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const cGrass1 = new THREE.Color(0x436e34);
  const cGrass2 = new THREE.Color(0x5a7f38);
  const cHeather = new THREE.Color(0x6e5f36);
  const cRock = new THREE.Color(0x3a4348);
  const cDarkRock = new THREE.Color(0x272e33);
  const tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i) - 10;
    pos.setZ(i, z);

    const edgeZ = -21.5 + Math.cos(x * 0.055) * -4.0 + Math.sin(x * 0.14) * 2.1;
    const distPastEdge = edgeZ - z;
    const flatZone = Math.exp(-((x * x) / 680 + ((z + 6) * (z + 6)) / 260));
    const cliffSlope = THREE.MathUtils.clamp((z + 18) / 18, 0, 1) * 1.6 - 1.6;
    let y = cliffSlope + (Math.sin(x * 0.07) * 1.2 + Math.cos(z * 0.09) * 0.7 + Math.sin((x + z) * 0.17) * 0.3) * (1 - flatZone * 0.94);
    if (z > 10) y += (z - 10) * 0.16;

    let rockMix = 0;
    if (distPastEdge > 0) {
      const t = Math.min(1, distPastEdge / 15.5);
      const crag = Math.sin(x * 0.45 + z * 0.35) * 1.4;
      y -= t * t * 29.5 + crag * t * (1 - t);
      rockMix = Math.min(1, distPastEdge / 5.5);
    }
    const sideDist = Math.max(0, Math.abs(x) - 44);
    if (sideDist > 0) {
      const st = Math.min(1, sideDist / 20);
      y -= st * st * 26;
      rockMix = Math.max(rockMix, Math.min(1, sideDist / 9));
    }
    pos.setY(i, y);

    const patch = 0.5 + 0.5 * Math.sin(x * 0.22 + Math.cos(z * 0.19) * 2.0);
    tmp.copy(cGrass1).lerp(cGrass2, patch);
    if (Math.sin(x * 0.37 - z * 0.31) > 0.65) tmp.lerp(cHeather, 0.45);
    if (rockMix > 0.01) {
      const rc = (Math.sin(x * 0.8 + y * 0.5) > 0) ? cRock : cDarkRock;
      tmp.lerp(rc, rockMix);
    }
    colors[i * 3] = tmp.r; colors[i * 3 + 1] = tmp.g; colors[i * 3 + 2] = tmp.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
}
scene.add(buildCliffTerrain());

// 4. Distant Mayo Islands
function buildIsland(x, z, radiusX, radiusZ, height, seed) {
  const geo = new THREE.SphereGeometry(1, 14, 7, 0, Math.PI * 2, 0, Math.PI * 0.5);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i), vy = pos.getY(i), vz = pos.getZ(i);
    const ang = Math.atan2(vz, vx);
    const ridge = 0.72 + 0.28 * Math.sin(ang * 3 + seed) + 0.14 * Math.cos(ang * 5 - seed);
    pos.setX(i, vx * radiusX * ridge);
    pos.setZ(i, vz * radiusZ * ridge);
    pos.setY(i, vy * height * (0.85 + 0.15 * Math.sin(ang * 2 + seed)));
  }
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: 0x3b4e5a, flatShading: true }));
  mesh.position.set(x, -25.5, z);
  scene.add(mesh);
}
buildIsland(-92, -195, 42, 22, 28, 1.2);
buildIsland(48, -235, 58, 28, 36, 2.7);
buildIsland(145, -185, 30, 18, 19, 4.1);

// 5. Coastal Rocks & Gorse Bushes (InstancedMesh)
{
  const rockGeo = new THREE.DodecahedronGeometry(1, 0);
  const rockMat = new THREE.MeshLambertMaterial({ color: 0x616b70, flatShading: true });
  const rockCoords = [
    [-11, -0.3, -21, 1.4], [-5.5, -0.2, -23.5, 1.0], [6.5, -0.2, -23, 1.3],
    [13.5, -0.2, -20.5, 1.6], [-24, 0.1, -18, 1.8], [25, 0.1, -17, 1.5],
    [-17, -0.1, -8, 1.1], [18, -0.1, -9, 1.2], [-28, 0.3, -6, 2.1],
    [29, 0.2, -5, 1.9], [-9, -0.1, 6, 0.9], [10, -0.1, 5.5, 1.0],
    [-18, -0.3, -21.5, 1.2], [19.5, -0.3, -20, 1.3]
  ];
  const rocks = new THREE.InstancedMesh(rockGeo, rockMat, rockCoords.length);
  const dummy = new THREE.Object3D();
  rockCoords.forEach(([x, y, z, s], idx) => {
    dummy.position.set(x, y, z);
    dummy.scale.set(s * 1.2, s * 0.65, s * 0.95);
    dummy.rotation.set(idx * 0.5, idx * 1.1, idx * 0.3);
    dummy.updateMatrix();
    rocks.setMatrixAt(idx, dummy.matrix);
  });
  scene.add(rocks);

  const gorseGeo = new THREE.DodecahedronGeometry(0.65, 0);
  const gorseMat = new THREE.MeshLambertMaterial({ color: 0xb88b1e, flatShading: true });
  const gorseCoords = [
    [-14, 0.2, -19], [-12.8, 0.25, -18.2], [15.2, 0.2, -18.8], [16.5, 0.2, -17.5],
    [-25.5, 0.3, -11], [26.2, 0.3, -11.5], [-19, 0.15, -2.5], [20.5, 0.2, -3.2]
  ];
  const gorse = new THREE.InstancedMesh(gorseGeo, gorseMat, gorseCoords.length);
  gorseCoords.forEach(([x, y, z], idx) => {
    dummy.position.set(x, y, z);
    dummy.scale.set(1.1 + (idx % 3) * 0.2, 0.75, 1.0);
    dummy.rotation.set(0, idx * 0.9, 0);
    dummy.updateMatrix();
    gorse.setMatrixAt(idx, dummy.matrix);
  });
  scene.add(gorse);
}

// 6. Timber Shooting Stand & Dry-Stone Wall
{
  const standGroup = new THREE.Group();
  const woodMat = new THREE.MeshLambertMaterial({ color: 0x5c432c });
  const darkWoodMat = new THREE.MeshLambertMaterial({ color: 0x3f2d1d });
  const stoneMat = new THREE.MeshLambertMaterial({ color: 0x575f63, flatShading: true });

  const deck = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.14, 2.5), woodMat);
  deck.position.set(0, 0.05, 0);
  standGroup.add(deck);

  const postGeo = new THREE.BoxGeometry(0.1, 0.95, 0.1);
  [[-1.18, -1.18], [1.18, -1.18], [-1.18, 1.18], [1.18, 1.18]].forEach(([px, pz]) => {
    const p = new THREE.Mesh(postGeo, darkWoodMat);
    p.position.set(px, 0.52, pz);
    standGroup.add(p);
  });
  const frontRail = new THREE.Mesh(new THREE.BoxGeometry(2.44, 0.08, 0.09), darkWoodMat);
  frontRail.position.set(0, 0.96, -1.18);
  standGroup.add(frontRail);

  const wallLeft = new THREE.Mesh(new THREE.BoxGeometry(10, 0.9, 0.65), stoneMat);
  wallLeft.position.set(-7.5, 0.35, 3.2); wallLeft.rotation.y = 0.18;
  standGroup.add(wallLeft);

  const wallRight = new THREE.Mesh(new THREE.BoxGeometry(10, 0.9, 0.65), stoneMat);
  wallRight.position.set(7.5, 0.35, 3.2); wallRight.rotation.y = -0.18;
  standGroup.add(wallRight);

  scene.add(standGroup);
}

// 7. Three Trap Houses
const TRAP_ORIGINS = {
  center: new THREE.Vector3(0, -0.55, -14.2),
  high: new THREE.Vector3(-20.2, 3.45, -13.5),
  low: new THREE.Vector3(20.2, 1.35, -13.5)
};

{
  const concreteMat = new THREE.MeshLambertMaterial({ color: 0x8b9294 });
  const timberMat = new THREE.MeshLambertMaterial({ color: 0x5c422c });
  const roofMat = new THREE.MeshLambertMaterial({ color: 0x3b4938 });
  const slotMat = new THREE.MeshBasicMaterial({ color: 0x111518 });
  const accentMat = new THREE.MeshLambertMaterial({ color: 0xf64b19 });

  const centerHouse = new THREE.Group();
  centerHouse.position.set(0, -1.25, -14.5);
  const bunker = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.2, 2.2), concreteMat);
  bunker.position.y = 0.45; centerHouse.add(bunker);
  const bunkerRoof = new THREE.Mesh(new THREE.BoxGeometry(3.7, 0.22, 2.5), roofMat);
  bunkerRoof.position.set(0, 1.12, 0); bunkerRoof.rotation.x = 0.08; centerHouse.add(bunkerRoof);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(3.44, 0.14, 0.08), accentMat);
  stripe.position.set(0, 0.92, 1.11); centerHouse.add(stripe);
  const slot = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.35, 0.1), slotMat);
  slot.position.set(0, 0.65, -1.11); centerHouse.add(slot);
  scene.add(centerHouse);

  const highHouse = new THREE.Group();
  highHouse.position.set(-21.2, -1.1, -13.5);
  const hBody = new THREE.Mesh(new THREE.BoxGeometry(2.4, 4.3, 2.4), timberMat);
  hBody.position.y = 2.05; highHouse.add(hBody);
  const hRoof = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.24, 2.8), roofMat);
  hRoof.position.y = 4.28; highHouse.add(hRoof);
  const hWindow = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.55, 0.55), slotMat);
  hWindow.position.set(1.22, 3.45, 0); highHouse.add(hWindow);
  const hStripe = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.16, 2.44), accentMat);
  hStripe.position.set(1.22, 3.92, 0); highHouse.add(hStripe);
  scene.add(highHouse);

  const lowHouse = new THREE.Group();
  lowHouse.position.set(21.2, -1.1, -13.5);
  const lBody = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.1, 2.4), timberMat);
  lBody.position.y = 0.95; lowHouse.add(lBody);
  const lRoof = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.22, 2.8), roofMat);
  lRoof.position.y = 2.08; lowHouse.add(lRoof);
  const lWindow = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.5, 0.5), slotMat);
  lWindow.position.set(-1.22, 1.35, 0); lowHouse.add(lWindow);
  const lStripe = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.16, 2.44), accentMat);
  lStripe.position.set(-1.22, 1.76, 0); lowHouse.add(lStripe);
  scene.add(lowHouse);
}

// ============================================================================
// World-Space VR Scoreboard Panel
// ============================================================================
const vrHudCanvas = document.createElement('canvas');
vrHudCanvas.width = 512;
vrHudCanvas.height = 360;
const vrHudCtx = vrHudCanvas.getContext('2d');
const vrHudTex = new THREE.CanvasTexture(vrHudCanvas);
vrHudTex.colorSpace = THREE.SRGBColorSpace;

const vrBoardGroup = new THREE.Group();
{
  const boardGroup = vrBoardGroup;
  boardGroup.position.set(1.58, 1.18, -2.55);
  boardGroup.rotation.y = -0.52;
  const post = new THREE.Mesh(new THREE.BoxGeometry(0.09, 1.5, 0.09), new THREE.MeshLambertMaterial({ color: 0x3f2d1d }));
  post.position.set(0, -0.58, -0.04); boardGroup.add(post);
  const frame = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.68, 0.05), new THREE.MeshLambertMaterial({ color: 0x102732 }));
  boardGroup.add(frame);
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.88, 0.62), new THREE.MeshBasicMaterial({ map: vrHudTex }));
  screen.position.z = 0.028; boardGroup.add(screen);
  scene.add(boardGroup);
}

// ============================================================================
// Over-Under Sporting Shotgun Model
// ============================================================================
function buildShotgun() {
  const gun = new THREE.Group();
  const walnutMat = new THREE.MeshLambertMaterial({ color: 0x5c361e });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x22292e, metalness: 0.65, roughness: 0.35 });
  const receiverMat = new THREE.MeshStandardMaterial({ color: 0x364149, metalness: 0.55, roughness: 0.4 });
  const beadMat = new THREE.MeshBasicMaterial({ color: 0xff5a1f });
  const brassMat = new THREE.MeshBasicMaterial({ color: 0xe6c15c });

  const stock = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.082, 0.32), walnutMat);
  stock.position.set(0, -0.036, 0.21); stock.rotation.x = 0.12; gun.add(stock);

  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.058, 0.12), walnutMat);
  grip.position.set(0, -0.02, 0.06); grip.rotation.x = 0.28; gun.add(grip);

  const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.064, 0.16), receiverMat);
  receiver.position.set(0, 0.005, -0.04); gun.add(receiver);

  const forend = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.042, 0.25), walnutMat);
  forend.position.set(0, -0.015, -0.25); gun.add(forend);

  const barrelGeo = new THREE.CylinderGeometry(0.0115, 0.0125, 0.74, 12);
  barrelGeo.rotateX(Math.PI / 2);
  const topBarrel = new THREE.Mesh(barrelGeo, steelMat);
  topBarrel.position.set(0, 0.021, -0.46); gun.add(topBarrel);
  const botBarrel = new THREE.Mesh(barrelGeo, steelMat);
  botBarrel.position.set(0, -0.003, -0.46); gun.add(botBarrel);

  const rib = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.007, 0.73), steelMat);
  rib.position.set(0, 0.035, -0.46); gun.add(rib);

  const midBead = new THREE.Mesh(new THREE.SphereGeometry(0.0032, 8, 8), brassMat);
  midBead.position.set(0, 0.041, -0.44); gun.add(midBead);
  const frontBead = new THREE.Mesh(new THREE.SphereGeometry(0.0058, 10, 10), beadMat);
  frontBead.position.set(0, 0.043, -0.822); gun.add(frontBead);

  const pipGeo = new THREE.SphereGeometry(0.0048, 8, 8);
  const pip0Mat = new THREE.MeshBasicMaterial({ color: 0xff632d });
  const pip1Mat = new THREE.MeshBasicMaterial({ color: 0xff632d });
  const pip0 = new THREE.Mesh(pipGeo, pip0Mat); pip0.position.set(-0.011, 0.04, -0.02);
  const pip1 = new THREE.Mesh(pipGeo, pip1Mat); pip1.position.set(0.011, 0.04, -0.02);
  gun.add(pip0, pip1);

  const muzzle = new THREE.Object3D();
  muzzle.position.set(0, 0.016, -0.84);
  gun.add(muzzle);

  const flashGeo = new THREE.ConeGeometry(0.075, 0.24, 7);
  flashGeo.rotateX(-Math.PI / 2);
  const flashMat = new THREE.MeshBasicMaterial({
    color: 0xffd27a, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false
  });
  const muzzleFlash = new THREE.Mesh(flashGeo, flashMat);
  muzzleFlash.position.set(0, 0.016, -0.94);
  muzzleFlash.visible = false;
  gun.add(muzzleFlash);

  return { root: gun, muzzle, muzzleFlash, pipMats: [pip0Mat, pip1Mat] };
}

const shotgunMount = new THREE.Group();
const shotgun = buildShotgun();
shotgunMount.add(shotgun.root);
scene.add(shotgunMount);

// ============================================================================
// WebXR Controllers and two-handed shotgun
// ============================================================================
const HAND_STORAGE_KEY = 'clifftop_handedness_v1';
const handToggleBtn = document.getElementById('handToggleBtn');
let dominantHand = 'right';
try {
  if (localStorage.getItem(HAND_STORAGE_KEY) === 'left') dominantHand = 'left';
} catch (_) {}

const controllers = [renderer.xr.getController(0), renderer.xr.getController(1)];
const controllerMeta = [
  { handedness: null, inputSource: null, prevButtons: [] },
  { handedness: null, inputSource: null, prevButtons: [] }
];

function otherHand(hand) { return hand === 'left' ? 'right' : 'left'; }

function makeLabel(width, height) {
  const cv = document.createElement('canvas');
  cv.width = 512; cv.height = 128;
  const ctx = cv.getContext('2d');
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map: tex, transparent: true, depthTest: false, depthWrite: false
  }));
  sprite.scale.set(width, height, 1);
  sprite.renderOrder = 10;
  let previous = '';
  return {
    sprite,
    set(text, color = '#ffffff') {
      const key = text + color;
      if (key === previous) return;
      previous = key;
      ctx.clearRect(0, 0, 512, 128);
      ctx.fillStyle = 'rgba(12,32,43,0.88)';
      ctx.fillRect(0, 8, 512, 112);
      ctx.fillStyle = color;
      ctx.font = '700 44px Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, 256, 65, 488);
      tex.needsUpdate = true;
    }
  };
}

// Procedural gloved hands work without downloading controller models.
function buildHand(hand) {
  const root = new THREE.Group();
  const side = hand === 'left' ? -1 : 1;
  const tint = hand === 'left' ? 0x48c6d9 : 0xff8a4c;
  const mat = new THREE.MeshLambertMaterial({ color: tint, emissive: tint, emissiveIntensity: 0.18 });
  const cuffMat = new THREE.MeshLambertMaterial({ color: 0x263944 });
  function part(geo, material, x, y, z, sx = 1, sy = 1, sz = 1) {
    const m = new THREE.Mesh(geo, material);
    m.position.set(x * side, y, z);
    m.scale.set(sx, sy, sz);
    root.add(m);
    return m;
  }
  const ball = new THREE.SphereGeometry(1, 10, 8);
  part(ball, mat, 0.006, -0.035, 0.025, 0.038, 0.025, 0.052);
  part(ball, cuffMat, 0.009, -0.048, 0.087, 0.032, 0.029, 0.041);
  for (let i = 0; i < 4; i++) {
    const f = part(ball, mat, -0.004 + i * 0.004, -0.027 + (i === 0 ? 0.004 : 0), -0.012 + i * 0.021, 0.047 - i * 0.004, 0.013, 0.012);
    f.rotation.z = -side * 0.25;
  }
  const thumb = part(ball, mat, -0.035, -0.006, -0.005, 0.014, 0.014, 0.039);
  thumb.rotation.y = side * 0.35;
  const ring = part(new THREE.TorusGeometry(0.052, 0.007, 6, 20), cuffMat, 0.018, -0.012, 0.035);
  ring.rotation.x = Math.PI / 2;
  root.rotation.x = -0.26;
  root.visible = false;
  return root;
}

const handVisuals = {
  left: buildHand('left'),
  right: buildHand('right')
};
scene.add(handVisuals.left, handVisuals.right);

const forendCue = new THREE.Group();
forendCue.position.set(0, -0.015, -0.32);
const cueMat = new THREE.MeshBasicMaterial({
  color: 0x48c6d9, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide
});
for (const z of [-0.13, 0, 0.13]) {
  const ring = new THREE.Mesh(new THREE.TorusGeometry(z === 0 ? 0.044 : 0.033, 0.004, 6, 24), cueMat);
  ring.position.z = z;
  forendCue.add(ring);
}
const cueSleeve = new THREE.Mesh(
  new THREE.CylinderGeometry(0.032, 0.032, 0.28, 12, 1, true),
  new THREE.MeshBasicMaterial({ color: 0x48c6d9, transparent: true, opacity: 0.18, depthWrite: false, side: THREE.DoubleSide })
);
cueSleeve.rotation.x = Math.PI / 2;
forendCue.add(cueSleeve);
const cueLabel = makeLabel(0.24, 0.06);
cueLabel.sprite.position.set(0, -0.10, -0.22);
forendCue.add(cueLabel.sprite);
forendCue.visible = false;
shotgunMount.add(forendCue);

// World-space handedness switch, available throughout a VR session.
const vrHandCanvas = document.createElement('canvas');
vrHandCanvas.width = 512;
vrHandCanvas.height = 144;
const vrHandCtx = vrHandCanvas.getContext('2d');
const vrHandTex = new THREE.CanvasTexture(vrHandCanvas);
vrHandTex.colorSpace = THREE.SRGBColorSpace;
const vrHandPanel = new THREE.Mesh(
  new THREE.PlaneGeometry(0.88, 0.2475),
  new THREE.MeshBasicMaterial({ map: vrHandTex, side: THREE.DoubleSide })
);
vrHandPanel.position.set(0, 0.49, 0.03);
vrHandPanel.visible = false;
vrBoardGroup.add(vrHandPanel);

const menuRaycaster = new THREE.Raycaster();
const menuPointers = controllers.map((ctrl) => {
  const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -1)]);
  const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0xffb484, transparent: true, opacity: 0.85 }));
  line.visible = false;
  line.frustumCulled = false;
  ctrl.add(line);
  return line;
});

let handPanelDrawKey = '';
function drawHandPanel(hovered = false) {
  const key = dominantHand + hovered;
  if (key === handPanelDrawKey) return;
  handPanelDrawKey = key;
  const c = vrHandCtx;
  c.fillStyle = hovered ? '#f64b19' : '#102732';
  c.fillRect(0, 0, 512, 144);
  c.strokeStyle = '#ff8a4c';
  c.lineWidth = 5;
  c.strokeRect(3, 3, 506, 138);
  c.textAlign = 'center';
  c.fillStyle = '#ffffff';
  c.font = '700 38px Arial, sans-serif';
  c.fillText((dominantHand === 'left' ? 'LEFT-HANDED' : 'RIGHT-HANDED') + '  |  SWITCH', 256, 59);
  c.fillStyle = '#d6e6ec';
  c.font = '600 25px Arial, sans-serif';
  c.fillText('Point + trigger, or press a thumbstick', 256, 108);
  vrHandTex.needsUpdate = true;
}

let twoHandBlend = 0;
let twoHandEngaged = false;
let previousTriggerIndex = null;

function setDominantHand(hand) {
  dominantHand = hand === 'left' ? 'left' : 'right';
  try { localStorage.setItem(HAND_STORAGE_KEY, dominantHand); } catch (_) {}
  twoHandBlend = 0;
  twoHandEngaged = false;
  previousTriggerIndex = null;
  refreshHandedness();
}

function refreshHandedness() {
  handToggleBtn.textContent = dominantHand === 'left' ? 'VR controls: Left-handed' : 'VR controls: Right-handed';
  handToggleBtn.setAttribute('aria-label', handToggleBtn.textContent + '. Switch to ' + otherHand(dominantHand) + '-handed');
  handToggleBtn.title = 'Switch to ' + otherHand(dominantHand) + '-handed VR controls';
  drawHandPanel();
}

handToggleBtn.addEventListener('click', () => {
  setDominantHand(otherHand(dominantHand));
});
refreshHandedness();

function controllerAvailable(idx) {
  return idx !== null && idx !== undefined && Boolean(controllerMeta[idx].inputSource) && controllers[idx].visible;
}

function findHand(hand) {
  for (let i = 0; i < controllers.length; i++) {
    if (controllerMeta[i].handedness === hand && controllerMeta[i].inputSource) return i;
  }
  return null;
}

function getTriggerControllerIndex() {
  const preferred = findHand(dominantHand);
  if (preferred !== null && controllerAvailable(preferred)) return preferred;
  for (let i = 0; i < controllers.length; i++) {
    if (controllerAvailable(i)) return i;
  }
  return preferred;
}

function getSupportControllerIndex(triggerIdx) {
  if (triggerIdx === null) return null;
  for (let i = 0; i < controllers.length; i++) {
    if (i !== triggerIdx && controllerAvailable(i)) return i;
  }
  return null;
}

function handPanelHit(idx) {
  if (!state.isVR || !vrHandPanel.visible || !controllerAvailable(idx)) return null;
  vrHandPanel.updateWorldMatrix(true, false);
  controllers[idx].updateWorldMatrix(true, false);
  const origin = controllers[idx].getWorldPosition(new THREE.Vector3());
  const direction = new THREE.Vector3(0, 0, -1).applyQuaternion(controllers[idx].getWorldQuaternion(new THREE.Quaternion()));
  menuRaycaster.set(origin, direction);
  return menuRaycaster.intersectObject(vrHandPanel, false)[0] || null;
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
    if (handPanelHit(idx)) {
      setDominantHand(otherHand(dominantHand));
      pulseController(idx, 0.35, 40);
      updateShotgunTransform(0);
      return;
    }
    if (state.isVR) updateShotgunTransform(0);
    handleVRTrigger();
  });
});

function pulseController(idx, intensity, durationMs) {
  if (idx === null || idx === undefined) return;
  const src = controllerMeta[idx].inputSource;
  const gp = src && src.gamepad;
  if (!gp) return;
  try {
    if (gp.hapticActuators && gp.hapticActuators.length > 0) {
      gp.hapticActuators[0].pulse(intensity, durationMs);
    } else if (gp.vibrationActuator && gp.vibrationActuator.playEffect) {
      gp.vibrationActuator.playEffect('dual-rumble', {
        duration: durationMs, strongMagnitude: intensity, weakMagnitude: intensity
      }).catch(() => {});
    }
  } catch (_) {}
}

function pulseHaptics(intensity, durationMs) {
  const idx = getTriggerControllerIndex();
  pulseController(idx, intensity, durationMs);
  if (twoHandBlend > 0.05) {
    pulseController(getSupportControllerIndex(idx), intensity * 0.65, durationMs);
  }
}

function hideVRHands() {
  handVisuals.left.visible = false;
  handVisuals.right.visible = false;
  forendCue.visible = false;
  vrHandPanel.visible = false;
  menuPointers.forEach((line) => { line.visible = false; });
  twoHandBlend = 0;
  twoHandEngaged = false;
  previousTriggerIndex = null;
}

// ============================================================================
// Clays, Shot Clouds, Fragments & Dust Puffs
// ============================================================================
const clayTopGeo = new THREE.CylinderGeometry(0.125, 0.148, 0.042, 16);
const clayTopMat = new THREE.MeshLambertMaterial({ color: 0xff5a1f, emissive: 0x3a1000 });
const clayBotGeo = new THREE.CylinderGeometry(0.135, 0.135, 0.014, 14);
const clayBotMat = new THREE.MeshLambertMaterial({ color: 0x1a1e22 });

function createClayMesh() {
  const g = new THREE.Group();
  const top = new THREE.Mesh(clayTopGeo, clayTopMat);
  const bot = new THREE.Mesh(clayBotGeo, clayBotMat);
  bot.position.y = -0.022;
  g.add(top, bot);
  return g;
}

const shardGeo = new THREE.TetrahedronGeometry(0.055, 0);
const shardMat = new THREE.MeshLambertMaterial({ color: 0xff5a1f, emissive: 0x2b0a00 });
const dustGeo = new THREE.SphereGeometry(0.14, 7, 6);
const tracerGeo = new THREE.SphereGeometry(0.045, 6, 5);
const tracerMat = new THREE.MeshBasicMaterial({ color: 0xffe4b3, transparent: true, opacity: 0.7 });

const activeClays = [];
const activeShots = [];
const activeShards = [];
const activeDust = [];
const activeSmoke = [];

function spawnClay(origin, velocity) {
  const mesh = createClayMesh();
  mesh.position.copy(origin);
  scene.add(mesh);
  activeClays.push({
    mesh,
    pos: origin.clone(),
    vel: velocity.clone(),
    age: 0,
    spin: (Math.random() > 0.5 ? 1 : -1) * (12 + Math.random() * 6)
  });
}

function spawnClayBreak(pos, inheritedVel) {
  for (let i = 0; i < 12; i++) {
    const m = new THREE.Mesh(shardGeo, shardMat);
    m.position.copy(pos);
    m.scale.setScalar(0.65 + Math.random() * 0.75);
    scene.add(m);
    const vel = inheritedVel.clone().multiplyScalar(0.45);
    vel.x += (Math.random() - 0.5) * 9.5;
    vel.y += (Math.random() - 0.3) * 8.5;
    vel.z += (Math.random() - 0.5) * 9.5;
    activeShards.push({
      mesh: m,
      vel,
      rot: new THREE.Vector3(Math.random() * 14, Math.random() * 14, Math.random() * 14),
      life: 1.1 + Math.random() * 0.5
    });
  }
  for (let i = 0; i < 7; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: i % 2 === 0 ? 0xff7a40 : 0xd9a07c,
      transparent: true, opacity: 0.65, depthWrite: false
    });
    const m = new THREE.Mesh(dustGeo, mat);
    m.position.copy(pos);
    m.position.x += (Math.random() - 0.5) * 0.25;
    m.position.y += (Math.random() - 0.5) * 0.25;
    m.position.z += (Math.random() - 0.5) * 0.25;
    scene.add(m);
    activeDust.push({
      mesh: m, mat,
      vel: new THREE.Vector3((Math.random() - 0.5) * 2.2, 0.5 + Math.random() * 1.4, (Math.random() - 0.5) * 2.2),
      life: 0.55 + Math.random() * 0.25, maxLife: 0.75
    });
  }
}

function spawnMuzzleSmoke(pos, dir) {
  for (let i = 0; i < 3; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: 0xdce4e8, transparent: true, opacity: 0.32, depthWrite: false
    });
    const m = new THREE.Mesh(dustGeo, mat);
    m.position.copy(pos).addScaledVector(dir, 0.08 + i * 0.06);
    m.scale.setScalar(0.35);
    scene.add(m);
    activeSmoke.push({
      mesh: m, mat,
      vel: dir.clone().multiplyScalar(1.4 + i * 0.4).add(new THREE.Vector3((Math.random() - 0.5) * 0.5, 0.45, (Math.random() - 0.5) * 0.5)),
      life: 0.45, maxLife: 0.45
    });
  }
}

function clearDynamicEntities() {
  while (activeClays.length) scene.remove(activeClays.pop().mesh);
  while (activeShots.length) { const s = activeShots.pop(); if (s.tracer) scene.remove(s.tracer); }
  while (activeShards.length) scene.remove(activeShards.pop().mesh);
  while (activeDust.length) { const d = activeDust.pop(); scene.remove(d.mesh); d.mat.dispose(); }
  while (activeSmoke.length) { const s = activeSmoke.pop(); scene.remove(s.mesh); s.mat.dispose(); }
}

// ============================================================================
// Game State & Mode Logic
// ============================================================================
const state = {
  mode: 'trap',
  phase: 'start',
  score: 0,
  claysLaunched: 0,
  shotsFired: 0,
  streak: 0,
  bestStreak: 0,
  shells: 2,
  reloadTimer: 0,
  recoil: 0,
  flashTimer: 0,
  waitingForPull: false,
  autoPullTimer: 0,
  flurryTimeLeft: 60,
  flurryNextSpawn: 0,
  skeetSeq: [],
  skeetIdx: 0,
  station: 1,
  lastCallout: 'Ready — call Pull!',
  aimAid: true,
  isVR: false,
  aimYaw: 0,
  aimPitch: 0.14,
  touchDragging: false,
  touchMoved: false,
  lastTouchX: 0,
  lastTouchY: 0
};

let flashHideTimeout = null;
function showFlash(text, kind = '') {
  flashEl.textContent = text;
  flashEl.className = 'show' + (kind ? ' ' + kind : '');
  clearTimeout(flashHideTimeout);
  flashHideTimeout = setTimeout(() => { flashEl.className = ''; }, 850);
}

function selectMode(modeId) {
  if (!MODES[modeId]) return;
  state.mode = modeId;
  const m = MODES[modeId];
  descEl.textContent = m.desc;
  const best = highScores[modeId] || 0;
  bestLineEl.textContent = best > 0
    ? (m.timed ? ('Best score: ' + best + ' hits') : ('Best score: ' + best + ' / ' + m.totalClays))
    : 'Best score: —';
  modePills.forEach((p) => p.classList.toggle('selected', p.dataset.mode === modeId));
  updateVRBoard();
}

function updateShellIndicators() {
  shell0El.classList.toggle('spent', state.shells < 1);
  shell1El.classList.toggle('spent', state.shells < 2);
  shotgun.pipMats[0].color.setHex(state.shells >= 1 ? 0xff632d : 0x222c33);
  shotgun.pipMats[1].color.setHex(state.shells >= 2 ? 0xff632d : 0x222c33);
}

function updateHUD() {
  const m = MODES[state.mode];
  modeHudEl.textContent = m.short + (state.mode === 'skeet' ? (' · ST ' + state.station) : '');
  scoreEl.textContent = String(state.score);
  outEl.textContent = m.timed ? 'pts' : ('/ ' + m.totalClays);
  if (m.timed) {
    subLabelEl.textContent = 'TIME';
    timerValEl.textContent = Math.max(0, Math.ceil(state.flurryTimeLeft)) + 's';
  } else {
    subLabelEl.textContent = 'CLAY';
    timerValEl.textContent = state.claysLaunched + ' / ' + m.totalClays;
  }
  statusRowEl.textContent = state.lastCallout;
  const best = highScores[state.mode] || 0;
  bestHudEl.textContent = m.timed ? ('Best: ' + best + ' hits') : ('Best: ' + best + ' / ' + m.totalClays);
  pullBtn.hidden = m.timed || !state.waitingForPull;
  updateShellIndicators();
  updateVRBoard();
}

function updateVRBoard() {
  const c = vrHudCtx;
  const w = vrHudCanvas.width;
  const h = vrHudCanvas.height;
  const m = MODES[state.mode];

  c.fillStyle = '#0c202b';
  c.fillRect(0, 0, w, h);
  c.fillStyle = '#f64b19';
  c.fillRect(0, 0, w, 10);

  c.fillStyle = '#ffffff';
  c.font = 'italic 900 34px Arial, sans-serif';
  c.fillText('CLIFF', 24, 54);
  c.fillStyle = '#ff632d';
  c.fillText('TOP', 120, 54);

  c.fillStyle = '#9bb5c0';
  c.font = '700 20px Arial, sans-serif';
  c.textAlign = 'right';
  c.fillText(m.name.toUpperCase(), w - 24, 50);
  c.textAlign = 'left';

  c.fillStyle = 'rgba(255,255,255,0.16)';
  c.fillRect(24, 72, w - 48, 2);

  if (state.phase === 'start') {
    c.fillStyle = '#ffffff';
    c.font = '700 28px Arial, sans-serif';
    c.fillText('MAYO COAST CLAYS', 24, 126);
    c.fillStyle = '#cfe0e7';
    c.font = '600 21px Arial, sans-serif';
    c.fillText('Mode: ' + m.name + (m.timed ? ' (60s)' : ' (25 clays)'), 24, 172);
    c.fillStyle = '#ffb484';
    const best = highScores[state.mode] || 0;
    c.fillText('Best: ' + (m.timed ? best + ' hits' : best + ' / ' + m.totalClays), 24, 210);
    c.fillStyle = '#ff632d';
    c.font = '700 22px Arial, sans-serif';
    c.fillText('TRIGGER / A — Start Round', 24, 276);
    c.fillStyle = '#a9c2cb';
    c.font = '600 19px Arial, sans-serif';
    c.fillText('B / Y — Switch Mode', 24, 312);
  } else {
    c.fillStyle = '#ffffff';
    c.font = '900 76px Arial, sans-serif';
    c.fillText(String(state.score), 24, 162);
    c.fillStyle = '#8faab5';
    c.font = '700 30px Arial, sans-serif';
    c.fillText(m.timed ? 'HITS' : '/ ' + m.totalClays, 136, 160);

    c.textAlign = 'right';
    c.fillStyle = '#9bb5c0';
    c.font = '700 18px Arial, sans-serif';
    c.fillText(m.timed ? 'TIME LEFT' : (state.mode === 'skeet' ? 'STATION ' + state.station : 'CLAYS'), w - 24, 114);
    c.fillStyle = '#ffb484';
    c.font = '900 42px Arial, sans-serif';
    c.fillText(m.timed ? Math.max(0, Math.ceil(state.flurryTimeLeft)) + 's' : state.claysLaunched + '/' + m.totalClays, w - 24, 160);
    c.textAlign = 'left';

    c.fillStyle = '#9bb5c0';
    c.font = '700 18px Arial, sans-serif';
    c.fillText('SHELLS', 24, 218);
    for (let i = 0; i < 2; i++) {
      c.fillStyle = i < state.shells ? '#ff632d' : '#2a3d47';
      c.fillRect(112 + i * 58, 198, 44, 22);
      c.fillStyle = i < state.shells ? '#e6b85c' : '#4a5a62';
      c.fillRect(112 + i * 58, 198, 11, 22);
    }

    c.fillStyle = '#153240';
    c.fillRect(24, 242, w - 48, 52);
    c.fillStyle = '#ffffff';
    c.font = '700 24px Arial, sans-serif';
    c.fillText(state.lastCallout, 38, 276);

    c.fillStyle = '#9bb5c0';
    c.font = '600 18px Arial, sans-serif';
    const footer = state.phase === 'results'
      ? 'TRIGGER / A — Play Again   ·   B — Menu'
      : 'A — Pull!   ·   B — Return to Start';
    c.fillText(footer, 24, 334);
  }

  vrHudTex.needsUpdate = true;
}

function startRound() {
  audio.unlock();
  if (dialog.open) dialog.close();
  clearDynamicEntities();

  state.phase = 'playing';
  state.score = 0;
  state.claysLaunched = 0;
  state.shotsFired = 0;
  state.streak = 0;
  state.bestStreak = 0;
  state.shells = 2;
  state.reloadTimer = 0;
  state.waitingForPull = false;
  state.autoPullTimer = 0;
  state.flurryTimeLeft = MODES.flurry.duration;
  state.flurryNextSpawn = 0.8;
  state.skeetSeq = buildSkeetSequence();
  state.skeetIdx = 0;
  state.station = 1;
  state.lastCallout = state.mode === 'flurry' ? 'Flurry live!' : 'Ready — call Pull!';

  document.body.classList.add('live');
  if (state.mode !== 'flurry') {
    state.waitingForPull = true;
    state.autoPullTimer = 1.6;
  }

  updateHUD();
  showFlash(MODES[state.mode].name.toUpperCase() + ' — READY!', 'hit');
}

function returnToStart() {
  if (dialog.open) dialog.close();
  clearDynamicEntities();
  state.phase = 'start';
  state.waitingForPull = false;
  state.shells = 2;
  document.body.classList.remove('live');
  selectMode(state.mode);
  updateShellIndicators();
}

function finishRound() {
  state.phase = 'results';
  state.waitingForPull = false;
  const m = MODES[state.mode];
  const prevBest = highScores[state.mode] || 0;
  const isNewBest = state.score > prevBest && state.score > 0;
  if (isNewBest) {
    highScores[state.mode] = state.score;
    saveHighScores(highScores);
  }

  const acc = state.shotsFired > 0 ? Math.round((state.score / state.shotsFired) * 100) : 0;
  state.lastCallout = isNewBest ? ('NEW BEST: ' + state.score + '!') : ('Round complete: ' + state.score);
  updateHUD();

  if (!state.isVR) {
    newBestBadge.hidden = !isNewBest;
    dialogTitle.textContent = m.name + ' Complete';
    const scoreStr = m.timed ? String(state.score) : (state.score + ' / ' + m.totalClays);
    const bestStr = m.timed ? String(highScores[state.mode]) : (highScores[state.mode] + ' / ' + m.totalClays);
    dialogBody.innerHTML =
      '<p>Nice shooting on the Mayo cliffs. Here is your scorecard:</p>' +
      '<div class="stat-grid">' +
      '<div class="stat-card"><small>Score</small><b>' + scoreStr + '</b></div>' +
      '<div class="stat-card"><small>Accuracy</small><b>' + acc + '%</b></div>' +
      '<div class="stat-card"><small>Best Streak</small><b>' + state.bestStreak + '</b></div>' +
      '</div>' +
      '<p style="font-size:13px;color:#9bb5c0;margin-bottom:0">Personal best (' + m.name + '): <strong style="color:#ffb484">' + bestStr + '</strong></p>';
    dialogPrimary.textContent = 'Play Again';
    dialogSecondary.textContent = 'Return to Start';
    dialogPrimary.onclick = () => startRound();
    dialogSecondary.onclick = () => returnToStart();
    if (!dialog.open) dialog.showModal();
  } else {
    showFlash('ROUND DONE — ' + state.score, 'hit');
  }
}

// ============================================================================
// Trap, Skeet & Flurry Launchers
// ============================================================================
function launchTrapClay() {
  const angleH = (Math.random() - 0.5) * 1.12;
  const elev = 0.34 + Math.random() * 0.26;
  const speed = 23.5 + Math.random() * 4.5;
  const vx = Math.sin(angleH) * Math.cos(elev) * speed;
  const vy = Math.sin(elev) * speed;
  const vz = -Math.cos(angleH) * Math.cos(elev) * speed;
  spawnClay(TRAP_ORIGINS.center, new THREE.Vector3(vx, vy, vz));
  state.claysLaunched++;
}

function launchSkeetFrom(house, station) {
  const crossZ = -15.5 - (station - 3) * 1.2 + (Math.random() - 0.5) * 2.2;
  const crossY = 5.4 + (Math.random() - 0.5) * 1.4;
  const origin = house === 'high' ? TRAP_ORIGINS.high : TRAP_ORIGINS.low;
  const flightTime = 1.05 + Math.random() * 0.14;
  const vx = (0 - origin.x) / flightTime * 1.08;
  const vz = (crossZ - origin.z) / flightTime;
  const vy = (crossY - origin.y + 0.5 * 7.6 * flightTime * flightTime) / flightTime;
  spawnClay(origin, new THREE.Vector3(vx, vy, vz));
  state.claysLaunched++;
}

function triggerPull() {
  if (state.phase !== 'playing' || state.mode === 'flurry' || !state.waitingForPull) return;
  state.waitingForPull = false;
  state.autoPullTimer = 0;
  state.shells = 2;
  state.reloadTimer = 0;
  audio.playPull(true);

  if (state.mode === 'trap') {
    launchTrapClay();
    state.lastCallout = 'PULL! Clay ' + state.claysLaunched + ' of ' + MODES.trap.totalClays;
  } else if (state.mode === 'skeet') {
    const item = state.skeetSeq[state.skeetIdx++];
    state.station = item.station;
    if (item.type === 'double') {
      launchSkeetFrom('high', item.station);
      launchSkeetFrom('low', item.station);
      state.lastCallout = 'PULL! Station ' + item.station + ' Double!';
      showFlash('DOUBLE!', 'hit');
    } else {
      launchSkeetFrom(item.type, item.station);
      state.lastCallout = 'PULL! Station ' + item.station + ' ' + (item.type === 'high' ? 'High' : 'Low');
    }
  }
  updateHUD();
}

function spawnFlurryWave() {
  const isDouble = Math.random() < 0.45;
  const choices = ['center', 'high', 'low'];
  const first = choices[Math.floor(Math.random() * choices.length)];
  audio.playPull(false);

  const fireOne = (kind) => {
    if (kind === 'center') launchTrapClay();
    else launchSkeetFrom(kind, 1 + Math.floor(Math.random() * 5));
  };
  fireOne(first);
  if (isDouble) {
    const other = choices.filter((c) => c !== first)[Math.floor(Math.random() * 2)];
    fireOne(other);
    state.lastCallout = 'FLURRY DOUBLE!';
  } else {
    state.lastCallout = 'PULL!';
  }
  updateHUD();
}

// ============================================================================
// Firing & Shotgun Spread Ballistics
// ============================================================================
const _muzzlePos = new THREE.Vector3();
const _muzzleQuat = new THREE.Quaternion();
const _muzzleDir = new THREE.Vector3();

function fireShotgun() {
  if (state.phase !== 'playing') return;
  if (state.shells <= 0) {
    audio.playDryClick();
    return;
  }

  state.shells--;
  state.shotsFired++;
  state.recoil = 1.0;
  state.flashTimer = 0.055;
  shotgun.muzzleFlash.visible = true;
  shotgun.muzzleFlash.rotation.z = Math.random() * Math.PI * 2;

  shotgunMount.updateMatrixWorld(true);
  shotgun.muzzle.getWorldPosition(_muzzlePos);
  shotgun.muzzle.getWorldQuaternion(_muzzleQuat);
  _muzzleDir.set(0, 0, -1).applyQuaternion(_muzzleQuat).normalize();

  audio.playShot();
  pulseHaptics(0.88, 70);
  spawnMuzzleSmoke(_muzzlePos, _muzzleDir);

  const tracer = new THREE.Mesh(tracerGeo, tracerMat);
  tracer.position.copy(_muzzlePos);
  scene.add(tracer);

  activeShots.push({
    origin: _muzzlePos.clone(),
    dir: _muzzleDir.clone(),
    dist: 0,
    prevDist: 0,
    speed: 165,
    maxDist: 78,
    hits: 0,
    tracer
  });

  if (state.mode === 'flurry' && state.shells === 0) {
    state.reloadTimer = 0.55;
    state.lastCallout = 'Reloading...';
  }
  updateHUD();
}

function handleVRTrigger() {
  if (state.phase === 'start' || state.phase === 'results') { startRound(); return; }
  if (state.waitingForPull) { triggerPull(); return; }
  fireShotgun();
}

// ============================================================================
// Desktop, Touch & Keyboard Controls
// ============================================================================
function updateDesktopAimFromPointer(clientX, clientY) {
  const nx = (clientX / window.innerWidth) * 2 - 1;
  const ny = (clientY / window.innerHeight) * 2 - 1;
  state.aimYaw = THREE.MathUtils.clamp(-nx * 0.85, -1.05, 1.05);
  state.aimPitch = THREE.MathUtils.clamp(0.22 - ny * 0.52, -0.18, 0.82);
  reticleEl.style.left = clientX + 'px';
  reticleEl.style.top = clientY + 'px';
}

canvas.addEventListener('pointermove', (e) => {
  if (state.isVR || state.phase !== 'playing') return;
  if (e.pointerType === 'touch') {
    if (!state.touchDragging) return;
    const dx = e.clientX - state.lastTouchX;
    const dy = e.clientY - state.lastTouchY;
    if (Math.hypot(dx, dy) > 4) state.touchMoved = true;
    state.lastTouchX = e.clientX; state.lastTouchY = e.clientY;
    state.aimYaw = THREE.MathUtils.clamp(state.aimYaw - dx * 0.0045, -1.05, 1.05);
    state.aimPitch = THREE.MathUtils.clamp(state.aimPitch - dy * 0.0045, -0.18, 0.82);
  } else {
    updateDesktopAimFromPointer(e.clientX, e.clientY);
  }
});

canvas.addEventListener('pointerdown', (e) => {
  if (state.isVR) return;
  audio.unlock();
  if (state.phase !== 'playing') return;
  if (e.pointerType === 'touch') {
    state.touchDragging = true; state.touchMoved = false;
    state.lastTouchX = e.clientX; state.lastTouchY = e.clientY;
    updateDesktopAimFromPointer(e.clientX, e.clientY);
    return;
  }
  if (e.button === 2) { if (state.waitingForPull) triggerPull(); return; }
  if (e.button === 0) {
    updateDesktopAimFromPointer(e.clientX, e.clientY);
    if (state.waitingForPull) triggerPull(); else fireShotgun();
  }
});

canvas.addEventListener('pointerup', (e) => {
  if (e.pointerType === 'touch' && state.touchDragging) {
    state.touchDragging = false;
    if (!state.touchMoved && state.phase === 'playing') {
      if (state.waitingForPull) triggerPull(); else fireShotgun();
    }
  }
});

canvas.addEventListener('contextmenu', (e) => e.preventDefault());

window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  if (e.code === 'KeyA') toggleAimAid();
  else if (e.code === 'KeyM') toggleSound();
  else if (e.code === 'KeyP') { if (state.phase === 'playing' && state.waitingForPull) triggerPull(); }
  else if (e.code === 'Space') {
    if (state.phase === 'playing') {
      e.preventDefault();
      if (state.waitingForPull) triggerPull(); else fireShotgun();
    }
  } else if (e.code === 'Escape') {
    if (dialog.open) dialog.close(); else if (state.phase === 'playing') returnToStart();
  }
});

// ============================================================================
// UI Buttons & Dialogs
// ============================================================================
modePills.forEach((pill) => {
  pill.addEventListener('click', () => { audio.unlock(); selectMode(pill.dataset.mode); });
});
startBtn.addEventListener('click', () => startRound());
pullBtn.addEventListener('click', () => { audio.unlock(); triggerPull(); });
endBtn.addEventListener('click', () => returnToStart());

function toggleAimAid() {
  state.aimAid = !state.aimAid;
  document.body.classList.toggle('aid-on', state.aimAid);
  aidBtn.classList.toggle('active-toggle', state.aimAid);
}
aidBtn.addEventListener('click', toggleAimAid);

function toggleSound() {
  audio.unlock();
  audio.setMuted(!audio.muted);
  wavesEl.style.opacity = audio.muted ? '0.18' : '1';
  soundBtn.setAttribute('aria-label', audio.muted ? 'Unmute sound' : 'Mute sound');
}
soundBtn.addEventListener('click', toggleSound);

infoBtn.addEventListener('click', () => {
  newBestBadge.hidden = true;
  dialogTitle.textContent = 'Controls & Modes';
  dialogBody.innerHTML =
    '<p><strong>Meta Quest 2:</strong> Stand in the cliff-top box. The shotgun grip stays in your chosen trigger hand. Bring your other hand anywhere along the marked forend to aim with both hands; lower it to aim one-handed. <strong>Either trigger fires.</strong> Switch left-handed / right-handed on the start screen, by pointing at the panel above the VR scoreboard, or by pressing a thumbstick. Press <strong>A / X</strong> to call Pull or start, and <strong>B / Y</strong> to switch modes or return.</p>' +
    '<p><strong>Desktop &amp; Touch:</strong> Move the mouse (or drag) to aim and <strong>Click / Tap</strong> to fire. Press <strong>P</strong> or <strong>Space</strong> to call Pull, <strong>A</strong> to toggle the desktop aim aid, and <strong>Esc</strong> to return.</p>' +
    '<p><strong>Tip:</strong> Shot takes a split second to reach distant clays — swing ahead of crossing targets to lead your shot!</p>';
  dialogPrimary.textContent = 'Got it';
  dialogSecondary.textContent = state.phase === 'playing' ? 'Return to Start' : 'Start Round';
  dialogPrimary.onclick = () => dialog.close();
  dialogSecondary.onclick = () => { dialog.close(); if (state.phase === 'playing') returnToStart(); else startRound(); };
  dialog.showModal();
});

// ============================================================================
// WebXR Session Management
// ============================================================================
let xrSession = null;

async function checkVRSupport() {
  if (!navigator.xr || !navigator.xr.isSessionSupported) {
    vrLabel.textContent = 'VR Unavailable'; vrBtn.disabled = true; return;
  }
  try {
    const supported = await navigator.xr.isSessionSupported('immersive-vr');
    if (!supported) { vrLabel.textContent = 'VR Unavailable'; vrBtn.disabled = true; }
  } catch (_) {
    vrLabel.textContent = 'VR Unavailable'; vrBtn.disabled = true;
  }
}
checkVRSupport();

vrBtn.addEventListener('click', async () => {
  audio.unlock();
  if (xrSession) { await xrSession.end(); return; }
  if (!navigator.xr) return;
  try {
    const session = await navigator.xr.requestSession('immersive-vr', {
      optionalFeatures: ['local-floor', 'bounded-floor']
    });
    xrSession = session;
    state.isVR = true;
    document.body.classList.add('vr-active');
    renderer.xr.setReferenceSpaceType('local-floor');
    await renderer.xr.setSession(session);
    vrLabel.textContent = 'Exit VR';
    session.addEventListener('end', () => {
      xrSession = null; state.isVR = false; hideVRHands();
      document.body.classList.remove('vr-active'); vrLabel.textContent = 'Enter VR';
    });
    if (state.phase === 'start') startRound();
  } catch (_) {
    showFlash('Could not start VR', 'miss');
  }
});

function pollVRButtons() {
  for (let i = 0; i < 2; i++) {
    const src = controllerMeta[i].inputSource;
    const gp = src && src.gamepad;
    if (!gp || !gp.buttons) continue;
    const prev = controllerMeta[i].prevButtons;
    const pressedA = Boolean(gp.buttons[4] && gp.buttons[4].pressed);
    const pressedB = Boolean(gp.buttons[5] && gp.buttons[5].pressed);
    if (pressedA && !prev[4]) {
      audio.unlock();
      if (state.phase === 'start' || state.phase === 'results') startRound();
      else if (state.waitingForPull) triggerPull();
    }
    if (pressedB && !prev[5]) {
      audio.unlock();
      if (state.phase === 'start') {
        const nextIdx = (MODE_ORDER.indexOf(state.mode) + 1) % MODE_ORDER.length;
        selectMode(MODE_ORDER[nextIdx]);
      } else {
        returnToStart();
      }
    }
    // xr-standard gamepad: button 3 is the thumbstick press.
    const pressedStick = Boolean(gp.buttons[3] && gp.buttons[3].pressed);
    if (pressedStick && !prev[3]) {
      setDominantHand(otherHand(dominantHand));
      pulseController(i, 0.35, 40);
    }
    prev[3] = pressedStick;
    prev[4] = pressedA; prev[5] = pressedB;
  }
}

// ============================================================================
// Main Simulation & Render Loop
// ============================================================================
const _supportDir = new THREE.Vector3();
const _supportTarget = new THREE.Vector3();
const _forward = new THREE.Vector3();
const _gunUp = new THREE.Vector3();
const _rightPos = new THREE.Vector3();
const _rightQuat = new THREE.Quaternion();
const _leftPos = new THREE.Vector3();
const _aimTarget = new THREE.Vector3();
const _upVec = new THREE.Vector3(0, 1, 0);
const _lookMat = new THREE.Matrix4();
const _twoHandQuat = new THREE.Quaternion();
const _ergoPitch = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -0.26);
const _segA = new THREE.Vector3();
const _segB = new THREE.Vector3();
const _closest = new THREE.Vector3();

function closestPointOnSegment(a, b, p, out) {
  const ab = _segB.copy(b).sub(a);
  const lenSq = ab.lengthSq();
  if (lenSq < 1e-6) return out.copy(a);
  const t = THREE.MathUtils.clamp(_segA.copy(p).sub(a).dot(ab) / lenSq, 0, 1);
  return out.copy(a).addScaledVector(ab, t);
}

let lastTime = performance.now();

function updateShotgunTransform(dt) {
  state.recoil = Math.max(0, state.recoil - dt * 6.5);
  if (state.flashTimer > 0) {
    state.flashTimer -= dt;
    if (state.flashTimer <= 0) shotgun.muzzleFlash.visible = false;
  }
  const kickZ = state.recoil * 0.055;
  const kickPitch = state.recoil * 0.14;

  if (state.isVR) {
    const rIdx = getTriggerControllerIndex();
    const lIdx = getSupportControllerIndex(rIdx);
    handVisuals.left.visible = false;
    handVisuals.right.visible = false;
    controllers.forEach((ctrl, i) => {
      const hand = controllerMeta[i].handedness;
      const visual = handVisuals[hand];
      if (visual && controllerAvailable(i)) {
        ctrl.getWorldPosition(visual.position);
        ctrl.getWorldQuaternion(visual.quaternion);
        visual.rotateX(-0.26);
        visual.visible = true;
      }
    });

    shotgunMount.visible = controllerAvailable(rIdx);
    if (controllerAvailable(rIdx)) {
      controllers[rIdx].getWorldPosition(_rightPos);
      controllers[rIdx].getWorldQuaternion(_rightQuat);
      _rightQuat.multiply(_ergoPitch);
      shotgunMount.position.copy(_rightPos);
      if (previousTriggerIndex !== rIdx) {
        twoHandBlend = 0;
        twoHandEngaged = false;
        previousTriggerIndex = rIdx;
      }

      let engaged = false;
      if (lIdx !== null) {
        controllers[lIdx].getWorldPosition(_leftPos);
        _supportDir.copy(_leftPos).sub(_rightPos);
        const dist = _supportDir.length();
        if (dist > 0.0001) {
          _supportDir.divideScalar(dist);
          _forward.set(0, 0, -1).applyQuaternion(_rightQuat);
          const angle = Math.acos(THREE.MathUtils.clamp(_forward.dot(_supportDir), -1, 1));
          // A wide cone and slight hysteresis avoid needing precise placement.
          const maxAngle = THREE.MathUtils.degToRad(twoHandEngaged ? 90 : 80);
          engaged = dist >= (twoHandEngaged ? 0.09 : 0.12)
            && dist <= (twoHandEngaged ? 1.10 : 1.00)
            && angle <= maxAngle;
          if (engaged) {
            _gunUp.set(0, 1, 0).applyQuaternion(_rightQuat);
            if (Math.abs(_gunUp.dot(_supportDir)) > 0.98) {
              _gunUp.copy(_upVec);
              if (Math.abs(_gunUp.dot(_supportDir)) > 0.98) _gunUp.set(0, 0, -1);
            }
            _supportTarget.copy(_rightPos).add(_supportDir);
            _lookMat.lookAt(_rightPos, _supportTarget, _gunUp);
            _twoHandQuat.setFromRotationMatrix(_lookMat);
          }
        }
      }
      if (engaged && !twoHandEngaged) pulseController(lIdx, 0.25, 30);
      twoHandEngaged = engaged;
      const targetBlend = engaged ? 1 : 0;
      twoHandBlend += (targetBlend - twoHandBlend) * (1 - Math.exp(-dt * 14));
      if (Math.abs(targetBlend - twoHandBlend) < 0.001) twoHandBlend = targetBlend;

      shotgunMount.quaternion.copy(_rightQuat);
      if (twoHandBlend > 0) {
        const smooth = twoHandBlend * twoHandBlend * (3 - 2 * twoHandBlend);
        shotgunMount.quaternion.slerp(_twoHandQuat, smooth);
      }

      forendCue.visible = true;
      const supportIdx = lIdx;
      const supportName = supportIdx !== null
        ? controllerMeta[supportIdx].handedness
        : otherHand(controllerMeta[rIdx].handedness);
      const cueColor = engaged ? 0x65e39a : (supportName === 'left' ? 0x48c6d9 : 0xff8a4c);
      cueMat.color.setHex(cueColor);
      cueSleeve.material.color.setHex(cueColor);
      cueMat.opacity = engaged ? 0.40 : 0.85;
      cueLabel.sprite.visible = !engaged;
      cueLabel.set('Place ' + (supportName || 'support').toUpperCase() + ' hand here');
    } else {
      forendCue.visible = false;
      twoHandBlend = 0;
      twoHandEngaged = false;
    }

    vrHandPanel.visible = true;
    let hovered = false;
    controllers.forEach((ctrl, i) => {
      const hit = handPanelHit(i);
      const line = menuPointers[i];
      line.visible = Boolean(hit);
      if (hit) {
        hovered = true;
        line.scale.z = hit.distance;
      }
    });
    drawHandPanel(hovered);
  } else {
    shotgunMount.visible = true;
    const handSide = dominantHand === 'left' ? -1 : 1;
    if (state.phase === 'playing') {
      camera.rotation.order = 'YXZ';
      camera.rotation.y = THREE.MathUtils.lerp(camera.rotation.y, state.aimYaw * 0.65, Math.min(1, dt * 12));
      camera.rotation.x = THREE.MathUtils.lerp(camera.rotation.x, state.aimPitch * 0.65, Math.min(1, dt * 12));
      shotgunMount.position.set(0.18 * handSide, 1.44, -0.18);
      shotgunMount.rotation.order = 'YXZ';
      shotgunMount.rotation.y = state.aimYaw;
      shotgunMount.rotation.x = state.aimPitch;
    } else {
      const t = performance.now() * 0.00025;
      camera.rotation.order = 'YXZ';
      camera.rotation.y = Math.sin(t) * 0.14;
      camera.rotation.x = 0.04 + Math.cos(t * 0.7) * 0.025;
      shotgunMount.position.set(0.24 * handSide, 1.32, -0.25);
      shotgunMount.rotation.order = 'YXZ';
      shotgunMount.rotation.y = Math.sin(t) * 0.12 - 0.08;
      shotgunMount.rotation.x = -0.05;
    }
  }
  // Keep the VR grip anchored in the trigger hand, including during recoil.
  shotgun.root.position.set(0, 0, state.isVR ? 0 : kickZ);
  shotgun.root.rotation.x = kickPitch;
}

function updateSimulation(dt) {
  oceanMat.uniforms.uTime.value += dt;
  if (state.isVR) pollVRButtons();
  updateShotgunTransform(dt);

  if (state.phase === 'playing') {
    if (state.reloadTimer > 0) {
      state.reloadTimer -= dt;
      if (state.reloadTimer <= 0) {
        state.shells = 2;
        audio.playReload();
        state.lastCallout = 'Loaded!';
        updateHUD();
      }
    }
    if (state.mode === 'flurry') {
      state.flurryTimeLeft -= dt;
      if (state.flurryTimeLeft <= 0) {
        state.flurryTimeLeft = 0;
        if (activeClays.length === 0) finishRound();
      } else {
        state.flurryNextSpawn -= dt;
        if (state.flurryNextSpawn <= 0 && activeClays.length < 4) {
          spawnFlurryWave();
          state.flurryNextSpawn = 1.85 + Math.random() * 0.75;
        }
      }
      timerValEl.textContent = Math.max(0, Math.ceil(state.flurryTimeLeft)) + 's';
    } else if (state.waitingForPull && state.autoPullTimer > 0) {
      state.autoPullTimer -= dt;
      if (state.autoPullTimer <= 0) triggerPull();
    }
  }

  // Update clays
  for (let i = activeClays.length - 1; i >= 0; i--) {
    const c = activeClays[i];
    c.age += dt;
    const speed = c.vel.length();
    const drag = 0.011 * speed;
    c.vel.x -= c.vel.x * drag * dt;
    c.vel.z -= c.vel.z * drag * dt;
    c.vel.y -= (9.81 - Math.min(2.3, speed * 0.085)) * dt;
    c.pos.addScaledVector(c.vel, dt);
    c.mesh.position.copy(c.pos);
    c.mesh.rotation.y += c.spin * dt;
    c.mesh.rotation.z = THREE.MathUtils.clamp(-c.vel.x * 0.015, -0.35, 0.35);
    c.mesh.rotation.x = THREE.MathUtils.clamp(c.vel.y * 0.02, -0.35, 0.35);

    const missed = c.pos.y < -24 || (c.pos.y < 0.05 && c.pos.z > -22 && Math.abs(c.pos.x) < 42) || c.age > 5.2;
    if (missed) {
      scene.remove(c.mesh);
      activeClays.splice(i, 1);
      if (state.phase === 'playing') {
        state.streak = 0;
        state.lastCallout = 'LOST';
        audio.playMiss();
        showFlash('LOST', 'miss');
        checkNextPresentation();
      }
    }
  }

  // Update advancing shotgun shot clouds
  for (let i = activeShots.length - 1; i >= 0; i--) {
    const s = activeShots[i];
    s.prevDist = s.dist;
    s.dist += s.speed * dt;
    const pA = _aimTarget.copy(s.origin).addScaledVector(s.dir, s.prevDist);
    const pB = new THREE.Vector3().copy(s.origin).addScaledVector(s.dir, s.dist);

    if (s.tracer) {
      s.tracer.position.copy(pB);
      if (s.dist > 28) { scene.remove(s.tracer); s.tracer = null; }
    }

    for (let j = activeClays.length - 1; j >= 0; j--) {
      const c = activeClays[j];
      closestPointOnSegment(pA, pB, c.pos, _closest);
      const distFromMuzzle = _closest.distanceTo(s.origin);
      const patternRadius = 0.24 + distFromMuzzle * 0.036 + 0.16;
      if (_closest.distanceTo(c.pos) <= patternRadius) {
        scene.remove(c.mesh);
        activeClays.splice(j, 1);
        spawnClayBreak(c.pos, c.vel);
        audio.playClayBreak();
        pulseHaptics(0.55, 45);
        s.hits++;
        state.score++;
        state.streak++;
        if (state.streak > state.bestStreak) state.bestStreak = state.streak;
        state.lastCallout = s.hits > 1 ? 'COLLATERAL!' : (state.streak >= 5 ? ('DEAD! · ' + state.streak + ' streak') : 'DEAD!');
        showFlash(state.streak >= 5 ? ('DEAD! (' + state.streak + ')') : 'DEAD!', 'hit');
        checkNextPresentation();
      }
    }

    if (s.dist >= s.maxDist) {
      if (s.tracer) scene.remove(s.tracer);
      activeShots.splice(i, 1);
    }
  }

  // Update clay shards
  for (let i = activeShards.length - 1; i >= 0; i--) {
    const sh = activeShards[i];
    sh.life -= dt;
    sh.vel.y -= 9.81 * dt;
    sh.mesh.position.addScaledVector(sh.vel, dt);
    sh.mesh.rotation.x += sh.rot.x * dt;
    sh.mesh.rotation.y += sh.rot.y * dt;
    sh.mesh.rotation.z += sh.rot.z * dt;
    if (sh.life <= 0) { scene.remove(sh.mesh); activeShards.splice(i, 1); }
  }

  // Update dust & muzzle smoke puffs
  for (const list of [activeDust, activeSmoke]) {
    for (let i = list.length - 1; i >= 0; i--) {
      const p = list[i];
      p.life -= dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      const frac = Math.max(0, p.life / p.maxLife);
      p.mesh.scale.setScalar(1.0 + (1.0 - frac) * 2.4);
      p.mat.opacity = frac * 0.55;
      if (p.life <= 0) { scene.remove(p.mesh); p.mat.dispose(); list.splice(i, 1); }
    }
  }
}

function checkNextPresentation() {
  if (state.phase !== 'playing') return;
  if (state.mode === 'flurry') {
    updateHUD();
    if (state.flurryTimeLeft <= 0 && activeClays.length === 0) finishRound();
    return;
  }
  if (activeClays.length > 0) { updateHUD(); return; }
  const m = MODES[state.mode];
  const done = state.mode === 'trap' ? state.claysLaunched >= m.totalClays : state.skeetIdx >= state.skeetSeq.length;
  if (done) {
    finishRound();
  } else {
    state.waitingForPull = true;
    state.autoPullTimer = 1.9;
    state.shells = 2;
    audio.playReload();
    updateHUD();
  }
}

renderer.setAnimationLoop(() => {
  const now = performance.now();
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  updateSimulation(dt);
  renderer.render(scene, camera);
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

selectMode('trap');
updateShellIndicators();