// Profils graphiques (repris du jeu Godot) : Faible / Moyen / Élevé.
export const PROFILES = [
  { name: 'Faible', scale: 0.67, shadows: false, shadowSize: 1024, fillLight: false, decor: false, texDetail: false },
  { name: 'Moyen', scale: 0.85, shadows: true, shadowSize: 1024, fillLight: false, decor: true, texDetail: true },
  { name: 'Élevé', scale: 1.0, shadows: true, shadowSize: 2048, fillLight: true, decor: true, texDetail: true },
];

export class Quality {
  constructor(settings) {
    this.settings = settings;
  }

  profile() {
    return PROFILES[this.settings.quality] || PROFILES[1];
  }

  /** Rapport de pixels du rendu : celui de l'écran multiplié par l'échelle du profil. */
  pixelRatio() {
    return (window.devicePixelRatio || 1) * this.profile().scale;
  }

  maxFps() {
    return this.settings.batterySaver ? 30 : 60;
  }
}
