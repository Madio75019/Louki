// Petite musique de fond, jouée par le jeu lui-même (aucun fichier à charger), dans le même contexte audio que le micro.
// Elle est faite pour ne pas gêner l'écoute du miaou :
//  - un son continu et régulier (pas de silence ni d'à-coup) : le micro l'apprend comme un bruit de fond ;
//  - elle monte lentement au départ, pour que le micro s'y habitue ;
//  - elle s'efface dès que le joueur fait un son, et revient doucement quand il se tait ;
//  - si le micro l'entend trop fort (téléphone à fond), elle baisse d'elle-même.
export const BPM = 132, CROCHE = 60 / BPM / 2, MESURE = 8 * CROCHE;
// Mélodie en notes MIDI, 8 mesures de 8 croches (0 : la note précédente continue)
export const MELODIE = [
  84, 0, 81, 0, 77, 0, 81, 84,
  86, 0, 0, 84, 81, 0, 77, 0,
  86, 0, 89, 0, 86, 0, 82, 0,
  84, 0, 0, 0, 79, 0, 81, 82,
  84, 0, 81, 0, 77, 0, 81, 84,
  88, 0, 0, 86, 84, 0, 81, 0,
  86, 0, 82, 0, 88, 0, 84, 0,
  89, 0, 0, 0, 84, 0, 81, 0,
];
// Une mesure par accord : basse (fondamentale, quinte) et nappe tenue (trois notes)
export const ACCORDS = [
  [53, 60, [65, 69, 72]], // fa
  [50, 57, [62, 65, 69]], // ré mineur
  [46, 53, [62, 65, 70]], // si bémol
  [48, 55, [64, 67, 72]], // do
  [53, 60, [65, 69, 72]], // fa
  [45, 52, [64, 69, 72]], // la mineur
  [46, 53, [62, 65, 70]], // si bémol
  [53, 60, [65, 69, 72]], // fa
];
// Ce que la musique joue, croche par croche (sert aussi aux tests, qui la recréent hors du navigateur)
export function partition() {
  const ev = [], n = MELODIE.length;
  for (let i = 0; i < n; i++) {
    const t = i * CROCHE, m = MELODIE[i];
    if (m) { let k = 1; while (k < n && !MELODIE[(i + k) % n]) k++; ev.push({ type: 'square', m, t, dur: k * CROCHE + 0.03, vol: 0.05, att: 0.012, rel: 0.05, voix: 'melodie' }); }
    if (i % 8 === 0) {
      const [r, q, nappe] = ACCORDS[i / 8];
      for (let b = 0; b < 4; b++) ev.push({ type: 'triangle', m: b % 2 ? q : r, t: t + b * 2 * CROCHE, dur: 2 * CROCHE + 0.03, vol: 0.075, att: 0.01, rel: 0.04, voix: 'basse' });
      for (const p of nappe) ev.push({ type: 'sine', m: p, t, dur: MESURE + 0.3, vol: 0.02, att: 0.12, rel: 0.32, voix: 'nappe' });
    }
    if (i % 2) ev.push({ type: 'tic', t, dur: 0.03, vol: 0.012, voix: 'tic' });
  }
  return ev;
}
export const BOUCLE = MELODIE.length * CROCHE;
const VOLUME = 0.5; // volume de la musique (avant le garde-fou)

export function creerMusique(ac) {
  const out = ac.createGain(); out.gain.value = 0.0001; out.connect(ac.destination);
  const duck = ac.createGain(); duck.connect(out);
  const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2600; lp.Q.value = 0.5; lp.connect(duck);
  const hp = ac.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 6000; hp.connect(duck);
  const bruit = ac.createBuffer(1, Math.round(ac.sampleRate * 0.05), ac.sampleRate);
  { const d = bruit.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  const ev = partition().sort((a, b) => a.t - b.t);
  const hz = m => 440 * 2 ** ((m - 69) / 12);
  let playing = false, timer = 0, base = 0, idx = 0, tour = 0, niveau = 1, stable = 0, finMontee = 0;

  function jouer(e, t) {
    const g = ac.createGain(); g.connect(e.type === 'tic' ? hp : lp);
    let src;
    if (e.type === 'tic') { src = ac.createBufferSource(); src.buffer = bruit; }
    else { src = ac.createOscillator(); src.type = e.type; src.frequency.value = hz(e.m); }
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(e.vol, t + (e.att || 0.003));
    if (e.voix === 'melodie') g.gain.setTargetAtTime(e.vol * 0.75, t + e.att, 0.08);
    g.gain.setValueAtTime(e.voix === 'melodie' ? e.vol * 0.75 : e.vol, t + Math.max(e.att || 0, e.dur - (e.rel || 0.01)));
    g.gain.linearRampToValueAtTime(0, t + e.dur);
    src.connect(g); src.start(t); src.stop(t + e.dur + 0.02);
    src.onended = () => { src.disconnect(); g.disconnect(); };
  }
  function planifier() { // programme les notes des 0,3 prochaines secondes
    const fin = ac.currentTime + 0.3;
    for (;;) {
      const e = ev[idx], t = base + tour * BOUCLE + e.t;
      if (t > fin) break;
      if (t >= ac.currentTime - 0.01) jouer(e, Math.max(t, ac.currentTime));
      if (++idx >= ev.length) { idx = 0; tour++; }
    }
  }
  const cible = () => VOLUME * niveau;
  return {
    get playing() { return playing; },
    // La musique a fini de monter et n'a pas bougé depuis un moment : le micro la connaît
    get stable() { return playing && ac.currentTime > stable; },
    start(monte = 8) {
      if (playing) return;
      playing = true; base = ac.currentTime + 0.12; idx = 0; tour = 0;
      out.gain.cancelScheduledValues(ac.currentTime);
      out.gain.setValueAtTime(0.0001, ac.currentTime);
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
