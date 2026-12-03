// Didacticiel guidé : chaque étape est validée par une action réelle du joueur.
// Portage de godot/scripts/core/tutorial.gd.
import { sfx } from '../audio/sfx.js';
import { recordResult } from './store.js';

const STEPS = [
  ['1/7 · Se déplacer', 'Déplacez-vous avec le joystick (ou ZQSD / WASD / flèches).'],
  ['2/7 · Saisir', 'Approchez-vous du partenaire et appuyez sur SAISIR (touche J).'],
  ['3/7 · Déséquilibrer', 'Poussez : joystick VERS le partenaire. Amenez le point de la jauge dans la zone rouge (arrière).'],
  ['4/7 · Projeter', 'En poussant, appuyez sur PROJETER (K) : O-soto-gari. Plus le déséquilibre est grand, meilleur est le score.'],
  ['5/7 · Immobiliser', 'Juste après une chute, appuyez sur IMMOBILISER (U) : kesa-gatame. 20 s = ippon.'],
  ['6/7 · Se défendre', "Le partenaire va attaquer. Appuyez sur DÉFENSE (L) dès qu'il entre : tout au début, vous pouvez contrer !"],
  ['7/7 · Tirer', 'Saisissez, TIREZ (joystick vers l\'arrière) puis PROJETER : Ippon-seoi-nage. En diagonale : Tai-otoshi, sur le côté : De-ashi-barai.'],
];

export class Tutorial {
  constructor(match) {
    this.m = match;
    this.step = 0;
    this.start = match.player.position.clone();
    this.el = document.createElement('div');
    this.el.className = 'tuto';
    document.getElementById('ui').appendChild(this.el);
    match.on((k, s) => this.onEvent(k, s));
    this.show();
  }

  show() {
    if (this.step >= STEPS.length) {
      this.el.innerHTML = '<b>Didacticiel terminé !</b><p>Toutes les techniques sont décrites dans le menu « Techniques ». Bon combat !</p>';
      return;
    }
    this.el.innerHTML = `<b>${STEPS[this.step][0]}</b><p>${STEPS[this.step][1]}</p>`;
    this.m.ai.passive = this.step !== 5;
    this.start.copy(this.m.player.position);
  }

  advance() {
    this.step++;
    sfx.play('bell', -10, 0);
    if (this.step >= STEPS.length) recordResult(true, false);
    this.show();
  }

  update() {
    if (this.step === 0 && this.m.player.position.distanceTo(this.start) > 1.2) this.advance();
    else if (this.step === 2 && this.m.cpu.kuzushi.y < -0.4) this.advance();
  }

  onEvent(kind, side) {
    if (this.step >= STEPS.length || side !== 0) return;
    const ok = {
      1: kind === 'grip',
      3: kind === 'impact',
      4: kind === 'osaekomi',
      5: kind === 'blocked',
      6: kind === 'impact' && ['ippon_seoi_nage', 'tai_otoshi', 'de_ashi_barai'].includes(this.m.throwInfo.tech?.id),
    }[this.step];
    if (ok) this.advance();
  }

  dispose() {
    this.el.remove();
  }
}
