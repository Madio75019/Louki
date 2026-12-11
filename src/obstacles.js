// Les obstacles de chaque décor. Trois façons de passer : sauter (« miaou ! » rapide), s'écraser (voix grave), s'étirer (voix aiguë).
// Chaque obstacle va de z = 0 (le bord le plus proche du chat) à z = -len.
import * as THREE from 'three';
import { rand, pick, toon, toonVC, glowTex, merge, M4, G, mesh, quad, I4, leafMats, trunkMat, TREE_GEOS } from './outils.js';
import { getAtlas, sw, art } from './atlas.js';
import { panneauTex, panneauMesh } from './panneaux.js';

// need : ce qu'il faut faire ; len : profondeur ; h : hauteur à sauter ; bottom : hauteur sous laquelle passer ; gap : largeur du passage
export const KINDS = {
  // le parc
  banc:        { zone: 'parc', need: 'jump',    len: 0.34, h: 0.27 },
  haie:        { zone: 'parc', need: 'jump',    len: 0.38, h: 0.26 },
  teckel:      { zone: 'parc', need: 'jump',    len: 0.26, h: 0.28 },
  branche:     { zone: 'parc', need: 'squash',  len: 0.14, bottom: 0.47 },
  fanions:     { zone: 'parc', need: 'squash',  len: 0.06, bottom: 0.5 },
  arbres:      { zone: 'parc', need: 'stretch', len: 0.34, gap: 0.27 },
  portillon:   { zone: 'parc', need: 'stretch', len: 0.08, gap: 0.27 },
  // l'entrée du parc des Buttes-Chaumont : toujours le premier obstacle (le chat se faufile entre les deux battants)
  portail:     { zone: 'parc', need: 'stretch', len: 0.1,  gap: 0.27, labelY: 2.3, special: true },
  // le cimetière du Père-Lachaise
  chrysanthemes: { zone: 'cimetiere', need: 'jump', len: 0.36, h: 0.26 },
  // la rue
  flaque:      { zone: 'rue', need: 'jump',    len: 0.9,  h: 0.1 },
  cageots:     { zone: 'rue', need: 'jump',    len: 0.42, h: 0.27 },
  trottinette: { zone: 'rue', need: 'jump',    len: 0.3,  h: 0.26 },
  travaux:     { zone: 'rue', need: 'squash',  len: 0.1,  bottom: 0.48 },
  guirlande:   { zone: 'rue', need: 'squash',  len: 0.06, bottom: 0.5 },
  vauban:      { zone: 'rue', need: 'stretch', len: 0.12, gap: 0.27 },
  poubelles:   { zone: 'rue', need: 'stretch', len: 0.55, gap: 0.27 },
  // les toits
  pigeons:     { zone: 'toits', need: 'jump',    len: 0.42, h: 0.27 },
  pots:        { zone: 'toits', need: 'jump',    len: 0.3,  h: 0.27 },
  velux:       { zone: 'toits', need: 'jump',    len: 0.62, h: 0.15 },
  linge:       { zone: 'toits', need: 'squash',  len: 0.06, bottom: 0.5 },
  conduit:     { zone: 'toits', need: 'squash',  len: 0.34, bottom: 0.48 },
  cheminees:   { zone: 'toits', need: 'stretch', len: 0.5,  gap: 0.27 },
  lucarnes:    { zone: 'toits', need: 'stretch', len: 0.75, gap: 0.27 },
};
export const BY_ZONE = {};
for (const [k, v] of Object.entries(KINDS)) if (!v.special) ((BY_ZONE[v.zone] ||= {})[v.need] ||= []).push(k);
// au cimetière : pas de fanions ni de portillon blanc, mais des pots de chrysanthèmes
BY_ZONE.cimetiere = { jump: ['banc', 'haie', 'teckel', 'chrysanthemes'], squash: ['branche'], stretch: ['arbres'] };

const MAT = {
  wood: toon('#b97b4b'), wood2: toon('#a96c40'), metal: toon('#3b3447'), trunk: trunkMat,
  paint: toon('#f4ece0'), rail: toon('#ddd0bd'), post: toon('#4a3f5c'), orange: toon('#f39c4b'),
  black: toon('#1b1226'),
  gold: toon('#ffc93c', { emissive: new THREE.Color('#ff9d1a'), emissiveIntensity: 0.55 }),
  rope: toon('#efe7f7'), vc: toonVC(), glow: new THREE.MeshBasicMaterial({ color: '#ffd27e' }),
  bulbs: new THREE.MeshBasicMaterial({ vertexColors: true }),
};
const FLAG_MATS = ['#ef6fae', '#f39c4b', '#7aa4ff', '#7bd389', '#ffd166'].map(c => toon(c, { side: THREE.DoubleSide }));
const flagGeo = new THREE.BufferGeometry();
flagGeo.setAttribute('position', new THREE.Float32BufferAttribute([-0.075, 0, 0, 0.075, 0, 0, 0, -0.3, 0], 3));
flagGeo.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
let leafPick = 0, GEO_RING = null, GEO_TECKEL = null, GEO_COLLIER = null;
const vc = (parts, g, flatShade = false) => { const m = new THREE.Mesh(merge(parts, flatShade), MAT.vc); m.castShadow = true; m.receiveShadow = true; g.add(m); return m; };
const sprite = (g, color, s, y, x = 0, z = 0, opacity = 0.8) => {
  const h = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity }));
  h.position.set(x, y, z); h.scale.set(s, s, 1); g.add(h); return h;
};
const puddleTex = (() => { // flaque : reflet du ciel et d'un réverbère
  const c = document.createElement('canvas'); c.width = 256; c.height = 128; const x = c.getContext('2d');
  x.beginPath();
  for (let i = 0; i <= 40; i++) { const a = (i / 40) * Math.PI * 2, r = 1 + 0.12 * Math.sin(a * 3 + 1) + 0.08 * Math.sin(a * 5); x.lineTo(128 + Math.cos(a) * 118 * r * 0.95, 64 + Math.sin(a) * 52 * r * 0.95); }
  x.closePath(); x.save(); x.clip();
  const gr = x.createLinearGradient(0, 0, 0, 128); gr.addColorStop(0, '#9aa6e6'); gr.addColorStop(0.5, '#3c4884'); gr.addColorStop(1, '#202a5a');
  x.fillStyle = gr; x.fillRect(0, 0, 256, 128);
  const g2 = x.createRadialGradient(150, 40, 2, 150, 40, 60); g2.addColorStop(0, 'rgba(255,226,160,1)'); g2.addColorStop(1, 'rgba(255,190,110,0)');
  x.fillStyle = g2; x.fillRect(0, 0, 256, 128);
  x.fillStyle = 'rgba(255,240,200,.85)'; x.fillRect(146, 30, 8, 70);
  x.restore();
  x.strokeStyle = 'rgba(220,230,255,.7)'; x.lineWidth = 3; x.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
})();

export const BUILD = {
  // ---------- le parc ----------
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
  teckel() { // teckel à poil long, noir et feu, en version mignonne ; planté en travers de l'allée, il faut sauter par-dessus
    const NOIR = '#3b3035', POIL = '#54453f', FEU = '#c47a3f', CREME = '#8a6a55';
    const g = new THREE.Group(), body = new THREE.Group(); g.add(body); body.position.z = -0.13;
    const corps = [], cyl = G.cylLo, sph = G.sphLo;
    corps.push([GEO_TECKEL || (GEO_TECKEL = new THREE.CapsuleGeometry(0.09, 0.42, 6, 14)), M4(-0.02, 0.19, 0, 1, 1, 1, 0, 0, Math.PI / 2), NOIR]);
    corps.push([sph, M4(0.19, 0.185, 0, 0.12, 0.105, 0.1), NOIR], [sph, M4(0.29, 0.16, 0, 0.055, 0.075, 0.065), CREME]); // poitrail, jabot
    for (let i = 0; i < 9; i++) for (const z of [-0.055, 0.055]) // franges du ventre (poil long)
      corps.push([G.ico, M4(-0.24 + i * 0.055, 0.1 + (i % 2) * 0.008, z, 0.045, 0.03, 0.022, 0, 0, rand(-0.3, 0.3)), i % 3 ? POIL : NOIR]);
    for (const [x, avant] of [[0.2, 1], [-0.21, 0]]) for (const z of [-0.055, 0.055]) { // pattes : haut noir, bas feu
      corps.push([cyl, M4(x, 0.1, z, 0.032, 0.07, 0.032), NOIR], [cyl, M4(x + 0.005, 0.045, z, 0.028, 0.06, 0.028), FEU], [sph, M4(x + 0.02, 0.014, z, 0.036, 0.016, 0.03), FEU]);
      if (!avant) corps.push([sph, M4(x - 0.02, 0.15, z * 1.2, 0.05, 0.05, 0.025), FEU]); // cuisses feu
    }
    corps.push([sph, M4(0.29, 0.255, 0, 0.065, 0.08, 0.062), NOIR]); // cou
    for (let i = 0; i < 5; i++) corps.push([G.ico, M4(0.3 + rand(-0.01, 0.02), 0.2 - i * 0.025, rand(-0.03, 0.03), 0.035, 0.03, 0.04), i % 2 ? CREME : POIL]); // jabot frangé
    corps.push([GEO_COLLIER || (GEO_COLLIER = new THREE.TorusGeometry(1, 0.2, 6, 16)), M4(0.29, 0.26, 0, 0.064, 0.064, 0.064, 0, Math.PI / 2, 0), '#d1364b'], [sph, M4(0.3, 0.195, 0.056, 0.013, 0.017, 0.006), '#ffc93c']);
    const tronc = vc(corps, body, true);
    // la tête : grosse, penchée, avec de grands yeux brillants, des sourcils feu et une petite langue
    const tete = new THREE.Group(); tete.position.set(0.38, 0.35, 0); tete.scale.setScalar(1.28); body.add(tete);
    const t = [[sph, M4(0, 0, 0, 0.088, 0.082, 0.08), NOIR], [sph, M4(0.075, -0.03, 0, 0.065, 0.042, 0.045), FEU], [sph, M4(0.148, -0.022, 0, 0.021, 0.018, 0.023), '#141016'], [sph, M4(0.105, -0.06, 0, 0.016, 0.008, 0.013), '#ff8fa3']];
    for (const z of [-1, 1]) {
      t.push([sph, M4(0.04, -0.042, z * 0.045, 0.032, 0.026, 0.022), FEU]); // joues
      t.push([sph, M4(0.05, 0.042, z * 0.035, 0.015, 0.01, 0.014), FEU]); // sourcils
      t.push([sph, M4(0.056, 0.012, z * 0.04, 0.025, 0.028, 0.021), '#120d12']); // grands yeux
    }
    vc(t, tete, false);
    const brille = new THREE.MeshBasicMaterial({ color: '#ffffff' });
    for (const z of [-1, 1]) { mesh(sph, brille, 0.076, 0.026, z * 0.046, 0.009, 0.009, 0.007, tete, false); mesh(sph, brille, 0.078, 0.008, z * 0.05, 0.004, 0.004, 0.004, tete, false); } // reflets des yeux
    mesh(sph, brille, 0.157, -0.014, 0, 0.005, 0.004, 0.006, tete, false); // reflet de la truffe
    const oreilles = [];
    for (const z of [-1, 1]) { // longues oreilles frangées
      const o = new THREE.Group(); o.position.set(-0.01, 0.025, z * 0.072); tete.add(o);
      vc([[sph, M4(0, -0.05, 0, 0.045, 0.075, 0.016), NOIR], [G.ico, M4(-0.008, -0.115, 0, 0.04, 0.045, 0.015), POIL], [G.ico, M4(0.012, -0.14, 0, 0.03, 0.035, 0.013), NOIR]], o, true);
      o.rotation.x = z * 0.22; oreilles.push(o);
    }
    // la queue en panache
    const queue = new THREE.Group(); queue.position.set(-0.3, 0.22, 0); body.add(queue);
    vc([[sph, M4(-0.06, 0.01, 0, 0.075, 0.035, 0.032), NOIR], [G.ico, M4(-0.13, 0.02, 0, 0.075, 0.048, 0.04), POIL], [G.ico, M4(-0.21, 0.035, 0, 0.068, 0.045, 0.036), NOIR],
        [G.ico, M4(-0.27, 0.055, 0, 0.045, 0.034, 0.028), POIL], [G.ico, M4(-0.12, -0.025, 0, 0.06, 0.03, 0.03), POIL], [G.ico, M4(-0.2, -0.012, 0, 0.05, 0.026, 0.026), POIL]], queue, true);
    queue.rotation.z = -0.3;
    g.userData.anim = k => {
      queue.rotation.y = Math.sin(k * 12) * 0.5; // il remue la queue
      tete.rotation.set(0.25 + Math.sin(k * 1.1) * 0.12, -1.0 + Math.sin(k * 1.4) * 0.15, Math.sin(k * 2.3) * 0.04); // tête penchée, il regarde le chat
      for (const o of oreilles) o.rotation.z = Math.sin(k * 3 + o.position.z) * 0.08;
      tronc.scale.y = 1 + Math.sin(k * 5) * 0.012; // il respire
    };
    return g;
  },
  branche() {
    const g = new THREE.Group();
    mesh(G.cyl, MAT.trunk, -1.5, 0.85, -0.08, 0.15, 1.7, 0.15, g);
    mesh(TREE_GEOS[1], leafMats[0], -1.5, 0.05, -0.1, 1.2, 1, 1.2, g);
    const arm = new THREE.Group(); arm.position.set(-1.5, 0.52, -0.07); g.add(arm);
    const b = mesh(G.cyl, MAT.trunk, 1.25, 0, 0, 0.045, 2.55, 0.045, arm); b.rotation.z = Math.PI / 2;
    const leaves = merge(Array.from({ length: 13 }, (_, i) => [G.ico, M4(0.45 + i * 0.19, 0.1 + (i % 3) * 0.022, rand(-0.06, 0.06), rand(0.09, 0.12), rand(0.07, 0.09), 0.11, rand(0, 1), rand(0, 1), 0)]), true);
    mesh(leaves, leafMats[(leafPick++) % 3], 0, 0, 0, 1, 1, 1, arm);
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
  portail() { // grille vert sombre à volutes, comme à l'entrée des Buttes-Chaumont, avec son panneau
    const g = new THREE.Group(), fer = [], VERT = '#1d4a36', CLAIR = '#2c6a4d';
    const ring = GEO_RING || (GEO_RING = new THREE.TorusGeometry(1, 0.13, 6, 14));
    for (const s of [-1, 1]) {
      const x0 = 0.135, x1 = 1.36;
      for (let x = x0 + 0.02; x < x1; x += 0.1) { // barreaux et pointes
        fer.push([G.cylLo, M4(s * x, 0.86, -0.04, 0.013, 1.62, 0.013), VERT], [G.cone, M4(s * x, 1.74, -0.04, 0.026, 0.12, 0.026), CLAIR]);
      }
      for (const y of [0.1, 0.92, 1.36, 1.6]) fer.push([G.box, M4(s * (x0 + x1) / 2, y, -0.04, x1 - x0, 0.035, 0.03), VERT]);
      for (let x = x0 + 0.07; x < x1 - 0.03; x += 0.1) fer.push([ring, M4(s * x, 1.48, -0.04, 0.045, 0.045, 0.045), CLAIR]); // anneaux
      for (let x = x0 + 0.12; x < x1 - 0.1; x += 0.2) fer.push([ring, M4(s * x, 0.99, -0.04, 0.03, 0.03, 0.03), CLAIR]);
      fer.push([G.box, M4(s * (x0 + 0.015), 0.9, -0.04, 0.03, 1.78, 0.035), VERT]); // montant du battant
      // pilier carré et sa boule, puis la clôture basse jusqu'au bord du décor
      fer.push([G.box, M4(s * 1.47, 1.0, -0.04, 0.16, 2.0, 0.16), VERT], [G.box, M4(s * 1.47, 2.03, -0.04, 0.22, 0.06, 0.22), CLAIR], [G.sph, M4(s * 1.47, 2.14, -0.04, 0.08, 0.09, 0.08), CLAIR]);
      for (let x = 1.6; x < 3.6; x += 0.12) fer.push([G.cylLo, M4(s * x, 0.5, -0.04, 0.011, 1.0, 0.011), VERT], [G.cone, M4(s * x, 1.04, -0.04, 0.02, 0.08, 0.02), CLAIR]);
      for (const y of [0.1, 0.82]) fer.push([G.box, M4(s * 2.6, y, -0.04, 2.0, 0.03, 0.025), VERT]);
    }
    fer.push([G.box, M4(-0.17, 0.95, -0.02, 0.05, 0.12, 0.06), '#2a2a2a']); // serrure
    vc(fer, g);
    // panneau vert « Parc des Buttes-Chaumont », accroché au battant gauche
    const pan = panneauMesh(panneauTex(['MAIRIE DE PARIS', 'Parc des', 'Buttes-Chaumont']), 0.7, 0.9);
    pan.position.set(-0.78, 1.0, 0.0); g.add(pan);
    const dos = mesh(G.box, toon('#1c3a2b'), -0.78, 1.0, -0.012, 0.72, 0.92, 0.014, g, false); dos.castShadow = true;
    return g;
  },
  chrysanthemes() { // pot de chrysanthèmes posé au milieu de l'allée
    const g = new THREE.Group(), p = [[G.cyl, M4(0, 0.09, -0.18, 0.2, 0.18, 0.2), '#b8643c'], [G.cyl, M4(0, 0.19, -0.18, 0.22, 0.03, 0.22), '#a4552f']];
    const col = pick(['#f2c14e', '#c85fa0', '#f0eee6', '#e07a3a']);
    for (let i = 0; i < 14; i++) { const a = i * 2.4, r = 0.05 + (i % 5) * 0.03; p.push([G.ico, M4(Math.cos(a) * r, 0.22 + rand(0, 0.05), -0.18 + Math.sin(a) * r, 0.07, 0.05, 0.07), i % 3 ? col : '#4f7a46']); }
    vc(p, g, true);
    return g;
  },
  poisson() {
    const g = new THREE.Group(), f = new THREE.Group(); g.add(f); f.position.y = 1.02;
    mesh(G.sph, MAT.gold, 0, 0, 0, 0.17, 0.1, 0.07, f);
    const tail = mesh(G.cone, MAT.gold, 0.2, 0, 0, 0.09, 0.13, 0.03, f); tail.rotation.z = Math.PI / 2;
    mesh(G.sph, MAT.black, -0.1, 0.03, 0.055, 0.02, 0.02, 0.015, f, false);
    sprite(f, '#ffd36b', 0.9, 0);
    g.userData.anim = t => { f.position.y = 1.02 + Math.sin(t * 4) * 0.05; f.rotation.y = Math.sin(t * 2) * 0.6; };
    return g;
  },

  // ---------- la rue ----------
  flaque() { // le chat déteste l'eau : il saute par-dessus
    const g = new THREE.Group();
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 1.0), new THREE.MeshBasicMaterial({ map: puddleTex, transparent: true, depthWrite: false }));
    m.rotation.x = -Math.PI / 2; m.position.set(0, 0.008, -0.45); g.add(m);
    const rings = [0, 1, 2].map(i => {
      const r = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 32), new THREE.MeshBasicMaterial({ color: '#dfe6ff', transparent: true, depthWrite: false }));
      r.rotation.x = -Math.PI / 2; r.position.set([-0.45, 0.35, 0.05][i], 0.012, [-0.35, -0.55, -0.3][i]); g.add(r); return r;
    });
    g.userData.anim = t => rings.forEach((r, i) => { const k = (t * 0.7 + i / 3) % 1; r.scale.set(0.05 + k * 0.22, 0.05 + k * 0.13, 1); r.material.opacity = 0.7 * (1 - k); });
    return g;
  },
  cageots() { // cageots du marché, avec leurs légumes
    const g = new THREE.Group(), p = [];
    for (const x of [-0.62, 0, 0.62]) {
      for (const dz of [-0.03, -0.39]) p.push([G.box, M4(x, 0.11, dz, 0.56, 0.2, 0.02), '#d1a565']);
      for (const s of [-1, 1]) for (const y of [0.05, 0.15]) p.push([G.box, M4(x + s * 0.27, y, -0.21, 0.02, 0.07, 0.38), '#c99a5b']);
      p.push([G.box, M4(x, 0.012, -0.21, 0.56, 0.02, 0.38), '#a9783f']);
      const kind = pick(['orange', 'tomate', 'poireau', 'pomme']);
      for (let i = 0; i < 9; i++) {
        const fx = x + rand(-0.21, 0.21), fz = -0.21 + rand(-0.13, 0.13);
        if (kind === 'poireau') { p.push([G.cylLo, M4(fx, 0.2, fz, 0.025, 0.5, 0.025, Math.PI / 2 - 0.1, 0, rand(-0.3, 0.3)), '#f1f0dc'], [G.cylLo, M4(fx, 0.22, fz - 0.3, 0.03, 0.2, 0.03, Math.PI / 2, 0, 0), '#4f8f44']); }
        else p.push([G.sphLo, M4(fx, 0.21, fz, 0.055, 0.05, 0.055), { orange: '#f39c34', tomate: '#d6372b', pomme: '#9bc54a' }[kind]]);
      }
    }
    vc(p, g);
    return g;
  },
  trottinette() { // trottinette tombée en travers du chemin
    const g = new THREE.Group(), p = [];
    p.push([G.box, M4(0.1, 0.12, -0.15, 0.78, 0.06, 0.2), '#2fb3a4'], [G.box, M4(0.1, 0.155, -0.15, 0.7, 0.012, 0.16), '#1d2028']);
    for (const x of [-0.36, 0.56]) p.push([G.cyl, M4(x, 0.11, -0.15, 0.11, 0.07, 0.11, Math.PI / 2), '#16141a'], [G.cylLo, M4(x, 0.11, -0.15, 0.05, 0.075, 0.05, Math.PI / 2), '#c9ced8']);
    p.push([G.cylLo, M4(-0.78, 0.2, -0.15, 0.032, 0.9, 0.032, 0, 0, Math.PI / 2 - 0.2), '#e9edf2']);
    p.push([G.cylLo, M4(-1.22, 0.3, -0.15, 0.026, 0.5, 0.026, Math.PI / 2, 0, 0), '#e9edf2']);
    for (const dz of [-0.24, 0.24]) p.push([G.cylLo, M4(-1.22, 0.3, -0.15 + dz, 0.035, 0.1, 0.035, Math.PI / 2, 0, 0), '#1d2028']);
    p.push([G.box, M4(0.62, 0.2, -0.15, 0.04, 0.04, 0.12), '#e0302c']);
    vc(p, g);
    sprite(g, '#ff6b5e', 0.3, 0.2, 0.64, -0.15, 0.7);
    return g;
  },
  travaux() { // barrière de chantier rouge et blanche, avec son feu orange
    const g = new THREE.Group(), p = [];
    for (let i = 0; i < 12; i++) p.push([G.box, M4(-1.2 + (i + 0.5) * 0.2, 0.56, -0.05, 0.2, 0.15, 0.05), i % 2 ? '#f4f1ea' : '#d22d2d']);
    for (const s of [-1, 1]) for (const dz of [0.1, -0.2]) p.push([G.box, M4(s * 1.18, 0.33, dz - 0.05, 0.05, 0.7, 0.05, dz > 0 ? 0.28 : -0.28, 0, 0), '#e9e4d8']);
    for (const s of [-1, 1]) p.push([G.box, M4(s * 1.18, 0.66, -0.05, 0.07, 0.07, 0.07), '#d22d2d']);
    p.push([G.box, M4(-1.18, 0.74, -0.05, 0.05, 0.12, 0.05), '#2a2630']);
    vc(p, g);
    const lamp = mesh(G.sphLo, new THREE.MeshBasicMaterial({ color: '#ffae2b' }), -1.18, 0.84, -0.05, 0.06, 0.06, 0.06, g, false);
    const h = sprite(g, '#ffa23a', 0.7, 0.84, -1.18, -0.05);
    g.userData.anim = t => { const on = Math.sin(t * 7) > 0; h.visible = on; lamp.material.color.set(on ? '#ffae2b' : '#7a4a18'); };
    return g;
  },
  guirlande() { // guirlande d'ampoules tendue entre deux poteaux
    const g = new THREE.Group(), p = [], bulbs = [];
    for (const s of [-1, 1]) p.push([G.cylLo, M4(s * 1.08, 0.7, -0.03, 0.035, 1.4, 0.035), '#20352e'], [G.sphLo, M4(s * 1.08, 1.42, -0.03, 0.05, 0.05, 0.05), '#2b4a40']);
    vc(p, g);
    const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(-1.08, 1.32, -0.03), new THREE.Vector3(0, 0.36, -0.03), new THREE.Vector3(1.08, 1.32, -0.03));
    mesh(new THREE.TubeGeometry(curve, 30, 0.008, 4), MAT.black, 0, 0, 0, 1, 1, 1, g, false);
    const cols = ['#fff1c2', '#ffd27e', '#ff9ec9', '#9fd0ff', '#c9ffb0'];
    for (let k = 1; k <= 13; k++) { const q = curve.getPoint(k / 14); bulbs.push([G.sphLo, M4(q.x, q.y - 0.07, q.z, 0.035, 0.045, 0.035), cols[k % 5]], [G.cylLo, M4(q.x, q.y - 0.025, q.z, 0.01, 0.04, 0.01), '#2a2630']); }
    g.add(new THREE.Mesh(merge(bulbs), MAT.bulbs));
    const glow = sprite(g, '#ffd27e', 1.4, 0.72, 0, -0.03, 0.35);
    g.userData.anim = t => { glow.material.opacity = 0.3 + 0.08 * Math.sin(t * 5); };
    return g;
  },
  vauban() { // barrières métalliques, un passage étroit au milieu
    const g = new THREE.Group(), p = [], col = '#a7afbd';
    for (const s of [-1, 1]) {
      const x0 = s * 0.15, x1 = s * 1.55, cx = (x0 + x1) / 2, L = Math.abs(x1 - x0);
      p.push([G.cylLo, M4(cx, 0.64, -0.06, 0.022, L, 0.022, 0, 0, Math.PI / 2), col], [G.cylLo, M4(cx, 0.14, -0.06, 0.022, L, 0.022, 0, 0, Math.PI / 2), col]);
      for (const x of [x0, x1]) p.push([G.cylLo, M4(x, 0.34, -0.06, 0.022, 0.62, 0.022), col], [G.box, M4(x, 0.015, -0.06, 0.05, 0.03, 0.34), '#7d8594']);
      for (let x = Math.min(x0, x1) + 0.1; x < Math.max(x0, x1) - 0.05; x += 0.1) p.push([G.cylLo, M4(x, 0.39, -0.06, 0.009, 0.5, 0.009), col]);
    }
    vc(p, g);
    return g;
  },
  poubelles() { // deux poubelles vertes et des sacs : il faut se faufiler entre elles
    const g = new THREE.Group(), p = [];
    for (const s of [-1, 1]) {
      const x = s * 0.42;
      p.push([G.box, M4(x, 0.38, -0.27, 0.54, 0.68, 0.5), '#2e6b4e'], [G.box, M4(x, 0.74, -0.27, 0.58, 0.06, 0.54), s < 0 ? '#e8c547' : '#245a41']);
      p.push([G.box, M4(x, 0.62, -0.01, 0.4, 0.04, 0.04), '#245a41']);
      for (const dx of [-0.18, 0.18]) p.push([G.cylLo, M4(x + dx, 0.055, -0.5, 0.055, 0.04, 0.055, 0, 0, Math.PI / 2), '#141218']);
      for (let i = 0; i < 3; i++) p.push([G.sphLo, M4(s * (0.86 + i * 0.22), 0.16 + (i === 1 ? 0.1 : 0), -0.25 + rand(-0.1, 0.1), 0.17, 0.16, 0.17), i % 2 ? '#2b2a3a' : '#3d5a8a']);
      p.push([G.box, M4(s * 1.42, 0.17, -0.24, 0.3, 0.34, 0.36, 0, 0.3, 0), '#c8a072']);
    }
    vc(p, g);
    return g;
  },

  // ---------- les toits ----------
  pigeons() { // trois gros pigeons qui hochent la tête
    const g = new THREE.Group(), heads = [];
    for (const [x, ry] of [[-0.6, 0.35], [0.02, -0.2], [0.62, 0.5]]) {
      const b = new THREE.Group(); b.position.set(x, 0, -0.17); b.rotation.y = ry; b.scale.setScalar(1.45); g.add(b);
      vc([[G.sph, M4(0, 0.12, -0.02, 0.11, 0.1, 0.17), '#aab3c8'], [G.sph, M4(0, 0.15, 0.08, 0.085, 0.085, 0.08), '#8f7ab4'], [G.sph, M4(0, 0.17, 0.11, 0.05, 0.03, 0.04), '#7fc2a5'],
        [G.box, M4(0, 0.11, -0.2, 0.09, 0.02, 0.12, -0.3), '#5d6479'],
        [G.sph, M4(-0.09, 0.13, -0.03, 0.03, 0.06, 0.12), '#8a93aa'], [G.sph, M4(0.09, 0.13, -0.03, 0.03, 0.06, 0.12), '#8a93aa'],
        [G.cylLo, M4(-0.035, 0.02, 0.02, 0.01, 0.05, 0.01), '#e07a90'], [G.cylLo, M4(0.035, 0.02, 0.02, 0.01, 0.05, 0.01), '#e07a90']], b);
      const h = new THREE.Group(); h.position.set(0, 0.2, 0.1); b.add(h); heads.push(h);
      vc([[G.sphLo, M4(0, 0.02, 0.02, 0.055, 0.055, 0.06), '#9aa2b8'], [G.cone, M4(0, 0.01, 0.1, 0.016, 0.05, 0.016, Math.PI / 2), '#3a3440'],
        [G.sphLo, M4(0, 0.025, 0.08, 0.012, 0.01, 0.012), '#f2f0f4'],
        [G.sphLo, M4(-0.04, 0.03, 0.05, 0.013, 0.013, 0.013), '#f08a2c'], [G.sphLo, M4(0.04, 0.03, 0.05, 0.013, 0.013, 0.013), '#f08a2c']], h);
    }
    g.userData.anim = t => heads.forEach((h, i) => { const k = Math.max(0, Math.sin(t * 5 + i * 2)); h.position.z = 0.1 + k * 0.035; h.rotation.x = k * 0.3; });
    return g;
  },
  pots() { // pots de géraniums alignés
    const g = new THREE.Group(), p = [];
    for (const x of [-0.78, -0.26, 0.26, 0.78]) {
      p.push([new THREE.CylinderGeometry(0.13, 0.09, 0.17, 10), M4(x, 0.085, -0.15), '#c4663a'], [G.cylLo, M4(x, 0.17, -0.15, 0.14, 0.03, 0.14), '#b4582f'], [G.cylLo, M4(x, 0.175, -0.15, 0.12, 0.01, 0.12), '#4a3326']);
      for (let i = 0; i < 6; i++) p.push([G.ico, M4(x + rand(-0.1, 0.1), 0.2 + rand(0, 0.03), -0.15 + rand(-0.1, 0.1), rand(0.05, 0.07), 0.04, rand(0.05, 0.07)), pick(['#3f7d4e', '#4c8c58'])]);
      for (let i = 0; i < 4; i++) p.push([G.ico, M4(x + rand(-0.07, 0.07), 0.245, -0.15 + rand(-0.07, 0.07), 0.035, 0.03, 0.035), pick(['#e2324a', '#f0506a', '#d62a3f'])]);
    }
    vc(p, g, true);
    return g;
  },
  velux() { // fenêtre de toit allumée : on saute par-dessus la vitre
    const g = new THREE.Group();
    vc([[G.box, M4(0, 0.06, -0.31, 1.3, 0.12, 0.62), '#3e465c'], [G.box, M4(0, 0.13, -0.31, 0.04, 0.02, 0.56), '#2a3042'], [G.box, M4(0, 0.13, -0.31, 1.24, 0.02, 0.04), '#2a3042']], g);
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.54), MAT.glow); glass.rotation.x = -Math.PI / 2; glass.position.set(0, 0.125, -0.31); g.add(glass);
    sprite(g, '#ffcf86', 1.6, 0.45, 0, -0.31, 0.55);
    return g;
  },
  linge() { // corde à linge : chemises et chaussettes pendent jusqu'à 50 cm du toit
    const g = new THREE.Group(), p = [], items = [];
    for (const s of [-1, 1]) p.push([G.cylLo, M4(s * 1.12, 0.62, -0.03, 0.02, 1.24, 0.02), '#9aa3b5'], [G.box, M4(s * 1.12, 0.01, -0.03, 0.16, 0.02, 0.16), '#5d6478']);
    vc(p, g);
    const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(-1.12, 1.2, -0.03), new THREE.Vector3(0, 0.78, -0.03), new THREE.Vector3(1.12, 1.2, -0.03));
    mesh(new THREE.TubeGeometry(curve, 24, 0.007, 4), MAT.rope, 0, 0, 0, 1, 1, 1, g, false);
    const things = [[0.2, 'chemise', '#7fb2e5'], [0.36, 'chaussette', '#e85d75'], [0.5, 'serviette', '#f4d35e'], [0.66, 'chemise', '#f2f2f2'], [0.82, 'chaussette', '#6cc28a']];
    for (const [u, kind, col] of things) {
      const q = curve.getPoint(u), it = new THREE.Group(); it.position.copy(q); g.add(it); items.push(it);
      const drop = q.y - 0.52; // tout reste au-dessus de 52 cm
      const parts = kind === 'chemise'
        ? [[G.box, M4(0, -Math.min(0.36, drop) / 2, 0, 0.26, Math.min(0.36, drop), 0.015), col], [G.box, M4(-0.17, -0.06, 0, 0.1, 0.1, 0.014, 0, 0, 0.5), col], [G.box, M4(0.17, -0.06, 0, 0.1, 0.1, 0.014, 0, 0, -0.5), col]]
        : kind === 'serviette' ? [[G.box, M4(0, -Math.min(0.34, drop) / 2, 0, 0.3, Math.min(0.34, drop), 0.012), col], [G.box, M4(0, -Math.min(0.34, drop) + 0.04, 0.007, 0.3, 0.03, 0.003), '#e07a5f']]
        : [[G.box, M4(0, -0.09, 0, 0.06, 0.18, 0.02), col], [G.box, M4(0.035, -0.17, 0, 0.1, 0.05, 0.02), col]];
      parts.push([G.box, M4(-0.05, 0.01, 0, 0.015, 0.05, 0.02), '#d9b27c'], [G.box, M4(0.05, 0.01, 0, 0.015, 0.05, 0.02), '#d9b27c']);
      vc(parts, it);
    }
    g.userData.anim = t => items.forEach((it, i) => { it.rotation.x = Math.sin(t * 2.2 + i) * 0.14; });
    return g;
  },
  conduit() { // gros conduit de ventilation en travers du toit
    const g = new THREE.Group(), p = [], col = '#b4bcc9';
    p.push([G.cyl, M4(-0.1, 0.64, -0.17, 0.16, 2.6, 0.16, 0, 0, Math.PI / 2), col]);
    for (let x = -1.3; x < 1.2; x += 0.42) p.push([G.cyl, M4(x, 0.64, -0.17, 0.168, 0.03, 0.168, 0, 0, Math.PI / 2), '#8f98a8']);
    p.push([G.sph, M4(1.2, 0.64, -0.17, 0.16, 0.16, 0.16), col], [G.cyl, M4(1.2, 1.05, -0.17, 0.16, 0.8, 0.16), col], [G.cone, M4(1.2, 1.56, -0.17, 0.26, 0.18, 0.26), '#8f98a8']);
    for (const x of [-1.05, 0.65]) p.push([G.box, M4(x, 0.24, -0.17, 0.05, 0.48, 0.05), '#5d6478'], [G.box, M4(x, 0.01, -0.17, 0.26, 0.02, 0.32), '#5d6478']);
    vc(p, g);
    return g;
  },
  cheminees() { // deux souches de cheminée : passage étroit entre les deux
    const g = new THREE.Group(), p = [];
    for (const s of [-1, 1]) {
      const x = s * 0.44;
      p.push([G.box, M4(x, 0.62, -0.24, 0.6, 1.24, 0.46), '#a9634a'], [G.box, M4(x, 1.27, -0.24, 0.68, 0.08, 0.54), '#e4d9c3']);
      for (let i = 0; i < 3; i++) p.push([G.cylLo, M4(x - 0.18 + i * 0.18, 1.43, -0.24, 0.065, 0.26, 0.065), '#c4663a'], [G.cylLo, M4(x - 0.18 + i * 0.18, 1.57, -0.24, 0.075, 0.04, 0.075), '#a8532d']);
      for (let y = 0.15; y < 1.2; y += 0.17) p.push([G.box, M4(x, y, -0.005, 0.6, 0.012, 0.012), '#8c4f3a']);
      p.push([G.box, M4(s * 1.2, 0.25, -0.24, 0.9, 0.5, 0.36), '#9c5a44']);
    }
    vc(p, g);
    const puffs = [0, 1, 2].map(i => sprite(g, '#c9cfe6', 0.35, 1.7, -0.44, -0.24, 0.35));
    puffs.forEach(s => { s.material.blending = THREE.NormalBlending; });
    g.userData.anim = t => puffs.forEach((s, i) => { const k = (t * 0.35 + i / 3) % 1; s.position.set(-0.44 + k * 0.3, 1.65 + k * 0.9, -0.24); s.scale.setScalar(0.25 + k * 0.5); s.material.opacity = 0.4 * (1 - k); });
    return g;
  },
  lucarnes() { // deux lucarnes allumées, côte à côte
    const g = new THREE.Group(), p = [];
    for (const s of [-1, 1]) {
      const x = s * 0.53, w = 0.38, z0 = -0.05, z1 = -0.75, H = 1.1, ap = H + 0.38;
      p.push([quad([x - w, 0, z0], [x + w, 0, z0], [x + w, H, z0], [x - w, H, z0]), I4, null, art(s < 0 ? 'dormerLit' : 'dormerDark')]);
      p.push([quad([x + w, 0, z0], [x + w, 0, z1], [x + w, H, z1], [x + w, H, z0]), I4, null, sw('zinc')]);
      p.push([quad([x - w, 0, z1], [x - w, 0, z0], [x - w, H, z0], [x - w, H, z1]), I4, null, sw('zinc')]);
      p.push([quad([x - w - 0.06, H, z0 + 0.06], [x, ap, z0 + 0.06], [x, ap, z1], [x - w - 0.06, H, z1]), I4, null, sw('zincDark')]);
      p.push([quad([x, ap, z0 + 0.06], [x + w + 0.06, H, z0 + 0.06], [x + w + 0.06, H, z1], [x, ap, z1]), I4, null, sw('zincDark')]);
      p.push([quad([x - w, H, z0 + 0.01], [x + w, H, z0 + 0.01], [x, ap - 0.02, z0 + 0.01], [x, ap - 0.02, z0 + 0.01]), I4, null, sw('stone')]);
      p.push([G.box, M4(x, 0.05, (z0 + z1) / 2, 2 * w + 0.1, 0.1, z0 - z1 + 0.1), null, sw('zincDark')]);
    }
    const m = new THREE.Mesh(merge(p), getAtlas()); m.castShadow = true; g.add(m);
    sprite(g, '#ffc979', 1.1, 0.55, -0.53, 0.1, 0.45);
    return g;
  },
};
