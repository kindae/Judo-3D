// Qualité automatique : ajuste la résolution (à l'intérieur du budget de pixels du
// niveau choisi) pour tenir la cadence visée, sans dégrader l'image pour rien.
//
// - On ne baisse la résolution que si une part notable des images arrive en retard.
// - On ne monte jamais au-dessus du budget du niveau de qualité (échelle 1).
// - On remonte par essais prudents : après une longue période sans retard, un cran
//   plus haut ; si ce cran provoque des retards, on revient et on attend deux fois plus
//   longtemps avant de réessayer.

export class AutoQuality {
  constructor({ min = 0.55, max = 1, step = 0.85, window = 30 } = {}) {
    this.min = min;
    this.max = max;
    this.step = step;
    this.scale = max;
    this.late = new Uint8Array(window);
    this.times = new Float32Array(window);
    this.sorted = new Float32Array(window);
    this.n = 0;
    this.lastChange = -Infinity;
    this.calmSince = 0;
    this.probe = 0; // instant du dernier essai à la hausse
    this.failures = 0;
  }

  lateRatio() {
    const c = Math.min(this.n, this.late.length);
    let s = 0;
    for (let i = 0; i < c; i++) s += this.late[i];
    return c ? s / c : 0;
  }

  /**
   * À appeler à chaque image rendue.
   * @param {number} now instant (ms)
   * @param {number} frameMs intervalle réel depuis l'image précédente
   * @param {number} targetMs intervalle visé par le niveau de qualité
   * @returns {number|null} nouvelle échelle si elle change, sinon null
   */
  update(now, frameMs, targetMs) {
    // tolérance : une image peut arriver un rafraîchissement en retard sans être « lente »
    this.late[this.n % this.late.length] = frameMs > targetMs * 1.3 ? 1 : 0;
    this.times[this.n % this.times.length] = frameMs;
    this.n++;
    if (this.n < this.late.length) return null;
    const ratio = this.lateRatio();
    // essai à la hausse raté : retour en arrière, attente doublée
    if (this.probe && now - this.probe < 2500 && ratio > 0.25) {
      this.probe = 0;
      this.failures = Math.min(this.failures + 1, 4);
      return this.set(now, this.scale * this.step);
    }
    if (this.probe && now - this.probe >= 2500) {
      this.probe = 0;
      this.failures = 0; // essai réussi
    }
    if (ratio > 0.3 && now - this.lastChange > 600) {
      this.calmSince = 0;
      if (this.scale > this.min + 1e-6) {
        // chaque changement de résolution réalloue le canvas (une image longue) : on vise
        // directement l'échelle nécessaire, estimée d'après le temps d'image médian
        // (coût des pixels proportionnel au carré de l'échelle), au lieu de descendre cran par cran
        this.sorted.set(this.times);
        this.sorted.sort();
        const med = this.sorted[this.sorted.length >> 1];
        const want = this.scale * Math.sqrt(targetMs / Math.max(med, targetMs)) * 0.95;
        return this.set(now, Math.max(this.min, Math.min(this.scale * this.step, want)));
      }
      return null;
    }
    if (ratio < 0.05) {
      if (!this.calmSince) this.calmSince = now;
      const wait = 8000 * 2 ** this.failures;
      if (this.scale < this.max - 1e-6 && now - this.calmSince > wait && now - this.lastChange > wait) {
        this.calmSince = 0;
        this.probe = now;
        return this.set(now, Math.min(this.max, this.scale / this.step));
      }
    } else this.calmSince = 0;
    return null;
  }

  set(now, s) {
    this.scale = Math.round(s * 1000) / 1000;
    this.lastChange = now;
    this.late.fill(0);
    this.n = 0;
    return this.scale;
  }

  /** La résolution est au plus bas : seule une cadence plus basse peut encore aider. */
  atMinimum() {
    return this.scale <= this.min + 1e-6;
  }
}
