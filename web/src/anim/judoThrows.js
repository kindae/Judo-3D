// Projections (paires tori / uke synchronisées) et variantes de chute selon le score.
// Portage de godot/scripts/fighter/judo_throws.gd.
//
// Repères : tori regarde +Z, uke est à GRIP_DIST devant lui et le regarde.
// Les clés d'uke sont écrites dans le repère d'uke (uke regarde +Z, tori est en +Z).
// air() place directement le bassin dans l'espace : le bassin est abaissé de 0,83 m
// dans le corps, donc les rotations de tout le corps pivotent autour des hanches.
import { V, m, grip, guard, lying, osotoTori } from './judoAnims.js';
import { qEuler } from './poseSolver.js';
import * as THREE from 'three';

/** Rotation sur le côté (degrés) selon la note : dos = ippon. */
export const LAND = { ippon: 0, 'waza-ari': 58, yuko: 84, '': 112 };

/** Pose aérienne : bassin à `pelvis`, corps orienté par `rot` (degrés, ordre YXZ). */
export function air(pelvis, rot, extra = {}) {
  const off = new THREE.Vector3(0, 0.12, 0).applyQuaternion(qEuler(rot));
  const p = {
    root_rot: rot, root_pos: V(pelvis[0] - off.x, pelvis[1] - off.y, pelvis[2] - off.z),
    hips: V(0, -0.83, 0), spine: V(6, 0, 0), neck: V(20, 0, 0),
    foot_l: V(0.17, -0.48, 0.30), foot_r: V(-0.17, -0.44, 0.34),
    knee_l: V(0.2, 0.4, 1), knee_r: V(-0.2, 0.4, 1), toe_l: -25, toe_r: -25,
    hand_l: V(0.38, 0.95, 0.25), hand_r: V(-0.38, 0.95, 0.25),
    elbow_l: V(1, -0.3, -0.5), elbow_r: V(-1, -0.3, -0.5),
  };
  return m(p, extra);
}

const LIMB_KEYS = ['hips', 'spine', 'neck', 'foot_l', 'foot_r', 'knee_l', 'knee_r', 'toe_l', 'toe_r',
  'hand_l', 'hand_r', 'elbow_l', 'elbow_r'];

/** Au sol sur le dos, bassin en (x, z), tête orientée par `yaw`. */
export function lyingAt(x, z, yaw = 0, extra = {}) {
  const base = lying();
  const l = air(V(x, 0.115, z), V(-90, yaw, 0));
  for (const k of LIMB_KEYS) l[k] = base[k];
  return m(l, extra);
}

/** Décalage à reporter sur uke pour que la pose finale corresponde à « down ». */
export function landEnd(x, z, yaw = 0) {
  const std = new THREE.Vector3(0, 0, -0.59).applyAxisAngle(new THREE.Vector3(0, 1, 0), (yaw * Math.PI) / 180);
  return { pos: V(x - std.x, 0, z - std.z), yaw };
}

export function ukemi(extra = {}) {
  // frappe du tatami avec les deux bras, menton rentré, jambes relevées
  return m({
    spine: V(14, 0, 0), neck: V(32, 0, 0),
    hand_l: V(0.56, 0.92, -0.08), hand_r: V(-0.56, 0.92, -0.08),
    foot_r: V(-0.14, -0.40, 0.34), foot_l: V(0.18, -0.44, 0.26),
    knee_r: V(0, 0.5, 1), knee_l: V(0, 0.5, 1), toe_l: -40, toe_r: -40,
  }, extra);
}

const land = (p) => m(p, { _land: true });

/**
 * Variante de chute : les clés marquées _land pivotent sur le côté ; la dernière clé
 * (sur le dos) est commune, donc « down » enchaîne sans saut.
 */
export function variant(keys, result) {
  const roll = LAND[result];
  return keys.map(([t, p], i) => {
    if (p._land && i < keys.length - 1 && roll !== 0) {
      const q = Object.assign({}, p);
      q.root_roll = roll;
      const rp = p.root_pos;
      q.root_pos = V(rp[0], rp[1] + 0.09 * Math.sin((roll * Math.PI) / 180), rp[2]);
      if (roll > 90) { // presque à plat ventre : les mains amortissent
        q.hand_l = V(0.30, 0.95, 0.30);
        q.hand_r = V(-0.30, 0.95, 0.30);
      }
      return [t, q];
    }
    return [t, p];
  });
}

// ================================================================== projections avant
// Tori tourne de 180° (tai-sabaki), uke passe par-dessus la hanche ou l'épaule.
function turnIn(root, extra = {}) {
  return m({
    root_rot: V(0, 180, 0), root_pos: root,
    hips: V(0, -0.24, -0.04), hips_rot: V(10, 0, 0), spine: V(14, 0, 0), neck: V(-6, 0, 0),
    foot_l: V(0.17, 0.087, 0.02), foot_r: V(-0.17, 0.087, 0.02),
    knee_l: V(0.5, 0, 1), knee_r: V(-0.5, 0, 1),
    hand_l: V(0.10, 1.12, 0.30), hand_r: V(-0.14, 1.0, -0.26),
    elbow_l: V(1, -1, 0), elbow_r: V(-1, 0, 0.3),
  }, extra);
}

function turning(root, extra = {}) {
  return m({
    root_rot: V(0, 95, 0), root_pos: root,
    hips: V(0, -0.15, 0), spine: V(12, 0, 0),
    foot_l: V(0.18, 0.087, -0.06), foot_r: V(-0.17, 0.087, 0.06),
    knee_l: V(0.4, 0, 1), knee_r: V(-0.4, 0, 1),
    hand_l: V(-0.12, 1.15, 0.30), hand_r: V(-0.32, 1.15, 0.05),
    elbow_l: V(1, -1, 0), elbow_r: V(-1, -1, 0),
  }, extra);
}

const scale = (v, s) => V(v[0] * s, v[1] * s, v[2] * s);

function forwardTori(root, drop, liftExtra, throwExtra, arms) {
  const g = grip();
  const tIn = turnIn(root, m({ hips: V(0, -drop, -0.04) }, arms));
  return [
    [0.0, g],
    [0.22, m(g, { hips: V(0.0, -0.10, 0.08), spine: V(12, 18, 0), foot_r: V(0.0, 0.087, 0.36), foot_yaw_r: 80,
      hand_l: V(0.34, 1.15, 0.32), hand_r: V(-0.02, 1.22, 0.46) })],
    [0.42, turning(scale(root, 0.7), arms)],
    [0.6, tIn],
    [0.85, m(tIn, liftExtra)],
    [1.15, m(tIn, throwExtra)],
    [1.6, m(tIn, { hips: V(0, -0.22, 0.02), hips_rot: V(18, 0, 0), spine: V(28, 0, 0), neck: V(-14, 0, 0),
      hand_l: V(0.20, 0.50, 0.56), hand_r: V(-0.18, 0.95, 0.20), elbow_r: V(-1, -1, 0) })],
    [2.2, m(guard(), { root_rot: V(0, 180, 0), root_pos: root })],
  ];
}

function forwardUke(path, landX, landZ, impact, legsExtra = {}) {
  // path : clés aériennes [temps, bassin, rotation]
  const g = grip();
  const keys = [
    [0.0, g],
    [0.25, m(g, { hips: V(0, -0.06, 0.08), spine: V(25, 0, 0), neck: V(-8, 0, 0),
      foot_l: V(0.18, 0.12, -0.04), toe_l: 25, hand_r: V(-0.08, 1.25, 0.44), hand_l: V(0.26, 1.10, 0.48) })],
    [0.55, m(g, { hips: V(0.02, -0.02, 0.17), hips_rot: V(16, 0, 0), spine: V(36, -10, 0),
      foot_l: V(0.18, 0.15, -0.02), toe_l: 35, foot_r: V(-0.17, 0.13, 0.06), toe_r: 30,
      hand_l: V(0.30, 1.05, 0.45), hand_r: V(-0.25, 1.0, 0.36) })],
  ];
  path.forEach(([t, pel, rot], i) => keys.push([t, air(pel, rot, i === 0 ? legsExtra : {})]));
  keys.push([impact, land(lyingAt(landX, landZ, 0, ukemi()))]);
  keys.push([impact + 0.4, land(lyingAt(landX, landZ, 0, { neck: V(18, 0, 0), hand_r: V(-0.40, 0.90, 0.02) }))]);
  keys.push([2.2, lyingAt(landX, landZ)]);
  return { keys, end: landEnd(landX, landZ) };
}

function ogoshiTori() {
  return forwardTori(V(0.04, 0, 0.42), 0.24,
    { hips: V(0, -0.08, -0.06), hips_rot: V(30, 0, 0), spine: V(28, 0, -8),
      hand_l: V(0.26, 0.88, 0.36), hand_r: V(-0.06, 0.95, -0.16) },
    { hips: V(0, -0.15, 0.0), hips_rot: V(36, 0, 0), spine: V(34, 24, 0), neck: V(-18, 0, 0),
      hand_l: V(0.30, 0.56, 0.46), hand_r: V(0.0, 0.66, 0.30) },
    {});
}
const ogoshiUke = () => forwardUke([
  [0.8, V(-0.04, 1.05, 0.30), V(75, 0, 0)],
  [1.0, V(-0.10, 1.15, 0.62), V(150, 0, 0)],
  [1.15, V(-0.08, 0.90, 1.05), V(220, 0, 0)],
], -0.05, 1.22, 1.3);

function seoiTori() {
  // bras droit sous l'aisselle d'uke, descente profonde, chargement sur l'épaule
  const arms = { hand_r: V(-0.22, 1.32, 0.12), elbow_r: V(-0.3, -1, 0.6), hand_l: V(0.02, 1.14, 0.28) };
  return forwardTori(V(0.0, 0, 0.42), 0.34,
    { hips: V(0, -0.12, -0.05), hips_rot: V(32, 0, 0), spine: V(30, 0, -6),
      hand_r: V(-0.18, 1.05, 0.22), hand_l: V(0.10, 0.92, 0.32) },
    { hips: V(0, -0.24, 0.0), hips_rot: V(40, 0, 0), spine: V(40, 26, 0), neck: V(-20, 0, 0),
      hand_l: V(0.28, 0.52, 0.48), hand_r: V(-0.02, 0.62, 0.38) },
    arms);
}
const seoiUke = () => forwardUke([
  [0.8, V(-0.12, 1.22, 0.26), V(70, 0, 0)],
  [1.0, V(-0.16, 1.45, 0.56), V(150, 0, 0)],
  [1.16, V(-0.12, 1.0, 1.10), V(222, 0, 0)],
], -0.08, 1.30, 1.32);

function uchimataTori() {
  // la jambe droite fauche l'intérieur de la cuisse d'uke, très haut vers l'arrière
  return forwardTori(V(0.02, 0, 0.40), 0.20,
    { hips: V(0, -0.06, -0.06), hips_rot: V(34, 0, 0), spine: V(32, 0, -6),
      foot_l: V(0.04, 0.087, 0.04), foot_r: V(-0.08, 0.62, -0.42), knee_r: V(0, -1, 0), toe_r: 40,
      hand_l: V(0.24, 0.90, 0.36), hand_r: V(-0.08, 1.02, 0.10) },
    { hips: V(0, -0.10, 0.02), hips_rot: V(48, 0, 0), spine: V(38, 26, 0), neck: V(-24, 0, 0),
      foot_l: V(0.04, 0.087, 0.04), foot_r: V(-0.04, 1.02, -0.52), knee_r: V(0, -1, 0), toe_r: 60,
      hand_l: V(0.30, 0.52, 0.46), hand_r: V(0.0, 0.62, 0.36) },
    { hand_r: V(-0.14, 1.20, 0.10), hand_l: V(0.10, 1.12, 0.30) });
}
const uchimataUke = () => forwardUke([
  [0.8, V(-0.06, 1.0, 0.28), V(62, 0, -6)],
  [1.0, V(-0.14, 1.32, 0.64), V(148, 0, -8)],
  [1.16, V(-0.14, 0.98, 1.16), V(224, 0, 0)],
], -0.12, 1.36, 1.32,
{ foot_l: V(0.45, -0.30, 0.25), knee_l: V(1, 0, 0.4), foot_r: V(-0.17, -0.70, 0.05) });

function taiotoshiTori() {
  // jambe droite tendue en barrière devant la jambe droite d'uke, pas de contact de hanche
  const g = grip();
  const root = V(-0.04, 0, 0.30);
  const bar = {
    root_rot: V(0, 165, 0), root_pos: root,
    hips: V(0, -0.26, 0.0), hips_rot: V(14, 0, 0), spine: V(18, 0, 0),
    foot_l: V(0.22, 0.087, 0.10), knee_l: V(0.6, 0, 1),
    foot_r: V(-0.58, 0.087, -0.02), knee_r: V(0, 1, 0.3), toe_r: 10,
    hand_l: V(0.18, 1.12, 0.36), hand_r: V(-0.10, 1.25, 0.34),
    elbow_l: V(1, -1, 0), elbow_r: V(-1, -1, 0),
  };
  return [
    [0.0, g],
    [0.22, m(g, { hips: V(0.0, -0.10, 0.06), spine: V(12, 16, 0), foot_r: V(0.02, 0.087, 0.30), foot_yaw_r: 70,
      hand_l: V(0.34, 1.12, 0.32) })],
    [0.42, turning(scale(root, 0.7), { root_rot: V(0, 90, 0) })],
    [0.62, bar],
    [0.9, m(bar, { spine: V(24, 22, 0), hand_l: V(0.38, 0.86, 0.30), hand_r: V(0.06, 1.0, 0.40) })],
    [1.2, m(bar, { hips: V(0, -0.30, 0.04), spine: V(30, 34, 0), neck: V(-14, 0, 0),
      hand_l: V(0.36, 0.56, 0.42), hand_r: V(0.10, 0.70, 0.46) })],
    [1.6, m(bar, { hips: V(0, -0.22, 0.04), spine: V(26, 10, 0), foot_r: V(-0.30, 0.087, 0.0),
      hand_l: V(0.22, 0.52, 0.56), hand_r: V(-0.15, 0.95, 0.25) })],
    [2.1, m(guard(), { root_rot: V(0, 165, 0), root_pos: root })],
  ];
}
const taiotoshiUke = () => forwardUke([
  [0.78, V(-0.08, 0.92, 0.38), V(58, 0, -12)],
  [0.98, V(-0.14, 0.82, 0.78), V(140, 0, -14)],
  [1.12, V(-0.14, 0.78, 1.12), V(216, 0, -4)],
], -0.16, 1.28, 1.26);

// ================================================================== arrière / balayages
function backFallUke(swept, lift, impact, landZ) {
  // chute arrière d'uke (O-soto-gari, Ko-uchi-gari) ; swept : pied fauché
  const g = grip();
  const fr = 'foot_' + swept;
  const os = swept === 'r' ? 'l' : 'r';
  const other = 'foot_' + os;
  const t = impact / 1.28;
  const keys = [
    [0.0, g],
    [0.28 * t, m(g, { hips: V(0.0, -0.05, -0.08), spine: V(-10, 8, 0), neck: V(6, 0, 0),
      [fr]: V(-0.15, 0.087, 0.06), [other]: V(0.18, 0.12, -0.02), ['toe_' + os]: 25,
      hand_r: V(-0.10, 1.24, 0.34), hand_l: V(0.28, 1.16, 0.34) })],
    [0.55 * t, m(g, { hips: V(-0.03, -0.06, -0.14), spine: V(-20, 12, 0), neck: V(14, 0, 0),
      [fr]: V(-0.14, 0.087, 0.04), [other]: V(0.20, 0.20, 0.04), ['toe_' + os]: 30,
      hand_r: V(-0.12, 1.30, 0.28), hand_l: V(0.32, 1.22, 0.28) })],
    [0.82 * t, m(g, { root_rot: V(-24, 0, 0), root_pos: V(0, 0.075, 0.14),
      hips: V(0, -0.15, 0), spine: V(-10, 10, 0), neck: V(22, 0, 0),
      [fr]: V(-0.12, 0.087 + lift, 0.42), ['knee_' + swept]: V(0, 0.4, 1), ['toe_' + swept]: -30,
      [other]: V(0.18, 0.06, -0.10), ['toe_' + os]: 20,
      hand_r: V(-0.14, 1.28, 0.30), hand_l: V(0.40, 1.20, 0.18) })],
    [1.05 * t, air(V(0, 0.55, -0.40 + landZ * 0.3), V(-62, 0, 0), {
      spine: V(8, 0, 0), neck: V(30, 0, 0),
      foot_r: V(-0.12, -0.05, 0.62), foot_l: V(0.17, -0.10, 0.48),
      hand_r: V(-0.16, 1.15, 0.40), hand_l: V(0.52, 1.10, 0.05) })],
    [impact, land(lyingAt(0, landZ, 0, ukemi({ hand_r: V(-0.30, 1.00, 0.30) })))],
    [impact + 0.42, land(lyingAt(0, landZ, 0, { hand_r: V(-0.36, 0.90, 0.10), neck: V(18, 0, 0) }))],
    [2.1, lyingAt(0, landZ)],
  ];
  return { keys, end: landEnd(0, landZ) };
}

function kouchiTori() {
  const g = grip();
  const end = V(0.04, 0, 0.26);
  return [
    [0.0, g],
    [0.22, m(g, { hips: V(0.0, -0.10, 0.12), spine: V(16, 0, 0), foot_l: V(0.06, 0.087, 0.26) })],
    [0.42, m(g, { hips: V(0.02, -0.12, 0.22), spine: V(20, 0, 0),
      foot_l: V(0.06, 0.087, 0.26), foot_r: V(0.10, 0.11, 0.56), knee_r: V(-0.4, 0, 1), toe_r: 20,
      hand_r: V(-0.05, 1.25, 0.56), hand_l: V(0.22, 1.0, 0.56) })],
    [0.7, m(g, { hips: V(0.02, -0.18, 0.32), spine: V(28, 0, 0), neck: V(-16, 0, 0),
      foot_l: V(0.06, 0.087, 0.30), foot_r: V(0.14, 0.14, 0.30), knee_r: V(-0.4, 0, 1),
      hand_r: V(-0.04, 1.10, 0.64), hand_l: V(0.24, 0.92, 0.64) })],
    [1.05, m(g, { hips: V(0.0, -0.36, 0.40), hips_rot: V(18, 0, 0), spine: V(34, 0, 0), neck: V(-14, 0, 0),
      foot_l: V(0.12, 0.087, 0.46), foot_r: V(-0.12, 0.087, 0.12),
      hand_r: V(-0.04, 0.70, 0.74), hand_l: V(0.26, 0.60, 0.76) })],
    [1.55, m(g, { hips: V(0.02, -0.24, 0.30), spine: V(26, 0, 0),
      foot_l: V(0.14, 0.087, 0.42), foot_r: V(-0.10, 0.087, 0.14),
      hand_r: V(-0.16, 1.0, 0.40), hand_l: V(0.30, 0.60, 0.72) })],
    [2.1, m(guard(), { root_pos: end })],
  ];
}

function deashiTori() {
  const g = grip();
  return [
    [0.0, g],
    [0.2, m(g, { hips: V(0.05, -0.08, -0.02), spine: V(12, -8, 0),
      hand_l: V(0.36, 1.06, 0.36), hand_r: V(-0.10, 1.40, 0.44) })],
    [0.4, m(g, { hips: V(0.02, -0.06, 0.04), spine: V(10, -18, 0),
      foot_l: V(0.32, 0.12, 0.40), toe_l: -10, foot_yaw_l: 40,
      hand_l: V(0.34, 0.98, 0.34), hand_r: V(-0.14, 1.44, 0.42) })],
    [0.56, m(g, { hips: V(-0.04, -0.06, 0.06), spine: V(8, -28, -6),
      foot_l: V(-0.02, 0.14, 0.50), toe_l: -10, foot_yaw_l: 60,
      hand_l: V(0.28, 0.82, 0.30), hand_r: V(-0.16, 1.48, 0.38) })],
    [0.9, m(g, { hips: V(-0.06, -0.14, 0.06), spine: V(20, -20, 0), neck: V(-6, 0, 0),
      foot_l: V(0.12, 0.087, 0.18), hand_l: V(0.10, 0.70, 0.44), hand_r: V(-0.30, 0.90, 0.46) })],
    [1.4, m(g, { hips: V(-0.06, -0.16, 0.04), spine: V(22, -24, 0),
      hand_l: V(0.0, 0.55, 0.50), hand_r: V(-0.30, 0.90, 0.40) })],
    [1.9, guard()],
  ];
}

function deashiUke() {
  const g = grip();
  const lx = -0.66;
  const lz = 0.06;
  const keys = [
    [0.0, g],
    [0.2, m(g, { foot_r: V(-0.17, 0.10, 0.20), hips: V(-0.02, -0.08, 0.04) })],
    [0.42, m(g, { foot_r: V(-0.02, 0.16, 0.24), toe_r: -20, hips: V(-0.08, -0.06, 0.04),
      spine: V(6, 0, -10), foot_l: V(0.18, 0.10, -0.04) })],
    [0.62, air(V(-0.26, 0.74, 0.10), V(0, 0, 42), {
      foot_l: V(0.30, -0.62, 0.05), foot_r: V(0.34, -0.55, 0.12), knee_l: V(0, 0, 1), knee_r: V(0, 0, 1),
      hand_r: V(-0.45, 1.05, 0.25), hand_l: V(0.30, 1.15, 0.40) })],
    [0.82, air(V(-0.48, 0.36, 0.08), V(0, 0, 78), {
      foot_l: V(0.20, -0.64, 0.10), foot_r: V(0.24, -0.60, 0.16),
      hand_r: V(-0.55, 0.95, 0.15), hand_l: V(0.30, 1.10, 0.40) })],
    [1.0, land(lyingAt(lx, lz, 90, ukemi()))],
    [1.4, land(lyingAt(lx, lz, 90, { neck: V(18, 0, 0), hand_r: V(-0.40, 0.90, 0.02) }))],
    [1.9, lyingAt(lx, lz, 90)],
  ];
  return { keys, end: landEnd(lx, lz, 90) };
}

/** Définitions : id -> [séquence de tori, séquence d'uke {keys, end}]. */
export const THROWS = {
  osoto: [osotoTori, () => backFallUke('r', 0.34, 1.28, -0.59)],
  ogoshi: [ogoshiTori, ogoshiUke],
  seoi: [seoiTori, seoiUke],
  uchimata: [uchimataTori, uchimataUke],
  taiotoshi: [taiotoshiTori, taiotoshiUke],
  kouchi: [kouchiTori, () => backFallUke('r', 0.14, 1.15, -0.40)],
  deashi: [deashiTori, deashiUke],
};

/** Nom de l'animation d'uke pour un résultat donné. */
export function ukeAnim(id, result) {
  return `${id}_uke_${result ? result.replace('-', '') : 'none'}`;
}
