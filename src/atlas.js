// La texture des immeubles parisiens : deux façades haussmanniennes, des lucarnes, des stores,
// et une rangée d'aplats de couleur (zinc, brique, plâtre…). Tout un immeuble se dessine en un seul appel.
import * as THREE from 'three';
import { rnd, rand, toon } from './outils.js';

export const AW = 2048, AH = 1024;
// Façade peinte : 7 travées sur 10 m, rez-de-chaussée de 2,6 m puis 5 étages de 1,9 m et la corniche (12,5 m)
export const FAC_W = 10, FAC_H = 12.5, FLOOR0 = 2.6, FLOOR = 1.9, BAY = FAC_W / 7;
const FX = 1024, FY = 768; // taille d'une façade dans l'atlas (px)
const SWATCH = ['zinc', 'zincDark', 'brick', 'plaster', 'terracotta', 'winDark', 'winLit', 'iron', 'stone', 'wood', 'green', 'red', 'gold', 'white', 'glass', 'black', 'blueDoor', 'leaf', 'flower', 'awningRed'];
const SW_COL = ['#73829c', '#57637d', '#a9634a', '#dccdb2', '#c4663a', '#222b49', '#ffcf7a', '#211d27', '#efe4cb', '#7a5236', '#2d5b48', '#a8333b', '#d4a94a', '#f4efe6', '#9fc0d8', '#141019', '#22365a', '#3f7d4e', '#e8577e', '#b9353d'];
const ART = { dormerLit: [0, 832, 128, 192], dormerDark: [128, 832, 128, 192], awningRed: [256, 832, 128, 192], awningGreen: [384, 832, 128, 192], shutter: [512, 832, 128, 192] };

// Coordonnées dans l'atlas (v vers le haut, comme dans three.js)
export function sw(name) { const i = SWATCH.indexOf(name); if (i < 0) throw new Error('teinte ' + name); return [(i * 64 + 32) / AW, 1 - (768 + 32) / AH]; }
export function art(name) {
  const [x0, y0, w, h] = ART[name];
  return (u, v) => [(x0 + 4 + u * (w - 8)) / AW, 1 - (y0 + 4 + (1 - v) * (h - 8)) / AH];
}
// Morceau de façade : u en mètres depuis le bord gauche (0..10), y en mètres depuis le sol (0..12.5)
export function facUV(variant, uM, yM) { return [(variant * FX + (uM / FAC_W) * FX) / AW, 1 - (FY - (yM / FAC_H) * FY) / AH]; }

function noise(x, w, h, n, a) {
  for (let i = 0; i < n; i++) { x.fillStyle = Math.random() < 0.5 ? `rgba(0,0,0,${a})` : `rgba(255,255,255,${a})`; x.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 2, 1 + Math.random() * 2); }
}
function window_(x, e, X, Y, w, h, lit, sx) {
  // encadrement, vitre, petits bois ; e = contexte de la carte des lumières
  x.fillStyle = '#f6f1e6'; x.fillRect(X - 3, Y - 3, w + 6, h + 5);
  if (lit) {
    const gr = x.createLinearGradient(0, Y, 0, Y + h); gr.addColorStop(0, '#ffe3a3'); gr.addColorStop(1, '#f3a24f');
    x.fillStyle = gr; x.fillRect(X, Y, w, h);
    x.fillStyle = 'rgba(160,70,50,.55)'; x.fillRect(X, Y, w * 0.22, h); x.fillRect(X + w * 0.78, Y, w * 0.22, h); // rideaux
    e.fillStyle = '#ffc979'; e.fillRect(X / 2, Y / 2, w / 2, h / 2);
  } else {
    const gr = x.createLinearGradient(0, Y, 0, Y + h); gr.addColorStop(0, '#3a4772'); gr.addColorStop(1, '#1c2442');
    x.fillStyle = gr; x.fillRect(X, Y, w, h);
    x.fillStyle = 'rgba(190,210,255,.18)'; x.beginPath(); x.moveTo(X + w * 0.15, Y + h); x.lineTo(X + w * 0.55, Y); x.lineTo(X + w * 0.8, Y); x.lineTo(X + w * 0.4, Y + h); x.fill();
  }
  x.fillStyle = '#f6f1e6'; x.fillRect(X + w / 2 - 1.5, Y, 3, h); x.fillRect(X, Y + h * 0.36, w, 3);
}
function railing(x, X, Y, w, h) {
  x.fillStyle = '#211d27'; x.fillRect(X, Y, w, 3); x.fillRect(X, Y + h - 2, w, 3);
  for (let i = X + 3; i < X + w - 2; i += 7) { x.fillRect(i, Y, 2, h); }
  x.strokeStyle = '#211d27'; x.lineWidth = 1.5;
  for (let i = X + 3; i < X + w - 10; i += 14) { x.beginPath(); x.ellipse(i + 7, Y + h / 2, 5, h / 2 - 3, 0, 0, 7); x.stroke(); }
}
function facade(x, e, ox, stone, shade, lit) {
  const sx = FX / FAC_W, sy = FY / FAC_H, bayPx = BAY * sx;
  const yOf = m => FY - m * sy; // mètres depuis le sol -> px
  x.save(); x.translate(ox, 0); e.save(); e.translate(ox / 2, 0);
  x.fillStyle = stone; x.fillRect(0, 0, FX, FY);
  noise(x, FX, FY, 5000, 0.035);
  // joints de pierre discrets
  x.fillStyle = shade;
  for (let m = 0.32; m < FAC_H; m += 0.32) x.fillRect(0, yOf(m), FX, 1);
  // rez-de-chaussée à refends
  for (let m = 0.3; m < FLOOR0; m += 0.3) x.fillRect(0, yOf(m) - 1, FX, 3);
  // bandeaux et corniche
  x.fillStyle = 'rgba(255,255,255,.35)';
  for (let f = 0; f <= 5; f++) x.fillRect(0, yOf(FLOOR0 + f * FLOOR) - 6, FX, 6);
  x.fillStyle = shade; for (let f = 0; f <= 5; f++) x.fillRect(0, yOf(FLOOR0 + f * FLOOR), FX, 2);
  x.fillStyle = '#f7efdc'; x.fillRect(0, 0, FX, yOf(FAC_H - 0.45)); x.fillStyle = shade; x.fillRect(0, yOf(FAC_H - 0.45), FX, 4);
  for (let i = 0; i < FX; i += 12) x.fillRect(i, yOf(FAC_H - 0.15), 6, 6); // denticules
  // étages : fenêtres, balcons filants au 2e et au 5e, balconnets ailleurs
  for (let f = 1; f <= 5; f++) {
    const base = FLOOR0 + (f - 1) * FLOOR;
    for (let b = 0; b < 7; b++) {
      const w = 0.72 * sx, h = 1.3 * sy, X = b * bayPx + (bayPx - w) / 2, Y = yOf(base + 0.28 + 1.3);
      window_(x, e, X, Y, w, h, lit(f, b), sx);
      x.fillStyle = 'rgba(0,0,0,.12)'; x.fillRect(X - 6, Y - 12, w + 12, 7); // linteau
      if (f !== 2 && f !== 5) railing(x, X - 2, yOf(base + 0.28 + 0.42), w + 4, 0.42 * sy);
    }
    if (f === 2 || f === 5) {
      x.fillStyle = '#cdbf9f'; x.fillRect(0, yOf(base + 0.24), FX, 6);
      railing(x, 0, yOf(base + 0.28 + 0.5), FX, 0.5 * sy);
    }
  }
  // boutiques : devantures en bois peint, vitrines éclairées, porte cochère
  const shops = [[0, 2, '#2d5b48'], [3, 2, '#7a2e3b'], [5, 2, '#22365a']];
  const doorBay = 2;
  for (const [b0, n, col] of shops) {
    const X = b0 * bayPx + 6, W = n * bayPx - 12, top = yOf(FLOOR0 - 0.15), bottom = yOf(0);
    x.fillStyle = col; x.fillRect(X, top, W, bottom - top);
    x.fillStyle = 'rgba(255,255,255,.15)'; x.fillRect(X, top, W, 4);
    x.fillStyle = '#e8d9b0'; x.fillRect(X + 8, top + 8, W - 16, 14); // enseigne
    x.fillStyle = col; for (let i = X + 16; i < X + W - 16; i += 18) x.fillRect(i, top + 11, 10, 8);
    const gx = X + 10, gy = top + 32, gw = W - 20, gh = bottom - gy - 14;
    const gr = x.createLinearGradient(0, gy, 0, gy + gh); gr.addColorStop(0, '#ffe7b0'); gr.addColorStop(1, '#f0a455');
    x.fillStyle = gr; x.fillRect(gx, gy, gw, gh);
    e.fillStyle = '#ffcc80'; e.fillRect(gx / 2, gy / 2, gw / 2, gh / 2);
    x.fillStyle = col; x.fillRect(gx + gw / 2 - 2, gy, 4, gh); // meneau
    for (let i = 0; i < 5; i++) { x.fillStyle = ['#c0603a', '#6f9e55', '#e6c35c', '#b3485a', '#5f86b5'][(i + b0) % 5]; x.beginPath(); x.ellipse(gx + 12 + i * (gw - 24) / 4, gy + gh - 10, 8, 10, 0, 0, 7); x.fill(); }
  }
  {
    const X = doorBay * bayPx + 10, W = bayPx - 20, top = yOf(FLOOR0 - 0.05);
    x.fillStyle = '#d6c7a8'; x.fillRect(X - 6, top - 6, W + 12, FY - top + 6);
    x.fillStyle = '#223a33'; x.beginPath(); x.moveTo(X, FY); x.lineTo(X, top + W / 2); x.arc(X + W / 2, top + W / 2, W / 2, Math.PI, 0); x.lineTo(X + W, FY); x.fill();
    x.fillStyle = 'rgba(255,255,255,.12)'; x.fillRect(X + W / 2 - 1, top + W / 2, 2, FY - top - W / 2);
    x.fillStyle = '#d4a94a'; x.fillRect(X + W / 2 - 8, top + W * 0.9, 5, 5); x.fillRect(X + W / 2 + 3, top + W * 0.9, 5, 5);
  }
  x.restore(); e.restore();
}
function dormer(x, e, [X, Y, W, H], lit) {
  x.fillStyle = '#e9dcc0'; x.fillRect(X, Y, W, H);
  x.fillStyle = '#d2c3a2'; x.fillRect(X, Y, W, 10); x.fillRect(X, Y + H - 12, W, 12);
  const wx = X + 26, wy = Y + 34, ww = W - 52, wh = H - 70;
  x.fillStyle = '#f6f1e6'; x.fillRect(wx - 5, wy - 5, ww + 10, wh + 10);
  if (lit) { const gr = x.createLinearGradient(0, wy, 0, wy + wh); gr.addColorStop(0, '#ffe3a3'); gr.addColorStop(1, '#f39b4b'); x.fillStyle = gr; e.fillStyle = '#ffc979'; e.fillRect(wx / 2, wy / 2, ww / 2, wh / 2); }
  else { const gr = x.createLinearGradient(0, wy, 0, wy + wh); gr.addColorStop(0, '#3a4772'); gr.addColorStop(1, '#1c2442'); x.fillStyle = gr; }
  x.fillRect(wx, wy, ww, wh);
  x.fillStyle = '#f6f1e6'; x.fillRect(wx + ww / 2 - 2, wy, 4, wh); x.fillRect(wx, wy + wh * 0.4, ww, 4);
  x.fillStyle = '#e9dcc0'; x.beginPath(); x.arc(X + W / 2, Y + 30, W / 2 - 12, Math.PI, 0); x.fill();
}
function stripes(x, [X, Y, W, H], a, b) {
  for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? b : a; x.fillRect(X + (i * W) / 8, Y, W / 8 + 1, H); }
  x.fillStyle = 'rgba(0,0,0,.18)'; x.fillRect(X, Y + H - 26, W, 26);
  x.fillStyle = a; for (let i = 0; i < 8; i++) { x.beginPath(); x.arc(X + (i + 0.5) * W / 8, Y + H - 14, W / 16, 0, Math.PI); x.fill(); }
}

let atlasMat = null;
// Le matériau des immeubles (créé une fois) ; emissiveIntensity règle les fenêtres allumées selon l'heure
export function getAtlas() {
  if (atlasMat) return atlasMat;
  const c = document.createElement('canvas'); c.width = AW; c.height = AH;
  const ce = document.createElement('canvas'); ce.width = AW / 2; ce.height = AH / 2;
  const x = c.getContext('2d'), e = ce.getContext('2d');
  e.fillStyle = '#000'; e.fillRect(0, 0, AW / 2, AH / 2);
  // deux façades : pierre crème et pierre plus grise, chacune avec ses fenêtres allumées
  const litA = new Set(), litB = new Set();
  for (let f = 1; f <= 5; f++) for (let b = 0; b < 7; b++) { if (Math.random() < 0.38) litA.add(f * 10 + b); if (Math.random() < 0.34) litB.add(f * 10 + b); }
  facade(x, e, 0, '#eadcc0', 'rgba(120,96,70,.25)', (f, b) => litA.has(f * 10 + b));
  facade(x, e, FX, '#ded6c8', 'rgba(90,86,96,.25)', (f, b) => litB.has(f * 10 + b));
  // aplats de couleur
  SW_COL.forEach((col, i) => { x.fillStyle = col; x.fillRect(i * 64, 768, 64, 64); });
  e.fillStyle = '#ffc979'; e.fillRect(SWATCH.indexOf('winLit') * 32, 384, 32, 32);
  // petits dessins
  dormer(x, e, ART.dormerLit, true); dormer(x, e, ART.dormerDark, false);
  stripes(x, ART.awningRed, '#b9353d', '#f3ece0'); stripes(x, ART.awningGreen, '#2d6b4f', '#f3ece0');
  { const [X, Y, W, H] = ART.shutter; x.fillStyle = '#5d7f93'; x.fillRect(X, Y, W, H); x.fillStyle = 'rgba(0,0,0,.25)'; for (let i = Y + 8; i < Y + H; i += 14) x.fillRect(X + 6, i, W - 12, 4); }
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  const em = new THREE.CanvasTexture(ce); em.colorSpace = THREE.SRGBColorSpace;
  atlasMat = toon('#ffffff', { map, emissive: new THREE.Color('#ffffff'), emissiveMap: em, emissiveIntensity: 0 });
  return atlasMat;
}
