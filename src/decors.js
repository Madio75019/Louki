// Les décors : le parc au coucher du soleil, la rue à l'heure bleue, les toits la nuit.
// Le monde est découpé en tranches de 10 m ; chaque tranche reçoit le décor de la zone où elle tombe.
// Le ciel, la brume et les lumières glissent d'une ambiance à l'autre quand on change de zone.
import * as THREE from 'three';
import { rnd, rand, pick, chance, smooth, toon, toonVC, canvasTex, glowTex, merge, M4, G, mesh, quad, I4, TREE_GEOS } from './outils.js';
import { getAtlas, sw, art, facUV, FAC_H, BAY } from './atlas.js';
import { panneauTex, plaqueTex, graveTex, panneauMesh } from './panneaux.js';

export const PATH = 0.9;
export const ZONES = [
  { id: 'parc', len: 220, titre: 'Le parc' },
  { id: 'rue', len: 260, titre: 'La rue' },
  { id: 'toits', len: 300, titre: 'Les toits, la nuit' },
];
const CYCLE = ZONES.reduce((a, z) => a + z.len, 0);
export function zoneAt(w) {
  if (w < 0) return 'parc';
  let x = w % CYCLE;
  for (const z of ZONES) { if (x < z.len) return z.id; x -= z.len; }
  return 'parc';
}
export const titreZone = id => ZONES.find(z => z.id === id).titre;
// L'itinéraire du chat, dans l'ordre ; après le 11e, il repart des Buttes-Chaumont.
// (une étape par zone : parc, rue, toits, parc, rue, toits…)
export const PARCOURS = [
  { zone: 'parc', nom: 'Parc des Buttes-Chaumont', panneau: ['MAIRIE DE PARIS', 'Parc des', 'Buttes-Chaumont'] },
  { zone: 'rue', nom: 'Quartier Jourdain', plaque: ['20e Arrt', 'RUE DU JOURDAIN'] },
  { zone: 'toits', nom: 'Les toits de Paris', eiffel: true },
  { zone: 'parc', nom: 'Parc de Belleville', panneau: ['MAIRIE DE PARIS', 'Parc de', 'Belleville'] },
  { zone: 'rue', nom: 'Ménilmontant', plaque: ['20e Arrt', 'RUE DE MÉNILMONTANT'] },
  { zone: 'toits', nom: 'Les toits, la nuit' },
  { zone: 'parc', nom: 'Cimetière du Père-Lachaise', cimetiere: true },
  { zone: 'rue', nom: '11e arrondissement', plaque: ['11e Arrt', 'RUE OBERKAMPF'] },
  { zone: 'toits', nom: 'Les toits, la nuit' },
];
export function etapeAt(w) { // numéro de l'étape (dans PARCOURS) où tombe la distance w
  if (w < 0) return 0;
  let x = w % CYCLE, zi = 0;
  for (const z of ZONES) { if (x < z.len) break; x -= z.len; zi++; }
  return (Math.floor(w / CYCLE) * ZONES.length + Math.min(zi, ZONES.length - 1)) % PARCOURS.length;
}
export function debutEtape(i) { // distance où commence l'étape i (au premier passage)
  const tour = Math.floor(i / ZONES.length) * CYCLE;
  return tour + ZONES.slice(0, i % ZONES.length).reduce((a, z) => a + z.len, 0);
}
export function debutZone(id, apres = 0) { // première entrée dans la zone id à partir de la distance « apres »
  for (let base = Math.floor(apres / CYCLE) * CYCLE; ; base += CYCLE) {
    let x = base;
    for (const z of ZONES) { if (z.id === id && x >= apres) return x; x += z.len; }
  }
}

// ======================= Ambiances =======================
const AMB = {
  parc: {
    top: '#1b1440', mid: '#5b3a7d', low: '#f2a173', fog: '#b9818f', near: 13, far: 50,
    hemiS: '#c7b4ff', hemiG: '#3d5a40', hemi: 1.35, sun: '#ffd6ad', sunI: 2.5, rim: '#ff9dd0', rimI: 1.2,
    sunK: 1, moonK: 0, starK: 1, starLow: 0.18, win: 0, expo: 1.08, ff: 1, moon: [-0.2, 0.02, -0.98],
  },
  rue: {
    top: '#0a0f2e', mid: '#2b2f6c', low: '#cf7c8e', fog: '#665c8c', near: 12, far: 52,
    hemiS: '#aab0ff', hemiG: '#4b4058', hemi: 1.25, sun: '#d5cdff', sunI: 1.8, rim: '#ffb27a', rimI: 1.0,
    sunK: 0.22, moonK: 0.55, starK: 1, starLow: 0.1, win: 1, expo: 1.1, ff: 0, moon: [-0.2, 0.08, -0.98],
  },
  toits: {
    top: '#03050f', mid: '#0c1339', low: '#283270', fog: '#18204a', near: 8, far: 46,
    hemiS: '#6474c4', hemiG: '#151a36', hemi: 0.95, sun: '#b4c2ee', sunI: 1.4, rim: '#7aa6ff', rimI: 1.0,
    sunK: 0, moonK: 1, starK: 1.4, starLow: 0.03, win: 1.25, expo: 1.1, ff: 0, moon: [-0.2036, 0.1908, -0.9581],
  },
};
const COLS = ['top', 'mid', 'low', 'fog', 'hemiS', 'hemiG', 'sun', 'rim'];
const NUMS = ['near', 'far', 'hemi', 'sunI', 'rimI', 'sunK', 'moonK', 'starK', 'starLow', 'win', 'expo', 'ff'];
for (const a of Object.values(AMB)) { for (const k of COLS) a[k] = new THREE.Color(a[k]); a.moon = new THREE.Vector3(...a.moon).normalize(); }
const cur = { moon: new THREE.Vector3(), zw: new THREE.Vector3(), eiffel: 0 };
for (const k of COLS) cur[k] = new THREE.Color();

// Limite de zone la plus proche de w : [position, zone d'avant, zone d'après]
function nearestBoundary(w) {
  let best = 0, bd = Infinity;
  const base = Math.floor(Math.max(0, w) / CYCLE) * CYCLE;
  for (let b = base - CYCLE; b <= base + CYCLE; b += CYCLE) {
    let x = b;
    for (const z of ZONES) { if (Math.abs(x - w) < bd) { bd = Math.abs(x - w); best = x; } x += z.len; }
  }
  return [best, zoneAt(best - 0.5), zoneAt(best + 0.5)];
}
function ambianceAt(w) {
  const [b, za, zb] = nearestBoundary(w);
  const t = smooth(b - 26, b + 8, w), A = AMB[za], B = AMB[zb];
  cur.eiffel = (PARCOURS[etapeAt(b - 0.5)].eiffel ? 1 - t : 0) + (PARCOURS[etapeAt(b + 0.5)].eiffel ? t : 0);
  for (const k of COLS) cur[k].copy(A[k]).lerp(B[k], t);
  for (const k of NUMS) cur[k] = A[k] + (B[k] - A[k]) * t;
  cur.moon.copy(A.moon).lerp(B.moon, t).normalize();
  cur.zw.set(0, 0, 0);
  const add = (z, k) => { if (z === 'parc') cur.zw.x += k; else if (z === 'rue') cur.zw.y += k; else cur.zw.z += k; };
  add(za, 1 - t); add(zb, t);
  return cur;
}

// ======================= Ciel : dégradé, soleil, lune, étoiles et silhouettes de l'horizon =======================
const HW = 2048, HH = 512, PXD = HW / 120; // ±60° de large, de -6° à +24° de haut (17 px par degré)
const hx = az => (az / 120 + 0.5) * HW, hy = el => (1 - (el + 6) / 30) * HH;
function layer(paint) {
  const c = document.createElement('canvas'); c.width = HW; c.height = HH;
  const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, HW, HH); x.fillStyle = '#fff'; x.strokeStyle = '#fff';
  paint(x);
  return x.getImageData(0, 0, HW, HH).data;
}
function pack(layers) { // 4 calques en niveaux de gris -> une texture RGBA (ligne 0 en bas)
  const data = new Uint8Array(HW * HH * 4);
  for (let r = 0; r < HH; r++) {
    const src = (HH - 1 - r) * HW * 4, dst = r * HW * 4;
    for (let i = 0; i < HW; i++) for (let c = 0; c < 4; c++) data[dst + i * 4 + c] = layers[c][src + i * 4];
  }
  const t = new THREE.DataTexture(data, HW, HH, THREE.RGBAFormat);
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}
function rooftops(x, az0, az1, hMin, hMax, chim) {
  for (let az = az0; az < az1;) {
    const w = rand(2.2, 5.5), h = rand(hMin, hMax), m = rand(0.35, 0.8);
    x.beginPath(); x.moveTo(hx(az), HH); x.lineTo(hx(az), hy(h)); x.lineTo(hx(az + 0.45), hy(h + m)); x.lineTo(hx(az + w - 0.45), hy(h + m)); x.lineTo(hx(az + w), hy(h)); x.lineTo(hx(az + w), HH); x.fill();
    if (chim) for (let c = az + rand(0.3, 1); c < az + w - 0.4; c += rand(0.9, 2.4)) { x.fillRect(hx(c), hy(h + m + 0.45), 0.32 * PXD, 0.5 * PXD); x.fillRect(hx(c) + 1, hy(h + m + 0.62), 0.08 * PXD, 0.2 * PXD); x.fillRect(hx(c) + 0.18 * PXD, hy(h + m + 0.62), 0.08 * PXD, 0.2 * PXD); }
    az += w;
  }
}
function windowsIn(x, az0, az1, e0, e1, n) {
  for (let i = 0; i < n; i++) { const a = rand(az0, az1), e = rand(e0, e1); x.fillRect(hx(a), hy(e), rand(0.08, 0.16) * PXD, rand(0.1, 0.18) * PXD); }
}
function sacreCoeur(x, a, e, k = 1) { // basilique sur la butte : dômes, lanterne, campanile
  const X = d => hx(a + d * k), Y = h => hy(e + h * k), P = PXD * k;
  x.fillRect(X(-2.9), Y(1.3), 5.8 * P, 1.3 * P + 40);
  x.fillRect(X(-1.0), Y(2.3), 2.0 * P, 1.1 * P);
  x.beginPath(); x.ellipse(X(0), Y(2.4), 1.0 * P, 1.9 * P, 0, Math.PI, 0); x.fill();
  x.fillRect(X(-0.22), Y(4.7), 0.44 * P, 0.5 * P); x.beginPath(); x.ellipse(X(0), Y(4.7), 0.24 * P, 0.5 * P, 0, Math.PI, 0); x.fill();
  x.fillRect(X(-0.04), Y(5.6), 0.08 * P, 0.35 * P);
  for (const s of [-1, 1]) { x.fillRect(X(s * 1.95 - 0.45), Y(1.8), 0.9 * P, 0.6 * P); x.beginPath(); x.ellipse(X(s * 1.95), Y(1.8), 0.45 * P, 0.85 * P, 0, Math.PI, 0); x.fill(); x.fillRect(X(s * 1.95 - 0.03), Y(2.6), 0.06 * P, 0.3 * P); }
  x.fillRect(X(2.55), Y(1.3), 0.5 * P, 3.2 * P); x.beginPath(); x.ellipse(X(2.8), Y(3.2), 0.25 * P, 0.55 * P, 0, Math.PI, 0); x.fill();
}
function eiffel(x, a, e0, e1) { // silhouette de la tour, avec ses arches et quelques croisillons
  const H = e1 - e0, X = d => hx(a + d), Y = t => hy(e0 + t * H);
  const side = [[-1.45, 0], [-0.98, 0.1], [-0.78, 0.22], [-0.9, 0.22], [-0.9, 0.245], [-0.6, 0.245], [-0.44, 0.38], [-0.38, 0.45], [-0.47, 0.45], [-0.47, 0.47], [-0.29, 0.47], [-0.16, 0.66], [-0.1, 0.82], [-0.15, 0.82], [-0.15, 0.845], [-0.06, 0.845], [-0.035, 0.95], [0, 1]];
  x.beginPath(); side.forEach(([d, t], i) => (i ? x.lineTo : x.moveTo).call(x, X(d), Y(t)));
  [...side].reverse().forEach(([d, t]) => x.lineTo(X(-d), Y(t))); x.closePath(); x.fill();
  x.fillStyle = '#000';
  x.beginPath(); x.ellipse(X(0), Y(0), 0.78 * PXD, 0.15 * H * PXD, 0, Math.PI, 0); x.fill();
  x.beginPath(); x.ellipse(X(0), Y(0.245), 0.38 * PXD, 0.08 * H * PXD, 0, Math.PI, 0); x.fill();
  x.globalAlpha = 0.45; x.lineWidth = 1;
  for (let t = 0.05; t < 0.8; t += 0.06) { x.beginPath(); x.moveTo(X(-0.9 + t), Y(t)); x.lineTo(X(0.9 - t), Y(t + 0.05)); x.stroke(); x.beginPath(); x.moveTo(X(0.9 - t), Y(t)); x.lineTo(X(-0.9 + t), Y(t + 0.05)); x.stroke(); }
  x.globalAlpha = 1; x.fillStyle = '#fff';
}
const EIFFEL_AZ = 7, EIFFEL_TOP = 10.6; // la tour Eiffel, au loin sur les toits (degrés)
function horizonTextures() {
  const hills = layer(x => {
    x.beginPath(); x.moveTo(0, HH); let az = -62; x.lineTo(hx(az), hy(1.2));
    while (az < 62) { const w = rand(5, 11), sunny = Math.abs(az + w / 2 - 20) < 8; x.lineTo(hx(az + w / 2), hy(sunny ? rand(1.4, 2.4) : rand(2.6, 6.6))); az += w; x.lineTo(hx(az), hy(rand(0.8, 2.0))); }
    x.lineTo(HW, HH); x.closePath(); x.fill();
  });
  const trees = layer(x => {
    for (let az = -62; az < 62; az += rand(0.45, 1.0)) { x.beginPath(); x.ellipse(hx(az), hy(rand(0.5, 1.2)), rand(0.6, 1.1) * PXD, rand(0.45, 0.85) * PXD, 0, 0, 7); x.fill(); }
    x.fillRect(0, hy(0.6), HW, HH);
  });
  const rue = layer(x => {
    x.fillRect(0, hy(0.9), HW, HH);
    rooftops(x, -62, 62, 1.0, 2.4, true);
    x.beginPath(); x.moveTo(hx(-16), hy(2.2)); x.quadraticCurveTo(hx(0.5), hy(5.6), hx(16), hy(2.2)); x.lineTo(hx(16), HH); x.lineTo(hx(-16), HH); x.fill();
    sacreCoeur(x, 0.5, 3.9, 0.8);
  });
  const rueWin = layer(x => {
    windowsIn(x, -62, 62, -0.5, 2.2, 520);
    x.fillStyle = '#3a3a3a'; sacreCoeur(x, 0.5, 3.9, 0.8); x.fillStyle = '#fff';
    windowsIn(x, -10, 10, 2.4, 3.8, 40);
  });
  const far = layer(x => { x.fillRect(0, hy(0.2), HW, HH); rooftops(x, -62, 62, 0.3, 1.1, true); });
  const near = layer(x => { x.fillRect(0, hy(-0.5), HW, HH); rooftops(x, -62, 62, -0.2, 1.6, true); });
  const toitsWin = layer(x => { windowsIn(x, -62, 62, 0.25, 1.2, 900); windowsIn(x, -62, 62, -1.6, 1.5, 700); x.fillRect(hx(EIFFEL_AZ) - 2, hy(EIFFEL_TOP) - 2, 4, 4); });
  const tower = layer(x => eiffel(x, EIFFEL_AZ, 0.4, EIFFEL_TOP));
  return [pack([hills, trees, rue, rueWin]), pack([far, near, toitsWin, tower])];
}

function makeSky() {
  const [horA, horB] = horizonTextures();
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      top: { value: new THREE.Color() }, mid: { value: new THREE.Color() }, low: { value: new THREE.Color() }, fogC: { value: new THREE.Color() },
      sunDir: { value: new THREE.Vector3(0.36, 0.075, -1).normalize() }, moonDir: { value: new THREE.Vector3(0, 0.2, -1).normalize() },
      time: { value: 0 }, sunK: { value: 1 }, moonK: { value: 0 }, starK: { value: 1 }, starLow: { value: 0.18 }, winK: { value: 0 }, eiffelK: { value: 0 },
      horA: { value: horA }, horB: { value: horB }, zw: { value: new THREE.Vector3(1, 0, 0) },
      hillC: { value: new THREE.Color('#5c4e8c') }, treeC: { value: new THREE.Color('#6c5b7e') }, rueC: { value: new THREE.Color('#3d3970') },
      winC: { value: new THREE.Color('#ffbd66') }, farC: { value: new THREE.Color('#222b5c') }, nearC: { value: new THREE.Color('#141a3e') }, towerC: { value: new THREE.Color('#1b2150') },
    },
    vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 top; uniform vec3 mid; uniform vec3 low; uniform vec3 fogC; uniform vec3 sunDir; uniform vec3 moonDir;
      uniform float time; uniform float sunK; uniform float moonK; uniform float starK; uniform float starLow; uniform float winK; uniform float eiffelK;
      uniform sampler2D horA; uniform sampler2D horB; uniform vec3 zw;
      uniform vec3 hillC; uniform vec3 treeC; uniform vec3 rueC; uniform vec3 winC; uniform vec3 farC; uniform vec3 nearC; uniform vec3 towerC;
      varying vec3 vDir;
      float hash(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 45.164))) * 43758.5453); }
      void main(){
        vec3 d = normalize(vDir); float h = d.y;
        vec3 c = mix(low, mid, smoothstep(-0.03, 0.22, h)); c = mix(c, top, smoothstep(0.22, 0.75, h));
        float s = max(dot(d, sunDir), 0.0);
        c += vec3(1.0, 0.72, 0.42) * (pow(s, 10.0) * 0.32 + pow(s, 90.0) * 0.55) * sunK;
        c = mix(c, vec3(1.0, 0.88, 0.62), smoothstep(0.9982, 0.999, s) * clamp(sunK, 0.0, 1.0));
        vec3 q = floor(d * 320.0);
        float st = step(0.9972, hash(q)) * smoothstep(0.4, 0.12, length(fract(d * 320.0) - 0.5)) * smoothstep(starLow, starLow + 0.25, h);
        c += st * (0.55 + 0.45 * sin(time * 1.7 + hash(q + 3.1) * 6.28)) * 0.9 * starK;
        float m = dot(d, moonDir);
        c += vec3(0.5, 0.62, 1.0) * (pow(max(m, 0.0), 30.0) * 0.16 + pow(max(m, 0.0), 300.0) * 0.3) * moonK;
        vec3 mu = normalize(cross(moonDir, vec3(0.0, 1.0, 0.0))); vec3 mv = cross(mu, moonDir);
        vec2 mp = vec2(dot(d, mu), dot(d, mv)) / 0.054;
        float cr = smoothstep(0.34, 0.26, length(mp - vec2(0.28, 0.22))) * 0.5 + smoothstep(0.24, 0.17, length(mp - vec2(-0.3, -0.12))) * 0.45
                 + smoothstep(0.16, 0.1, length(mp - vec2(0.12, -0.42))) * 0.4 + smoothstep(0.12, 0.07, length(mp - vec2(-0.12, 0.42))) * 0.35;
        float disk = smoothstep(1.0, 0.94, length(mp)) * step(0.0, m);
        c = mix(c, vec3(1.0, 0.97, 0.88) * (1.0 - 0.16 * cr), disk * moonK);
        float az = atan(d.x, -d.z), el = asin(clamp(h, -1.0, 1.0));
        vec2 uv = vec2(az / 2.0944 + 0.5, (el + 0.10472) / 0.5236);
        float inside = step(0.0, uv.x) * step(uv.x, 1.0) * step(uv.y, 1.0);
        vec4 a = texture2D(horA, clamp(uv, 0.002, 0.998)) * inside, b = texture2D(horB, clamp(uv, 0.002, 0.998)) * inside;
        c = mix(c, hillC, a.r * zw.x);
        c = mix(c, treeC, a.g * zw.x);
        c = mix(c, rueC, a.b * zw.y);
        c = mix(c, winC, a.a * zw.y * winK);
        c = mix(c, towerC, b.a * zw.z);
        if (eiffelK > 0.001) { // la tour Eiffel illuminée : dorée, scintillante, et son phare qui tourne
          float k = zw.z * eiffelK, tk = b.a * k;
          c += vec3(1.0, 0.58, 0.2) * texture2D(horB, clamp(uv, 0.002, 0.998), 4.5).a * inside * k * 0.6;
          c = mix(c, vec3(1.0, 0.7, 0.3), tk * 0.92);
          float sp = step(0.88, hash(vec3(floor(vec2(az, el) * 1150.0), floor(time * 12.0))));
          c += vec3(1.0, 0.98, 0.92) * sp * tk * 1.6;
          float bx = az - ${(Math.PI / 180 * 7).toFixed(5)}, by = el - ${(Math.PI / 180 * 10.75).toFixed(5)}, sw = cos(time * 0.8);
          float beam = exp(-pow(by * 140.0, 2.0)) * smoothstep(0.95 * abs(sw) + 0.01, 0.0, abs(bx)) * step(0.0, bx * sw);
          c += vec3(1.0, 0.93, 0.72) * beam * 0.4 * k;
          c += vec3(1.0, 0.95, 0.8) * exp(-(bx * bx + by * by) * 70000.0) * (0.5 + 0.5 * abs(sw)) * k;
        }
        c = mix(c, farC, b.r * zw.z);
        c = mix(c, nearC, b.g * zw.z);
        c = mix(c, winC, b.b * zw.z * winK);
        c = mix(c, fogC, smoothstep(0.012, -0.03, h));
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  return new THREE.Mesh(new THREE.SphereGeometry(60, 48, 24), mat); // seule la direction compte : le ciel peut rester petit
}

// ======================= Textures des sols =======================
function rr(x, X, Y, W, H, R) { x.beginPath(); x.moveTo(X + R, Y); x.arcTo(X + W, Y, X + W, Y + H, R); x.arcTo(X + W, Y + H, X, Y + H, R); x.arcTo(X, Y + H, X, Y, R); x.arcTo(X, Y, X + W, Y, R); x.closePath(); x.fill(); }
const grassTex = canvasTex(256, 256, (x, w, h) => {
  x.fillStyle = '#4f7c4e'; x.fillRect(0, 0, w, h);
  for (let i = 0; i < 2600; i++) {
    x.fillStyle = Math.random() < 0.5 ? `rgba(40,${80 + rnd(40)},50,0.45)` : `rgba(${110 + rnd(50)},${150 + rnd(50)},90,0.35)`;
    x.fillRect(Math.random() * w, Math.random() * h, 1.6, 3 + Math.random() * 5);
  }
}, [14, 2]);
const pathTex = canvasTex(128, 512, (x, w, h) => {
  x.fillStyle = '#dcbb8c'; x.fillRect(0, 0, w, h);
  for (let i = 0; i < 1400; i++) {
    x.fillStyle = Math.random() < 0.5 ? 'rgba(145,105,68,.32)' : 'rgba(255,242,214,.4)';
    x.beginPath(); x.arc(Math.random() * w, Math.random() * h, 0.6 + Math.random() * 1.8, 0, 7); x.fill();
  }
  for (const cx of [6, w - 6]) for (let y = 0; y < h; y += 12.8) {
    x.fillStyle = `hsl(${20 + rnd(15)}, 14%, ${46 + rnd(16)}%)`;
    x.beginPath(); x.ellipse(cx + rand(-1, 1), y + 6.4, 6.5, 6.1, 0, 0, 7); x.fill();
  }
}, [1, 1]);
const cobbleTex = canvasTex(512, 512, (x, w, h) => { // pavés (2,5 m de côté)
  x.fillStyle = '#2f2f42'; x.fillRect(0, 0, w, h);
  const rowH = 32;
  for (let r = 0; r < h / rowH; r++) {
    let X = -rand(4, 30), Y = r * rowH;
    while (X < w) {
      const cw = Math.min(rand(36, 50), w + 30 - X), g = 92 + rnd(34);
      for (const dx of [0, -w, w]) {
        x.fillStyle = `rgb(${g + rnd(8)},${g + rnd(8)},${g + 18 + rnd(12)})`; rr(x, X + dx + 2, Y + 2, cw - 4, rowH - 4, 7);
        x.fillStyle = 'rgba(255,255,255,.13)'; rr(x, X + dx + 6, Y + 4, cw - 14, 6, 3);
        x.fillStyle = 'rgba(0,0,0,.16)'; rr(x, X + dx + 4, Y + rowH - 10, cw - 8, 6, 3);
      }
      X += cw;
    }
  }
}, [2.4, 4]);
const slabTex = canvasTex(256, 512, (x, w, h) => { // grandes dalles claires (le chemin du chat dans la rue)
  x.fillStyle = '#5c5a6c'; x.fillRect(0, 0, w, h);
  const rows = 6, rh = h / rows;
  for (let r = 0; r < rows; r++) {
    const off = r % 2 ? w / 2 : 0;
    for (let k = -1; k < 2; k++) {
      const X = off + k * (w / 2), g = 168 + rnd(22);
      x.fillStyle = `rgb(${g},${g - 4},${g + 10})`; x.fillRect(X + 2, r * rh + 2, w / 2 - 4, rh - 4);
      for (let i = 0; i < 60; i++) { x.fillStyle = Math.random() < 0.5 ? 'rgba(0,0,0,.06)' : 'rgba(255,255,255,.08)'; x.fillRect(X + 4 + Math.random() * (w / 2 - 10), r * rh + 4 + Math.random() * (rh - 10), 2, 2); }
    }
  }
}, [1, 3]);
const zincTex = canvasTex(256, 256, (x, w, h) => { // zinc des toits, joints debout tous les 25 cm
  const gr = x.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#6c7488'); gr.addColorStop(1, '#5d6579');
  x.fillStyle = gr; x.fillRect(0, 0, w, h);
  for (let i = 0; i < 900; i++) { x.fillStyle = Math.random() < 0.5 ? 'rgba(0,0,0,.05)' : 'rgba(255,255,255,.06)'; x.fillRect(Math.random() * w, Math.random() * h, 2, 6 + Math.random() * 12); }
  for (let X = 0; X < w; X += 32) { x.fillStyle = '#9aa2b4'; x.fillRect(X, 0, 3, h); x.fillStyle = '#41485c'; x.fillRect(X + 3, 0, 2, h); }
});
zincTex.wrapS = zincTex.wrapT = THREE.RepeatWrapping;
const plankTex = canvasTex(128, 256, (x, w, h) => { // passerelle en planches sur le toit
  for (let i = 0; i < 16; i++) {
    const Y = i * 16, l = 34 + rnd(12);
    x.fillStyle = `hsl(${24 + rnd(8)}, ${34 + rnd(10)}%, ${l}%)`; x.fillRect(0, Y, w, 16);
    x.fillStyle = 'rgba(0,0,0,.35)'; x.fillRect(0, Y + 14, w, 2);
    x.fillStyle = 'rgba(255,255,255,.08)'; x.fillRect(0, Y + 1, w, 2);
    x.fillStyle = 'rgba(30,20,10,.5)'; for (const X of [10, w - 12]) x.fillRect(X, Y + 6, 2, 2);
  }
});
plankTex.wrapS = plankTex.wrapT = THREE.RepeatWrapping;
const paveTex = cobbleTex.clone(); paveTex.repeat.set(1.6, 5); paveTex.needsUpdate = true; // petits pavés des allées du Père-Lachaise

// ======================= Les objets du décor (fabriqués à la demande, puis réutilisés) =======================
const C = 10, NCH = 9, BACK = 18; // tranches de 10 m, de 18 m derrière le chat à ~70 m devant
const FACADE_X = 4.6, VOISIN_X = 6.6, VOISIN_Y = -12.6;
const M = {};
function mats() {
  Object.assign(M, {
    grass: toon('#ffffff', { map: grassTex }), path: toon('#ffffff', { map: pathTex }), vc: toonVC(),
    cobble: toon('#ffffff', { map: cobbleTex }), slab: toon('#ffffff', { map: slabTex }), zinc: toon('#ffffff', { map: zincTex }), plank: toon('#ffffff', { map: plankTex }),
    grassCim: toon('#c4cbb6', { map: grassTex }), pave: toon('#e6e2dc', { map: paveTex }),
    bulb: new THREE.MeshBasicMaterial({ color: '#ffe3a6' }), glass: new THREE.MeshBasicMaterial({ color: '#ffd27e' }),
    lampPost: toon('#2d2640'),
    halo: new THREE.SpriteMaterial({ map: glowTex, color: '#ffc978', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.85 }),
    pool: new THREE.MeshBasicMaterial({ map: glowTex, color: '#ffbe70', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.32 }),
    skyGlow: new THREE.SpriteMaterial({ map: glowTex, color: '#ffcf86', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.5 }),
  });
  M.atlas = getAtlas();
}
const GEO = {};
const halo = (parent, y, s, mat = M.halo) => { const h = new THREE.Sprite(mat); h.position.y = y; h.scale.set(s, s, 1); parent.add(h); return h; };
const pool = (parent, s) => { const p = new THREE.Mesh(GEO.pool || (GEO.pool = new THREE.PlaneGeometry(1, 1)), M.pool); p.rotation.x = -Math.PI / 2; p.position.y = 0.02; p.scale.set(s, s, 1); parent.add(p); return p; };
const vcMesh = (geo, parent, shadow = true) => { const m = new THREE.Mesh(geo, M.vc); m.castShadow = shadow; m.receiveShadow = true; if (parent) parent.add(m); return m; };
const flatQuad = (x0, x1, y, z0, z1) => quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0]); // horizontal, face vers le haut

const MAKE = {};
const LEAF_COLS = ['#2f6845', '#3e8655', '#5aa36a'];
// --- Parc ---
for (let v = 0; v < 3; v++) MAKE['sol_parc' + v] = () => {
  const g = new THREE.Group();
  const grass = mesh(GEO.grass || (GEO.grass = flatQuad(-35, 35, 0, -C / 2, C / 2)), M.grass, 0, -0.01, 0, 1, 1, 1, g, false);
  mesh(GEO.path || (GEO.path = flatQuad(-PATH - 0.15, PATH + 0.15, 0, -C / 2, C / 2)), M.path, 0, 0.003, 0, 1, 1, 1, g, false);
  const parts = [], cone = GEO.cone5 || (GEO.cone5 = new THREE.ConeGeometry(1, 1, 5)), oct = GEO.oct || (GEO.oct = new THREE.OctahedronGeometry(1, 0));
  const fcols = ['#ff9ec9', '#fff3c4', '#ffffff', '#c9b4ff', '#ffd166'];
  for (let i = 0; i < 62; i++) {
    const x = (Math.random() < 0.5 ? -1 : 1) * (PATH + 0.12 + Math.random() ** 1.6 * 3.5), z = rand(-C / 2, C / 2), s = rand(0.6, 1.25), r = rand(0, 6.28);
    for (const [dx, h, a] of [[0, 0.18, 0.25], [0.03, 0.14, -0.35], [-0.03, 0.12, 0.5]]) parts.push([cone, M4(x + dx * s, h * s / 2, z, 0.03 * s, h * s, 0.03 * s, 0, r, a), '#64a35e']);
  }
  for (let i = 0; i < 24; i++) {
    const x = (Math.random() < 0.5 ? -1 : 1) * (PATH + 0.2 + Math.random() ** 1.4 * 3), s = rand(0.028, 0.045);
    parts.push([oct, M4(x, 0.12, rand(-C / 2, C / 2), s, s * 0.8, s), pick(fcols)]);
  }
  vcMesh(merge(parts), g, false);
  grass.receiveShadow = true;
  return g;
};
for (let i = 0; i < 4; i++) MAKE['arbre' + i] = () => { // tronc et feuillage en un seul morceau
  const key = 'arbre' + i;
  if (!GEO[key]) { const leaves = TREE_GEOS[i]; GEO[key] = merge([[G.cylLo, M4(0, 0.75, 0, 0.12, 1.5, 0.12), '#6a4a37'], [leaves, I4, LEAF_COLS[i % 3]]]); }
  return vcMesh(GEO[key], null);
};
for (let i = 0; i < 3; i++) MAKE['buisson' + i] = () => {
  const g = new THREE.Group();
  const col = LEAF_COLS[(i + 1) % 3];
  vcMesh(merge([[G.ico, M4(0, 0.22, 0, 0.36, 0.3, 0.34), col], [G.ico, M4(0.3, 0.17, 0.05, 0.26, 0.22, 0.25), col], [G.ico, M4(-0.28, 0.16, -0.04, 0.25, 0.2, 0.24), col]], true), g);
  return g;
};
MAKE.lampe = () => {
  const g = new THREE.Group();
  vcMesh(GEO.lampe || (GEO.lampe = merge([[G.cylLo, M4(0, 1.0, 0, 0.04, 2.0, 0.04), '#2d2640'], [G.cylLo, M4(0, 2.02, 0, 0.12, 0.05, 0.12), '#2d2640']])), g);
  mesh(G.sph, M.bulb, 0, 1.92, 0, 0.1, 0.13, 0.1, g, false);
  halo(g, 1.92, 1.5); pool(g, 2.6);
  return g;
};

// --- Rue ---
MAKE.sol_rue = () => {
  const g = new THREE.Group();
  mesh(GEO.cob || (GEO.cob = flatQuad(-3, 3, 0, -C / 2, C / 2)), M.cobble, 0, 0, 0, 1, 1, 1, g, false);
  mesh(GEO.slab || (GEO.slab = flatQuad(-0.95, 0.95, 0, -C / 2, C / 2)), M.slab, 0, 0.004, 0, 1, 1, 1, g, false);
  if (!GEO.trottoirs) {
    const p = [];
    for (const s of [-1, 1]) {
      const a = s < 0 ? -1 : 1, X = v => a * v;
      p.push([flatQuad(Math.min(X(2.72), X(3)), Math.max(X(2.72), X(3)), 0.002, -C / 2, C / 2), I4, '#3d3c52']); // caniveau
      p.push([flatQuad(Math.min(X(3), X(3.16)), Math.max(X(3), X(3.16)), 0.12, -C / 2, C / 2), I4, '#b7b3c6']); // bordure
      p.push([s < 0 ? quad([-3, 0, C / 2], [-3, 0, -C / 2], [-3, 0.12, -C / 2], [-3, 0.12, C / 2]) : quad([3, 0, -C / 2], [3, 0, C / 2], [3, 0.12, C / 2], [3, 0.12, -C / 2]), I4, '#9d99af']);
      p.push([flatQuad(Math.min(X(3.16), X(FACADE_X + 0.05)), Math.max(X(3.16), X(FACADE_X + 0.05)), 0.12, -C / 2, C / 2), I4, '#57556c']); // trottoir
      for (let z = -C / 2 + 0.83; z < C / 2; z += 1.67) { // potelets parisiens
        p.push([G.cylLo, M4(X(3.32), 0.42, z, 0.05, 0.6, 0.05), '#3b3631']);
        p.push([G.cylLo, M4(X(3.32), 0.56, z, 0.065, 0.05, 0.065), '#5a5247']);
        p.push([G.sphLo, M4(X(3.32), 0.73, z, 0.055, 0.05, 0.055), '#3b3631']);
      }
    }
    GEO.trottoirs = merge(p);
  }
  vcMesh(GEO.trottoirs, g, false);
  return g;
};
// Immeuble haussmannien en un seul morceau : façade peinte, pignons, corniche, toit mansardé, lucarnes, cheminées, store
function immeubleGeo(bays, variant, style, u0) {
  const w = bays * BAY, H = FAC_H, D = 6, R = 2.2, RX = 0.9, zl = w / 2, zr = -w / 2, p = [];
  p.push([quad([0, 0, zl], [0, 0, zr], [0, H, zr], [0, H, zl]), I4, null, (u, v) => facUV(variant, u0 + u * w, v * H)]);
  p.push([quad([-D, 0, zl], [0, 0, zl], [0, H, zl], [-D, H, zl]), I4, null, sw('plaster')]);
  p.push([quad([0, 0, zr], [-D, 0, zr], [-D, H, zr], [0, H, zr]), I4, null, sw('plaster')]);
  p.push([G.box, M4(0.1, H - 0.16, 0, 0.3, 0.34, w), null, sw('stone')]);
  p.push([quad([0, H, zl], [0, H, zr], [-RX, H + R, zr], [-RX, H + R, zl]), I4, null, sw('zinc')]);
  p.push([quad([-RX, H + R, zl], [-RX, H + R, zr], [-D, H + R + 0.2, zr], [-D, H + R + 0.2, zl]), I4, null, sw('zincDark')]);
  p.push([quad([-D, H, zl], [0, H, zl], [-RX, H + R, zl], [-D, H + R + 0.2, zl]), I4, null, sw('zincDark')]);
  p.push([quad([0, H, zr], [-D, H, zr], [-D, H + R + 0.2, zr], [-RX, H + R, zr]), I4, null, sw('zincDark')]);
  // lucarnes : une travée sur deux
  const b0 = Math.round(u0 / BAY);
  for (let b = 0; b < bays; b++) {
    if ((b0 + b) % 2 === 0) continue;
    const zc = zl - (b + 0.5) * BAY, y0 = H + 0.32, hh = 1.05, hw = 0.32, xf = -0.1;
    p.push([quad([xf, y0, zc + hw], [xf, y0, zc - hw], [xf, y0 + hh, zc - hw], [xf, y0 + hh, zc + hw]), I4, null, art(Math.random() < 0.45 ? 'dormerLit' : 'dormerDark')]);
    p.push([quad([-0.9, y0, zc + hw], [xf, y0, zc + hw], [xf, y0 + hh, zc + hw], [-0.9, y0 + hh, zc + hw]), I4, null, sw('zinc')]);
    p.push([quad([xf, y0, zc - hw], [-0.9, y0, zc - hw], [-0.9, y0 + hh, zc - hw], [xf, y0 + hh, zc - hw]), I4, null, sw('zinc')]);
    const yt = y0 + hh, ap = yt + 0.32;
    p.push([quad([xf + 0.06, yt, zc + hw + 0.06], [xf + 0.06, ap, zc], [-0.95, ap, zc], [-0.95, yt, zc + hw + 0.06]), I4, null, sw('zincDark')]);
    p.push([quad([xf + 0.06, ap, zc], [xf + 0.06, yt, zc - hw - 0.06], [-0.95, yt, zc - hw - 0.06], [-0.95, ap, zc]), I4, null, sw('zincDark')]);
    p.push([quad([xf + 0.05, yt, zc + hw + 0.04], [xf + 0.05, yt, zc - hw - 0.04], [xf + 0.05, ap - 0.02, zc], [xf + 0.05, ap - 0.02, zc]), I4, null, sw('stone')]);
  }
  // souches de cheminée sur les murs mitoyens
  const stacks = bays <= 3 ? [zl - 0.4] : [zl - 0.4, zr + 0.4];
  for (const zc of stacks) {
    const top = H + R + 0.2 + 1.0, brick = style ? 'brick' : 'plaster';
    p.push([G.box, M4(-3, top - 0.6, zc, 1.8, 1.2, 0.5), null, sw(brick)]);
    p.push([G.box, M4(-3, top + 0.04, zc, 1.9, 0.08, 0.58), null, sw('stone')]);
    for (let i = 0; i < 5; i++) p.push([G.cylLo, M4(-3.7 + i * 0.35, top + 0.2, zc, 0.07, 0.26, 0.07), null, sw('terracotta')]);
  }
  // store rayé au-dessus d'une boutique
  if (style && bays >= 3) {
    const shops = [[0, 2], [3, 2], [5, 2]].filter(([s, n]) => s >= b0 && s + n <= b0 + bays);
    if (shops.length) {
      const [s, n] = shops[0], za = zl - (s - b0) * BAY - 0.08, zb = za - n * BAY + 0.16, st = art(variant ? 'awningGreen' : 'awningRed');
      p.push([quad([0.02, 2.42, za], [0.02, 2.42, zb], [1.0, 2.05, zb], [1.0, 2.05, za]), I4, null, st]);
      p.push([quad([1.0, 2.04, za], [1.0, 2.04, zb], [0.02, 2.41, zb], [0.02, 2.41, za]), I4, null, st]);
      p.push([quad([1.0, 1.86, za], [1.0, 1.86, zb], [1.0, 2.05, zb], [1.0, 2.05, za]), I4, null, st]);
    }
  }
  return merge(p);
}
const IMM = []; // gabarits : [travées, variante, style, décalage]
for (const bays of [3, 4, 7]) for (let variant = 0; variant < 2; variant++) for (let style = 0; style < 2; style++) {
  const offs = bays === 7 ? [0] : bays === 3 ? [0, 2, 4] : [0, 1, 3];
  for (const o of offs) { const key = `imm${bays}_${variant}${style}${o}`; IMM.push([bays, key]); MAKE[key] = () => { const m = new THREE.Mesh(GEO[key] || (GEO[key] = immeubleGeo(bays, variant, style, o * BAY)), M.atlas); m.receiveShadow = false; return m; }; }
}
const immKey = bays => pick(IMM.filter(([b]) => b === bays))[1];
const SPLITS = [[7], [7], [3, 4], [4, 3]];
MAKE.reverbere = () => { // candélabre parisien vert sombre, lanterne allumée
  const g = new THREE.Group();
  if (!GEO.reverbere) GEO.reverbere = merge([
    [G.cyl6, M4(0, 0.2, 0, 0.13, 0.4, 0.13), '#20352e'], [G.cyl6, M4(0, 0.45, 0, 0.09, 0.12, 0.09), '#2b4a40'],
    [new THREE.CylinderGeometry(0.035, 0.055, 1, 8), M4(0, 1.45, 0, 1, 2.0, 1), '#20352e'], [G.sphLo, M4(0, 2.45, 0, 0.06, 0.05, 0.06), '#2b4a40'],
    [new THREE.CylinderGeometry(0.06, 0.03, 1, 4), M4(0, 2.55, 0, 1, 0.14, 1, 0, Math.PI / 4), '#20352e'],
    [new THREE.ConeGeometry(0.2, 0.16, 4), M4(0, 3.0, 0, 1, 1, 1, 0, Math.PI / 4), '#20352e'], [G.sphLo, M4(0, 3.12, 0, 0.035, 0.05, 0.035), '#c9a24a'],
  ]);
  vcMesh(GEO.reverbere, g);
  mesh(GEO.lantern || (GEO.lantern = new THREE.CylinderGeometry(0.16, 0.1, 0.32, 4)), M.glass, 0, 2.78, 0, 1, 1, 1, g, false).rotation.y = Math.PI / 4;
  halo(g, 2.78, 1.9); pool(g, 3.2);
  return g;
};
MAKE.terrasse = () => { // terrasse de café : store rayé et petites tables rondes
  const g = new THREE.Group(), p = [];
  for (const z of [-0.95, 0.95]) {
    p.push([G.cylLo, M4(0.75, 0.46, z, 0.24, 0.03, 0.24), '#f0ece4'], [G.cylLo, M4(0.75, 0.24, z, 0.025, 0.44, 0.025), '#2a2630'], [G.cylLo, M4(0.75, 0.02, z, 0.13, 0.03, 0.13), '#2a2630']);
    for (const dz of [-0.36, 0.36]) {
      p.push([G.box, M4(0.75, 0.27, z + dz, 0.26, 0.04, 0.22), '#b48a52'], [G.box, M4(0.75, 0.44, z + dz + Math.sign(dz) * 0.11, 0.26, 0.32, 0.03), '#c49a60']);
      for (const [lx, lz] of [[-0.1, -0.08], [0.1, -0.08], [-0.1, 0.08], [0.1, 0.08]]) p.push([G.cylLo, M4(0.75 + lx, 0.13, z + dz + lz, 0.012, 0.26, 0.012), '#2a2630']);
    }
  }
  vcMesh(merge(p), g);
  const st = art(Math.random() < 0.5 ? 'awningRed' : 'awningGreen');
  const a = merge([[quad([0.02, 2.42, 1.6], [0.02, 2.42, -1.6], [1.3, 2.0, -1.6], [1.3, 2.0, 1.6]), I4, null, st], [quad([1.3, 1.99, 1.6], [1.3, 1.99, -1.6], [0.02, 2.41, -1.6], [0.02, 2.41, 1.6]), I4, null, st], [quad([1.3, 1.8, 1.6], [1.3, 1.8, -1.6], [1.3, 2.0, -1.6], [1.3, 2.0, 1.6]), I4, null, st]]);
  g.add(new THREE.Mesh(a, M.atlas));
  return g;
};
MAKE.colonne = () => { // colonne Morris couverte d'affiches
  const g = new THREE.Group(), p = [[G.cyl, M4(0, 0.16, 0, 0.5, 0.32, 0.5), '#24413a'], [G.cyl, M4(0, 2.0, 0, 0.47, 0.12, 0.47), '#24413a']];
  const cols = ['#e9c46a', '#e76f51', '#f4f1de', '#2a9d8f', '#8e5ea2', '#f4a261', '#e5e5e5', '#d1495b'];
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; p.push([G.box, M4(Math.sin(a) * 0.41, 1.12, Math.cos(a) * 0.41, 0.22, 1.5, 0.04, 0, a), cols[i % 8]]); }
  p.push([G.cyl, M4(0, 1.12, 0, 0.4, 1.6, 0.4), '#2e4f46'], [G.sph, M4(0, 2.06, 0, 0.46, 0.38, 0.46), '#2e4f46'], [G.sphLo, M4(0, 2.5, 0, 0.07, 0.1, 0.07), '#c9a24a'], [G.cylLo, M4(0, 2.4, 0, 0.03, 0.15, 0.03), '#2e4f46']);
  vcMesh(merge(p), g);
  return g;
};
MAKE.arbre_rue = () => { // arbre d'alignement dans sa grille
  const g = new THREE.Group(), p = [[G.cylLo, M4(0, 0.135, 0, 0.42, 0.03, 0.42), '#24222c'], [G.cylLo, M4(0, 1.0, 0, 0.08, 2.0, 0.08), '#6f5a47']];
  for (let i = 0; i < 5; i++) p.push([G.ico, M4(rand(-0.28, 0.28), 2.3 + rand(-0.15, 0.35), rand(-0.4, 0.4), rand(0.42, 0.6), rand(0.4, 0.55), rand(0.42, 0.6)), pick(['#3f7d4e', '#4c8c58', '#366c45'])]);
  vcMesh(merge(p, true), g);
  return g;
};
MAKE.banc_rue = () => { // banc double, lattes vertes et pieds en fonte
  const g = new THREE.Group(), p = [];
  for (const s of [-1, 1]) {
    for (let k = 0; k < 3; k++) p.push([G.box, M4(s * (0.12 + k * 0.1), 0.25, 0, 0.08, 0.035, 1.5), '#2f6a4f']);
    for (let k = 0; k < 2; k++) p.push([G.box, M4(s * 0.04, 0.38 + k * 0.1, 0, 0.03, 0.07, 1.5), '#2f6a4f']);
  }
  for (const z of [-0.62, 0.62]) p.push([G.box, M4(0, 0.13, z, 0.62, 0.26, 0.05), '#26222c'], [G.box, M4(0, 0.36, z, 0.05, 0.3, 0.05), '#26222c']);
  vcMesh(merge(p), g);
  return g;
};
MAKE.fontaine = () => { // fontaine Wallace
  const g = new THREE.Group(), p = [[G.cyl6, M4(0, 0.14, 0, 0.32, 0.28, 0.32), '#1f3a32'], [G.cyl6, M4(0, 0.34, 0, 0.26, 0.12, 0.26), '#2a4a40']];
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; p.push([G.cylLo, M4(Math.sin(a) * 0.15, 0.82, Math.cos(a) * 0.15, 0.05, 0.85, 0.05), '#2a4a40']); }
  p.push([G.cylLo, M4(0, 1.28, 0, 0.26, 0.08, 0.26), '#1f3a32'], [G.cone, M4(0, 1.5, 0, 0.24, 0.36, 0.24), '#2a4a40'], [G.sphLo, M4(0, 1.72, 0, 0.05, 0.06, 0.05), '#2a4a40']);
  vcMesh(merge(p), g);
  return g;
};

// --- Toits ---
MAKE.sol_toits = () => {
  const g = new THREE.Group();
  if (!GEO.zinc) {
    const s = 2; // 1 répétition de la texture = 2 m
    GEO.zinc = merge([
      [flatQuad(-1.6, 1.6, 0, -C / 2, C / 2), I4, null, (u, v) => [u * 3.2 / s, v * C / s]],
      [quad([-1.6, 0, C / 2], [-1.6, 0, -C / 2], [-3.4, -2.6, -C / 2], [-3.4, -2.6, C / 2]), I4, null, (u, v) => [u * C / s, v * 3.16 / s]],
      [quad([1.6, 0, -C / 2], [1.6, 0, C / 2], [3.4, -2.6, C / 2], [3.4, -2.6, -C / 2]), I4, null, (u, v) => [u * C / s, v * 3.16 / s]],
    ]);
    GEO.plank = merge([[flatQuad(-0.55, 0.55, 0, -C / 2, C / 2), I4, null, (u, v) => [u, v * C / 2]]]);
    const p = [];
    for (const a of [-1, 1]) {
      p.push([new THREE.CylinderGeometry(0.05, 0.05, C, 6), M4(a * 1.6, 0.02, 0, 1, 1, 1, Math.PI / 2), '#aab7cd']);
      p.push([G.box, M4(a * 3.5, -2.78, 0, 0.36, 0.34, C), '#e4d9c3'], [G.box, M4(a * 3.42, -2.56, 0, 0.16, 0.12, C), '#4c5368']);
      p.push([G.box, M4(a * 3.55, -7.5, 0, 0.1, 9.2, C), '#2c3150']);
    }
    p.push([flatQuad(-40, 40, -12, -C / 2, C / 2), I4, '#0c1026']);
    GEO.toitsVC = merge(p);
  }
  mesh(GEO.zinc, M.zinc, 0, 0, 0, 1, 1, 1, g, false);
  mesh(GEO.plank, M.plank, 0, 0.014, 0, 1, 1, 1, g, false);
  vcMesh(GEO.toitsVC, g, false);
  return g;
};
for (let v = 0; v < 3; v++) MAKE['souche' + v] = () => { // souche de cheminée et ses pots en terre cuite
  const g = new THREE.Group(), n = 3 + v, L = 0.3 + n * 0.28, h = 0.9 + v * 0.25;
  const p = [[G.box, M4(0, (h - 1.9) / 2, 0, 0.55, h + 1.9, L), v === 1 ? '#b8755a' : '#a9634a'], [G.box, M4(0, h + 0.03, 0, 0.62, 0.08, L + 0.08), '#e4d9c3']];
  for (let i = 0; i < n; i++) p.push([G.cylLo, M4(0, h + 0.2, -L / 2 + 0.29 + i * 0.28, 0.075, 0.28, 0.075), '#c4663a'], [G.cylLo, M4(0, h + 0.35, -L / 2 + 0.29 + i * 0.28, 0.085, 0.04, 0.085), '#a8532d']);
  vcMesh(merge(p), g);
  return g;
};
MAKE.antenne = () => {
  const g = new THREE.Group(), p = [[G.cylLo, M4(0, 0.9, 0, 0.022, 1.8, 0.022), '#9aa3b5'], [G.box, M4(0, 0.04, 0, 0.2, 0.08, 0.2), '#5d6478']];
  for (let i = 0; i < 4; i++) p.push([G.cylLo, M4(0, 1.45 + i * 0.12, 0, 0.012, 0.7 - i * 0.12, 0.012, Math.PI / 2), '#9aa3b5']);
  p.push([G.cylLo, M4(0, 1.62, 0, 0.012, 0.012, 0.6, 0, 0, 0), '#9aa3b5']);
  vcMesh(merge(p), g);
  return g;
};
MAKE.velux = () => { // fenêtre de toit éclairée par en dessous
  const g = new THREE.Group();
  vcMesh(GEO.veluxF || (GEO.veluxF = merge([[G.box, M4(0, 0.05, 0, 0.5, 0.1, 0.66), '#3e465c']])), g);
  mesh(GEO.veluxG || (GEO.veluxG = flatQuad(-0.2, 0.2, 0, -0.27, 0.27)), M.glass, 0, 0.105, 0, 1, 1, 1, g, false);
  halo(g, 0.35, 1.1, M.skyGlow);
  return g;
};

// --- Passages d'une zone à l'autre ---
MAKE.porte_parc_rue = () => { // grille du parc : piliers de pierre, lanternes, grille ouverte
  const g = new THREE.Group(), p = [], fer = [];
  for (const s of [-1, 1]) {
    p.push([G.box, M4(s * 1.75, 1.15, 0, 0.5, 2.3, 0.5), '#e8dcc3'], [G.box, M4(s * 1.75, 2.36, 0, 0.6, 0.14, 0.6), '#d6c8ab'], [G.box, M4(s * 1.75, 0.08, 0, 0.6, 0.16, 0.6), '#d6c8ab']);
    p.push([G.box, M4(s * 4.2, 0.25, 0, 4.4, 0.5, 0.3), '#d6c8ab']);
    for (let x = 2.1; x < 6.4; x += 0.16) fer.push([G.cylLo, M4(s * x, 0.95, 0, 0.018, 0.9, 0.018), '#1b1822'], [G.cone, M4(s * x, 1.44, 0, 0.03, 0.09, 0.03), '#d4a94a']);
    fer.push([G.box, M4(s * 4.25, 1.3, 0, 4.3, 0.03, 0.03), '#1b1822'], [G.box, M4(s * 4.25, 0.62, 0, 4.3, 0.03, 0.03), '#1b1822']);
    for (let k = 0; k < 9; k++) { // battant ouvert, rabattu le long du chemin
      const z = -(0.15 + k * 0.15);
      fer.push([G.cylLo, M4(s * 1.46, 1.05, z, 0.016, 1.9, 0.016), '#1b1822'], [G.cone, M4(s * 1.46, 2.04, z, 0.026, 0.08, 0.026), '#d4a94a']);
    }
    fer.push([G.box, M4(s * 1.46, 1.75, -0.75, 0.025, 0.03, 1.4), '#1b1822'], [G.box, M4(s * 1.46, 0.35, -0.75, 0.025, 0.03, 1.4), '#1b1822']);
  }
  vcMesh(merge(p), g); vcMesh(merge(fer), g);
  for (const s of [-1, 1]) { mesh(G.sph, M.bulb, s * 1.75, 2.62, 0, 0.13, 0.17, 0.13, g, false); halo(g, 2.62, 1.6).position.x = s * 1.75; }
  return g;
};
MAKE.porte_rue_toits = () => { // porche d'immeuble : on entre dans la cour, on ressort sur les toits
  const g = new THREE.Group(), w = 9.4, H = FAC_H, rA = 1.45, yA = 2.3;
  const shape = new THREE.Shape(); shape.moveTo(-w / 2, 0); shape.lineTo(w / 2, 0); shape.lineTo(w / 2, H); shape.lineTo(-w / 2, H); shape.closePath();
  const hole = new THREE.Path(); hole.moveTo(-rA, 0); hole.lineTo(rA, 0); hole.lineTo(rA, yA); hole.absarc(0, yA, rA, 0, Math.PI, false); hole.lineTo(-rA, 0); shape.holes.push(hole);
  const front = new THREE.ShapeGeometry(shape, 16);
  const p = [[front, I4, null, (u, v) => facUV(0, u + 5, v)]];
  p.push([G.box, M4(0, H - 0.16, 0.1, w, 0.34, 0.3), null, sw('stone')]);
  p.push([quad([-w / 2, H, 0], [w / 2, H, 0], [w / 2, H + 2.2, -0.9], [-w / 2, H + 2.2, -0.9]), I4, null, sw('zinc')]);
  for (const x of [-3.2, 3.2]) p.push([G.box, M4(x, H + 2.9, -2.2, 0.5, 1.3, 1.6), null, sw('brick')]);
  g.add(new THREE.Mesh(merge(p), M.atlas));
  // le passage sous l'immeuble : murs et voûte, éclairés par une lanterne
  const L = 1.6, inside = toon('#8f7f6a', { side: THREE.DoubleSide });
  const vault = new THREE.Mesh(new THREE.CylinderGeometry(rA, rA, L, 18, 1, true, -Math.PI / 2, Math.PI), inside);
  vault.rotation.x = -Math.PI / 2; vault.position.set(0, yA, -L / 2); g.add(vault);
  for (const s of [-1, 1]) mesh(G.plane, inside, s * rA, yA / 2, -L / 2, L, yA, 1, g, false).rotation.y = Math.PI / 2;
  mesh(G.sph, M.bulb, 0, yA + 1.15, -L / 2, 0.09, 0.11, 0.09, g, false); halo(g, yA + 1.1, 1.3).position.z = -L / 2;
  return g;
};
MAKE.porte_toits_parc = () => { // tonnelle fleurie : le toit devient jardin, puis le parc
  const g = new THREE.Group(), p = [];
  for (const s of [-1, 1]) {
    p.push([G.box, M4(s * 1.5, 1.2, 0, 0.12, 2.4, 0.12), '#3e6b4a'], [G.box, M4(s * 1.5, 1.2, -0.9, 0.12, 2.4, 0.12), '#3e6b4a']);
    p.push([G.box, M4(s * 2.1, 0.3, -0.45, 0.8, 0.6, 1.4), '#c4663a']);
    for (let i = 0; i < 6; i++) p.push([G.ico, M4(s * rand(1.8, 2.4), 0.7 + rand(0, 0.25), -0.45 + rand(-0.5, 0.5), rand(0.18, 0.3), rand(0.16, 0.25), rand(0.18, 0.3)), pick(['#3f7d4e', '#4c8c58', '#5aa36a'])]);
  }
  for (let i = 0; i <= 12; i++) {
    const a = Math.PI * i / 12, x = -Math.cos(a) * 1.5, y = 2.4 + Math.sin(a) * 0.7;
    for (const z of [0, -0.9]) p.push([G.box, M4(x, y, z, 0.1, 0.1, 0.1), '#3e6b4a']);
    p.push([G.box, M4(x, y, -0.45, 0.05, 0.05, 0.95), '#3e6b4a']);
    for (let k = 0; k < 3; k++) p.push([G.ico, M4(x + rand(-0.15, 0.15), y + rand(-0.1, 0.15), rand(-1, 0.1), rand(0.12, 0.2), rand(0.1, 0.16), rand(0.12, 0.2)), pick(['#3f7d4e', '#4c8c58', '#5aa36a'])]);
    if (i % 2) p.push([GEO.oct || (GEO.oct = new THREE.OctahedronGeometry(1, 0)), M4(x, y - 0.12, rand(-0.9, 0), 0.05, 0.05, 0.05), pick(['#ff9ec9', '#fff3c4', '#e8577e'])]);
  }
  for (const s of [-1, 1]) for (let k = 0; k < 8; k++) p.push([G.ico, M4(s * 1.5 + rand(-0.12, 0.12), rand(0.3, 2.3), rand(-1, 0.1), rand(0.1, 0.18), rand(0.1, 0.16), rand(0.1, 0.18)), pick(['#3f7d4e', '#4c8c58'])]);
  vcMesh(merge(p, true), g);
  return g;
};

// --- Cimetière du Père-Lachaise : allée pavée, tombes, chapelles et grands arbres ---
const PIERRE = ['#bdb6a8', '#a8a294', '#c9c1b0', '#9b968c'];
MAKE.sol_cim = () => {
  const g = new THREE.Group();
  mesh(GEO.grass || (GEO.grass = flatQuad(-35, 35, 0, -C / 2, C / 2)), M.grassCim, 0, -0.01, 0, 1, 1, 1, g, false).receiveShadow = true;
  mesh(GEO.pave || (GEO.pave = flatQuad(-PATH - 0.15, PATH + 0.15, 0, -C / 2, C / 2)), M.pave, 0, 0.003, 0, 1, 1, 1, g, false).receiveShadow = true;
  if (!GEO.bordCim) { // bordures de pierre le long de l'allée
    const p = [];
    for (const s of [-1, 1]) p.push([G.box, M4(s * (PATH + 0.2), 0.04, 0, 0.1, 0.08, C), '#8d877b']);
    GEO.bordCim = merge(p);
  }
  vcMesh(GEO.bordCim, g, false);
  return g;
};
// Une tombe (vers +x, l'allée), décalée en (x, z) ; plusieurs tombes sont fondues en une rangée (un seul objet à dessiner)
function tombe(p, v, x, z) {
  const c = pick(PIERRE), d = '#7c776d', P = (geo, X, Y, Z, sx, sy, sz, rx = 0, ry = 0, rz = 0, col = c) => p.push([geo, M4(x + X, Y, z + Z, sx, sy, sz, rx, ry, rz), col]);
  if (v === 0) { // stèle arrondie et sa dalle
    P(G.box, -0.05, 0.35, 0, 0.1, 0.7, 0.5); P(G.cyl, -0.05, 0.7, 0, 0.25, 0.1, 0.25, Math.PI / 2, 0, Math.PI / 2);
    P(G.box, 0.4, 0.06, 0, 0.8, 0.12, 0.62, 0, 0, 0, d); P(G.box, 0.4, 0.14, 0, 0.7, 0.05, 0.52);
  } else if (v === 1) { // croix sur un socle à gradins
    P(G.box, 0, 0.08, 0, 0.5, 0.16, 0.5, 0, 0, 0, d); P(G.box, 0, 0.22, 0, 0.36, 0.14, 0.36);
    P(G.box, 0, 0.75, 0, 0.08, 0.95, 0.08); P(G.box, 0, 0.98, 0, 0.08, 0.08, 0.44);
  } else if (v === 2) { // petit obélisque
    P(G.box, 0, 0.12, 0, 0.5, 0.24, 0.5, 0, 0, 0, d); P(G.box, 0, 0.32, 0, 0.38, 0.16, 0.38);
    P(GEO.obel || (GEO.obel = new THREE.CylinderGeometry(0.09, 0.16, 1, 4)), 0, 0.95, 0, 1, 1.1, 1, 0, Math.PI / 4); P(G.cone, 0, 1.58, 0, 0.13, 0.16, 0.13, 0, Math.PI / 4);
  } else { // dalle couchée, stèle et fleurs
    P(G.box, 0.3, 0.1, 0, 0.9, 0.2, 0.6); P(G.box, -0.12, 0.42, 0, 0.1, 0.5, 0.56);
    for (let i = 0; i < 5; i++) P(G.ico, 0.3 + rand(-0.25, 0.25), 0.25, rand(-0.18, 0.18), 0.07, 0.06, 0.07, 0, 0, 0, pick(['#ffd166', '#e8577e', '#c9b4ff', '#ffffff']));
  }
  if (chance(0.5)) for (let i = 0; i < 4; i++) P(G.ico, rand(-0.2, 0.2), 0.05, rand(-0.25, 0.25), 0.12, 0.06, 0.12, 0, 0, 0, '#5f7a4e'); // mousse
}
for (let v = 0; v < 6; v++) MAKE['rangee' + v] = () => { // deux rangées de tombes sur 5 m (de z = -0,6 à -4,4)
  const key = 'rangee' + v;
  if (!GEO[key]) {
    const p = [];
    for (let i = 0; i < 4; i++) {
      const z = -0.65 - i * 1.25 + rand(-0.15, 0.15);
      tombe(p, rnd(4), 0, z);
      if (chance(0.8)) tombe(p, rnd(4), -1.0 - rand(0, 0.25), z + rand(-0.4, 0.4));
    }
    GEO[key] = merge(p, true);
  }
  return vcMesh(GEO[key], null);
};
for (let v = 0; v < 2; v++) MAKE['chapelle' + v] = () => { // chapelle funéraire : façade, fronton, porte en fer, croix
  if (GEO['chapelle' + v]) return vcMesh(GEO['chapelle' + v], null);
  const c = PIERRE[v + 1], r = v ? '#6f6c6a' : '#7f7a72', p = [];
  p.push([G.box, M4(0, 0.1, 0, 1.4, 0.2, 1.4), '#8d877b']);
  p.push([G.box, M4(-0.05, 1.05, 0, 1.15, 1.7, 1.15), c]);
  for (const z of [-0.5, 0.5]) p.push([G.box, M4(0.56, 1.05, z, 0.1, 1.7, 0.16), PIERRE[3]]); // pilastres
  p.push([G.box, M4(0.58, 0.82, 0, 0.04, 1.25, 0.52), '#27303a'], [G.box, M4(0.6, 1.35, 0, 0.02, 0.05, 0.5), '#5b6672']); // porte
  for (let i = 0; i < 4; i++) p.push([G.box, M4(0.61, 0.9, -0.18 + i * 0.12, 0.02, 0.9, 0.02), '#5b6672']);
  p.push([G.box, M4(0.02, 1.95, 0, 1.3, 0.12, 1.3), PIERRE[3]]);
  for (const sgn of [-1, 1]) p.push([G.box, M4(-0.05, 2.18, sgn * 0.33, 1.3, 0.08, 0.74, sgn * 0.6, 0, 0), r]); // toit en bâtière
  p.push([G.box, M4(0.6, 2.12, 0, 0.06, 0.34, 0.05), c]);
  p.push([G.box, M4(0.58, 2.55, 0, 0.05, 0.36, 0.05), c], [G.box, M4(0.58, 2.62, 0, 0.05, 0.05, 0.22), c]); // croix
  GEO['chapelle' + v] = merge(p, true);
  return vcMesh(GEO['chapelle' + v], null);
};
MAKE.porte_cimetiere = () => { // entrée du cimetière : piliers, fronton gravé, grilles noires ouvertes, murs
  const g = new THREE.Group(), p = [], fer = [];
  for (const s of [-1, 1]) {
    p.push([G.box, M4(s * 1.75, 1.45, 0, 0.62, 2.9, 0.62), '#d3cab7'], [G.box, M4(s * 1.75, 0.1, 0, 0.74, 0.2, 0.74), '#bdb3a0']);
    p.push([G.box, M4(s * 1.75, 2.95, 0, 0.72, 0.1, 0.72), '#bdb3a0'], [G.cyl, M4(s * 1.75, 3.15, 0, 0.2, 0.3, 0.2), '#a39a88'], [G.sph, M4(s * 1.75, 3.38, 0, 0.16, 0.22, 0.16), '#a39a88']);
    p.push([G.box, M4(s * 4.1, 1.0, 0, 4.1, 2.0, 0.4), '#c7bea9'], [G.box, M4(s * 4.1, 2.04, 0, 4.2, 0.1, 0.5), '#b3aa96']);
    for (let k = 0; k < 9; k++) { // battant ouvert, rabattu le long de l'allée
      const z = -(0.15 + k * 0.15);
      fer.push([G.cylLo, M4(s * 1.36, 1.05, z, 0.016, 1.9, 0.016), '#15151b'], [G.cone, M4(s * 1.36, 2.04, z, 0.026, 0.08, 0.026), '#15151b']);
    }
    fer.push([G.box, M4(s * 1.36, 1.75, -0.75, 0.025, 0.03, 1.4), '#15151b'], [G.box, M4(s * 1.36, 0.35, -0.75, 0.025, 0.03, 1.4), '#15151b']);
  }
  p.push([G.box, M4(0, 3.0, 0, 4.3, 0.5, 0.56), '#d3cab7'], [G.box, M4(0, 3.3, 0, 4.5, 0.1, 0.66), '#bdb3a0']);
  vcMesh(merge(p), g); vcMesh(merge(fer), g);
  const t = panneauMesh(graveTex('CIMETIÈRE DU PÈRE-LACHAISE'), 3.7, 0.4); t.position.set(0, 3.0, 0.29); g.add(t);
  return g;
};
// Panneau vert à l'entrée d'un parc (sur deux poteaux, tourné vers l'allée)
PARCOURS.forEach((e, i) => {
  if (e.panneau) MAKE['panneau' + i] = () => {
    const g = new THREE.Group();
    vcMesh(merge([[G.box, M4(-0.27, 0.6, -0.03, 0.05, 1.2, 0.05), '#1c3a2b'], [G.box, M4(0.27, 0.6, -0.03, 0.05, 1.2, 0.05), '#1c3a2b'], [G.box, M4(0, 1.02, -0.035, 0.68, 0.86, 0.03), '#1c3a2b']]), g);
    const m = panneauMesh(panneauTex(e.panneau), 0.64, 0.82); m.position.set(0, 1.02, -0.017); g.add(m);
    return g;
  };
  if (e.plaque) MAKE['plaque' + i] = () => { const m = panneauMesh(plaqueTex(e.plaque), 1.05, 0.42); return m; };
});

// ======================= Garnir une tranche selon sa zone =======================
const pools = {};
function take(kind) { const p = pools[kind] || (pools[kind] = []); const o = p.pop() || MAKE[kind](); o.userData.kind = kind; return o; }
function put(ch, kind, x, y, z, ry = 0) { const o = take(kind); o.position.set(x, y, z); o.rotation.set(0, ry, 0); ch.g.add(o); ch.items.push(o); return o; }
function clearChunk(ch) { for (const o of ch.items) { ch.g.remove(o); pools[o.userData.kind].push(o); } ch.items.length = 0; }
// trois emplacements le long de la tranche, pour ne pas empiler les objets
const slots = ch => (ch.gate ? [-5, -8.3, -6.6] : [-1.7, -5, -8.3]).sort(() => Math.random() - 0.5);
const facing = s => (s > 0 ? Math.PI : 0); // face tournée vers le chemin
const GEN = {
  cimetiere(ch) {
    put(ch, 'sol_cim', 0, 0, -C / 2);
    for (const s of [-1, 1]) {
      for (const z0 of [0, -5]) put(ch, 'rangee' + rnd(6), s * (PATH + 1.25), 0, s < 0 ? z0 : z0 - 5, facing(s)); // une rangée couvre 5 m
      for (let i = ch.gate ? 1 : 0; i < 2; i++) put(ch, 'chapelle' + rnd(2), s * (PATH + 3.6 + rand(0, 0.5)), 0, -(i + 0.5) * C / 2 + rand(-1, 1), facing(s));
      if (chance(0.7)) put(ch, 'arbre' + rnd(4), s * (PATH + 5.6 + rand(0, 2)), 0, -rand(1, 9));
    }
    if (chance(0.6)) put(ch, 'lampe', (ch.k % 2 ? 1 : -1) * (PATH + 0.5), 0, -rand(3, 8));
  },
  parc(ch) {
    if (PARCOURS[ch.etape].cimetiere) return GEN.cimetiere(ch);
    put(ch, 'sol_parc' + rnd(3), 0, 0, -C / 2);
    for (let i = ch.gate ? 1 : 0; i < (ch.beforeGate ? 3 : 4); i++) { const s = (i + ch.k) % 2 ? 1 : -1; put(ch, 'arbre' + rnd(4), s * (PATH + 1.1 + rand(0, 2.6)), 0, -(i + 0.5) * C / 4 + rand(-0.8, 0.8)); }
    put(ch, 'lampe', (ch.k % 2 ? 1 : -1) * (PATH + 0.5), 0, -rand(2, 8));
    for (let i = 0; i < 2; i++) put(ch, 'buisson' + rnd(3), ((i + ch.k) % 2 ? -1 : 1) * (PATH + 0.55 + rand(0, 1.2)), 0, -(i + 0.5) * C / 2 + rand(-1, 1));
  },
  rue(ch) {
    put(ch, 'sol_rue', 0, 0, -C / 2);
    for (const s of [-1, 1]) {
      let z = 0;
      for (const bays of pick(SPLITS)) { const w = bays * BAY; put(ch, immKey(bays), s * FACADE_X, 0, -(z + w / 2), facing(s)); z += w; }
    }
    const ls = ch.k % 2 ? 1 : -1, sl = slots(ch);
    put(ch, 'reverbere', ls * 2.55, 0, sl[0]);
    if (chance(0.8)) {
      const kind = pick(['terrasse', 'terrasse', 'colonne', 'arbre_rue', 'arbre_rue', 'banc_rue', 'fontaine']), s = chance(0.5) ? ls : -ls;
      if (kind === 'terrasse') put(ch, kind, s * FACADE_X, 0.12, sl[1], facing(s));
      else put(ch, kind, s * (kind === 'arbre_rue' ? 3.65 : 3.9), 0.12, sl[1]);
    }
  },
  toits(ch) {
    put(ch, 'sol_toits', 0, 0, -C / 2);
    for (const s of [-1, 1]) {
      let z = 0;
      for (const bays of pick(SPLITS)) { const w = bays * BAY; put(ch, immKey(bays), s * VOISIN_X, VOISIN_Y, -(z + w / 2), facing(s)); z += w; }
      const sl = slots(ch);
      if (chance(0.6)) put(ch, 'souche' + rnd(3), s * 2.35, 0, sl[0]); // sur la pente du toit
      if (chance(0.3)) put(ch, 'antenne', s * 1.32, 0, sl[1]);
      if (chance(0.4)) put(ch, 'velux', s * 1.12, 0, sl[2]);
    }
  },
};

// ======================= Le monde : création et déroulement =======================
export function creerDecors(scene, renderer) {
  mats();
  const hemi = new THREE.HemisphereLight('#c7b4ff', '#3d5a40', 1.35); scene.add(hemi);
  const sun = new THREE.DirectionalLight('#ffd6ad', 2.5);
  sun.position.set(-3.5, 7.5, 6); sun.target.position.set(0, 0, -3);
  sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -4.5, right: 4.5, top: 7, bottom: -7, near: 1, far: 30 });
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03; sun.shadow.radius = 2;
  scene.add(sun, sun.target);
  const rim = new THREE.DirectionalLight('#ff9dd0', 1.2); rim.position.set(3, 3, -10); scene.add(rim);
  const front = new THREE.DirectionalLight('#ffe4c8', 1.6); front.position.set(2.5, 3, -6); scene.add(front);
  scene.fog = new THREE.Fog('#b9818f', 13, 50);
  const sky = makeSky(); scene.add(sky);
  const U = sky.material.uniforms;

  // Lucioles (dans le parc seulement)
  const FF = 46, SPAN = 46, ffPos = new Float32Array(FF * 3), ffSeed = Array.from({ length: FF }, () => ({ x: rand(-4, 4), y: rand(0.3, 1.8), z: rand(-SPAN + 6, 5), p: rand(0, 6.28) }));
  const ffGeo = new THREE.BufferGeometry(); ffGeo.setAttribute('position', new THREE.BufferAttribute(ffPos, 3));
  const fireflies = new THREE.Points(ffGeo, new THREE.PointsMaterial({ map: glowTex, color: '#e4ff8f', size: 0.16, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  scene.add(fireflies);

  const chunks = Array.from({ length: NCH }, () => { const ch = { k: 0, zone: '', g: new THREE.Group(), items: [] }; scene.add(ch.g); return ch; });
  let zd = 0, lastZone = 'parc';
  function fill(ch, k) {
    clearChunk(ch); ch.k = k;
    const w0 = k * C, prev = zoneAt(w0 - 0.5); ch.zone = zoneAt(w0); ch.etape = etapeAt(w0);
    ch.beforeGate = zoneAt(w0 + C + 0.5) !== ch.zone; // la tranche suivante ouvre une nouvelle zone : rien ne doit cacher son entrée
    ch.gate = w0 > 0 && prev !== ch.zone; // première tranche d'une zone : on y passe une grille, un porche ou une tonnelle
    GEN[ch.zone](ch);
    if (ch.gate) {
      const e = PARCOURS[ch.etape];
      put(ch, e.cimetiere ? 'porte_cimetiere' : `porte_${prev}_${ch.zone}`, 0, 0, 0);
      if (e.panneau) put(ch, 'panneau' + ch.etape, -1.32, 0, 1.1, 0.38); // nom du parc, au bord de l'allée, juste avant l'entrée
      if (e.plaque) put(ch, 'plaque' + ch.etape, -1.75, 1.85, 0.27); // plaque de rue sur le pilier de la grille
    }
    ch.g.position.z = zd - w0;
  }
  function apply(t) {
    const a = ambianceAt(zd + 16);
    U.top.value.copy(a.top); U.mid.value.copy(a.mid); U.low.value.copy(a.low); U.fogC.value.copy(a.fog);
    U.sunK.value = a.sunK; U.moonK.value = a.moonK; U.starK.value = a.starK; U.starLow.value = a.starLow; U.winK.value = a.win;
    U.moonDir.value.copy(a.moon); U.zw.value.copy(a.zw); U.time.value = t; U.eiffelK.value = a.eiffel;
    scene.fog.color.copy(a.fog); scene.fog.near = a.near; scene.fog.far = a.far;
    hemi.color.copy(a.hemiS); hemi.groundColor.copy(a.hemiG); hemi.intensity = a.hemi;
    sun.color.copy(a.sun); sun.intensity = a.sunI; rim.color.copy(a.rim); rim.intensity = a.rimI;
    renderer.toneMappingExposure = a.expo;
    M.atlas.emissiveIntensity = a.win;
    fireflies.visible = a.ff > 0.01; fireflies.userData.k = a.ff;
  }
  const api = {
    front, sun,
    onZone: null,
    get zd() { return zd; },
    get nuit() { return cur.moonK; }, // 0 le jour, 1 en pleine nuit
    zoneAt, etapeAt,
    // Remet le monde au départ (ou à une distance donnée, pour les tests)
    reset(start = 0) {
      zd = start; const k0 = Math.floor((zd - BACK) / C);
      chunks.forEach((ch, i) => fill(ch, k0 + i));
      lastZone = zoneAt(zd + 1); apply(0);
    },
    // Le chat avance de dd mètres
    advance(dd) {
      zd += dd;
      for (const ch of chunks) {
        ch.g.position.z = zd - ch.k * C;
        if (ch.g.position.z - C > BACK) fill(ch, ch.k + NCH);
      }
      for (const s of ffSeed) { s.z += dd; if (s.z > 6) s.z -= SPAN; }
      const z = zoneAt(zd + 1);
      if (z !== lastZone) { lastZone = z; if (api.onZone) api.onZone(z, etapeAt(zd + 1)); }
    },
    // À chaque image : ciel, lumières, lucioles
    animate(t) {
      apply(t);
      if (fireflies.visible) {
        ffSeed.forEach((s, i) => {
          ffPos[i * 3] = s.x + Math.sin(t * 0.7 + s.p) * 0.25;
          ffPos[i * 3 + 1] = s.y + Math.sin(t * 1.1 + s.p * 2) * 0.15;
          ffPos[i * 3 + 2] = s.z + Math.cos(t * 0.6 + s.p) * 0.2;
        });
        ffGeo.attributes.position.needsUpdate = true;
        fireflies.material.opacity = (0.65 + 0.35 * Math.sin(t * 3)) * fireflies.userData.k;
      }
    },
  };
  api.reset(0);
  return api;
}
