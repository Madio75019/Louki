// Musique de fond, jouée par le jeu lui-même (aucun fichier à charger), dans le même contexte audio que le micro.
// Elle est faite pour ne pas gêner l'écoute du miaou :
//  - une mélodie liée, posée sur une nappe et une basse tenues, sans silence ni à-coup : le micro l'apprend comme un bruit de fond ;
//  - elle monte lentement au départ, pour que le micro s'y habitue ;
//  - elle s'efface dès que le joueur fait un son, et revient doucement quand il se tait ;
//  - si le micro l'entend trop fort (téléphone à fond), elle baisse d'elle-même.

// ======================= Écriture des morceaux =======================
const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
export const midi = n => { const m = /^([A-G])([#b]?)(-?\d)$/.exec(n); return 12 * (+m[3] + 1) + NOTE[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0); };
// « A4:2 E5:1 … » : notes et durées en temps (0.5 = croche) ; swing : les croches du contretemps arrivent plus tard
function ligne(txt, instr, vol, swing = 0) {
  const ev = []; let b = 0;
  for (const tok of txt.trim().split(/\s+/)) {
    const [n, d] = tok.split(':'), dur = +d;
    let s = b, e = b + dur;
    if (swing) { const sw = x => (x % 1 === 0.5 ? x + swing : x); s = sw(s); e = sw(e); }
    if (n !== 'r') ev.push({ instr, m: midi(n), b: s, d: e - s, vol });
    b += dur;
  }
  return { ev, beats: b };
}
// Accompagnement : pour chaque mesure, un accord ; motif = [temps, instrument, quoi, durée, volume]
const ACC = {
  Am: ['A2', 'E3', ['A3', 'C4', 'E4']], E7: ['E2', 'B2', ['G#3', 'B3', 'D4', 'E4']], A7: ['A2', 'E3', ['G3', 'C#4', 'E4']], Dm: ['D3', 'A2', ['D4', 'F4', 'A4']],
  B7: ['B2', 'F#3', ['A3', 'D#4', 'F#4']], C: ['C3', 'G2', ['C4', 'E4', 'G4']], G: ['G2', 'D3', ['G3', 'B3', 'D4']], D: ['D3', 'A2', ['D4', 'F#4', 'A4']],
  Em: ['E2', 'B2', ['E3', 'G3', 'B3']], D7: ['D3', 'A2', ['C4', 'D4', 'F#4']], F: ['F2', 'C3', ['F3', 'A3', 'C4']], C7: ['C3', 'G2', ['E3', 'Bb3', 'C4']],
  Bb: ['Bb2', 'F3', ['F3', 'Bb3', 'D4']], Dm6: ['D3', 'A2', ['F3', 'B3', 'D4']], Gm6: ['G2', 'D3', ['Bb3', 'E4', 'G4']], Bb7: ['Bb2', 'F3', ['Ab3', 'D4', 'F4']], 'F#m7b5': ['F#2', 'C3', ['A3', 'C4', 'E4']],
};
function accomp(grille, parMesure, motif) {
  const ev = [];
  grille.split(' ').forEach((nom, k) => {
    const [r, q, acc] = ACC[nom], b0 = k * parMesure;
    for (const [t, instr, quoi, d, vol] of motif) {
      const notes = quoi === 'r' ? [r] : quoi === 'q' ? [q] : quoi === 'rq' ? [k % 2 ? q : r] : acc;
      for (const n of notes) ev.push({ instr, m: midi(n), b: b0 + t, d, vol });
    }
  });
  return ev;
}
// Nappe : l'accord tenu sous toute la mesure (lié tant que l'accord ne change pas) : la musique ne laisse jamais de creux
function nappe(grille, parMesure, vol, instr = 'nappe') {
  const ev = [], noms = grille.split(' ');
  for (let k = 0; k < noms.length;) {
    let j = k + 1; while (j < noms.length && noms[j] === noms[k]) j++;
    for (const n of ACC[noms[k]][2]) ev.push({ instr, m: midi(n), b: k * parMesure, d: (j - k) * parMesure + 0.25, vol });
    k = j;
  }
  return ev;
}
function morceau(id, titre, bpm, parMesure, parts) {
  const ev = [], spb = 60 / bpm; let beats = 0;
  for (const p of parts) { for (const e of p.ev || p) ev.push({ ...e, t: e.b * spb, dur: e.d * spb }); if (p.beats) beats = Math.max(beats, p.beats); }
  return { id, titre, boucle: beats * spb, ev: ev.sort((a, b) => a.t - b.t) };
}

// ======================= Les cinq morceaux =======================
// Les accompagnements rythmiques restent légers par-dessus une nappe et une basse tenues :
// le niveau de la musique ne fait jamais de bond que le micro prendrait pour un miaou.
const GRILLE = {
  musette: 'Am Am E7 E7 E7 E7 Am Am A7 A7 Dm Dm Am E7 Am E7',
  manouche: 'Dm6 Dm6 A7 A7 A7 A7 Dm6 Dm6 Gm6 Gm6 Dm6 Dm6 Bb7 A7 Dm6 A7',
  cancan: 'G G D7 G G G D7 G C C G G D7 D7 G D7',
  montmartre: 'Em Em C D G G D D Em Em C Am F#m7b5 B7 Em B7',
  guinguette: 'F F C7 C7 C7 C7 F F Bb Bb F F C7 C7 F C7',
};
export const MORCEAUX = [
  // 1. Valse musette : accordéon « mouillé », basse et accords « poum-tchak-tchak »
  morceau('musette', 'Valse musette', 196, 3, [
    ligne(`E5:3 D#5:0.5 E5:0.5 A5:1 C6:1 B5:2 G#5:1 B5:1 A5:0.5 G#5:0.5 F#5:1 E5:3 D5:0.5 E5:0.5 G#5:1 B5:1 A5:2 E5:1 C5:1 B4:1 A4:1
           C#5:1 E5:1 G5:1 A5:2 G5:1 F5:3 A5:0.5 G5:0.5 F5:1 D5:1 E5:2 A5:1 G#5:1 B5:1 D6:1 C6:2 B5:0.5 A5:0.5 G#5:1 B5:0.5 A5:0.5 G#5:1`, 'accordeon', 0.06),
    nappe(GRILLE.musette, 3, 0.011),
    accomp(GRILLE.musette, 3, [[0, 'basse', 'rq', 3, 0.047], [1, 'accord', 'acc', 0.5, 0.032], [2, 'accord', 'acc', 0.5, 0.032]]),
  ]),
  // 2. Swing manouche : violon, guitare « en pompe », contrebasse, accordéon en fond
  morceau('manouche', 'Swing manouche', 168, 4, [
    ligne(`A4:1 D5:1 F5:1 A5:1 B5:2 A5:0.5 G#5:0.5 A5:1 G5:1 E5:1 C#5:1 A4:1 Bb4:0.5 A4:0.5 G4:1 E4:2 E5:1 G5:1 Bb5:1 C#6:1 D6:1 C#6:1 Bb5:1 G5:1 A5:1 F5:1 D5:1 B4:1 D5:4
           G4:1 Bb4:1 D5:1 E5:1 G5:2 F#5:0.5 G5:0.5 Bb5:1 A5:1 F5:1 D5:1 A4:1 B4:0.5 C#5:0.5 D5:1 F5:1 A5:1 Ab5:1 F5:1 D5:1 Bb4:1 A4:0.5 C#5:0.5 E5:1 G5:1 Bb5:1 A5:2 F5:1 D5:1 E5:1 C#5:1 A4:1 C#5:1`, 'violon', 0.055, 1 / 6),
    nappe(GRILLE.manouche, 4, 0.009),
    accomp(GRILLE.manouche, 4, [[0, 'contrebasse', 'r', 2, 0.038], [2, 'contrebasse', 'q', 2, 0.038],
      [0, 'guitare', 'acc', 0.3, 0.045], [1, 'guitare', 'acc', 0.3, 0.065], [2, 'guitare', 'acc', 0.3, 0.045], [3, 'guitare', 'acc', 0.3, 0.065]]),
  ]),
  // 3. French cancan : galop endiablé de cabaret, accordéon et piano bastringue
  morceau('cancan', 'French cancan', 150, 2, [
    ligne(`B4:0.5 D5:0.5 G5:0.5 B5:0.5 A5:0.5 G5:0.5 F#5:0.5 G5:0.5 A5:0.5 C6:0.5 B5:0.5 A5:0.5 G5:1 D5:1 B4:0.5 D5:0.5 G5:0.5 B5:0.5 D6:0.5 B5:0.5 G5:0.5 B5:0.5 A5:0.5 F#5:0.5 D5:0.5 F#5:0.5 G5:1 G4:1
           E5:0.5 G5:0.5 C6:0.5 E6:0.5 D6:0.5 C6:0.5 B5:0.5 C6:0.5 D6:0.5 B5:0.5 G5:0.5 B5:0.5 D6:1 B5:1 C6:0.5 A5:0.5 F#5:0.5 A5:0.5 C6:0.5 B5:0.5 A5:0.5 F#5:0.5 G5:0.5 B5:0.5 D6:0.5 B5:0.5 A5:0.5 F#5:0.5 D5:0.5 F#5:0.5`, 'accordeon', 0.055),
    nappe(GRILLE.cancan, 2, 0.010),
    accomp(GRILLE.cancan, 2, [[0, 'basse', 'r', 1, 0.037], [0.5, 'bastringue', 'acc', 0.4, 0.028], [1, 'basse', 'q', 1, 0.037], [1.5, 'bastringue', 'acc', 0.4, 0.028]]),
  ]),
  // 4. Valse de Montmartre : piano en arpèges et accordéon rêveur
  morceau('montmartre', 'Valse de Montmartre', 132, 3, [
    ligne(`B4:2 E5:1 G5:3 E5:2 G5:1 F#5:2 E5:1 D5:2 G5:1 B5:3 A5:2 F#5:1 D5:3
           B4:2 E5:1 G5:2 B5:1 C6:2 B5:1 A5:2 G5:1 F#5:2 E5:1 D#5:2 F#5:1 E5:3 D#5:2 F#5:1`, 'accordeon_doux', 0.05),
    ...(() => { // arpèges de piano, six croches par mesure
      const ev = [];
      GRILLE.montmartre.split(' ').forEach((nom, k) => {
        const [r, , acc] = ACC[nom], n = [r, acc[0], acc[1], acc[2], acc[1], acc[0]].map(midi);
        n.forEach((m, i) => ev.push({ instr: 'piano', m: i === 0 ? m : m + 12, b: k * 3 + i * 0.5, d: 1.4, vol: i === 0 ? 0.05 : 0.032 }));
      });
      return [ev];
    })(),
  ]),
  // 5. Guinguette : polka de bal populaire, clarinette et accordéon
  morceau('guinguette', 'Guinguette', 124, 2, [
    ligne(`C5:0.5 A4:0.5 F4:0.5 A4:0.5 C5:1 F5:1 E5:0.5 D5:0.5 C5:0.5 Bb4:0.5 G4:1 C5:1 E5:0.5 G5:0.5 Bb5:0.5 G5:0.5 E5:1 C5:1 A4:0.5 C5:0.5 F5:0.5 A5:0.5 F5:2
           D5:0.5 F5:0.5 Bb5:0.5 F5:0.5 D5:1 Bb4:1 C5:0.5 F5:0.5 A5:0.5 F5:0.5 C5:1 A4:1 Bb4:0.5 C5:0.5 D5:0.5 E5:0.5 G5:1 Bb5:1 A5:0.5 G5:0.5 F5:0.5 E5:0.5 G5:0.5 F5:0.5 E5:0.5 D5:0.5`, 'clarinette', 0.055),
    nappe(GRILLE.guinguette, 2, 0.014),
    accomp(GRILLE.guinguette, 2, [[0, 'basse', 'r', 1, 0.06], [0.5, 'accord', 'acc', 0.3, 0.063], [1, 'basse', 'q', 1, 0.06], [1.5, 'accord', 'acc', 0.3, 0.063]]),
  ]),
];
// Même volume ressenti pour tous (celui de la première musique du jeu, -31 LUFS)
const GAIN = { musette: 1.84, manouche: 2.21, cancan: 1.93, montmartre: 2.32, guinguette: 1.15 };
for (const m of MORCEAUX) m.gain = GAIN[m.id];
export const MORCEAU = 'cancan'; // celui que joue le jeu (choisi par Matteo)

// ======================= Les instruments =======================
const hz = m => 440 * 2 ** ((m - 69) / 12);
// Joue une note e à l'instant t sur n'importe quel contexte audio (en direct ou pour un enregistrement)
export function jouerNote(ac, dest, e, t) {
  const g = ac.createGain(), f = hz(e.m), end = t + e.dur, nodes = [];
  const osc = (type, freq, det = 0, gain = 1) => {
    const o = ac.createOscillator(); o.type = type; o.frequency.value = freq; o.detune.value = det;
    const k = ac.createGain(); k.gain.value = gain; o.connect(k); k.connect(g); o.start(t); o.stop(end + 0.8); nodes.push(o, k); return o;
  };
  const filtre = (type, freq, q = 0.7) => { const b = ac.createBiquadFilter(); b.type = type; b.frequency.value = freq; b.Q.value = q; nodes.push(b); return b; };
  const vibrato = (os, rate, depth) => { const l = ac.createOscillator(), k = ac.createGain(); l.frequency.value = rate; k.gain.value = depth; l.connect(k); for (const o of os) k.connect(o.frequency); l.start(t); l.stop(end + 0.8); nodes.push(l, k); };
  // enveloppe : attaque (att), puis niveau tenu (tenue × volume, atteint avec la constante chute), jusqu'à la fin de la note,
  // puis relâchement (rel) pendant que la note suivante attaque : pas de trou entre les notes
  let out = g, att = 0.02, rel = 0.08, tenue = 1, chute = 0.1;
  switch (e.instr) {
    case 'accordeon': case 'accordeon_doux': case 'accord': { // deux anches accordées un peu à côté : le son « musette »
      osc('sawtooth', f, -9, 0.5); osc('sawtooth', f, 9, 0.5); osc('square', f / 2, 0, e.instr === 'accordeon' ? 0.35 : 0.2);
      out = filtre('lowpass', e.instr === 'accordeon_doux' ? 1500 : 2300, 0.9); g.connect(out);
      if (e.instr === 'accordeon') { att = 0.035; rel = 0.08; tenue = 0.85; chute = 0.15; }
      else if (e.instr === 'accordeon_doux') { att = 0.06; rel = 0.15; tenue = 0.9; chute = 0.3; }
      else { att = 0.02; rel = 0.07; tenue = 0.6; chute = 0.08; }
      break;
    }
    case 'nappe': { // l'accord tenu, doux et lointain
      osc('sawtooth', f, -6, 0.35); osc('sawtooth', f, 6, 0.35); osc('triangle', f, 0, 0.6);
      out = filtre('lowpass', 1100, 0.6); g.connect(out); att = 0.25; rel = 0.4; break;
    }
    case 'violon': {
      const a = osc('sawtooth', f, 0, 0.8), b = osc('sawtooth', f, 4, 0.3); vibrato([a, b], 5.6, f * 0.004);
      out = filtre('lowpass', 3000, 0.8); g.connect(out); att = 0.07; rel = 0.1; tenue = 0.85; chute = 0.2; break;
    }
    case 'clarinette': {
      const a = osc('square', f, 0, 0.7), b = osc('triangle', f, 0, 0.4); vibrato([a, b], 5, f * 0.0025);
      out = filtre('lowpass', 1700, 0.9); g.connect(out); att = 0.04; rel = 0.08; tenue = 0.9; chute = 0.2; break;
    }
    case 'piano': case 'bastringue': {
      osc('triangle', f, e.instr === 'bastringue' ? -14 : 0, 0.7); osc('sine', f * 2, 0, 0.25); osc('sine', f * 3, 0, 0.08);
      if (e.instr === 'bastringue') osc('triangle', f, 14, 0.5);
      att = 0.004; tenue = 0; chute = e.instr === 'piano' ? 0.5 + 60 / f : 0.18; rel = 0.12; break;
    }
    case 'guitare': {
      osc('sawtooth', f, 0, 0.5); osc('triangle', f, 3, 0.5);
      out = filtre('bandpass', 1200, 0.5); g.connect(out); att = 0.006; tenue = 0; chute = 0.13; rel = 0.05; break;
    }
    case 'contrebasse': case 'basse': {
      osc('triangle', f, 0, 0.8); osc('sine', f * 2, 0, 0.3);
      att = 0.012; tenue = 0.45; chute = 0.25; rel = 0.08; break;
    }
  }
  out.connect(dest);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(e.vol, t + att);
  if (tenue < 1) g.gain.setTargetAtTime(e.vol * tenue, t + att, chute);
  g.gain.setTargetAtTime(0, Math.max(t + att, end), rel / 3);
  const fin = nodes[0]; fin.onended = () => { for (const n of nodes) n.disconnect(); g.disconnect(); out.disconnect(); };
}
// Programme un morceau entier (pour un enregistrement, avec un OfflineAudioContext)
export function enregistrer(ac, dest, id, boucles = 2, depart = 0.05) {
  const p = MORCEAUX.find(m => m.id === id);
  for (let k = 0; k < boucles; k++) for (const e of p.ev) jouerNote(ac, dest, e, depart + k * p.boucle + e.t);
  return p.boucle * boucles + depart;
}

// ======================= Le lecteur du jeu =======================
const VOLUME = 0.5; // volume de la musique (avant le garde-fou)
export function creerMusique(ac, id = MORCEAU) {
  const p = MORCEAUX.find(m => m.id === id) || MORCEAUX[0];
  const out = ac.createGain(); out.gain.value = 0.0001; out.connect(ac.destination);
  const duck = ac.createGain(); duck.connect(out);
  let playing = false, timer = 0, base = 0, idx = 0, tour = 0, niveau = 1, stable = 0, finMontee = 0;
  function planifier() { // programme les notes des 0,3 prochaines secondes
    const fin = ac.currentTime + 0.3;
    for (;;) {
      const e = p.ev[idx], t = base + tour * p.boucle + e.t;
      if (t > fin) break;
      if (t >= ac.currentTime - 0.01) jouerNote(ac, duck, e, Math.max(t, ac.currentTime));
      if (++idx >= p.ev.length) { idx = 0; tour++; }
    }
  }
  const cible = () => VOLUME * p.gain * niveau;
  return {
    titre: p.titre,
    get playing() { return playing; },
    // La musique a fini de monter et n'a pas bougé depuis un moment : le micro la connaît
    get stable() { return playing && ac.currentTime > stable; },
    start(monte = 8) {
      if (playing) return;
      playing = true; base = ac.currentTime + 0.12; idx = 0; tour = 0;
      out.gain.cancelScheduledValues(ac.currentTime);
      out.gain.setValueAtTime(cible() * 0.01, ac.currentTime); // part de -40 dB : 5 dB par seconde, le micro suit sans retard
      out.gain.exponentialRampToValueAtTime(cible(), ac.currentTime + monte); // monte en douceur : le micro s'y habitue
      duck.gain.setValueAtTime(1, ac.currentTime);
      finMontee = ac.currentTime + monte; stable = ac.currentTime + 1.5;
      planifier(); timer = setInterval(planifier, 40);
    },
    stop() {
      if (!playing) return;
      playing = false; clearInterval(timer);
      out.gain.cancelScheduledValues(ac.currentTime);
      out.gain.setTargetAtTime(0.0001, ac.currentTime, 0.15);
    },
    // Le joueur fait un son : la musique s'efface vite ; il se tait : elle revient doucement
    duck(on) {
      duck.gain.cancelScheduledValues(ac.currentTime);
      duck.gain.setTargetAtTime(on ? 0.2 : 1, ac.currentTime, on ? 0.02 : 0.25);
      if (!on) stable = Math.max(stable, ac.currentTime + 2);
    },
    // Le micro entend trop la musique : elle baisse de 4 dB (jusqu'à -16 dB au plus), sans jamais remonter d'un coup
    baisser() {
      if (niveau <= 0.16) return false;
      const now = ac.currentTime, v = Math.max(0.0001, out.gain.value);
      niveau = Math.max(0.16, niveau * 0.63); stable = now + 1.5;
      out.gain.cancelScheduledValues(now); out.gain.setValueAtTime(v, now);
      if (now < finMontee) out.gain.exponentialRampToValueAtTime(cible(), finMontee); // encore en train de monter : même pente, plus bas
      else out.gain.setTargetAtTime(cible(), now, 0.4);
      return true;
    },
  };
}
