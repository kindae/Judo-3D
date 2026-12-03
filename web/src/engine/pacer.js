// Régulateur de cadence d'images.
//
// Problème corrigé : une limite fixe « pas plus d'une image toutes les 16,7 ms »
// tombe mal sur les écrans à 75, 90 ou 144 Hz (37,5 ou 48 images/s, irrégulières),
// car l'image ne peut être affichée qu'à un rafraîchissement de l'écran.
//
// Principe : on mesure la période réelle de l'écran (horodatages de
// requestAnimationFrame) et on ne dessine qu'un rafraîchissement sur N, N entier.
// La cadence est donc toujours régulière : fréquence / N.
//   - ordinateur : toute la fréquence de l'écran (N = 1) ;
//   - téléphone  : la cadence régulière la plus proche de 60 images/s ;
//   - économie d'énergie : la plus proche de 30 images/s ;
//   - si l'appareil ne suit pas, N augmente (cadence plus basse mais régulière),
//     et redescend quand la marge revient.

const COMMON_HZ = [30, 48, 50, 60, 72, 75, 90, 100, 120, 144, 165, 180, 240, 360];

/** Rapproche une fréquence mesurée de la fréquence d'écran courante la plus proche (±7 %). */
export function snapRefresh(hz) {
  let best = 0;
  for (const c of COMMON_HZ) if (Math.abs(hz - c) / c < 0.07 && (!best || Math.abs(hz - c) < Math.abs(hz - best))) best = c;
  return best || Math.round(hz);
}

/**
 * Diviseur de base pour une fréquence d'écran et un plafond (images/s).
 * Infinity = pas de plafond. Exemples : 120 Hz/60 -> 2 ; 90 Hz/60 -> 1 ; 144 Hz/60 -> 2.
 */
export function baseDivisor(refreshHz, capFps) {
  if (!isFinite(capFps) || capFps <= 0) return 1;
  return Math.max(1, Math.floor(refreshHz / capFps + 0.25));
}

export class FramePacer {
  /**
   * @param {object} o
   * @param {number} o.capFps plafond (Infinity sur ordinateur)
   * @param {boolean} o.adaptive descendre la cadence si l'appareil ne suit pas
   */
  constructor({ capFps = Infinity, adaptive = true } = {}) {
    this.capFps = capFps;
    this.adaptive = adaptive;
    // intervalles bruts entre rafraîchissements (tampon circulaire, aucune allocation)
    this.deltas = new Float64Array(90);
    this.nDeltas = 0;
    this.iDelta = 0;
    this.sortBuf = new Float64Array(90);
    this.sinceEstimate = 0;
    this.period = 1000 / 60; // période estimée de l'écran (ms)
    this.refresh = 60;
    this.extra = 0; // diviseur supplémentaire ajouté par l'adaptation
    this.lastVsync = 0;
    this.lastRender = 0;
    this.slowSince = 0;
    this.fastSince = 0;
    // la cadence ne baisse que si la qualité automatique ne peut plus rien (résolution au minimum)
    this.canSlowDown = () => true;
  }

  /** Intervalle visé par le niveau de qualité, hors adaptation (ms). */
  baseIntervalMs() {
    return this.period * baseDivisor(this.refresh, this.capFps);
  }

  setCap(capFps) {
    this.capFps = capFps;
    this.extra = 0;
  }

  divisor() {
    return baseDivisor(this.refresh, this.capFps) + this.extra;
  }

  /** Cadence visée (images/s). */
  targetFps() {
    return this.refresh / this.divisor();
  }

  /**
   * À appeler à chaque rafraîchissement (horodatage de requestAnimationFrame).
   * Retourne le pas de temps à simuler (ms), ou 0 si cette image doit être sautée.
   */
  tick(now) {
    if (this.lastVsync) {
      const d = now - this.lastVsync;
      // un intervalle très long (onglet caché, ralentissement) n'est pas une période d'écran
      if (d > 2 && d < 60) {
        this.deltas[this.iDelta] = d;
        this.iDelta = (this.iDelta + 1) % this.deltas.length;
        this.nDeltas = Math.min(this.nDeltas + 1, this.deltas.length);
        // estimation recalculée toutes les 10 images seulement (le tri coûte)
        if (this.nDeltas >= 20 && ++this.sinceEstimate >= 10) {
          this.sinceEstimate = 0;
          const s = this.sortBuf.subarray(0, this.nDeltas);
          s.set(this.deltas.subarray(0, this.nDeltas));
          s.sort();
          // 25e centile : la vraie période même si des rafraîchissements sont manqués,
          // sans être trompé par la gigue des horodatages
          this.refresh = snapRefresh(1000 / s[Math.floor(s.length * 0.25)]);
          this.period = 1000 / this.refresh;
        }
      }
    }
    this.lastVsync = now;
    if (!this.lastRender) {
      this.lastRender = now;
      return this.period;
    }
    const want = this.period * this.divisor();
    // tolérance d'une demi-période : absorbe la gigue des horodatages
    if (now - this.lastRender < want - this.period * 0.5) return 0;
    const elapsed = now - this.lastRender;
    this.lastRender = now;
    // pas simulé quantifié sur la période de l'écran : mouvement régulier
    const steps = Math.max(1, Math.round(elapsed / this.period));
    return Math.min(steps * this.period, 100);
  }

  /** Durée de travail (CPU) de l'image qui vient d'être rendue et temps d'image réel. */
  report(now, workMs, frameMs) {
    if (!this.adaptive) return;
    const budget = this.period * this.divisor();
    // l'appareil ne suit pas : les images arrivent nettement en retard sur la cadence visée
    const late = frameMs > budget * 1.35 || workMs > budget * 0.95;
    if (late) {
      if (!this.slowSince) this.slowSince = now;
      this.fastSince = 0;
      if (now - this.slowSince > 1500 && this.canSlowDown()) {
        // cadence régulière inférieure, au plus juste de ce que l'appareil tient
        const need = Math.ceil(Math.max(frameMs, workMs) / this.period);
        this.extra = Math.max(this.extra + 1, need - baseDivisor(this.refresh, this.capFps));
        this.extra = Math.min(this.extra, 30);
        this.slowSince = 0;
      }
    } else {
      this.slowSince = 0;
      // de la marge : on tente la cadence supérieure (après 4 s confortables)
      const faster = this.period * Math.max(1, this.divisor() - 1);
      if (this.extra > 0 && workMs < faster * 0.6 && frameMs < budget * 1.1) {
        if (!this.fastSince) this.fastSince = now;
        if (now - this.fastSince > 4000) {
          this.extra--;
          this.fastSince = 0;
        }
      } else this.fastSince = 0;
    }
  }
}

/** Politique de la version de départ (comme Godot) : image sautée si < 1000/cap - 1 ms. */
export function legacyLimiter(capFps) {
  let last = 0;
  return (now) => {
    if (last && now - last < 1000 / capFps - 1) return 0;
    const d = last ? now - last : 16.7;
    last = now;
    return d;
  };
}
