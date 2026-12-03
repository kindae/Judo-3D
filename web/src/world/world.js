// Monde persistant : le dojo, les deux judokas et l'arbitre sont créés une seule fois,
// pendant le chargement, puis recyclés (menu, combats successifs). Aucun objet 3D n'est
// créé ni copié en plein jeu.
import { Dojo } from './dojo.js';
import { Fighter } from '../game/fighter.js';
import { Referee } from '../game/referee.js';
import { BELTS, profile, shopItem } from '../game/store.js';
import { prof } from '../engine/profiler.js';

/** Attend l'image suivante : au plus une création lourde par image pendant le chargement. */
export const nextFrame = () => new Promise((r) => requestAnimationFrame(() => r()));

export class World {
  constructor(app) {
    this.app = app;
    this.dojo = null;
    this.fighters = [];
    this.referee = null;
  }

  /** Construit le monde en étalant les créations sur plusieurs images. */
  async build(progress = () => {}) {
    const steps = [
      () => {
        // le dojo est construit avec le décor complet ; la qualité ne fait que l'afficher ou non
        this.dojo = new Dojo({ ...this.app.quality.profile(), decor: true, texDetail: true });
        this.app.scene.add(this.dojo.group);
      },
      () => this.fighters.push(new Fighter(0, 'Vous', BELTS.white, 0)),
      () => this.fighters.push(new Fighter(1, 'CPU', BELTS.black, 1)),
      () => (this.referee = new Referee()),
    ];
    for (let i = 0; i < steps.length; i++) {
      prof.begin('spawn');
      steps[i]();
      prof.end('spawn');
      progress((i + 1) / steps.length);
      await nextFrame();
    }
    for (const f of this.fighters) f.addTo(this.app.scene);
    this.referee.addTo(this.app.scene);
    this.applyQuality();
    this.applyTheme();
  }

  applyQuality() {
    this.dojo.applyQuality(this.app.quality.profile());
  }

  applyTheme() {
    this.dojo.setTatami(shopItem(profile.tatami) || shopItem('tatami_classic'));
    this.dojo.setAmbiance(shopItem(profile.ambiance) || shopItem('amb_day'), this.app.renderer, this.app.scene);
  }
}
