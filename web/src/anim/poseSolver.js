// Calcule une pose complète du squelette à partir d'une description simple.
//
// Repère « corps » : le judoka regarde +Z, sa gauche est +X, le haut est +Y,
// l'origine est au sol entre ses pieds. Une pose est un objet :
//   root_rot  : [x,y,z] (degrés, ordre YXZ) rotation de tout le corps autour de l'origine
//   root_pos  : [x,y,z] déplacement de tout le corps
//   root_roll : nombre (degrés) rotation autour de l'axe long du corps
//   hips      : [x,y,z] décalage du bassin (le haut suit, les jambes s'adaptent)
//   hips_rot, spine, neck, head : [x,y,z] degrés (x > 0 : vers l'avant)
//   hand_l / hand_r : position du poignet  (+ elbow_l / elbow_r : direction du coude)
//   foot_l / foot_r : position de la cheville (+ knee_l / knee_r : direction du genou)
//   toe_l / toe_r, foot_yaw_l / foot_yaw_r : degrés
// Portage fidèle de godot/scripts/fighter/pose_solver.gd.
import * as THREE from 'three';

const D2R = Math.PI / 180;
const _e = new THREE.Euler(0, 0, 0, 'YXZ');
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _q1 = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const UP = new THREE.Vector3(0, 1, 0);

/** Quaternion à partir d'angles en degrés (ordre YXZ comme Godot). */
export function qEuler(a, out = new THREE.Quaternion()) {
  _e.set(a[0] * D2R, a[1] * D2R, a[2] * D2R, 'YXZ');
  return out.setFromEuler(_e);
}

/** Tourne q pour que son axe Y pointe vers dir (arc le plus court). */
function align(q, dir) {
  const cur = _v1.set(0, 1, 0).applyQuaternion(q).normalize();
  const d = _v2.copy(dir).normalize();
  const dot = cur.dot(d);
  if (dot > 0.99999) return q;
  if (dot < -0.9999) return q.premultiply(_q1.setFromAxisAngle(_v3.set(0, 0, -1), Math.PI));
  return q.premultiply(_q1.setFromUnitVectors(cur, d));
}

/** Position du coude / genou pour une chaîne à deux os. */
function twoBone(s, t, a, b, pole, out) {
  const d = _v1.subVectors(t, s);
  const dist = THREE.MathUtils.clamp(d.length(), Math.abs(a - b) + 0.002, a + b - 0.002);
  const dir = d.normalize();
  const cosA = THREE.MathUtils.clamp((a * a + dist * dist - b * b) / (2 * a * dist), -1, 1);
  const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
  const perp = _v2.copy(pole).addScaledVector(dir, -pole.dot(dir));
  if (perp.length() < 0.0001) perp.crossVectors(dir, _v3.set(1, 0, 0));
  perp.normalize();
  return out.copy(s).addScaledVector(dir, a * cosA).addScaledVector(perp, a * sinA);
}

export class PoseSolver {
  /**
   * @param {THREE.Bone[]} bones os du squelette (pose de repos)
   * @param {Object<string, number[]>} fist rotations locales des doigts [x,y,z,w]
   */
  constructor(bones, fist = {}) {
    this.n = bones.length;
    this.names = bones.map((b) => b.name);
    this.idx = {};
    this.names.forEach((nm, i) => (this.idx[nm] = i));
    this.parent = bones.map((b) => (b.parent && b.parent.isBone ? bones.indexOf(b.parent) : -1));
    this.restQ = bones.map((b) => b.quaternion.clone());
    this.restP = bones.map((b) => b.position.clone());
    // ordre parents -> enfants
    this.order = [];
    const done = new Set();
    while (this.order.length < this.n) {
      for (let i = 0; i < this.n; i++) {
        if (done.has(i)) continue;
        if (this.parent[i] < 0 || done.has(this.parent[i])) {
          this.order.push(i);
          done.add(i);
        }
      }
    }
    // repos global (espace du squelette)
    this.restGQ = new Array(this.n);
    this.restGP = new Array(this.n);
    for (const i of this.order) {
      const p = this.parent[i];
      if (p < 0) {
        this.restGQ[i] = this.restQ[i].clone();
        this.restGP[i] = this.restP[i].clone();
      } else {
        this.restGQ[i] = this.restGQ[p].clone().multiply(this.restQ[i]);
        this.restGP[i] = this.restP[i].clone().applyQuaternion(this.restGQ[p]).add(this.restGP[p]);
      }
    }
    this.fist = {};
    for (const k in fist) if (k in this.idx) this.fist[this.idx[k]] = new THREE.Quaternion().fromArray(fist[k]);
    const len = (n) => this.restP[this.idx[n]].length();
    this.lenUpper = len('lowerarm_l');
    this.lenLower = len('hand_l');
    this.lenThigh = len('calf_l');
    this.lenCalf = len('foot_l');
    // tampons réutilisés
    this.GQ = Array.from({ length: this.n }, () => new THREE.Quaternion());
    this.GP = Array.from({ length: this.n }, () => new THREE.Vector3());
  }

  /** Résout une pose ; écrit les transformations locales dans outQ / outP (tableaux par os). */
  solve(p, outQ, outP) {
    const bodyQ = qEuler(p.root_rot || [0, 0, 0], new THREE.Quaternion());
    if (p.root_roll) bodyQ.multiply(_q2.setFromAxisAngle(UP, p.root_roll * D2R));
    const bodyInv = bodyQ.clone().invert();
    const rootPos = new THREE.Vector3().fromArray(p.root_pos || [0, 0, 0]);
    const joints = {};
    const curQ = new THREE.Quaternion();
    const curP = new THREE.Vector3();
    const tmp = new THREE.Vector3();
    const rot = new THREE.Quaternion();
    for (const i of this.order) {
      const nm = this.names[i];
      const pi = this.parent[i];
      const lq = this.fist[i] || this.restQ[i];
      const lp = this.restP[i];
      if (pi < 0) {
        curQ.copy(lq);
        curP.copy(lp);
      } else {
        curQ.copy(this.GQ[pi]).multiply(lq);
        curP.copy(lp).applyQuaternion(this.GQ[pi]).add(this.GP[pi]);
      }
      switch (nm) {
        case 'root':
          curQ.copy(bodyQ).multiply(this.restQ[i]);
          curP.copy(this.restP[i]).applyQuaternion(bodyQ).add(rootPos);
          break;
        case 'pelvis': {
          rot.copy(bodyQ).multiply(qEuler(p.hips_rot || [0, 0, 0], _q2)).multiply(bodyInv);
          curQ.premultiply(rot);
          curP.add(tmp.fromArray(p.hips || [0, 0, 0]).applyQuaternion(bodyQ));
          break;
        }
        case 'spine_01':
        case 'spine_02':
        case 'spine_03': {
          const s = p.spine || [0, 0, 0];
          rot.copy(bodyQ).multiply(qEuler([s[0] / 3, s[1] / 3, s[2] / 3], _q2)).multiply(bodyInv);
          curQ.premultiply(rot);
          break;
        }
        case 'neck_01':
        case 'Head': {
          const s = (nm === 'Head' ? p.head : p.neck) || [0, 0, 0];
          rot.copy(bodyQ).multiply(qEuler(s, _q2)).multiply(bodyInv);
          curQ.premultiply(rot);
          break;
        }
        case 'upperarm_l':
        case 'upperarm_r':
        case 'thigh_l':
        case 'thigh_r': {
          const side = nm[nm.length - 1];
          const isArm = nm.startsWith('upper');
          const key = (isArm ? 'hand_' : 'foot_') + side;
          if (p[key]) {
            const target = new THREE.Vector3().fromArray(p[key]).applyQuaternion(bodyQ).add(rootPos);
            const poleKey = (isArm ? 'elbow_' : 'knee_') + side;
            const def = isArm ? [side === 'l' ? 0.6 : -0.6, -1, -0.4] : [0, 0, 1];
            const pole = new THREE.Vector3().fromArray(p[poleKey] || def).applyQuaternion(bodyQ);
            const a = isArm ? this.lenUpper : this.lenThigh;
            const b = isArm ? this.lenLower : this.lenCalf;
            const j = twoBone(curP, target, a, b, pole, new THREE.Vector3());
            joints[nm] = [j, target];
            align(curQ, tmp.subVectors(j, curP));
          }
          break;
        }
        case 'lowerarm_l':
        case 'lowerarm_r':
        case 'calf_l':
        case 'calf_r': {
          const up = (nm.startsWith('lower') ? 'upperarm_' : 'thigh_') + nm[nm.length - 1];
          if (joints[up]) align(curQ, tmp.subVectors(joints[up][1], curP));
          break;
        }
        case 'foot_l':
        case 'foot_r': {
          const side = nm[nm.length - 1];
          const toe = p['toe_' + side] || 0;
          const yaw = p['foot_yaw_' + side] || 0;
          curQ.copy(bodyQ).multiply(qEuler([toe, yaw, 0], _q2)).multiply(this.restGQ[i]);
          break;
        }
        case 'hand_l':
        case 'hand_r': {
          const hk = 'hand_rot_' + nm[nm.length - 1];
          if (p[hk]) {
            rot.copy(bodyQ).multiply(qEuler(p[hk], _q2)).multiply(bodyInv);
            curQ.premultiply(rot);
          }
          break;
        }
      }
      this.GQ[i].copy(curQ);
      this.GP[i].copy(curP);
      // locale = parent^-1 * globale
      if (pi < 0) {
        outQ[i].copy(curQ);
        outP[i].copy(curP);
      } else {
        const inv = _q1.copy(this.GQ[pi]).invert();
        outQ[i].copy(inv).multiply(curQ);
        outP[i].subVectors(curP, this.GP[pi]).applyQuaternion(inv);
      }
    }
  }
}
