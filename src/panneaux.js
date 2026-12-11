// Les panneaux du parcours : panneau vert des parcs de Paris, plaque de rue bleue, inscription gravée dans la pierre.
// Tout est dessiné dans un canevas (aucune image à charger).
import * as THREE from 'three';
import { canvasTex, rand } from './outils.js';

const FONT = 'Arial, Helvetica, sans-serif';
// Écrit un texte centré en réduisant la police s'il est trop large
function fit(x, text, cx, cy, maxW, size, weight = 'bold') {
  let s = size;
  do { x.font = `${weight} ${s}px ${FONT}`; s -= 2; } while (x.measureText(text).width > maxW && s > 10);
  x.fillText(text, cx, cy);
}

// Panneau d'entrée des parcs de Paris : vert sombre, bandeau « MAIRIE DE PARIS », nom du parc, texte, plan et pictogrammes
export function panneauTex([entete, l1, l2]) {
  return canvasTex(512, 660, (x, w, h) => {
    x.fillStyle = '#1c573b'; x.fillRect(0, 0, w, h);
    x.strokeStyle = '#8fc0a0'; x.lineWidth = 5; x.strokeRect(12, 12, w - 24, h - 24);
    x.fillStyle = '#f3f0e4'; x.fillRect(24, 24, w - 48, 62);
    x.fillStyle = '#1c573b'; x.textAlign = 'left'; x.textBaseline = 'middle'; x.font = `bold 32px ${FONT}`; x.fillText(entete, 42, 56);
    x.fillStyle = '#ffffff'; x.textAlign = 'center';
    fit(x, l1, w / 2, 128, w - 70, 54);
    fit(x, l2, w / 2, 190, w - 60, 66);
    x.fillStyle = '#8fc0a0'; x.fillRect(42, 232, w - 84, 4);
    for (let i = 0; i < 9; i++) { x.fillStyle = 'rgba(225,240,229,.55)'; x.fillRect(42, 258 + i * 24, rand(150, 205), 9); } // texte
    x.fillStyle = '#ece6cf'; x.fillRect(278, 254, 192, 210); // plan du parc
    x.fillStyle = '#7fb57f'; for (let i = 0; i < 7; i++) { x.beginPath(); x.ellipse(rand(300, 450), rand(275, 445), rand(14, 34), rand(10, 24), rand(0, 3), 0, 7); x.fill(); }
    x.strokeStyle = '#c89a5a'; x.lineWidth = 4; x.beginPath(); x.moveTo(282, 420); x.bezierCurveTo(340, 300, 400, 460, 466, 290); x.stroke();
    x.fillStyle = '#5a9bd4'; x.beginPath(); x.ellipse(372, 360, 26, 16, 0.4, 0, 7); x.fill(); // le lac
    const icons = [ // pictogrammes : vélo, chien, ballon, feu
      p => { p.beginPath(); p.arc(-16, 10, 11, 0, 7); p.arc(16, 10, 11, 0, 7); p.moveTo(-16, 10); p.lineTo(-2, -10); p.lineTo(16, 10); p.stroke(); },
      p => { p.fillRect(-20, -6, 30, 14); p.fillRect(8, -16, 12, 12); p.fillRect(-18, 8, 5, 12); p.fillRect(4, 8, 5, 12); },
      p => { p.beginPath(); p.arc(0, 0, 18, 0, 7); p.stroke(); p.beginPath(); p.moveTo(-18, 0); p.lineTo(18, 0); p.moveTo(0, -18); p.lineTo(0, 18); p.stroke(); },
      p => { p.beginPath(); p.moveTo(0, -20); p.quadraticCurveTo(18, 0, 8, 18); p.lineTo(-8, 18); p.quadraticCurveTo(-18, 0, 0, -20); p.fill(); },
    ];
    icons.forEach((draw, i) => {
      const X = 54 + i * 108, Y = 506;
      x.fillStyle = '#ffffff'; x.fillRect(X, Y, 86, 86);
      x.save(); x.translate(X + 43, Y + 43); x.fillStyle = x.strokeStyle = '#1b1b1b'; x.lineWidth = 5; draw(x);
      x.strokeStyle = '#d2302c'; x.lineWidth = 7; x.beginPath(); x.moveTo(-34, 34); x.lineTo(34, -34); x.stroke(); x.restore();
    });
  });
}

// Plaque de rue parisienne : émail bleu, filet blanc, cadre vert ; l'arrondissement en petit, la rue en grand
export function plaqueTex([arr, rue]) {
  return canvasTex(640, 256, (x, w, h) => {
    x.fillStyle = '#2b6b47'; x.fillRect(0, 0, w, h);
    x.fillStyle = '#f2f2ee'; x.fillRect(10, 10, w - 20, h - 20);
    x.fillStyle = '#233f8e'; x.fillRect(18, 18, w - 36, h - 36);
    x.fillStyle = '#ffffff'; x.textAlign = 'center'; x.textBaseline = 'middle';
    fit(x, arr, w / 2, 62, w - 120, 40);
    x.fillRect(w / 2 - 150, 94, 300, 3);
    fit(x, rue, w / 2, 160, w - 70, 76);
  });
}

// Inscription gravée dans une pierre claire (fronton du cimetière)
export function graveTex(text) {
  return canvasTex(1024, 128, (x, w, h) => {
    x.fillStyle = '#d6cdb9'; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 1600; i++) { x.fillStyle = Math.random() < 0.5 ? 'rgba(90,80,60,.08)' : 'rgba(255,255,255,.1)'; x.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillStyle = 'rgba(255,255,255,.55)'; fit(x, text, w / 2 + 2, h / 2 + 3, w - 80, 64);
    x.fillStyle = '#3f372c'; fit(x, text, w / 2, h / 2, w - 80, 64);
  });
}

// Une surface plane qui porte un panneau, lisible même à la tombée de la nuit
export function panneauMesh(tex, w, h) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, color: '#e2e2e2' }));
  m.castShadow = false; m.receiveShadow = false;
  return m;
}
