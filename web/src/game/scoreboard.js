// Tableau de marque inspiré des Règles d'arbitrage FIJ (version 2026) :
//  - combat de 4 minutes de temps réel ;
//  - ippon : victoire immédiate ; deux waza-ari = ippon (waza-ari-awasete-ippon) ;
//  - yuko : se compte mais ne s'additionne jamais en waza-ari ;
//  - osaekomi : 5-9 s yuko, 10-19 s waza-ari, 20 s ippon ; en golden score, 5 s = yuko et fin ;
//  - shido (pénalité, jamais un point) ; 3e shido = hansoku-make ;
//  - égalité : golden score sans limite de temps, le premier score technique gagne.
export const REGULAR_TIME = 240;

export class Scoreboard {
  constructor() {
    this.ippon = [false, false];
    this.wazaari = [0, 0];
    this.yuko = [0, 0];
    this.shido = [0, 0];
    this.timeLeft = REGULAR_TIME;
    this.golden = false;
    this.goldenTime = 0;
    this.winner = -1;
    this.reason = '';
  }

  isOver() {
    return this.winner >= 0;
  }

  /** Ajoute un score technique ; retourne l'annonce de l'arbitre. */
  addScore(side, kind) {
    if (this.isOver()) return '';
    if (kind === 'ippon') {
      this.ippon[side] = true;
      this.finish(side, 'Ippon');
      return 'IPPON !';
    }
    if (kind === 'waza-ari') {
      this.wazaari[side]++;
      if (this.wazaari[side] >= 2) {
        this.ippon[side] = true;
        this.finish(side, 'Waza-ari-awasete-ippon');
        return 'WAZA-ARI-AWASETE-IPPON !';
      }
      if (this.golden) this.finish(side, 'Waza-ari (golden score)');
      return 'WAZA-ARI !';
    }
    if (kind === 'yuko') {
      this.yuko[side]++;
      if (this.golden) this.finish(side, 'Yuko (golden score)');
      return 'YUKO !';
    }
    return '';
  }

  addShido(side) {
    if (this.isOver()) return '';
    this.shido[side]++;
    if (this.shido[side] >= 3) {
      this.finish(1 - side, 'Hansoku-make (3 shido)');
      return 'HANSOKU-MAKE !';
    }
    return 'SHIDO';
  }

  /** Score d'osaekomi selon la durée tenue (secondes). */
  osaekomiResult(s) {
    if (this.golden) return s >= 5 ? 'yuko' : '';
    if (s >= 20) return 'ippon';
    if (s >= 10) return 'waza-ari';
    if (s >= 5) return 'yuko';
    return '';
  }

  osaekomiLimit() {
    return this.golden ? 5 : 20;
  }

  /** 1 si le côté 0 mène, -1 si le côté 1 mène, 0 si égalité technique. */
  compare() {
    for (const arr of [this.ippon, this.wazaari, this.yuko]) {
      const a = +arr[0];
      const b = +arr[1];
      if (a !== b) return a > b ? 1 : -1;
    }
    return 0;
  }

  /** Fin du temps réglementaire ; true si l'on passe en golden score. */
  onTimeUp() {
    const c = this.compare();
    if (c === 0) {
      this.golden = true;
      return true;
    }
    this.finish(c > 0 ? 0 : 1, 'Décision aux points');
    return false;
  }

  finish(side, reason) {
    this.winner = side;
    this.reason = reason;
  }
}
