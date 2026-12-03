// Arbitre : se place face à la caméra, de l'autre côté des combattants, et fait les
// gestes officiels. Portage de godot/scripts/fighter/referee.gd.
import * as THREE from 'three';
import { Fighter, MAX_STAMINA } from './fighter.js';
import { PHASE } from './phases.js';
import { TATAMI_H } from '../world/dojo.js';

const SPEED = 1.3;
const _mid = new THREE.Vector3();
const _p2 = new THREE.Vector3();
const _away = new THREE.Vector3();
const _side = new THREE.Vector3();
const _target = new THREE.Vector3();
const _left = new THREE.Vector3();
const DIST = 2.5;

export class Referee extends Fighter {
  constructor() {
    super(2, 'Arbitre', 0x000000, 1, 0x14171f);
    this.match = null;
    this.lock = 0;
    this.look = new THREE.Vector3();
    this.giMat.color.setHex(0x14171f);
    this.model.traverse((o) => {
      if (o.name === 'Judogi_Pants') o.material = new THREE.MeshStandardMaterial({ color: 0x1c1c21, roughness: 0.8 });
      if (o.name === 'Belt') o.visible = false;
    });
    this.play('ref_idle', 0);
    this.root.visible = false;
    this.blob.visible = false;
  }

  /** Recyclage : l'arbitre suit un nouveau combat. */
  attach(match) {
    this.configure();
    this.match = match;
    this.lock = 0;
    match.on((k, s) => this.onEvent(k, s));
    this.play('ref_idle', 0);
  }

  detach() {
    this.match = null;
    this.root.visible = false;
    this.blob.visible = false;
  }

  tick(dt) {
    const m = this.match;
    this.update(dt);
    this.stamina = MAX_STAMINA;
    const a = m.player;
    const b = m.cpu;
    const mid = _mid.addVectors(a.position, b.position).multiplyScalar(0.5);
    if (a.isLying() || b.isLying()) {
      a.pelvisWorld(mid).add(b.pelvisWorld(_p2)).multiplyScalar(0.5);
      mid.y = TATAMI_H;
    }
    this.look.copy(mid);
    this.lock -= dt;
    if (this.lock > 0) {
      this.faceTowards(this.look, dt, 6);
      this.animate(dt);
      return;
    }
    // en face de la caméra, de l'autre côté des combattants : visible sans masquer l'action
    const cam = m.app.camera;
    const away = _away.subVectors(mid, cam.position).setY(0);
    if (away.length() < 0.1) away.set(0, 0, -1);
    away.normalize();
    const side = _side.set(-away.z, 0, away.x);
    const dir = away.add(side.multiplyScalar(0.55)).normalize();
    const target = _target.copy(mid).addScaledVector(dir, DIST);
    target.x = THREE.MathUtils.clamp(target.x, -6.2, 6.2);
    target.z = THREE.MathUtils.clamp(target.z, -6.2, 6.2);
    target.y = TATAMI_H;
    const delta = target.sub(this.position).setY(0);
    this.faceTowards(this.look, dt, 6);
    if (delta.length() < 0.25) {
      if (!this.cur.startsWith('ref_') || (this.cur === 'ref_osaekomi' && m.phase !== PHASE.OSAEKOMI)) this.play('ref_idle', 0.3);
    } else {
      const step = delta.setLength(Math.min(SPEED * dt, delta.length()));
      this.position.add(step);
      const fwd = this.forward();
      const left = _left.set(fwd.z, 0, -fwd.x);
      const f = step.dot(fwd);
      const l = step.dot(left);
      this.play(Math.abs(f) >= Math.abs(l) ? (f > 0 ? 'rwalk_fwd' : 'rwalk_back') : l > 0 ? 'rwalk_left' : 'rwalk_right', 0.25);
    }
    this.animate(dt);
  }

  gesture(name, lock, toward = null) {
    this.lock = lock;
    if (toward) this.faceTowards(toward.position, 0);
    this.restart(name, 0.15);
  }

  onEvent(kind, side) {
    const who = side >= 0 ? this.match.fighters[side] : null;
    switch (kind) {
      case 'hajime': this.gesture('ref_hajime', 1.0); break;
      case 'mate': case 'golden': this.gesture('ref_mate', 1.3); break;
      case 'ippon': this.gesture('ref_ippon', 2.0); break;
      case 'waza-ari': this.gesture('ref_wazaari', 1.8); break;
      case 'yuko': this.gesture('ref_yuko', 1.8); break;
      case 'osaekomi': this.lock = 30; this.restart('ref_osaekomi', 0.2); break;
      case 'toketa': this.gesture('ref_toketa', 1.3); break;
      case 'osaekomi_end': this.lock = 0; break;
      case 'shido': this.gesture('ref_shido', 1.6, who); break;
      case 'end': if (who) this.gesture('ref_winner', 3.5, who); break;
    }
  }
}
