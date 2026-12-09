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

// Le saut ne part qu'à la fin d'un cri très bref (au plus SHORT ms), quelle que soit sa hauteur :
// un miaou plus long, grave ou aigu, ne fait jamais sauter le chat.
// Un son plus court que MIN_CRY, ou presque sans hauteur nette, est un choc (téléphone posé) : ignoré.
const SHORT = 230, MIN_CRY = 90;

class VoiceDetector {
  constructor(sampleRate, frameLen) {
    this.D = Math.max(1, Math.round(sampleRate / 16000));
    this.fs = sampleRate / this.D;
    this.ds = new Float32Array(Math.floor(frameLen / this.D));
    this.floor = null; this.sound = false; this.above = 0; this.below = 0;
    this.t0 = 0; this.lastT = null; this.recent = [];
    this.cal = null; this.exig = 0.5; this.collect = null; this.muted = false;
    this.reset();
  }
  reset() {
    this.recent.length = 0; this.zone = null; this.run = 0; this.action = null;
    this.seq = []; this.poseAt = 0; this.jumpAt = 0; this.frames = 0; this.voicedN = 0;
    this.jumped = false; this.posed = false; this.confirmed = false;
    this.levels = []; this.peak = -200;
  }
  // Une voix tient son volume ; un choc (téléphone posé, coup sur la table) retombe aussitôt.
  sustained() { let k = 0; for (const v of this.levels) if (v >= this.peak - 9) k++; return k; }
  impact() { // le maximum tout au début, puis une baisse régulière à chaque mesure : c'est un choc
    const L = this.levels; let pk = 0;
    for (let i = 1; i < L.length; i++) if (L[i] > L[pk]) pk = i;
    const n = Math.min(L.length - 1 - pk, 6);
    if (pk > 1 || n < 3) return false;
    for (let i = pk + 1; i <= pk + n; i++) if (L[i] > L[i - 1] - 1) return false;
    return true;
  }
  isCry() { return this.sustained() >= 4 && !this.impact(); }
  cuts() {
    const { n, l, h } = this.cal, e = this.exig;
    return { lo: Math.min(n - e * (n - l), n - 1.5), hi: Math.max(n + e * (h - n), n + 1.5) };
  }
  process(frame, t) {
    const dt = this.lastT == null ? 16 : Math.max(1, Math.min(100, t - this.lastT));
    this.lastT = t;
    const L = frame.length, R = Math.min(L, 1024);
    let e = 0;
    for (let i = L - R; i < L; i++) e += frame[i] * frame[i];
    const db = 10 * Math.log10(e / R + 1e-12);
    if (this.floor == null) this.floor = Math.min(db, -50);
    if (!this.sound) {
      const k = Math.min(1, (db < this.floor ? 0.3 : 0.012) * dt / 16);
      this.floor = Math.max(-90, Math.min(-38, this.floor + (db - this.floor) * k));
    }
    const on = Math.max(this.floor + 14, -52), off = Math.max(this.floor + 8, -58);
    const out = { db, floor: this.floor, st: null, zone: null, sound: false, events: [] };
    if (!this.sound) {
      this.above = db > on ? this.above + dt : 0;
      if (this.above >= 25) { this.sound = true; this.t0 = t - this.above; this.below = 0; this.reset(); }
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
    this.frames++;
    this.levels.push(db); if (db > this.peak) this.peak = db;
    const age = t - this.t0, live = this.cal && !this.collect && !this.muted;
    if (!this.confirmed && age > SHORT && this.below === 0) { // le son dure encore : la pose (écrasé ou étiré) compte vraiment
      this.confirmed = true;
      if (live && this.action) this.note(this.action, t, out, false);
    }
    const p = detectPitch(downsample(frame, this.D, this.ds), this.fs);
    if (!p || p.clarity < 0.6) return out;
    this.voicedN++;
    this.recent.push(semi(p.f));
    if (this.recent.length > 3) this.recent.shift();
    const m = median(this.recent);
    out.st = m;
    if (this.collect) { this.collect.push(m); return out; }
    if (!this.cal || this.muted) return out;
    const { lo, hi } = this.cuts();
    const z = m < lo ? 'low' : m > hi ? 'high' : 'mid';
    out.zone = z;
    if (z === this.zone) this.run++; else { this.zone = z; this.run = 1; }
    if (this.run < 3) return out;
    if (z === 'mid') {
      // voix normale : pas de saut pendant le son (il ne vient qu'à la fin d'un cri très bref)
      if (this.action && this.run >= 6) { this.action = null; out.events.push({ type: 'release' }); }
    } else {
      const a = z === 'low' ? 'squash' : 'stretch';
      if (this.action !== a) { this.action = a; this.posed = true; this.note(a, t, out, !this.confirmed); }
    }
    return out;
  }
  jump(t, out) {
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
      const voiced = this.voicedN >= 3 && this.voicedN >= 0.4 * this.frames;
      if (!this.jumped && dur >= MIN_CRY && dur <= SHORT && voiced && this.isCry()) this.jump(t, out); // cri bref, grave ou aigu
      if (this.action) { this.action = null; out.events.push({ type: 'release' }); }
    }
    const firstAt = this.seq[0] === 'jump' ? this.jumpAt : this.poseAt;
    out.events.push({ type: 'end', dur, seq: this.seq.slice(), firstAt });
  }
}

// Ouvre le micro (à appeler directement depuis un clic) ; renvoie l'analyseur et le détecteur.
async function openMic() {
  if (!window.isSecureContext) throw new Error("Le micro ne marche que sur une adresse https:// (ou en ouvrant le fichier avec Chrome).");
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error("Ce navigateur ne donne pas accès au micro. Essaie avec Chrome.");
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
      ? (app ? "Le micro a été refusé. Dans les réglages du téléphone : Applis › Chat vocal › Autorisations › Micro, choisis « Autoriser », puis touche Jouer."
             : "Le micro a été refusé. Touche l'icône à gauche de l'adresse, autorise le micro, puis recharge la page.")
      : name === 'NotReadableError'
        ? "Le micro est occupé par une autre appli (appel, dictaphone…). Ferme-la, puis touche Jouer."
        : "Impossible d'ouvrir le micro (" + name + ").");
  }
  if (ac.state !== 'running') { try { await ac.resume(); } catch (e) {} }
  const an = ac.createAnalyser(); an.fftSize = 2048; an.smoothingTimeConstant = 0;
  ac.createMediaStreamSource(stream).connect(an);
  return { ac, an, stream, buf: new Float32Array(an.fftSize), det: new VoiceDetector(ac.sampleRate, an.fftSize) };
}
