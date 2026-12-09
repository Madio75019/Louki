// Chat vocal : un chat court dans un parc au crépuscule et se pilote à la voix.
// Source du jeu ; le fichier jeu.js à la racine est cette source empaquetée avec three.js (esbuild).
import * as THREE from 'three';

// ======================= Réglages et stockage =======================
const $ = id => document.getElementById(id);
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
};
const K_CAL = 'chatvoix.reglage.v1', K_EX = 'chatvoix.exigence.v1', K_REC = 'chatvoix.record.v1';
const NEED = 30;
const rnd = n => Math.floor(Math.random() * n);
const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

const COATS = [
  { name: 'Roux tigré', base: '#ee8a3c', dark: '#b4561f', ear: ['#e27b2f', '#e27b2f'], tail: '#ee8a3c', tip: '#b4561f', paw: '#f6c08c', eye: '#8fcf3c', look: 'tabby' },
  { name: 'Noir', base: '#2c2935', dark: '#18161e', ear: ['#2c2935', '#2c2935'], tail: '#2c2935', tip: '#2c2935', paw: '#2c2935', eye: '#f2c230', look: 'plain' },
  { name: 'Gris tigré', base: '#a3abb9', dark: '#5d6474', ear: ['#959dac', '#959dac'], tail: '#a3abb9', tip: '#5d6474', paw: '#d5d9e1', eye: '#6fcf7a', look: 'tabby' },
  { name: 'Siamois', base: '#f3e5cb', dark: '#5a3f30', ear: ['#5a3f30', '#5a3f30'], tail: '#5a3f30', tip: '#3d2a1f', paw: '#5a3f30', eye: '#5aa8f0', look: 'points' },
  { name: 'Noir et blanc', base: '#2c2935', dark: '#18161e', ear: ['#2c2935', '#2c2935'], tail: '#2c2935', tip: '#f7f2ea', paw: '#f7f2ea', eye: '#e8b62c', look: 'plain' },
  { name: 'Tricolore', base: '#f7f2ea', dark: '#2c2935', ear: ['#ee8a3c', '#2c2935'], tail: '#ee8a3c', tip: '#2c2935', paw: '#f7f2ea', eye: '#e0902c', look: 'calico' },
];
const STEPS = [
  { k: 'n', title: 'Fais ton miaou normal', hint: 'Avec ta voix de tous les jours.' },
  { k: 'l', title: 'Ton miaou le plus grave', hint: 'Tiens le son, comme un gros matou.' },
  { k: 'h', title: 'Ton miaou le plus aigu', hint: 'Tiens le son, comme un chaton.' },
];

// ======================= Règles du jeu (unités : mètres) =======================
const CAT_H = 0.8, CAT_W = 0.395, CAT_DEPTH = 0.3, JUMP_H = 0.7, JUMP_T = 0.7;
const PATH = 0.9, SPAWN_D = 34, MAX_LIVES = 7, COMBO_FROM = 200, TRIPLE_FROM = 450, SPAN = 46;
const KINDS = {
  banc:      { need: 'jump',    len: 0.34, h: 0.27 },
  haie:      { need: 'jump',    len: 0.38, h: 0.26 },
  herisson:  { need: 'jump',    len: 0.46, h: 0.2 },
  branche:   { need: 'squash',  len: 0.14, bottom: 0.47 },
  fanions:   { need: 'squash',  len: 0.06, bottom: 0.5 },
  arbres:    { need: 'stretch', len: 0.34, gap: 0.27 },
  portillon: { need: 'stretch', len: 0.08, gap: 0.27 },
};
const BY_NEED = { jump: ['banc', 'haie', 'herisson'], squash: ['branche', 'fanions'], stretch: ['arbres', 'portillon'] };
const HINTS = { jump: ['Cri bref !', '#f39c4b'], squash: ['Grave !', '#7aa4ff'], stretch: ['Aigu !', '#ef6fae'] };
const INTRO = ['banc', 'branche', 'arbres'];
const PAIRS = [['squash', 'stretch'], ['stretch', 'squash'], ['squash', 'jump'], ['jump', 'squash'], ['stretch', 'jump'], ['jump', 'stretch'], ['jump', 'jump'], ['squash', 'squash', 'squash'], ['stretch', 'stretch', 'stretch']];
const TRIPLES = [['squash', 'jump', 'stretch'], ['stretch', 'squash', 'jump'], ['jump', 'stretch', 'squash'], ['squash', 'stretch', 'squash']];

// ======================= Rendu 3D : base =======================
const canvas = $('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
renderer.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene();
scene.fog = new THREE.Fog('#b9818f', 13, 50);
const camera = new THREE.PerspectiveCamera(58, 1, 0.1, 500);
const LOOK = new THREE.Vector3(0, 0.62, -3.3), LOOK_MENU = new THREE.Vector3(0.12, -0.45, 0), lookAt = new THREE.Vector3();
let camK = 0, wide = false;
fit();
function fit() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.fov = w / h < 0.8 ? 58 : 44;
  camera.updateProjectionMatrix();
  LOOK_MENU.y = w / h < 0.8 ? -0.45 : 0.15; // à l'horizontale, le menu passe à droite et le chat à gauche
  wide = w / h >= 1.2;
}
window.addEventListener('resize', fit);

const gradientMap = (() => {
  const t = new THREE.DataTexture(new Uint8Array([95, 165, 225, 255]), 4, 1, THREE.RedFormat);
  t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t;
})();
const toon = (color, extra = {}) => new THREE.MeshToonMaterial({ color, gradientMap, ...extra });
function canvasTex(w, h, paint, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  paint(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
  return t;
}
const glowTex = canvasTex(64, 64, (x, w) => {
  const gr = x.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = gr; x.fillRect(0, 0, w, w);
});
// Assemble plusieurs formes en une seule (moins d'appels de dessin)
function merge(parts, flat = false) {
  const gs = parts.map(([geo, m]) => { const g = geo.index ? geo.toNonIndexed() : geo.clone(); g.applyMatrix4(m); return g; });
  const n = gs.reduce((a, g) => a + g.attributes.position.count, 0);
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3);
  let o = 0;
  for (const g of gs) { pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); o += g.attributes.position.count; }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  if (flat) out.computeVertexNormals(); // facettes nettes, style « low poly »
  return out;
}
function flat(geo) { const g = geo.index ? geo.toNonIndexed() : geo.clone(); g.computeVertexNormals(); return g; }
const M4 = (x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
const G = {
  box: new THREE.BoxGeometry(1, 1, 1), sph: new THREE.SphereGeometry(1, 32, 20), cyl: new THREE.CylinderGeometry(1, 1, 1, 14),
  cone: new THREE.ConeGeometry(1, 1, 16), ico: new THREE.IcosahedronGeometry(1, 1),
};
G.icoF = flat(G.ico); G.peak = flat(new THREE.ConeGeometry(1, 1, 7));
function mesh(geo, mat, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, parent = null, shadow = true) {
  const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz);
  m.castShadow = shadow; m.receiveShadow = true; if (parent) parent.add(m); return m;
}

// ======================= Lumières et ciel =======================
scene.add(new THREE.HemisphereLight('#c7b4ff', '#3d5a40', 1.35));
const sun = new THREE.DirectionalLight('#ffd6ad', 2.5);
sun.position.set(-3.5, 7.5, 6); sun.target.position.set(0, 0, -3);
sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
Object.assign(sun.shadow.camera, { left: -4.5, right: 4.5, top: 7, bottom: -7, near: 1, far: 30 });
sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03; sun.shadow.radius = 2;
scene.add(sun, sun.target);
const rim = new THREE.DirectionalLight('#ff9dd0', 1.2); rim.position.set(3, 3, -10); scene.add(rim);
const front = new THREE.DirectionalLight('#ffe4c8', 1.6); front.position.set(2.5, 3, -6); scene.add(front);

const skyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false,
  uniforms: {
    top: { value: new THREE.Color('#1b1440') }, mid: { value: new THREE.Color('#5b3a7d') }, low: { value: new THREE.Color('#f2a173') },
    sunDir: { value: new THREE.Vector3(0.36, 0.075, -1).normalize() }, time: { value: 0 },
  },
  vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform vec3 top; uniform vec3 mid; uniform vec3 low; uniform vec3 sunDir; uniform float time; varying vec3 vDir;
    float hash(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 45.164))) * 43758.5453); }
    void main(){
      vec3 d = normalize(vDir); float h = d.y;
      vec3 c = mix(low, mid, smoothstep(-0.03, 0.22, h)); c = mix(c, top, smoothstep(0.22, 0.75, h));
      float s = max(dot(d, sunDir), 0.0);
      c += vec3(1.0, 0.72, 0.42) * (pow(s, 10.0) * 0.32 + pow(s, 90.0) * 0.55);
      c = mix(c, vec3(1.0, 0.88, 0.62), smoothstep(0.9982, 0.999, s));
      vec3 q = floor(d * 320.0); float st = step(0.9972, hash(q)) * smoothstep(0.4, 0.12, length(fract(d * 320.0) - 0.5)) * smoothstep(0.18, 0.55, h);
      c += st * (0.55 + 0.45 * sin(time * 1.7 + hash(q + 3.1) * 6.28)) * 0.9;
      gl_FragColor = vec4(c, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});
scene.add(new THREE.Mesh(new THREE.SphereGeometry(300, 32, 16), skyMat));

// Collines et lisière lointaines (immobiles, dans la brume)
{
  const hills = merge([[-70, -165, 34, 20], [-34, -150, 30, 15], [-6, -172, 38, 24], [24, -152, 28, 14], [52, -168, 36, 21], [86, -158, 30, 16], [-100, -160, 32, 17]].map(([x, z, r, h]) => [G.peak, M4(x, h / 2 - 2, z, r, h, r * 0.8, 0, rand(0, 3))]), true);
  scene.add(new THREE.Mesh(hills, toon('#6b5a99', { fog: false })));
  const geo = merge(Array.from({ length: 46 }, (_, i) => [G.ico, M4(-46 + i * 2.05 + rand(-0.6, 0.6), rand(0.6, 1.4), -58 + rand(-2, 2), rand(1.1, 1.8), rand(1.4, 2.4), 1.3)]), true);
  scene.add(new THREE.Mesh(geo, toon('#2f4a42')));
}

// ======================= Sol : herbe et chemin =======================
const grassTex = canvasTex(256, 256, (x, w, h) => {
  x.fillStyle = '#4f7c4e'; x.fillRect(0, 0, w, h);
  for (let i = 0; i < 2600; i++) {
    const v = Math.random();
    x.fillStyle = v < 0.5 ? `rgba(40,${80 + rnd(40)},50,0.45)` : `rgba(${110 + rnd(50)},${150 + rnd(50)},90,0.35)`;
    x.fillRect(Math.random() * w, Math.random() * h, 1.6, 3 + Math.random() * 5);
  }
}, [12, 45]);
const ground = mesh(new THREE.PlaneGeometry(70, 180), toon('#ffffff', { map: grassTex }), 0, -0.01, -30, 1, 1, 1, scene, false);
ground.rotation.x = -Math.PI / 2;
const pathTex = canvasTex(128, 512, (x, w, h) => {
  x.fillStyle = '#dcbb8c'; x.fillRect(0, 0, w, h);
  for (let i = 0; i < 1400; i++) {
    x.fillStyle = Math.random() < 0.5 ? 'rgba(145,105,68,.32)' : 'rgba(255,242,214,.4)';
    x.beginPath(); x.arc(Math.random() * w, Math.random() * h, 0.6 + Math.random() * 1.8, 0, 7); x.fill();
  }
  for (const cx of [6, w - 6]) for (let y = 0; y < h; y += 13) {
    x.fillStyle = `hsl(${20 + rnd(15)}, 14%, ${46 + rnd(16)}%)`;
    x.beginPath(); x.ellipse(cx + rand(-1, 1), y + 6.5, 6.5, 6.2, 0, 0, 7); x.fill();
  }
}, [1, 18]);
const path = mesh(new THREE.PlaneGeometry(PATH * 2 + 0.3, 180), toon('#ffffff', { map: pathTex }), 0, 0.003, -30, 1, 1, 1, scene, false);
path.rotation.x = -Math.PI / 2;

// ======================= Décor qui défile =======================
const decor = [];
const leafMats = [toon('#2f6845'), toon('#3e8655'), toon('#5aa36a')];
const trunkMat = toon('#6a4a37');
function treeGeo(seed) {
  const parts = []; const n = 3 + (seed % 2);
  for (let i = 0; i < n; i++) parts.push([G.ico, M4(rand(-0.35, 0.35), 1.75 + rand(-0.15, 0.35), rand(-0.3, 0.3), rand(0.5, 0.75), rand(0.45, 0.65), rand(0.5, 0.75))]);
  return merge(parts, true);
}
const TREE_GEOS = [0, 1, 2, 3].map(treeGeo);
function makeTree(i) {
  const g = new THREE.Group();
  mesh(G.cyl, trunkMat, 0, 0.75, 0, 0.12, 1.5, 0.12, g);
  mesh(TREE_GEOS[i % 4], leafMats[i % 3], 0, 0, 0, 1, 1, 1, g);
  return g;
}
const lampMat = toon('#2d2640'), bulbMat = new THREE.MeshBasicMaterial({ color: '#ffe0a0' });
function makeLamp() {
  const g = new THREE.Group();
  mesh(G.cyl, lampMat, 0, 1.0, 0, 0.04, 2.0, 0.04, g);
  mesh(G.cyl, lampMat, 0, 2.02, 0, 0.12, 0.05, 0.12, g);
  mesh(G.sph, bulbMat, 0, 1.92, 0, 0.1, 0.13, 0.1, g, false);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: '#ffc978', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.85 }));
  halo.position.y = 1.92; halo.scale.set(1.5, 1.5, 1); g.add(halo);
  const pool = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6), new THREE.MeshBasicMaterial({ map: glowTex, color: '#ffbe70', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.32 }));
  pool.rotation.x = -Math.PI / 2; pool.position.y = 0.02; g.add(pool);
  return g;
}
function makeBush(i) {
  const g = new THREE.Group();
  const geo = merge([[G.ico, M4(0, 0.22, 0, 0.36, 0.3, 0.34)], [G.ico, M4(0.3, 0.17, 0.05, 0.26, 0.22, 0.25)], [G.ico, M4(-0.28, 0.16, -0.04, 0.25, 0.2, 0.24)]], true);
  mesh(geo, leafMats[(i + 1) % 3], 0, 0, 0, 1, 1, 1, g);
  return g;
}
function addDecor(obj, x, z) { obj.position.set(x, 0, z); scene.add(obj); decor.push(obj); }
for (let i = 0; i < 18; i++) { const side = i % 2 ? 1 : -1; addDecor(makeTree(i), side * (PATH + 1.1 + rand(0, 2.6)), -i * SPAN / 18 + rand(-0.8, 0.8)); }
for (let i = 0; i < 6; i++) addDecor(makeLamp(), (i % 2 ? 1 : -1) * (PATH + 0.5), -i * SPAN / 6 - 1.5);
for (let i = 0; i < 10; i++) addDecor(makeBush(i), (i % 2 ? -1 : 1) * (PATH + 0.55 + rand(0, 1.2)), -i * SPAN / 10 - 0.7);

// Touffes d'herbe et fleurs (instances)
const tuftGeo = merge([[G.cone, M4(0, 0.09, 0, 0.03, 0.18, 0.03, 0, 0, 0.25)], [G.cone, M4(0.03, 0.07, 0.02, 0.025, 0.14, 0.025, 0.2, 0, -0.35)], [G.cone, M4(-0.03, 0.06, -0.02, 0.025, 0.12, 0.025, -0.2, 0, 0.5)]]);
const TUFTS = 280, FLOWERS = 110;
const tufts = new THREE.InstancedMesh(tuftGeo, toon('#64a35e'), TUFTS);
const flowers = new THREE.InstancedMesh(G.sph, toon('#ffffff'), FLOWERS);
const FLOWER_COLS = ['#ff9ec9', '#fff3c4', '#ffffff', '#c9b4ff', '#ffd166'].map(c => new THREE.Color(c));
const tuftData = Array.from({ length: TUFTS }, () => ({ x: (Math.random() < 0.5 ? -1 : 1) * (PATH + 0.12 + Math.random() ** 1.6 * 3.5), z: rand(-SPAN + 6, 6), s: rand(0.6, 1.25), r: rand(0, 6.28) }));
const flowerData = Array.from({ length: FLOWERS }, (_, i) => ({ x: (Math.random() < 0.5 ? -1 : 1) * (PATH + 0.2 + Math.random() ** 1.4 * 3), z: rand(-SPAN + 6, 6), s: rand(0.028, 0.045) }));
flowerData.forEach((f, i) => flowers.setColorAt(i, FLOWER_COLS[i % FLOWER_COLS.length]));
scene.add(tufts, flowers);
const tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpV = new THREE.Vector3(), tmpS = new THREE.Vector3();
function placeInstances() {
  tuftData.forEach((d, i) => { tufts.setMatrixAt(i, tmpM.compose(tmpV.set(d.x, 0, d.z), tmpQ.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, d.r), tmpS.set(d.s, d.s, d.s))); });
  flowerData.forEach((d, i) => { flowers.setMatrixAt(i, tmpM.compose(tmpV.set(d.x, 0.12, d.z), tmpQ.identity(), tmpS.set(d.s, d.s * 0.8, d.s))); });
  tufts.instanceMatrix.needsUpdate = true; flowers.instanceMatrix.needsUpdate = true;
}
placeInstances();

// Lucioles
const FF = 46, ffPos = new Float32Array(FF * 3), ffSeed = Array.from({ length: FF }, () => ({ x: rand(-4, 4), y: rand(0.3, 1.8), z: rand(-SPAN + 6, 5), p: rand(0, 6.28) }));
const ffGeo = new THREE.BufferGeometry(); ffGeo.setAttribute('position', new THREE.BufferAttribute(ffPos, 3));
const fireflies = new THREE.Points(ffGeo, new THREE.PointsMaterial({ map: glowTex, color: '#e4ff8f', size: 0.16, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
scene.add(fireflies);

let travel = 0;
function moveWorld(dd, t) {
  travel += dd;
  grassTex.offset.y += dd / 4; pathTex.offset.y += dd / 10;
  for (const o of decor) { o.position.z += dd; if (o.position.z > 7) o.position.z -= SPAN; }
  for (const d of tuftData) { d.z += dd; if (d.z > 6.5) d.z -= SPAN; }
  for (const d of flowerData) { d.z += dd; if (d.z > 6.5) d.z -= SPAN; }
  placeInstances();
  for (const s of ffSeed) { s.z += dd; if (s.z > 6) s.z -= SPAN; }
}
function animFireflies(t) {
  ffSeed.forEach((s, i) => {
    ffPos[i * 3] = s.x + Math.sin(t * 0.7 + s.p) * 0.25;
    ffPos[i * 3 + 1] = s.y + Math.sin(t * 1.1 + s.p * 2) * 0.15;
    ffPos[i * 3 + 2] = s.z + Math.cos(t * 0.6 + s.p) * 0.2;
  });
  ffGeo.attributes.position.needsUpdate = true;
  fireflies.material.opacity = 0.65 + 0.35 * Math.sin(t * 3);
}

// ======================= Le chat =======================
const outlineMat = new THREE.MeshBasicMaterial({ color: '#1b1226', side: THREE.BackSide });
const CM = { body: toon('#ffffff'), head: toon('#ffffff'), earL: toon('#ffffff'), earR: toon('#ffffff'), paw: toon('#ffffff'), pad: toon('#f2a5b1') };
const catRoot = new THREE.Group(), catBody = new THREE.Group(), catModel = new THREE.Group();
catRoot.add(catBody); catBody.add(catModel); catModel.scale.setScalar(0.74); scene.add(catRoot);
function part(geo, mat, p, s, outline, parent = catModel) {
  const m = new THREE.Mesh(geo, mat); m.position.set(p[0], p[1], p[2]); m.scale.set(s[0], s[1], s[2]); m.castShadow = true; parent.add(m);
  if (outline) { const o = new THREE.Mesh(geo, outlineMat); o.scale.setScalar(outline); m.add(o); }
  return m;
}
part(G.sph, CM.body, [0, 0.43, 0], [0.33, 0.4, 0.4], 1.035);
part(G.sph, CM.body, [-0.17, 0.21, 0.1], [0.16, 0.18, 0.2], 1.06);
part(G.sph, CM.body, [0.17, 0.21, 0.1], [0.16, 0.18, 0.2], 1.06);
part(G.sph, CM.head, [0, 0.89, -0.05], [0.24, 0.22, 0.23], 1.045);
part(G.sph, CM.head, [-0.15, 0.82, -0.08], [0.11, 0.085, 0.1], 1.07);
part(G.sph, CM.head, [0.15, 0.82, -0.08], [0.11, 0.085, 0.1], 1.07);
const earL = part(G.cone, CM.earL, [-0.125, 1.09, -0.06], [0.085, 0.2, 0.045], 1.09); earL.rotation.z = 0.32;
const earR = part(G.cone, CM.earR, [0.125, 1.09, -0.06], [0.085, 0.2, 0.045], 1.09); earR.rotation.z = -0.32;
const pawL = part(G.sph, CM.paw, [-0.16, 0.05, 0.17], [0.095, 0.055, 0.12], 1.08);
const pawR = part(G.sph, CM.paw, [0.16, 0.05, 0.17], [0.095, 0.055, 0.12], 1.08);
for (const p of [pawL, pawR]) { const pad = new THREE.Mesh(G.sph, CM.pad); pad.position.set(0, -0.12, 0.9); pad.scale.set(0.5, 0.45, 0.16); p.add(pad); }
const TSEG = 26, TRAD = 12;
function tubeGeo(colors) {
  const g = new THREE.BufferGeometry(), n = (TSEG + 1) * TRAD;
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  if (colors) g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  const idx = [];
  for (let i = 0; i < TSEG; i++) for (let j = 0; j < TRAD; j++) {
    const a = i * TRAD + j, b = i * TRAD + (j + 1) % TRAD, c = a + TRAD, d = b + TRAD;
    idx.push(a, b, c, b, d, c);
  }
  g.setIndex(idx); return g;
}
CM.tail = toon('#ffffff', { vertexColors: true });
const tailGeo = tubeGeo(true), tailLineGeo = tubeGeo(false);
const tailMesh = new THREE.Mesh(tailGeo, CM.tail); tailMesh.castShadow = true; tailMesh.frustumCulled = false;
const tailLine = new THREE.Mesh(tailLineGeo, outlineMat); tailLine.frustumCulled = false;
catModel.add(tailMesh, tailLine);
const tailR = u => 0.07 * (1 - 0.3 * u) * (u > 0.9 ? Math.sqrt(Math.max(0, 1 - ((u - 0.9) / 0.1) ** 2)) : 1);
const TP = new THREE.Vector3(), TT = new THREE.Vector3(), TN = new THREE.Vector3(), TB = new THREE.Vector3(), TREF = new THREE.Vector3(0, 0, 1);
function updateTube(geo, extra) {
  const pos = geo.attributes.position.array, nor = geo.attributes.normal.array;
  for (let i = 0; i <= TSEG; i++) {
    const u = i / TSEG; tailCurve.getPoint(u, TP); tailCurve.getTangent(u, TT);
    TN.crossVectors(TT, TREF).normalize(); TB.crossVectors(TT, TN).normalize();
    const r = tailR(u) + extra;
    for (let j = 0; j < TRAD; j++) {
      const a = (j / TRAD) * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a), k = (i * TRAD + j) * 3;
      const nx = c * TN.x + sn * TB.x, ny = c * TN.y + sn * TB.y, nz = c * TN.z + sn * TB.z;
      pos[k] = TP.x + nx * r; pos[k + 1] = TP.y + ny * r; pos[k + 2] = TP.z + nz * r;
      nor[k] = nx; nor[k + 1] = ny; nor[k + 2] = nz;
    }
  }
  geo.attributes.position.needsUpdate = true; geo.attributes.normal.needsUpdate = true;
}
function colorTail(c) {
  const col = tailGeo.attributes.color.array, a = new THREE.Color(c.tail), b = new THREE.Color(c.tip);
  for (let i = 0; i <= TSEG; i++) { const k = i / TSEG > 0.74 ? b : a; for (let j = 0; j < TRAD; j++) { const q = (i * TRAD + j) * 3; col[q] = k.r; col[q + 1] = k.g; col[q + 2] = k.b; } }
  tailGeo.attributes.color.needsUpdate = true;
}
const TAIL0 = [[0, 0.2, 0.36], [0.11, 0.33, 0.47], [0.21, 0.63, 0.44], [0.19, 0.93, 0.36], [0.07, 1.01, 0.33]];
const tailCurve = new THREE.CatmullRomCurve3(TAIL0.map(() => new THREE.Vector3()));
function poseTail(sway) {
  TAIL0.forEach(([x, y, z], i) => {
    const a = sway * (i / 4), dy = y - 0.2;
    tailCurve.points[i].set(x * Math.cos(a) - dy * Math.sin(a), 0.2 + x * Math.sin(a) + dy * Math.cos(a), z);
  });
  updateTube(tailGeo, 0); updateTube(tailLineGeo, 0.013);
}
// Le visage (vu dans le menu, quand la caméra est devant le chat)
const face = new THREE.Group(); catModel.add(face);
const eyeMat = toon('#1b1226'), shineMat = new THREE.MeshBasicMaterial({ color: '#ffffff' }), whiskerMat = new THREE.MeshBasicMaterial({ color: '#f4eefc' });
CM.muzzle = toon('#ffffff'); CM.nose = toon('#f08aa0'); CM.iris = toon('#9bd34a');
const eyes = [-1, 1].map(s => {
  const e = new THREE.Group(); e.position.set(s * 0.09, 0.935, -0.255); face.add(e);
  mesh(G.sph, eyeMat, 0, 0, 0, 0.05, 0.066, 0.03, e, false);
  mesh(G.sph, CM.iris, 0, 0, -0.004, 0.044, 0.059, 0.03, e, false);
  mesh(G.sph, eyeMat, 0, 0, -0.008, 0.014, 0.05, 0.03, e, false);
  mesh(G.sph, shineMat, 0.013, 0.024, -0.03, 0.013, 0.013, 0.008, e, false);
  return e;
});
mesh(G.sph, CM.nose, 0, 0.868, -0.287, 0.03, 0.021, 0.02, face, false);
for (const s of [-1, 1]) {
  mesh(G.sph, CM.muzzle, s * 0.036, 0.838, -0.266, 0.046, 0.036, 0.03, face, false);
  for (const k of [-1, 0, 1]) {
    const w = mesh(G.cyl, whiskerMat, s * 0.15, 0.843 + k * 0.016, -0.25, 0.0035, 0.2, 0.0035, face, false);
    w.rotation.z = s * (Math.PI / 2 - k * 0.14); w.rotation.y = -s * 0.25;
  }
}
const blob = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: glowTex, color: '#140c22', transparent: true, depthWrite: false, opacity: 0.45 }));
blob.rotation.x = -Math.PI / 2; blob.position.y = 0.012; scene.add(blob);

function coatTex(c, part) {
  return canvasTex(256, 128, (x, w, h) => {
    x.fillStyle = c.base; x.fillRect(0, 0, w, h);
    if (c.look === 'points' && part === 'head') {
      const gr = x.createLinearGradient(0, 0, 0, h * 0.55); gr.addColorStop(0, c.dark); gr.addColorStop(1, c.base);
      x.fillStyle = gr; x.fillRect(0, 0, w, h * 0.55);
    }
    if (c.look === 'tabby') {
      x.strokeStyle = c.dark; x.lineCap = 'round';
      const rows = part === 'head' ? [0.16, 0.27] : [0.24, 0.36, 0.48, 0.6, 0.72];
      rows.forEach((r, k) => {
        x.lineWidth = h * (part === 'head' ? 0.045 : 0.055); x.setLineDash([w * 0.16, w * 0.05]); x.lineDashOffset = k * 23;
        x.beginPath();
        for (let u = 0; u <= w; u += 6) { const y = r * h + Math.sin(u * 0.07 + k * 2) * h * 0.022; if (u) x.lineTo(u, y); else x.moveTo(u, y); }
        x.stroke();
      });
      x.setLineDash([]);
    }
    if (c.look === 'calico') {
      const blobs = part === 'head' ? [['#ee8a3c', 0.2, 0.25, 0.18], ['#2c2935', 0.7, 0.2, 0.15]] : [['#ee8a3c', 0.15, 0.35, 0.16], ['#2c2935', 0.45, 0.55, 0.14], ['#ee8a3c', 0.75, 0.3, 0.17], ['#2c2935', 0.9, 0.6, 0.1]];
      for (const [col, u, v, r] of blobs) { x.fillStyle = col; x.beginPath(); x.ellipse(u * w, v * h, r * w, r * h * 1.6, 0.3, 0, 7); x.fill(); }
    }
    for (let i = 0; i < 700; i++) { x.fillStyle = Math.random() < 0.5 ? 'rgba(0,0,0,.05)' : 'rgba(255,255,255,.06)'; x.fillRect(Math.random() * w, Math.random() * h, 1, 3); }
  });
}
const coatCache = {};
let coatIx = rnd(COATS.length);
function paintCat(i) {
  const c = COATS[i];
  const tx = coatCache[i] || (coatCache[i] = { body: coatTex(c, 'body'), head: coatTex(c, 'head') });
  CM.body.map = tx.body; CM.head.map = tx.head; CM.body.needsUpdate = CM.head.needsUpdate = true;
  CM.earL.color.set(c.ear[0]); CM.earR.color.set(c.ear[1]); colorTail(c); CM.paw.color.set(c.paw); CM.iris.color.set(c.eye); CM.muzzle.color.set(c.paw);
}
paintCat(coatIx);

const cat = {
  pose: null, sx: 1, sy: 1, vx: 0, vy: 0, jt: -1, flash: 0,
  jump() { if (this.jt >= 0 && this.jt < JUMP_T * 0.7) return; this.jt = 0; this.vy += 6; this.vx -= 4; },
  height() { if (this.jt < 0) return 0; const p = this.jt / JUMP_T; return 4 * p * (1 - p); },
  update(dt) {
    let tx = 1, ty = 1;
    if (this.pose === 'squash') { tx = 1.8; ty = 0.42; } else if (this.pose === 'stretch') { tx = 0.46; ty = 1.85; }
    this.vx += ((tx - this.sx) * 240 - this.vx * 15) * dt; this.sx += this.vx * dt;
    this.vy += ((ty - this.sy) * 240 - this.vy * 15) * dt; this.sy += this.vy * dt;
    if (this.jt >= 0) { this.jt += dt; if (this.jt >= JUMP_T) { this.jt = -1; this.vy -= 7; this.vx += 5; dust(); } }
    if (this.flash > 0) this.flash -= dt;
  },
};
function animateCat(t, running) {
  const ph = t * 13, jh = cat.height(), air = jh > 0;
  const bounce = running && !air && !cat.pose;
  catModel.position.y = bounce ? Math.abs(Math.sin(ph)) * 0.035 : catModel.position.y * 0.8;
  catModel.rotation.z = bounce ? Math.sin(ph) * 0.03 : catModel.rotation.z * 0.8;
  const lL = air ? 0.07 : running ? Math.max(0, Math.sin(ph)) * 0.09 : 0, lR = air ? 0.07 : running ? Math.max(0, -Math.sin(ph)) * 0.09 : 0;
  pawL.position.set(-0.16, 0.05 + lL, 0.17 + lL * 0.8); pawL.rotation.x = -lL * 8;
  pawR.position.set(0.16, 0.05 + lR, 0.17 + lR * 0.8); pawR.rotation.x = -lR * 8;
  poseTail(Math.sin(t * (running ? 7 : 2.4)) * (running ? 0.24 : 0.34) - (air ? 0.25 : 0));
  earL.rotation.z = 0.32 + Math.sin(t * 3.1) * 0.05; earR.rotation.z = -0.32 - Math.sin(t * 2.7 + 1) * 0.05;
  const blink = (t % 4.3) < 0.13; for (const e of eyes) e.scale.y = blink ? 0.12 : 1;
  catModel.scale.y = 0.74 * (running ? 1 : 1 + Math.sin(t * 2.2) * 0.012);
  const sx = clamp(cat.sx, 0.25, 2.4), sy = clamp(cat.sy, 0.25, 2.4);
  catBody.scale.set(sx, sy, sx);
  catRoot.position.y = jh * JUMP_H;
  const b = 1 - 0.55 * jh; blob.scale.set(0.75 * sx * b, 0.55 * b, 1);
  const f = Math.max(0, cat.flash) / 0.35;
  for (const m of [CM.body, CM.head]) m.emissive.setRGB(f * 0.9, f * 0.15, f * 0.2);
  catRoot.visible = !(run.inv > 0 && state === 'play' && Math.floor(t * 14) % 2);
}

// ======================= Petits effets =======================
const fx = [];
function puff(pos, color, n, speed, size, life, add) {
  for (let i = 0; i < n; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, opacity: 0.8 }));
    s.position.copy(pos); s.scale.setScalar(size); scene.add(s);
    const a = rand(0, 6.28);
    fx.push({ s, vx: Math.cos(a) * speed * rand(0.5, 1), vy: rand(0.2, 1) * speed, vz: Math.sin(a) * speed * rand(0.5, 1), life, t: 0, size });
  }
}
function dust() { puff(tmpV.set(0, 0.05, 0.1).clone(), '#e7cfa6', 7, 0.9, 0.22, 0.5, false); }
function animFx(dt) {
  for (let i = fx.length - 1; i >= 0; i--) {
    const p = fx[i]; p.t += dt;
    p.s.position.x += p.vx * dt; p.s.position.y += p.vy * dt; p.s.position.z += p.vz * dt;
    const k = p.t / p.life; p.s.material.opacity = 0.8 * (1 - k); p.s.scale.setScalar(p.size * (1 + k * 1.5));
    if (k >= 1) { scene.remove(p.s); p.s.material.dispose(); fx.splice(i, 1); }
  }
}

// ======================= Obstacles =======================
const MAT = {
  wood: toon('#b97b4b'), wood2: toon('#a96c40'), metal: toon('#3b3447'), trunk: trunkMat,
  paint: toon('#f4ece0'), rail: toon('#ddd0bd'), post: toon('#4a3f5c'), orange: toon('#f39c4b'),
  hog: toon('#7a5640'), spike: toon('#3f2a1e'), snout: toon('#d9b08c'), black: toon('#1b1226'),
  gold: toon('#ffc93c', { emissive: new THREE.Color('#ff9d1a'), emissiveIntensity: 0.55 }),
  rope: toon('#efe7f7'),
};
const FLAG_MATS = ['#ef6fae', '#f39c4b', '#7aa4ff', '#7bd389', '#ffd166'].map(c => toon(c, { side: THREE.DoubleSide }));
const flagGeo = new THREE.BufferGeometry();
flagGeo.setAttribute('position', new THREE.Float32BufferAttribute([-0.075, 0, 0, 0.075, 0, 0, 0, -0.3, 0], 3));
flagGeo.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
const BUILD = {
  banc() {
    const g = new THREE.Group();
    for (let k = 0; k < 3; k++) mesh(G.box, k % 2 ? MAT.wood2 : MAT.wood, 0, 0.25, -0.06 - k * 0.115, 1.8, 0.045, 0.1, g);
    for (const x of [-0.72, 0.72]) {
      for (const z of [-0.04, -0.3]) mesh(G.box, MAT.metal, x, 0.12, z, 0.05, 0.24, 0.05, g);
      mesh(G.box, MAT.metal, x, 0.2, -0.17, 0.05, 0.04, 0.3, g);
    }
    return g;
  },
  haie() {
    const g = new THREE.Group();
    const geo = merge(Array.from({ length: 11 }, (_, i) => [G.ico, M4(-0.98 + i * 0.196, 0.1 + rand(-0.01, 0.02), -0.19 + rand(-0.03, 0.03), rand(0.15, 0.18), 0.16, 0.19)]), true);
    mesh(geo, leafMats[1], 0, 0, 0, 1, 1, 1, g);
    const fl = merge(Array.from({ length: 9 }, () => [G.sph, M4(rand(-0.9, 0.9), rand(0.22, 0.25), rand(-0.3, -0.05), 0.03, 0.025, 0.03)]));
    mesh(fl, toon('#ff9ec9'), 0, 0, 0, 1, 1, 1, g, false);
    return g;
  },
  herisson() {
    const g = new THREE.Group(), body = new THREE.Group(); g.add(body); body.position.z = -0.23;
    mesh(G.sph, MAT.hog, 0, 0.02, 0, 0.25, 0.17, 0.27, body);
    const spikes = [];
    for (let i = 0; i < 70; i++) {
      const d = new THREE.Vector3(rand(-1, 1), rand(0.12, 1), rand(-1, 0.35)).normalize();
      const p = new THREE.Vector3(d.x * 0.25, 0.02 + d.y * 0.17, d.z * 0.27);
      const q = new THREE.Quaternion().setFromUnitVectors(THREE.Object3D.DEFAULT_UP, d);
      spikes.push([G.cone, new THREE.Matrix4().compose(p.addScaledVector(d, 0.03), q, new THREE.Vector3(0.022, 0.1, 0.022))]);
    }
    mesh(merge(spikes, true), MAT.spike, 0, 0, 0, 1, 1, 1, body);
    const snout = mesh(G.cone, MAT.snout, 0, 0.05, 0.27, 0.06, 0.13, 0.06, body); snout.rotation.x = Math.PI / 2;
    mesh(G.sph, MAT.black, 0, 0.055, 0.34, 0.022, 0.02, 0.02, body, false);
    for (const x of [-0.07, 0.07]) mesh(G.sph, MAT.black, x, 0.1, 0.22, 0.02, 0.022, 0.02, body, false);
    g.userData.anim = t => { body.scale.y = 1 + Math.sin(t * 4) * 0.03; };
    return g;
  },
  branche() {
    const g = new THREE.Group();
    mesh(G.cyl, MAT.trunk, -1.5, 0.85, -0.08, 0.15, 1.7, 0.15, g);
    mesh(TREE_GEOS[1], leafMats[0], -1.5, 0.05, -0.1, 1.2, 1, 1.2, g);
    const arm = new THREE.Group(); arm.position.set(-1.5, 0.52, -0.07); g.add(arm);
    const b = mesh(G.cyl, MAT.trunk, 1.25, 0, 0, 0.045, 2.55, 0.045, arm); b.rotation.z = Math.PI / 2;
    const leaves = merge(Array.from({ length: 13 }, (_, i) => [G.ico, M4(0.45 + i * 0.19, 0.1 + (i % 3) * 0.022, rand(-0.06, 0.06), rand(0.09, 0.12), rand(0.07, 0.09), 0.11, rand(0, 1), rand(0, 1), 0)]), true);
    mesh(leaves, leafMats[i2()], 0, 0, 0, 1, 1, 1, arm);
    mesh(G.icoF, leafMats[2], 2.6, 0.02, 0, 0.14, 0.12, 0.14, arm);
    g.userData.anim = t => { arm.rotation.z = Math.sin(t * 1.6) * 0.012; };
    return g;
  },
  fanions() {
    const g = new THREE.Group();
    for (const x of [-1.05, 1.05]) { mesh(G.cyl, MAT.post, x, 0.68, -0.03, 0.035, 1.36, 0.035, g); mesh(G.sph, MAT.orange, x, 1.38, -0.03, 0.05, 0.05, 0.05, g); }
    const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(-1.05, 1.27, -0.03), new THREE.Vector3(0, 0.44, -0.03), new THREE.Vector3(1.05, 1.27, -0.03));
    mesh(new THREE.TubeGeometry(curve, 30, 0.01, 5), MAT.rope, 0, 0, 0, 1, 1, 1, g, false);
    const flags = [];
    for (let k = 1; k <= 13; k++) {
      const p = curve.getPoint(k / 14), f = new THREE.Mesh(flagGeo, FLAG_MATS[k % 5]);
      f.position.copy(p); f.castShadow = true; g.add(f); flags.push(f);
    }
    g.userData.anim = t => flags.forEach((f, k) => { f.rotation.x = Math.sin(t * 6 + k) * 0.28; });
    return g;
  },
  arbres() {
    const g = new THREE.Group();
    for (const s of [-1, 1]) {
      mesh(G.cyl, MAT.trunk, s * 0.285, 0.8, -0.17, 0.15, 1.6, 0.15, g);
      mesh(merge([[G.ico, M4(s * 0.78, 0.22, -0.15, 0.3, 0.26, 0.28)], [G.ico, M4(s * 1.12, 0.19, -0.1, 0.27, 0.22, 0.26)]], true), leafMats[1], 0, 0, 0, 1, 1, 1, g);
    }
    mesh(merge([[G.ico, M4(-0.45, 1.75, -0.2, 0.62, 0.52, 0.6)], [G.ico, M4(0.45, 1.78, -0.22, 0.6, 0.5, 0.6)], [G.ico, M4(0, 2.05, -0.28, 0.68, 0.55, 0.62)], [G.ico, M4(-0.95, 1.5, -0.1, 0.42, 0.38, 0.4)], [G.ico, M4(0.95, 1.52, -0.12, 0.42, 0.36, 0.4)]], true), leafMats[0], 0, 0, 0, 1, 1, 1, g);
    return g;
  },
  portillon() {
    const g = new THREE.Group();
    const pickets = [];
    for (const s of [-1, 1]) for (let x = 0.24; x < 1.05; x += 0.105) {
      pickets.push([G.box, M4(s * x, 0.3, -0.04, 0.06, 0.6, 0.035)]);
      pickets.push([G.cone, M4(s * x, 0.64, -0.04, 0.043, 0.09, 0.025, 0, Math.PI / 4)]);
    }
    mesh(merge(pickets, true), MAT.paint, 0, 0, 0, 1, 1, 1, g);
    for (const s of [-1, 1]) for (const y of [0.18, 0.48]) mesh(G.box, MAT.rail, s * 0.64, y, -0.065, 0.85, 0.05, 0.025, g);
    for (const s of [-1, 1]) { mesh(G.box, MAT.post, s * 0.17, 0.43, -0.04, 0.07, 0.86, 0.07, g); mesh(G.sph, MAT.orange, s * 0.17, 0.9, -0.04, 0.055, 0.055, 0.055, g); }
    return g;
  },
  poisson() {
    const g = new THREE.Group(), f = new THREE.Group(); g.add(f); f.position.y = 1.02;
    mesh(G.sph, MAT.gold, 0, 0, 0, 0.17, 0.1, 0.07, f);
    const tail = mesh(G.cone, MAT.gold, 0.2, 0, 0, 0.09, 0.13, 0.03, f); tail.rotation.z = Math.PI / 2;
    mesh(G.sph, MAT.black, -0.1, 0.03, 0.055, 0.02, 0.02, 0.015, f, false);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: '#ffd36b', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.8 }));
    halo.scale.set(0.9, 0.9, 1); f.add(halo);
    g.userData.anim = t => { f.position.y = 1.02 + Math.sin(t * 4) * 0.05; f.rotation.y = Math.sin(t * 2) * 0.6; };
    return g;
  },
};
let leafPick = 0;
function i2() { return (leafPick++) % 3; }
const pools = {};
function takeMesh(kind) {
  const p = pools[kind] || (pools[kind] = []);
  const m = p.pop() || BUILD[kind]();
  m.visible = true; scene.add(m); return m;
}
const hintCache = {};
function hintSprite(need) {
  if (!hintCache[need]) {
    const [text, col] = HINTS[need], fs = 56, pad = 30;
    const c = document.createElement('canvas'), x = c.getContext('2d');
    x.font = `600 ${fs}px Fredoka, ui-rounded, system-ui, sans-serif`;
    const w = Math.ceil(x.measureText(text).width + pad * 2), h = fs + 34;
    c.width = w; c.height = h;
    x.font = `600 ${fs}px Fredoka, ui-rounded, system-ui, sans-serif`;
    x.fillStyle = col; x.beginPath(); if (x.roundRect) x.roundRect(0, 0, w, h, h / 2); else x.rect(0, 0, w, h); x.fill();
    x.fillStyle = '#1f1830'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, w / 2, h / 2 + 3);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    hintCache[need] = { t, aspect: w / h };
  }
  const { t, aspect } = hintCache[need];
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false, fog: false }));
  s.scale.set(0.42 * aspect, 0.42, 1); s.renderOrder = 10; scene.add(s);
  return s;
}
function freeObstacle(o) {
  scene.remove(o.mesh); o.mesh.visible = false; pools[o.kind].push(o.mesh);
  if (o.label) { scene.remove(o.label); o.label.material.dispose(); o.label = null; }
}

// ======================= État de la partie =======================
let mic = null, state = 'menu', afterCal = null, pausedFrom = 'play';
let exig = Number(store.get(K_EX));
if (!(exig >= 0.3 && exig <= 0.75)) exig = 0.5;
let best = Number(store.get(K_REC)) || 0;
let countT = 0, countN = -1;
const run = { t: 0, v: 4, dist: 0, lives: MAX_LIVES, obs: [], lastD: 0, gap: 0, spawned: 0, combos: 0, inv: 0, shake: 0, fishAt: 20, passed: 0, needs: [] };

function show(id) { for (const s of ['menu', 'cal', 'paused', 'over']) $(s).hidden = s !== id; }
function playing(on) { $('hud').hidden = !on; $('vmeter').hidden = !on; }
function pickCoat() { let i; do i = rnd(COATS.length); while (i === coatIx); return i; }
function recordUI() { $('record').textContent = best ? `Record : ${best} m` : ''; }
let popT = 0;
function pop(text) {
  const el = $('pop'); clearTimeout(popT);
  el.textContent = text; el.className = 'pop'; void el.offsetWidth; el.className = 'pop on';
  popT = setTimeout(() => { el.className = 'pop'; }, 820);
}
const HEAD = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3l5 4.5h8L21 3v10a9 9 0 0 1-18 0z" fill="#f39c4b" stroke="rgba(30,16,50,.45)" stroke-width="1.2"/></svg>';
$('lives').innerHTML = HEAD.repeat(MAX_LIVES);
function livesUI() {
  [...$('lives').children].forEach((el, i) => el.classList.toggle('lost', i >= run.lives));
  $('lives').setAttribute('aria-label', run.lives + (run.lives > 1 ? ' vies' : ' vie'));
}

// ======================= Micro et réglage de la voix =======================
let lock = null;
async function awake() { try { if ('wakeLock' in navigator && document.visibilityState === 'visible') lock = await navigator.wakeLock.request('screen'); } catch (e) {} }
// Le micro est-il toujours là ? (au retour d'une autre appli, Android peut l'avoir coupé)
function micAlive() {
  if (!mic) return false;
  const tr = mic.stream && mic.stream.getAudioTracks()[0];
  if (tr && tr.readyState === 'ended') { try { mic.ac.close(); } catch (e) {} mic = null; return false; }
  if (mic.ac.state !== 'running') { try { mic.ac.resume(); } catch (e) {} }
  return true;
}
async function ensureMic() {
  if (micAlive()) return true;
  $('err').hidden = true;
  const btn = $('play'); btn.disabled = true; btn.textContent = 'Autorise le micro…';
  try {
    mic = await openMic(); mic.det.exig = exig; awake();
    const saved = store.get(K_CAL); if (validCal(saved)) mic.det.cal = saved;
    return true;
  }
  catch (e) { const el = $('err'); el.textContent = e.message; el.hidden = false; return false; }
  finally { btn.disabled = false; btn.textContent = 'Jouer'; }
}
const validCal = c => c && isFinite(c.n) && isFinite(c.l) && isFinite(c.h);
let calIx = 0, vals = {}, waitEnd = false, nextStep = null, stepT0 = 0, hinted = false, span = [0, 56];
function startCal(then) {
  afterCal = then; state = 'cal'; mic.det.cal = null; mic.det.collect = null; calIx = 0; vals = {};
  playing(false); $('count').hidden = true; clearObstacles(); show('cal'); beginStep();
}
function beginStep(msg) {
  if (state !== 'cal') return; // on a quitté le réglage entre-temps
  const s = STEPS[calIx];
  $('calStep').textContent = `Réglage ${calIx + 1} sur 3`;
  $('calTitle').textContent = s.title;
  $('calHint').textContent = msg || s.hint;
  $('calBar').style.width = '0%';
  mic.det.collect = []; waitEnd = false; stepT0 = performance.now(); hinted = false;
}
function finishStep() {
  const v = median(mic.det.collect); mic.det.collect = null;
  const k = STEPS[calIx].k;
  let msg = null;
  if (k === 'l' && v > vals.n - 2.5) msg = 'Pas assez grave : exagère encore, plus bas !';
  else if (k === 'h' && v < vals.n + 2.5) msg = 'Pas assez aigu : exagère encore, plus haut !';
  else { vals[k] = v; calIx++; }
  if (calIx === 3) {
    const cal = { n: vals.n, l: vals.l, h: vals.h };
    store.set(K_CAL, cal);
    $('calTitle').textContent = "C'est réglé !"; $('calHint').textContent = '';
    setTimeout(() => {
      if (state !== 'cal') return;
      mic.det.cal = cal; if (mic.det.sound) mic.det.muted = true;
      const then = afterCal; afterCal = null; (then || toMenu)();
    }, 600);
    return;
  }
  $('calTitle').textContent = msg ? 'Encore une fois' : "C'est noté !";
  $('calHint').textContent = msg || 'Arrête le son, on passe à la suite.';
  nextStep = () => beginStep(msg);
  if (mic.det.sound) waitEnd = true; else setTimeout(nextStep, 700);
}
function layoutMeter() {
  if (!mic || !mic.det.cal) return;
  const { l, h } = mic.det.cal, { lo, hi } = mic.det.cuts();
  span = [l - 4, h + 4];
  const pct = x => clamp((x - span[0]) / (span[1] - span[0]) * 100, 0, 100);
  $('zl').style.flexBasis = pct(lo) + '%';
  $('zm').style.flexBasis = (pct(hi) - pct(lo)) + '%';
  $('zh').style.flexBasis = (100 - pct(hi)) + '%';
}
function dot(el, st, a, b, z) {
  if (st == null) { el.style.opacity = 0; return; }
  el.style.left = clamp((st - a) / (b - a) * 100, 3, 97) + '%';
  el.style.opacity = 1;
  if (z) el.dataset.z = z; else delete el.dataset.z;
}
function voiceUI(r) {
  if (state === 'cal') {
    dot($('calDot'), r.st, 0, 56, null);
    if (mic.det.collect) {
      const n = mic.det.collect.length;
      $('calBar').style.width = Math.min(100, n / NEED * 100) + '%';
      if (n >= NEED) finishStep();
      else if (!hinted && performance.now() - stepT0 > 7000 && n < NEED * 0.3) { hinted = true; $('calHint').textContent = 'Un peu plus fort, et tiens le son plus longtemps.'; }
    }
  } else if (!$('vmeter').hidden) dot($('dot'), r.st, span[0], span[1], r.zone);
}
function onVoice(e) {
  if (e.type === 'end') {
    if (state === 'cal' && waitEnd) { waitEnd = false; setTimeout(nextStep, 450); }
    cat.pose = null; return;
  }
  if (state === 'cal') return;
  if (e.type === 'jump') cat.jump();
  else if (e.type === 'squash' || e.type === 'stretch') cat.pose = e.type;
  else if (e.type === 'release') cat.pose = null;
}

// ======================= Déroulement d'une partie =======================
function clearObstacles() { for (const o of run.obs) freeObstacle(o); run.obs = []; }
function startRun() {
  clearObstacles();
  coatIx = pickCoat(); paintCat(coatIx);
  Object.assign(run, { t: 0, v: 4, dist: 0, lives: MAX_LIVES, obs: [], spawned: 0, combos: 0, inv: 0, shake: 0, fishAt: 20, passed: 0, needs: [] });
  spawn(11);
  livesUI(); $('dist').textContent = '0 m';
  show(null); playing(true); layoutMeter();
  state = 'count'; countT = 0; countN = -1;
}
function randomNeed() {
  const l = run.needs.slice(-2);
  let need;
  do need = ['jump', 'squash', 'stretch'][rnd(3)]; while (l.length === 2 && l[0] === need && l[1] === need);
  return need;
}
function innerGap(a, b) { // secondes entre deux obstacles d'un enchaînement
  if (a === b && a !== 'jump') return 0.32;  // rangée : tenir le son
  if (a === 'jump') return 0.95;              // laisser le chat retomber
  if (b === 'jump') return 1.0;               // arrêter le son, puis lancer le cri
  return 0.75;                                // glisser du grave à l'aigu, ou l'inverse
}
function addObstacle(kind, need, d, hint) {
  const k = KINDS[kind] || { len: 0.2 };
  const o = { kind, need, len: k.len, h: k.h, bottom: k.bottom, gap: k.gap, d, hint, done: false, hit: false, mesh: takeMesh(kind), label: null };
  if (hint && need !== 'fish') o.label = hintSprite(need);
  run.obs.push(o);
}
function spawn(d) {
  const i = run.spawned++;
  let needs, hint = i < 6, combo = false;
  if (i < INTRO.length) needs = [KINDS[INTRO[i]].need];
  else if (run.dist >= COMBO_FROM && Math.random() < 0.25 + 0.25 * clamp((run.dist - COMBO_FROM) / 400, 0, 1)) {
    const list = run.dist >= TRIPLE_FROM && Math.random() < 0.4 ? TRIPLES : PAIRS;
    needs = list[rnd(list.length)]; combo = true; hint = run.combos < 2; run.combos++;
  } else needs = [randomNeed()];
  let x = d;
  needs.forEach((need, j) => {
    if (j > 0) x += innerGap(needs[j - 1], need) * run.v;
    addObstacle(i < INTRO.length ? INTRO[i] : BY_NEED[need][rnd(BY_NEED[need].length)], need, x, hint);
    run.needs.push(need);
  });
  run.lastD = x;
  const T = i < 5 ? 3.2 : (2.6 - 1.2 * clamp(run.t / 150, 0, 1)) * (0.85 + 0.35 * Math.random()) + (combo ? 0.5 : 0);
  run.gap = Math.max(1.3, T) * run.v;
  if (i >= 5 && run.t >= run.fishAt && run.gap >= 1.9 * run.v) {
    addObstacle('poisson', 'fish', x + run.gap / 2, false);
    run.fishAt = run.t + 22 + 12 * Math.random();
  }
}
function step(dt, t) {
  run.t += dt;
  run.v = Math.min(9, 4 + 0.045 * run.t);
  const dd = run.v * dt;
  run.dist += dd; run.lastD -= dd;
  moveWorld(dd, t);
  for (const o of run.obs) o.d -= dd;
  if (run.lastD + run.gap <= SPAWN_D) spawn(run.lastD + run.gap);
  if (run.inv > 0) run.inv -= dt;
  for (const o of run.obs) if (!o.done) check(o);
  if (state !== 'play') return;
  for (let i = run.obs.length - 1; i >= 0; i--) if (run.obs[i].d < -5) { freeObstacle(run.obs[i]); run.obs.splice(i, 1); }
  const m = Math.floor(run.dist) + ' m';
  if ($('dist').textContent !== m) $('dist').textContent = m;
}
function check(o) {
  const near = -CAT_DEPTH / 2, far = CAT_DEPTH / 2;
  if (o.d > far) return;
  if (o.d + o.len < near) { o.done = true; if (!o.hit && o.need !== 'fish') { run.passed++; if (o.hint) pop('Bien !'); } return; }
  const feet = cat.height() * JUMP_H, top = feet + CAT_H * cat.sy, width = CAT_W * cat.sx;
  if (o.need === 'fish') { if (!o.hit && top > 0.9) { o.hit = true; gotFish(o); } return; }
  if (o.hit || run.inv > 0 || state !== 'play') return;
  const ok = o.need === 'jump' ? feet > o.h - 0.02 : o.need === 'squash' ? top < o.bottom + 0.02 : width < o.gap + 0.02;
  if (!ok) hitBy(o);
}
function gotFish(o) {
  o.mesh.visible = false;
  puff(new THREE.Vector3(0, 1.0, -o.d), '#ffd36b', 14, 1.6, 0.16, 0.6, true);
  if (run.lives < MAX_LIVES) { run.lives++; livesUI(); pop('+1 vie !'); }
  else { run.dist += 25; pop('+25 m !'); }
}
function hitBy(o) {
  o.hit = true; run.lives--; run.inv = 1.3; run.shake = 0.3; cat.flash = 0.35; livesUI();
  puff(new THREE.Vector3(0, 0.5, -0.2), '#ffffff', 8, 1.3, 0.2, 0.4, true);
  try { if (navigator.vibrate) navigator.vibrate(120); } catch (e) {}
  if (run.lives <= 0) { gameOver(); return; }
  pop('Aïe !');
}
function gameOver() {
  state = 'over';
  const d = Math.floor(run.dist), rec = d > best;
  if (rec) { best = d; store.set(K_REC, best); }
  $('overTitle').textContent = rec ? 'Nouveau record !' : 'Partie terminée';
  $('overDist').textContent = d + ' m';
  $('overInfo').textContent = `${run.passed} obstacle${run.passed > 1 ? 's' : ''} franchi${run.passed > 1 ? 's' : ''} · record : ${best} m`;
  playing(false); show('over'); recordUI();
}
function toMenu() {
  if (state === 'cal' && mic) { mic.det.collect = null; mic.det.cal = validCal(store.get(K_CAL)) ? store.get(K_CAL) : null; }
  afterCal = null; state = 'menu'; playing(false); $('count').hidden = true; clearObstacles(); show('menu'); recordUI(); }
function pause() {
  if (state !== 'play' && state !== 'count') return;
  pausedFrom = state; state = 'pause'; $('count').hidden = true; show('paused');
}
function resume() { show(null); state = 'count'; countT = 0; countN = -1; } // on repart après un « 3, 2, 1 »
function countdown(dt) {
  countT += dt;
  const n = Math.min(3, Math.floor(countT));
  if (n !== countN) {
    countN = n;
    const c = $('count'), s = document.createElement('span');
    s.textContent = ['3', '2', '1', 'Miaou !'][n]; if (n === 3) s.className = 'word';
    c.replaceChildren(s); c.hidden = false;
  }
  if (countT >= 3) { state = 'play'; setTimeout(() => { if (state !== 'count') $('count').hidden = true; }, 900); }
}

// ======================= Boutons =======================
$('play').addEventListener('click', async () => {
  if (!(await ensureMic())) return;
  const saved = store.get(K_CAL);
  if (validCal(saved)) { mic.det.cal = saved; startRun(); } else startCal(startRun);
});
$('recal').addEventListener('click', async () => { if (await ensureMic()) startCal(toMenu); });
$('recal2').addEventListener('click', () => startCal(startRun));
$('recal3').addEventListener('click', () => startCal(startRun));
$('again').addEventListener('click', startRun);
$('menuBtn').addEventListener('click', toMenu);
$('quit').addEventListener('click', toMenu);
$('resume').addEventListener('click', async () => { if (await ensureMic()) resume(); });
$('pauseBtn').addEventListener('click', pause);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') pause(); else if (micAlive()) awake(); });
// Bouton retour du téléphone (dans l'app) : pause pendant la partie, sinon retour au menu
window.__retour = () => {
  if (state === 'play' || state === 'count') { pause(); return true; }
  if (state === 'pause') { $('resume').click(); return true; }
  if (state === 'over' || state === 'cal') { toMenu(); return true; }
  return false;
};
const ex = $('exig');
function exOut() { $('exigOut').textContent = exig < 0.42 ? 'facile' : exig < 0.6 ? 'normale' : 'difficile'; }
ex.value = exig; exOut();
ex.addEventListener('input', () => { exig = Number(ex.value); store.set(K_EX, exig); exOut(); if (mic) { mic.det.exig = exig; layoutMeter(); } });
recordUI();

// ======================= Boucle =======================
let last = performance.now(), lastProc = 0;
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.033, Math.max(0, (now - last) / 1000)), t = now / 1000; last = now;
  if (mic && now - lastProc >= 14) {
    lastProc = now;
    mic.an.getFloatTimeDomainData(mic.buf);
    const r = mic.det.process(mic.buf, now);
    for (const e of r.events) onVoice(e);
    voiceUI(r);
  }
  cat.update(dt);
  if (state === 'count') countdown(dt);
  else if (state === 'play') step(dt, t);
  if (run.shake > 0) run.shake -= dt;
  const running = state === 'play' || state === 'menu';
  animateCat(t, running);
  for (const o of run.obs) {
    o.mesh.position.z = -o.d;
    if (o.mesh.userData.anim) o.mesh.userData.anim(t);
    if (o.label) {
      o.label.position.set(0, 1.3, -o.d);
      o.label.material.opacity = o.done || o.d < 0.4 ? 0 : clamp((15 - o.d) / 4, 0, 1);
    }
  }
  animFireflies(t); animFx(dt);
  skyMat.uniforms.time.value = t;
  // Caméra : devant le chat dans le menu, puis elle tourne autour de lui pour se placer derrière
  camK += ((state === 'menu' || state === 'cal' ? 0 : 1) - camK) * Math.min(1, dt * 2.4);
  const e = camK * camK * (3 - 2 * camK), jh = cat.height() * JUMP_H * e, sh = run.shake > 0 ? run.shake * 0.25 : 0;
  const r = 2.7 + 0.8 * e, th = 2.62 * (1 - e), y = 0.95 + 1.1 * e;
  camera.position.set(Math.sin(th) * r + Math.sin(t * 6.5) * (state === 'play' ? 0.015 : 0) + rand(-sh, sh), y + jh * 0.22 + rand(-sh, sh), Math.cos(th) * r);
  front.intensity = 1.6 * (1 - e); lookAt.lerpVectors(LOOK_MENU, LOOK, e);
  if (wide && e < 0.999) { const W = renderer.domElement.width, H = renderer.domElement.height, k = 0.45 * (1 - e); camera.setViewOffset(W * (1 + k), H, W * k, 0, W, H); }
  else if (camera.view && camera.view.enabled) camera.clearViewOffset(); camera.lookAt(lookAt.x, lookAt.y + jh * 0.3, lookAt.z);
  renderer.render(scene, camera);
}
window.__jeu = { run, cat, voice: onVoice, get state() { return state; } }; // pour les tests automatiques
$('play').disabled = false; $('play').textContent = 'Jouer';
requestAnimationFrame(loop);
