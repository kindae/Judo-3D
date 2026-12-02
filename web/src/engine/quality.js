// Profils graphiques Faible / Moyen / Élevé et budget de pixels.
//
// Budget de pixels : chaque niveau fixe un nombre maximal de pixels calculés pour la
// scène 3D, quelle que soit la taille ou la densité de l'écran. Un grand écran
// d'ordinateur (ou un écran « Retina ») ne calcule donc pas plusieurs fois plus de
// pixels qu'un téléphone. L'interface est en HTML : elle reste toujours nette.
export const PROFILES = [
  { name: 'Faible', pixelBudget: 0.5e6, shadows: false, shadowSize: 1024, fillLight: false, decor: false, texDetail: false },
  { name: 'Moyen', pixelBudget: 1.0e6, shadows: true, shadowSize: 1024, fillLight: false, decor: true, texDetail: true },
  { name: 'Élevé', pixelBudget: 2.1e6, shadows: true, shadowSize: 2048, fillLight: true, decor: true, texDetail: true },
];

/** Plus petit rapport de pixels accepté (en dessous, l'image devient trop floue). */
export const MIN_PIXEL_RATIO = 0.6;

/**
 * Rapport de pixels du rendu : jamais plus que celui de l'écran, et jamais plus de
 * `budget` pixels calculés. `scale` (0..1) est l'ajustement de la qualité automatique.
 */
export function renderPixelRatio(cssW, cssH, dpr, budget, scale = 1) {
  const area = Math.max(1, cssW * cssH);
  let pr = Math.min(dpr, Math.sqrt((budget * scale) / area));
  pr = Math.max(Math.min(MIN_PIXEL_RATIO, dpr), pr);
  // arrondi au 1/8 près : évite de redimensionner pour des variations infimes
  return Math.round(pr * 8) / 8 || Math.min(dpr, MIN_PIXEL_RATIO);
}

export class Quality {
  constructor(settings) {
    this.settings = settings;
    this.dynScale = 1; // réglé par la qualité automatique
  }

  profile() {
    return PROFILES[this.settings.quality] || PROFILES[1];
  }

  pixelRatio(cssW = window.innerWidth, cssH = window.innerHeight) {
    return renderPixelRatio(cssW, cssH, window.devicePixelRatio || 1, this.profile().pixelBudget, this.dynScale);
  }

  maxFps() {
    return this.settings.batterySaver ? 30 : 60;
  }
}
