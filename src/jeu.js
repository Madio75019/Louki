// Louki : un chat court dans un parc, une rue de Paris puis sur les toits la nuit, et se pilote à la voix.
// Source du jeu ; le fichier jeu.js à la racine est cette source empaquetée avec three.js (esbuild).
import * as THREE from 'three';
import { rnd, rand, clamp, toon, glowTex, canvasTex, G, mesh } from './outils.js';
import { creerDecors, debutZone, PARCOURS, debutEtape } from './decors.js';
import { KINDS, BY_ZONE, BUILD } from './obstacles.js';
import { creerMusique } from './musique.js';

// ======================= Réglages et stockage =======================
const $ = id => document.getElementById(id);
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
};
const K_CAL = 'chatvoix.reglage.v2', K_EX = 'chatvoix.exigence.v2', K_REC = 'chatvoix.record.v1', K_MUS = 'louki.musique.v1';
const NEED = 30;

const COATS = [
  { name: 'Roux tigré', base: '#ee8a3c', dark: '#b4561f', ear: ['#e27b2f', '#e27b2f'], tail: '#ee8a3c', tip: '#b4561f', paw: '#f6c08c', eye: '#8fcf3c', look: 'tabby' },
  { name: 'Noir', base: '#2c2935', dark: '#18161e', ear: ['#2c2935', '#2c2935'], tail: '#2c2935', tip: '#2c2935', paw: '#2c2935', eye: '#f2c230', look: 'plain' },
  { name: 'Gris tigré', base: '#a3abb9', dark: '#5d6474', ear: ['#959dac', '#959dac'], tail: '#a3abb9', tip: '#5d6474', paw: '#d5d9e1', eye: '#6fcf7a', look: 'tabby' },
  { name: 'Siamois', base: '#f3e5cb', dark: '#5a3f30', ear: ['#5a3f30', '#5a3f30'], tail: '#5a3f30', tip: '#3d2a1f', paw: '#5a3f30', eye: '#5aa8f0', look: 'points' },
  { name: 'Noir et blanc', base: '#2c2935', dark: '#18161e', ear: ['#2c2935', '#2c2935'], tail: '#2c2935', tip: '#f7f2ea', paw: '#f7f2ea', eye: '#e8b62c', look: 'plain' },
  { name: 'Tricolore', base: '#f7f2ea', dark: '#2c2935', ear: ['#ee8a3c', '#2c2935'], tail: '#ee8a3c', tip: '#2c2935', paw: '#f7f2ea', eye: '#e0902c', look: 'calico' },
];
const STEPS = [
  { k: 'n', title: 'Ton miaou normal', hint: 'Miaule comme pour faire sauter le chat, plusieurs fois si besoin.' },
  { k: 'l', title: 'Ton miaou le plus grave', hint: "Le plus bas possible, et tiens le son : c'est ce qui écrase le chat." },
  { k: 'h', title: 'Ton miaou le plus aigu', hint: "Le plus haut possible, et tiens le son : c'est ce qui étire le chat." },
];

// ======================= Règles du jeu (unités : mètres) =======================
const CAT_H = 0.8, CAT_W = 0.395, CAT_DEPTH = 0.3, JUMP_H = 0.7, JUMP_T = 0.7;
const SPAWN_D = 34, MAX_LIVES = 7, COMBO_FROM = 200, TRIPLE_FROM = 450;
const HINTS = { jump: ['Miaou !', '#f39c4b'], squash: ['Très grave !', '#7aa4ff'], stretch: ['Très aigu !', '#ef6fae'] };
const INTRO = ['portail', 'banc', 'branche']; // le portail des Buttes-Chaumont ouvre toujours la course
const PAIRS = [['squash', 'stretch'], ['stretch', 'squash'], ['squash', 'jump'], ['jump', 'squash'], ['stretch', 'jump'], ['jump', 'stretch'], ['jump', 'jump'], ['squash', 'squash', 'squash'], ['stretch', 'stretch', 'stretch']];
const TRIPLES = [['squash', 'jump', 'stretch'], ['stretch', 'squash', 'jump'], ['jump', 'stretch', 'squash'], ['squash', 'stretch', 'squash']];

// ======================= Rendu 3D : base =======================
const canvas = $('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
let pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
renderer.setPixelRatio(pixelRatio);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
renderer.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene();
scene.fog = new THREE.Fog('#b9818f', 13, 50);
const camera = new THREE.PerspectiveCamera(58, 1, 0.1, 66); // au-delà, tout est dans la brume : inutile de le dessiner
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


// ======================= Le décor (parc, rue, toits) =======================
const world = creerDecors(scene, renderer);

// ======================= Le chat =======================
const outlineMat = new THREE.MeshBasicMaterial({ color: '#1b1226', side: THREE.BackSide });
const OUTLINE_DAY = new THREE.Color('#1b1226'), OUTLINE_NIGHT = new THREE.Color('#7383cf');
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
const fx = [], tmpV = new THREE.Vector3();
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
if (!(exig >= 0.5 && exig <= 0.9)) exig = 0.7;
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
  if (tr && tr.readyState === 'ended') { try { mic.close(); } catch (e) {} mic = null; return false; }
  if (mic.ac.state !== 'running') { try { mic.ac.resume(); } catch (e) {} }
  return true;
}
async function ensureMic() {
  if (micAlive()) return true;
  $('err').hidden = true;
  const btn = $('play'); btn.disabled = true; btn.textContent = 'Autorise le micro…';
  try {
    if (musique) musique.stop();
    mic = await openMic(); mic.det.exig = exig; mic.onFrame = onFrame; awake();
    musique = creerMusique(mic.ac); // même horloge que le micro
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
  if (k === 'l' && v > vals.n - 3) msg = 'Pas assez grave : va encore plus bas, le plus bas possible !';
  else if (k === 'h' && v < vals.n + 5) msg = 'Pas assez aigu : va encore plus haut, le plus haut possible !';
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
// Chaque analyse du micro (60 par seconde, au rythme du son, même si l'image ralentit)
function onFrame(r) {
  for (const e of r.events) onVoice(e);
  voiceUI(r);
  if (musique && musique.playing) {
    // le joueur fait un son : la musique s'efface ; il se tait : elle revient, sans que le micro la prenne pour un nouveau son
    if (r.sound && !ducked) { ducked = true; musique.duck(true); }
    else if (!r.sound && ducked) { ducked = false; mic.det.holdFloor(1800); musique.duck(false); }
    // le micro entend trop la musique (téléphone à fond) : elle baisse d'elle-même
    else if (!r.sound && musique.stable && r.floor > -48) musique.baisser();
  }
}
// Musique de fond pendant la course seulement (pas pendant le réglage de la voix, la pause ou les menus)
let musique = null, ducked = false, musicOn = store.get(K_MUS) !== false;
function syncMusique() {
  if (!musique) return;
  const want = musicOn && (state === 'play' || state === 'count');
  if (want && !musique.playing) { ducked = false; musique.start(); }
  else if (!want && musique.playing) musique.stop();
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
// Après une partie, on revient au parc (un court fondu cache le changement de décor)
function backToPark() {
  if (world.zd <= 0) return;
  const f = $('fondu'); f.style.transition = 'none'; f.style.opacity = 1; void f.offsetWidth; f.style.transition = ''; f.style.opacity = 0;
  world.reset(0);
}
function startRun() {
  clearObstacles(); backToPark();
  coatIx = pickCoat(); paintCat(coatIx);
  Object.assign(run, { t: 0, v: 4, dist: 0, lives: MAX_LIVES, obs: [], spawned: 0, combos: 0, inv: 0, shake: 0, fishAt: 20, passed: 0, needs: [], seen: new Set() });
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
  const i = run.spawned++, zone = world.zoneAt(world.zd + d); // le décor où l'obstacle apparaîtra
  const kinds = BY_ZONE[PARCOURS[world.etapeAt(world.zd + d)].cimetiere ? 'cimetiere' : zone];
  let needs, hint = i < 6, combo = false;
  if (i < INTRO.length) needs = [KINDS[INTRO[i]].need];
  else if (run.dist >= COMBO_FROM && Math.random() < 0.25 + 0.25 * clamp((run.dist - COMBO_FROM) / 400, 0, 1)) {
    const list = run.dist >= TRIPLE_FROM && Math.random() < 0.4 ? TRIPLES : PAIRS;
    needs = list[rnd(list.length)]; combo = true; hint = run.combos < 2; run.combos++;
  } else needs = [randomNeed()];
  let x = d;
  needs.forEach((need, j) => {
    if (j > 0) x += innerGap(needs[j - 1], need) * run.v;
    const list = kinds[need], kind = i < INTRO.length ? INTRO[i] : list[rnd(list.length)];
    addObstacle(kind, need, x, hint || !run.seen.has(kind)); // un nouvel obstacle est toujours annoncé
    run.seen.add(kind); run.needs.push(need);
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
  world.advance(dd);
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
  afterCal = null; state = 'menu'; playing(false); $('count').hidden = true; clearObstacles(); backToPark(); show('menu'); recordUI(); }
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
  if (countT >= 3) {
    state = 'play'; setTimeout(() => { if (state !== 'count') $('count').hidden = true; }, 900);
    if (run.dist < 1) titreEtape(world.etapeAt(world.zd + 1)); // au départ : « Parc des Buttes-Chaumont »
  }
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
function exOut() { $('exigOut').textContent = exig < 0.62 ? 'facile' : exig < 0.8 ? 'normale' : 'difficile'; }
ex.value = exig; exOut();
ex.addEventListener('input', () => { exig = Number(ex.value); store.set(K_EX, exig); exOut(); if (mic) { mic.det.exig = exig; layoutMeter(); } });
recordUI();

// ======================= Boucle =======================
let last = performance.now();
// Si le téléphone peine (moins de 45 images par seconde pendant la course), on dessine un peu moins fin
let lastFrame = performance.now(), slowSum = 0, slowN = 0;
function adapt(ms) {
  if (state !== 'play' || ms > 250 || document.hidden) return;
  slowSum += ms; slowN++;
  if (slowN < 120) return;
  const avg = slowSum / slowN; slowSum = 0; slowN = 0;
  if (avg > 22 && pixelRatio > 1) { pixelRatio = Math.max(1, pixelRatio - 0.25); renderer.setPixelRatio(pixelRatio); fit(); }
}
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.033, Math.max(0, (now - last) / 1000)), t = now / 1000; last = now;
  adapt(now - lastFrame); lastFrame = now;
  cat.update(dt);
  syncMusique();
  if (state === 'count') countdown(dt);
  else if (state === 'play' && !test.figer) step(dt, t);
  if (run.shake > 0) run.shake -= dt;
  const running = state === 'play' || state === 'menu';
  animateCat(t, running);
  for (const o of run.obs) {
    o.mesh.position.z = -o.d;
    if (o.mesh.userData.anim) o.mesh.userData.anim(t);
    if (o.label) {
      o.label.position.set(0, (KINDS[o.kind] && KINDS[o.kind].labelY) || 1.3, -o.d);
      o.label.material.opacity = o.done || o.d < 0.4 ? 0 : clamp((15 - o.d) / 4, 0, 1);
    }
  }
  world.animate(t); animFx(dt);
  outlineMat.color.copy(OUTLINE_DAY).lerp(OUTLINE_NIGHT, world.nuit); // la nuit, le contour du chat prend le reflet de la lune
  // Caméra : devant le chat dans le menu, puis elle tourne autour de lui pour se placer derrière
  camK += ((state === 'menu' || state === 'cal' ? 0 : 1) - camK) * Math.min(1, dt * 2.4);
  const e = camK * camK * (3 - 2 * camK), jh = cat.height() * JUMP_H * e, sh = run.shake > 0 ? run.shake * 0.25 : 0;
  const r = 2.7 + 0.8 * e, th = 2.62 * (1 - e), y = 0.95 + 1.1 * e;
  camera.position.set(Math.sin(th) * r + Math.sin(t * 6.5) * (state === 'play' ? 0.015 : 0) + rand(-sh, sh), y + jh * 0.22 + rand(-sh, sh), Math.cos(th) * r);
  world.front.intensity = 1.6 * (1 - e); lookAt.lerpVectors(LOOK_MENU, LOOK, e);
  if (wide && e < 0.999) { const W = renderer.domElement.width, H = renderer.domElement.height, k = 0.45 * (1 - e); camera.setViewOffset(W * (1 + k), H, W * k, 0, W, H); }
  else if (camera.view && camera.view.enabled) camera.clearViewOffset(); camera.lookAt(lookAt.x, lookAt.y + jh * 0.3, lookAt.z);
  renderer.render(scene, camera);
}
// Nom de l'étape qui commence (« Parc des Buttes-Chaumont », « Quartier Jourdain »…)
let zoneT = 0;
function titreEtape(e) {
  const el = $('zone'); clearTimeout(zoneT);
  el.textContent = PARCOURS[e].nom; el.className = 'zone-titre'; void el.offsetWidth; el.className = 'zone-titre on';
  zoneT = setTimeout(() => { el.className = 'zone-titre'; }, 2800);
}
world.onZone = (z, e) => { if (state === 'play') titreEtape(e); };
// Pour les tests automatiques : état du jeu, et « aller » directement à un décor
const test = { figer: false };
window.__jeu = {
  run, cat, world, renderer, voice: onVoice, get state() { return state; }, get mic() { return mic; }, get musique() { return musique; }, test,
  pelage(i) { coatIx = i; paintCat(i); },
  montrer(kind, d = 3) { clearObstacles(); addObstacle(kind, KINDS[kind] ? KINDS[kind].need : 'fish', d, false); test.figer = true; },
  aller(z, avant = -2) { clearObstacles(); world.reset(debutZone(z, 1) - avant); run.lastD = 0; run.gap = 8; },
  etape(i, avant = -2) { clearObstacles(); world.reset(debutEtape(i) - avant); run.lastD = 0; run.gap = 8; },
};
$('musique').checked = musicOn;
$('musique').addEventListener('change', e => { musicOn = e.target.checked; store.set(K_MUS, musicOn); });
$('play').disabled = false; $('play').textContent = 'Jouer';
// Sur iPhone, dans Safari : propose d'ajouter le jeu à l'écran d'accueil (plein écran, icône Louki)
if (IOS && !navigator.standalone && !matchMedia('(display-mode: standalone)').matches) $('ios').hidden = false;
requestAnimationFrame(loop);
