// Détection de la voix du jeu du chat : hauteur du son (méthode de McLeod), volume, début et fin d'un son.
// Partagée par le jeu (index.html) et le test vocal (test-vocal.html).
const MIN_F = 65, MAX_F = 1400;
const semi = f => 12 * Math.log2(f / 55);
function median(a) { const b = a.slice().sort((x, y) => x - y); return b[b.length >> 1]; }

function downsample(frame, D, out) {
  let mean = 0;
  for (let i = 0; i < out.length; i++) {
    let s = 0; const o = i * D;
    for (let k = 0; k < D; k++) s += frame[o + k];
    out[i] = s / D; mean += out[i];
  }
  mean /= out.length;
  for (let i = 0; i < out.length; i++) out[i] -= mean;
  return out;
}

function detectPitch(x, fs) {
  const W = x.length;
  const maxTau = Math.min((W >> 1) - 2, Math.ceil(fs / MIN_F) + 2);
  const minTau = Math.max(2, Math.floor(fs / MAX_F));
  const n = new Float32Array(maxTau + 2);
  for (let tau = 0; tau <= maxTau + 1; tau++) {
    let acf = 0, m = 0;
    for (let j = 0, lim = W - tau; j < lim; j++) { const a = x[j], b = x[j + tau]; acf += a * b; m += a * a + b * b; }
    n[tau] = m > 0 ? 2 * acf / m : 0;
  }
  let tau = 1;
  while (tau <= maxTau && n[tau] > 0) tau++;
  const peaks = [];
  let inPos = false, bt = 0, bv = -1;
  for (; tau <= maxTau; tau++) {
    const v = n[tau];
    if (v > 0) { if (!inPos) { inPos = true; bt = tau; bv = v; } else if (v > bv) { bt = tau; bv = v; } }
    else if (inPos) { peaks.push(bt, bv); inPos = false; }
  }
  if (inPos) peaks.push(bt, bv);
  if (!peaks.length) return null;
  let maxV = 0;
  for (let i = 1; i < peaks.length; i += 2) if (peaks[i] > maxV) maxV = peaks[i];
  let t = 0, v = 0;
  for (let i = 0; i < peaks.length; i += 2) if (peaks[i + 1] >= 0.9 * maxV) { t = peaks[i]; v = peaks[i + 1]; break; }
  if (t < minTau) return null;
  const a = n[t - 1], b = n[t], c = n[t + 1], d = a - 2 * b + c;
  const p = t + (d < 0 ? 0.5 * (a - c) / d : 0);
  return { f: fs / p, clarity: v };
}

// Trois commandes :
//  - une voix TRÈS grave (près du plus grave de ta voix, mesuré au réglage) écrase le chat ;
//  - une voix TRÈS aiguë (près du plus aigu) l'étire ;
//  - tout le reste, ton miaou normal, un peu plus haut ou plus bas, le fait sauter.
// Le saut part dès que le miaou retombe, ou au bout de EARLY ms si le miaou dure.
// Ce qui compte, c'est la hauteur qui domine : un « MI-aou » qui commence très aigu reste un miaou.
// Un cri très bref (au plus SHORT_X ms), même très grave ou très aigu, fait aussi sauter.
// Plusieurs miaous à la suite font chacun leur saut, même quand l'écho de la pièce comble les pauses.
// La durée d'un cri se mesure tant que le volume reste à moins de DROP dB de son maximum : l'écho de la pièce ne compte pas.
// Un son plus court que MIN_CRY, ou presque sans hauteur nette, est un choc (téléphone posé) : ignoré.
const EARLY = 220, SHORT_X = 220, MIN_CRY = 80, DROP = 12, HOLD = 60, ONSET = 9, EXIG = 0.7;
// La zone grave est un peu plus large que la zone aiguë (GRAVE) : une voix très grave est plus dure à tenir.
// Une fois le chat écrasé ou étiré, il le reste tant que la voix ne revient pas d'au moins HYST demi-ton vers le miaou.
const GRAVE = 0.1, HYST = 1;

class VoiceDetector {
  constructor(sampleRate, frameLen) {
    this.D = Math.max(1, Math.round(sampleRate / 16000));
    this.fs = sampleRate / this.D;
    this.ds = new Float32Array(Math.floor(frameLen / this.D));
    this.floor = null; this.sound = false; this.above = 0; this.below = 0;
    this.t0 = 0; this.lastT = null; this.recent = [];
    this.cal = null; this.exig = EXIG; this.collect = null; this.muted = false;
    this.reset(0);
  }
  // Début d'un son
  reset(t) {
    this.recent.length = 0; this.zone = null; this.run = 0; this.action = null;
    this.seq = []; this.poseAt = 0; this.jumpAt = 0; this.held = false; // held : une pose a déjà été tenue dans ce son
    this.newCry(t);
  }
  // Début d'un cri (un son peut en contenir plusieurs : « mia ! mia ! »)
  newCry(t) {
    this.c0 = t; this.levels = []; this.peak = -200; this.strongT = t; this.dropped = false; this.dip = 0; this.heldBefore = this.held;
    this.frames = 0; this.voicedN = 0; this.zoneN = { low: 0, mid: 0, high: 0 };
    this.jumped = false; this.confirmed = false;
  }
  // Une voix tient son volume ; un choc (téléphone posé, coup sur la table) retombe aussitôt, même si la pièce résonne.
  sustained(d) { let ms = 0; for (const [v, dt] of this.levels) if (v >= this.peak - d) ms += dt; return ms; }
  impact() { // le maximum tout au début, puis le volume retombe nettement : c'est un choc, même si la pièce résonne
    const L = this.levels; let pk = 0;
    for (let i = 1; i < L.length; i++) if (L[i][0] > L[pk][0]) pk = i;
    if (pk > 1) return false;
    const after = L.slice(pk + 1, pk + 7);
    if (after.length < 3 || this.sustained(3) >= 40) return false; // une voix tient son volume un instant, un choc non
    return after.reduce((a, x) => a + x[0], 0) / after.length < L[pk][0] - 4;
  }
  isCry() { return this.sustained(4) >= 45 && this.sustained(9) >= 60 && !this.impact(); }
  voiced() { return this.voicedN >= 3 && this.voicedN >= 0.4 * this.frames; }
  midly() { const z = this.zoneN; return z.mid >= 6 && z.mid > z.low + z.high; } // surtout à hauteur de miaou
  // le volume remonte d'un coup après un creux : un nouveau cri, même si l'écho de la pièce comble la pause
  reattack(db, t) {
    const L = this.levels, k = L.length;
    if (k < 3 || t - this.c0 < 150) return false;
    const m = Math.min(L[k - 1][0], L[k - 2][0], L[k - 3][0]);
    return db >= m + ONSET && m <= this.peak - 11;
  }
  // Garde le bruit de fond tel quel pendant ms : la musique du jeu, baissée pendant un miaou, remonte sans passer pour un nouveau son
  holdFloor(ms) { this.floorHold = (this.lastT == null ? 0 : this.lastT) + ms; }
  cuts() {
    const { n, l, h } = this.cal, e = this.exig;
    return { lo: Math.min(n - Math.max(0.3, e - GRAVE) * (n - l), n - 2), hi: Math.max(n + e * (h - n), n + 1.5) };
  }
  process(frame, t) {
    const dt = this.lastT == null ? 16 : Math.max(1, Math.min(100, t - this.lastT));
    this.lastT = t;
    const L = frame.length, R = Math.min(L, 1024);
    let e = 0;
    for (let i = L - R; i < L; i++) e += frame[i] * frame[i];
    const db = 10 * Math.log10(e / R + 1e-12);
    if (this.floor == null) this.floor = Math.min(db, -50);
    if (!this.sound && !(this.floorHold > t)) {
      const k = Math.min(1, (db < this.floor ? 0.3 : 0.012) * dt / 16);
      this.floor = Math.max(-90, Math.min(-38, this.floor + (db - this.floor) * k));
    }
    const on = Math.max(this.floor + 14, -52), off = Math.max(this.floor + 8, -58);
    const out = { db, floor: this.floor, st: null, zone: null, sound: false, events: [] };
    if (!this.sound) {
      this.above = db > on ? this.above + dt : 0;
      if (this.above >= 25) { this.sound = true; this.t0 = t - this.above; this.below = 0; this.reset(this.t0); }
    } else {
      this.below = db < off ? this.below + dt : 0;
      if (this.below >= 45) { this.sound = false; this.above = 0; this.end(t, out); return out; }
      if (t - this.t0 > 6000) { // bruit continu (ventilateur, musique) : on coupe et on s'y adapte
        this.sound = false; this.above = 0; this.below = 0; this.end(t, out);
        this.floor = Math.min(-38, db - 10); return out;
      }
    }
    out.sound = this.sound;
    if (!this.sound) return out;
    const live = this.cal && !this.collect && !this.muted;
    if (db > on && ((this.dropped && db > this.dip + 12) || this.reattack(db, t))) { // un nouveau cri dans le même son
      if (!this.dropped) { this.dropped = true; if (live) this.cryOver(out, true); } // le cri d'avant se termine ici
      this.newCry(t);
    }
    this.frames++;
    this.levels.push([db, dt]);
    if (db > this.peak) this.peak = db;
    if (db >= this.peak - DROP) this.strongT = t;
    if (this.dropped) this.dip = Math.min(this.dip, db);
    else if (t - this.strongT >= HOLD) { this.dropped = true; this.dip = db; if (live) this.cryOver(out); } // le cri retombe
    if (!this.confirmed && !this.dropped && this.action && this.zone !== 'mid' && this.strongT - this.c0 > SHORT_X) { // très grave ou très aigu, et tenu : la pose compte vraiment
      this.confirmed = true; this.held = true;
      this.note(this.action, t, out, false);
    }
    const p = detectPitch(downsample(frame, this.D, this.ds), this.fs);
    if (!p || p.clarity < 0.6) return out;
    this.voicedN++;
    this.recent.push(semi(p.f));
    if (this.recent.length > 3) this.recent.shift();
    const m = median(this.recent);
    out.st = m;
    if (this.collect) { this.collect.push(m); return out; }
    if (!this.cal || this.muted || this.dropped) return out; // l'écho d'un cri ne commande rien
    if (this.impact()) { if (this.action) { this.action = null; out.events.push({ type: 'release' }); } return out; } // un choc ne commande rien
    const { lo, hi } = this.cuts();
    const z = m < lo + (this.action === 'squash' ? HYST : 0) ? 'low' : m > hi - (this.action === 'stretch' ? HYST : 0) ? 'high' : 'mid';
    out.zone = z; this.zoneN[z]++;
    if (z === this.zone) this.run++; else { this.zone = z; this.run = 1; }
    if (this.run < 3) return out;
    if (z === 'mid') {
      if (this.action && this.run >= 6) { this.action = null; out.events.push({ type: 'release' }); }
    } else {
      const a = z === 'low' ? 'squash' : 'stretch';
      if (this.action !== a) { this.action = a; this.note(a, t, out, !this.confirmed); }
    }
    // un miaou qui dure : le chat saute sans attendre la fin, sauf si la voix frôle le très grave ou le très aigu
    // (elle est peut-être en train d'y aller : on attend la fin du cri pour trancher)
    if (z === 'mid' && !this.jumped && t - this.c0 >= EARLY && m > lo + HYST && m < hi - HYST && this.midly() && this.isCry()) this.jump(out, t);
    return out;
  }
  // Le cri est retombé : un miaou (ou un cri très bref) fait sauter ; une pose en cours se relâche
  // (split : le cri est coupé par le suivant ; seul un vrai miaou fait alors sauter, pas un bout de son très grave ou très aigu)
  cryOver(out, split) {
    const dur = this.strongT - this.c0;
    if (!this.jumped && dur >= MIN_CRY && ((dur <= SHORT_X && !this.heldBefore && !split) || this.midly()) && this.voiced() && this.isCry()) this.jump(out, this.strongT + HOLD);
    if (this.action) { this.action = null; out.events.push({ type: 'release' }); }
    this.zone = null; this.run = 0; this.recent.length = 0;
  }
  jump(out, t) {
    this.jumped = true; if (!this.jumpAt) this.jumpAt = t - this.t0;
    out.events.push({ type: 'jump' }); this.seq.push('jump');
  }
  // tentative = pose provisoire : le chat la prend tout de suite, mais elle ne compte que si le son dure
  note(a, t, out, tentative) {
    out.events.push({ type: a, tentative });
    if (!this.poseAt) this.poseAt = t - this.t0;
    if (!tentative && this.seq[this.seq.length - 1] !== a) this.seq.push(a);
  }
  end(t, out) {
    const dur = Math.max(0, t - this.below - this.t0);
    if (this.muted) { this.muted = false; out.events.push({ type: 'end', dur, seq: [], firstAt: 0, muted: true }); return; }
    if (this.cal && !this.collect) {
      if (!this.dropped) { this.dropped = true; this.cryOver(out); } // son trop faible pour retomber nettement
      else if (this.action) { this.action = null; out.events.push({ type: 'release' }); }
    }
    const firstAt = this.seq[0] === 'jump' ? this.jumpAt : this.poseAt;
    out.events.push({ type: 'end', dur, seq: this.seq.slice(), firstAt });
  }
}

const IOS = typeof navigator !== 'undefined' && (/iPhone|iPad|iPod/.test(navigator.userAgent || '') || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));

// Écoute le micro : 60 analyses par seconde au rythme du son (capteur.js, dans le fil audio),
// même quand l'image du jeu ralentit. Repli sans AudioWorklet : une minuterie toutes les 16 ms.
// Garde-fou : si le capteur ne donne rien dans les 1,5 s (navigateur qui ne le fait pas tourner), on passe à la minuterie.
// mic.onFrame(r) reçoit chaque analyse ; mic.close() coupe tout.
const FRAME = 2048;
async function listen(ac, stream) {
  const src = ac.createMediaStreamSource(stream);
  const mic = { ac, stream, det: new VoiceDetector(ac.sampleRate, FRAME), onFrame: null, mode: '' };
  let got = 0, stop = () => {};
  const feed = (f, t) => { got++; const r = mic.det.process(f, t); if (mic.onFrame) mic.onFrame(r); };
  const timer = () => {
    stop();
    const an = ac.createAnalyser(); an.fftSize = FRAME; an.smoothingTimeConstant = 0;
    src.connect(an);
    const buf = new Float32Array(FRAME);
    const id = setInterval(() => { an.getFloatTimeDomainData(buf); feed(buf, performance.now()); }, 16);
    mic.mode = 'minuterie';
    stop = () => { clearInterval(id); try { src.disconnect(); } catch (x) {} };
  };
  try {
    if (!ac.audioWorklet || typeof AudioWorkletNode === 'undefined') throw new Error('AudioWorklet absent');
    await ac.audioWorklet.addModule('capteur.js?v=1');
    const node = new AudioWorkletNode(ac, 'capteur', { numberOfInputs: 1, numberOfOutputs: 1, processorOptions: { frame: FRAME, hop: Math.round(ac.sampleRate / 60) } });
    const mute = ac.createGain(); mute.gain.value = 0; // relié à la sortie, sans aucun son, pour que tous les navigateurs le fassent tourner
    node.port.onmessage = e => feed(e.data.f, e.data.t);
    src.connect(node); node.connect(mute); mute.connect(ac.destination);
    mic.mode = 'capteur';
    stop = () => { node.port.onmessage = null; try { src.disconnect(); node.disconnect(); mute.disconnect(); } catch (x) {} };
    const t0 = performance.now();
    const watch = setInterval(() => {
      if (got > 0 || mic.mode !== 'capteur' || mic.closed) return clearInterval(watch);
      if (ac.state === 'running' && performance.now() - t0 > 1500) { clearInterval(watch); timer(); }
    }, 250);
  } catch (e) { timer(); }
  mic.close = () => { mic.closed = true; mic.onFrame = null; stop(); try { stream.getTracks().forEach(t => t.stop()); } catch (e) {} try { ac.close(); } catch (e) {} };
  return mic;
}

// Ouvre le micro (à appeler directement depuis un clic) ; renvoie { ac, stream, det, onFrame, close }.
async function openMic() {
  if (!window.isSecureContext) throw new Error("Le micro ne marche que sur une adresse https:// (ou en ouvrant le fichier avec Chrome).");
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error(IOS ? "Ici, le micro n'est pas accessible : ouvre le jeu dans Safari." : "Ce navigateur ne donne pas accès au micro. Essaie avec Chrome.");
  const AC = window.AudioContext || window.webkitAudioContext;
  const ac = new AC();
  try { ac.resume(); } catch (e) {}
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
  } catch (e) {
    try { ac.close(); } catch (x) {}
    const app = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
    const name = (e && e.name) || 'erreur';
    throw new Error(name === 'NotAllowedError'
      ? (app ? "Le micro a été refusé. Dans les réglages du téléphone : Applis › Louki › Autorisations › Micro, choisis « Autoriser », puis touche Jouer."
             : IOS ? (navigator.standalone
                 ? "Le micro a été refusé. Dans Réglages › Safari › Micro, choisis « Demander » ou « Autoriser », puis rouvre Louki."
                 : "Le micro a été refusé. Touche « aA » à gauche de l'adresse › Réglages du site web › Micro › Autoriser, puis recharge la page.")
             : "Le micro a été refusé. Touche l'icône à gauche de l'adresse, autorise le micro, puis recharge la page.")
      : name === 'NotReadableError'
        ? "Le micro est occupé par une autre appli (appel, dictaphone…). Ferme-la, puis touche Jouer."
        : "Impossible d'ouvrir le micro (" + name + ").");
  }
  if (ac.state !== 'running') { try { await ac.resume(); } catch (e) {} }
  return listen(ac, stream);
}
