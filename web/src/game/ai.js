// Adversaire contrôlé par l'ordinateur (portage de godot/scripts/ai/ai_controller.gd).
// Comportements : se déplacer, garder une distance adaptée, saisir, pousser/tirer pour
// déséquilibrer, projeter quand l'adversaire est déséquilibré, anticiper et défendre,
// gérer son endurance, immobiliser ou s'échapper au sol.
import * as THREE from 'three';
import { S } from './fighter.js';
import { alignment } from './technique.js';
import { PHASE } from './phases.js';

const PARAMS = [
  // temps de réaction, probabilité de défendre, seuil de déséquilibre pour attaquer,
  // agressivité, cadence d'échappement au sol (appuis/s), anticipation, poussée
  { react: 0.55, defend: 0.25, throwK: 0.55, aggr: 0.35, escape: 2.5, anticip: 0.1, push: 0.6 },
  { react: 0.32, defend: 0.5, throwK: 0.42, aggr: 0.6, escape: 4.0, anticip: 0.35, push: 0.8 },
  { react: 0.18, defend: 0.75, throwK: 0.32, aggr: 0.85, escape: 6.0, anticip: 0.6, push: 1.0 },
];
const rnd = (a, b) => a + Math.random() * (b - a);
// vecteurs de travail réutilisés (aucune allocation à chaque image)
const _d = new THREE.Vector2();
const _n = new THREE.Vector2();
const _tan = new THREE.Vector2();
const _toC = new THREE.Vector2();
const _want = new THREE.Vector2();
const _side = new THREE.Vector2();
const _k = [0, 0];

export class AI {
  /** level : 0 facile, 1 normal, 2 difficile (valeurs intermédiaires interpolées). */
  constructor(fighter, opponent, match, level) {
    this.f = fighter;
    this.o = opponent;
    this.m = match;
    level = THREE.MathUtils.clamp(level, 0, 2);
    const i = level < 2 ? Math.floor(level) : 1;
    const lo = PARAMS[i];
    const hi = PARAMS[Math.min(i + 1, 2)];
    const w = level < 2 ? level - Math.floor(level) : 1;
    this.p = {};
    for (const k in lo) this.p[k] = THREE.MathUtils.lerp(lo[k], hi[k], w);
    this.passive = false;
    this.think = 0;
    this.plan = 'approach';
    this.circle = 1;
    this.pendingDefend = -1;
    this.escapeAcc = 0;
    this.watched = false;
  }

  update(dt) {
    const f = this.f;
    const m = this.m;
    f.defending = false;
    f.moveInput.set(0, 0);
    this.think -= dt;
    // réaction aux attaques adverses (fenêtre de défense)
    if (m.isAttacking(this.o)) {
      if (!this.watched) {
        this.watched = true;
        const anticipating = f.kuzushi.length() > 0.3 && Math.random() < this.p.anticip;
        if (anticipating) this.pendingDefend = 0.05; // l'IA avait senti venir l'attaque
        else if (Math.random() < this.p.defend) this.pendingDefend = this.p.react * rnd(0.8, 1.25);
        else this.pendingDefend = -1;
      }
      if (this.pendingDefend >= 0) {
        this.pendingDefend -= dt;
        if (this.pendingDefend < 0) {
          m.onAction(f, 'defend');
          this.pendingDefend = -1;
        }
        f.defending = this.pendingDefend < 0;
      }
      return;
    }
    this.watched = false;
    if (m.phase === PHASE.NEWAZA) {
      if (m.canPin(f) && !this.passive && Math.random() < 0.9 * dt * 3) m.onAction(f, 'pin');
      return;
    }
    if (m.phase === PHASE.OSAEKOMI) {
      if (f.state === S.PINNED) {
        this.escapeAcc += dt * this.p.escape * rnd(0.6, 1.3);
        while (this.escapeAcc >= 1) {
          this.escapeAcc -= 1;
          m.onAction(f, 'defend');
        }
      }
      return;
    }
    if (m.phase !== PHASE.FIGHT) return;
    if (f.state === S.FREE) this.freePlay();
    else if (f.state === S.GRIP) this.gripPlay(dt);
  }

  dirToOpp() {
    return _d.set(this.o.position.x - this.f.position.x, this.o.position.z - this.f.position.z);
  }

  freePlay() {
    const f = this.f;
    const d = this.dirToOpp();
    const dist = d.length();
    const n = _n.copy(d).normalize();
    const tangent = _tan.set(-n.y, n.x).multiplyScalar(this.circle);
    // rester loin des bords
    const pos = f.flatPos();
    const toCenter = _toC.copy(pos).normalize().multiplyScalar(-THREE.MathUtils.clamp((pos.length() - 2.5) / 1.5, 0, 1));
    const tired = f.stamina < 28;
    if (this.think <= 0) {
      this.think = rnd(0.6, 1.4);
      if (Math.random() < 0.3) this.circle = -this.circle;
      this.plan = tired || this.passive ? 'keep' : Math.random() < this.p.aggr ? 'approach' : 'keep';
    }
    const want = _want.set(0, 0);
    if (this.plan === 'approach') {
      want.copy(n).multiplyScalar(0.9).addScaledVector(tangent, 0.2);
      if (dist < 0.95 && f.stamina > 20) this.m.onAction(f, 'grip');
    } else {
      const ideal = tired ? 1.6 : 1.15;
      want.copy(n).multiplyScalar(THREE.MathUtils.clamp((dist - ideal) * 2, -1, 1)).addScaledVector(tangent, 0.45);
    }
    want.add(toCenter);
    if (want.length() > 1) want.normalize();
    f.moveInput.copy(want);
  }

  gripPlay(dt) {
    const f = this.f;
    const o = this.o;
    const m = this.m;
    const tired = f.stamina < 22;
    // l'IA se défend si l'adversaire la déséquilibre
    if (f.kuzushi.length() > 0.35 && Math.random() < this.p.anticip * 2) f.defending = true;
    // casser la saisie quand elle est fatiguée ou dominée
    if (o.hasGrip && (tired || f.kuzushi.length() > 0.55) && this.think <= 0) {
      this.think = 0.6;
      m.onAction(f, 'defend');
      return;
    }
    if (this.passive) return;
    if (!f.hasGrip) {
      if (this.think <= 0) {
        this.think = 0.4;
        m.onAction(f, 'grip');
      }
      return;
    }
    // plan : pousser (O-soto / Ko-uchi), tirer (Seoi-nage, O-goshi, Tai-otoshi), côté (De-ashi)
    const d = this.dirToOpp().normalize();
    if (this.think <= 0) {
      this.think = rnd(0.6, 1.3);
      const r = Math.random();
      this.plan = r < 0.38 ? 'push' : r < 0.72 ? 'pull' : r < 0.9 ? 'side' : 'diag';
      if (Math.random() < 0.5) this.circle = -this.circle;
    }
    const want = _want.set(0, 0);
    const side = _side.set(-d.y, d.x).multiplyScalar(this.circle);
    if (this.plan === 'push') want.copy(d);
    else if (this.plan === 'pull') want.copy(d).multiplyScalar(-0.8);
    else if (this.plan === 'side') want.copy(side);
    else want.copy(d).negate().add(side).normalize().multiplyScalar(0.9);
    f.moveInput.copy(want).multiplyScalar(this.p.push);
    if (f.techCooldown <= 0 && f.stamina > 22) {
      const tech = m.chooseTechnique(f, false);
      _k[0] = o.kuzushi.x;
      _k[1] = o.kuzushi.y;
      if (alignment(tech, _k) > this.p.throwK) {
        m.onAction(f, 'throw');
        return;
      }
      // technique favorite quand l'adversaire est fortement penché vers l'avant
      const sp = m.chooseTechnique(f, true);
      if (alignment(sp, _k) > this.p.throwK + 0.1 && f.stamina > 45 && Math.random() < 0.5) {
        m.onAction(f, 'special');
        return;
      }
    }
    // attaque opportuniste (moins efficace) de temps en temps
    if (Math.random() < 0.05 * dt * this.p.aggr && f.stamina > 50) m.onAction(f, 'throw');
  }
}
