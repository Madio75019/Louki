// Capteur du micro, dans le fil audio du navigateur.
// Il envoie au jeu les 2048 derniers échantillons, 60 fois par seconde, au rythme du son :
// l'analyse de la voix ne dépend plus de la vitesse d'affichage du jeu (téléphone lent, décor chargé).
class Capteur extends AudioWorkletProcessor {
  constructor(options) {
    super();
    const o = (options && options.processorOptions) || {};
    this.n = o.frame || 2048;
    this.hop = o.hop || Math.round(sampleRate / 60);
    this.ring = new Float32Array(this.n);
    this.w = 0; this.filled = 0; this.since = 0;
  }
  process(inputs) {
    const ch = inputs[0] && inputs[0][0];
    if (!ch) return true;
    const n = this.n, ring = this.ring;
    for (let i = 0; i < ch.length; i++) { ring[this.w] = ch[i]; this.w = this.w + 1 === n ? 0 : this.w + 1; }
    this.filled = Math.min(n, this.filled + ch.length);
    this.since += ch.length;
    if (this.since >= this.hop) {
      this.since -= this.hop;
      if (this.filled === n) {
        const f = new Float32Array(n);
        f.set(ring.subarray(this.w)); f.set(ring.subarray(0, this.w), n - this.w);
        this.port.postMessage({ f, t: ((currentFrame + ch.length) / sampleRate) * 1000 }, [f.buffer]);
      }
    }
    return true;
  }
}
registerProcessor('capteur', Capteur);
