// Petits outils partagés : hasard, matériaux « dessin animé », textures dessinées, assemblage de formes.
import * as THREE from 'three';

export const rnd = n => Math.floor(Math.random() * n);
export const rand = (a, b) => a + Math.random() * (b - a);
export const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export const pick = a => a[rnd(a.length)];
export const chance = p => Math.random() < p;
export function smooth(a, b, x) { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }

// Ombrage en aplats (3 tons), façon dessin animé
export const gradientMap = (() => {
  const t = new THREE.DataTexture(new Uint8Array([95, 165, 225, 255]), 4, 1, THREE.RedFormat);
  t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t;
})();
export const toon = (color, extra = {}) => new THREE.MeshToonMaterial({ color, gradientMap, ...extra });

export function canvasTex(w, h, paint, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  paint(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
  return t;
}
export const glowTex = canvasTex(64, 64, (x, w) => {
  const gr = x.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = gr; x.fillRect(0, 0, w, w);
});

export const M4 = (x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));

export function flat(geo) { const g = geo.index ? geo.toNonIndexed() : geo.clone(); g.computeVertexNormals(); return g; }
export const G = {
  box: new THREE.BoxGeometry(1, 1, 1), sph: new THREE.SphereGeometry(1, 32, 20), cyl: new THREE.CylinderGeometry(1, 1, 1, 14),
  cone: new THREE.ConeGeometry(1, 1, 16), ico: new THREE.IcosahedronGeometry(1, 1), plane: new THREE.PlaneGeometry(1, 1),
  sphLo: new THREE.SphereGeometry(1, 12, 8), cylLo: new THREE.CylinderGeometry(1, 1, 1, 8), cyl6: new THREE.CylinderGeometry(1, 1, 1, 6),
};
G.icoF = flat(G.ico); G.peak = flat(new THREE.ConeGeometry(1, 1, 7));

export function mesh(geo, mat, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, parent = null, shadow = true) {
  const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz);
  m.castShadow = shadow; m.receiveShadow = true; if (parent) parent.add(m); return m;
}

// Assemble plusieurs formes en une seule (un seul appel de dessin).
// Chaque morceau : [forme, matrice, couleur?, uv?]
//  - couleur : teinte du morceau (pour un matériau à vertexColors) ;
//  - uv : [u, v] peint tout le morceau avec un seul point de la texture (atlas),
//         ou une fonction (u, v) => [u, v] qui replace les uv du morceau dans l'atlas.
const WHITE = new THREE.Color('#ffffff');
export function merge(parts, flatShade = false) {
  const gs = parts.map(([geo, m]) => { const g = geo.index ? geo.toNonIndexed() : geo.clone(); g.applyMatrix4(m); return g; });
  const n = gs.reduce((a, g) => a + g.attributes.position.count, 0);
  const withCol = parts.some(p => p[2] != null), withUv = parts.some(p => p[3] != null);
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3);
  const col = withCol ? new Float32Array(n * 3) : null, uv = withUv ? new Float32Array(n * 2) : null;
  let o = 0;
  gs.forEach((g, i) => {
    const c = g.attributes.position.count;
    pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3);
    if (col) {
      const k = parts[i][2] == null ? WHITE : new THREE.Color(parts[i][2]);
      for (let j = 0; j < c; j++) { col[(o + j) * 3] = k.r; col[(o + j) * 3 + 1] = k.g; col[(o + j) * 3 + 2] = k.b; }
    }
    if (uv) {
      const u = parts[i][3], src = g.attributes.uv;
      for (let j = 0; j < c; j++) {
        let a = src ? src.getX(j) : 0, b = src ? src.getY(j) : 0;
        if (Array.isArray(u)) [a, b] = u; else if (typeof u === 'function') [a, b] = u(a, b);
        uv[(o + j) * 2] = a; uv[(o + j) * 2 + 1] = b;
      }
    }
    o += c;
  });
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  if (col) out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  if (uv) out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  if (flatShade) out.computeVertexNormals(); // facettes nettes, style « low poly »
  return out;
}

// Matériau multicolore : chaque morceau garde sa couleur (voir merge)
export const toonVC = (extra = {}) => toon('#ffffff', { vertexColors: true, ...extra });

// Panneau plat à 4 coins (a bas-gauche, b bas-droite, c haut-droite, d haut-gauche, vus de face) avec uv 0..1
export function quad(a, b, c, d) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c, ...a, ...c, ...d], 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1], 2));
  g.computeVertexNormals();
  return g;
}
export const I4 = new THREE.Matrix4();

// Matériaux du parc, partagés par le décor et les obstacles
export const leafMats = [toon('#2f6845'), toon('#3e8655'), toon('#5aa36a')];
export const trunkMat = toon('#6a4a37');
function treeGeo(seed) {
  const parts = []; const n = 3 + (seed % 2);
  for (let i = 0; i < n; i++) parts.push([G.ico, M4(rand(-0.35, 0.35), 1.75 + rand(-0.15, 0.35), rand(-0.3, 0.3), rand(0.5, 0.75), rand(0.45, 0.65), rand(0.5, 0.75))]);
  return merge(parts, true);
}
export const TREE_GEOS = [0, 1, 2, 3].map(treeGeo);
