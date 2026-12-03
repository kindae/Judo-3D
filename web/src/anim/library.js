// Construction des clips d'animation Three.js à partir des poses clés.
// Les paramètres de pose sont interpolés (spline cubique), puis la pose complète est
// résolue (cinématique inverse) à 24 images/s.
import * as THREE from 'three';
import { PoseSolver } from './poseSolver.js';
import * as A from './judoAnims.js';
import { THROWS, LAND, variant, ukeAnim } from './judoThrows.js';

export const SAMPLE_RATE = 24;

/** Décalages de fin {pos:[x,y,z], yaw} à reporter sur le judoka, par nom d'animation. */
export const ENDS = {};

function unwrapAngles(keys, param) {
  let prev = null;
  for (const [, p] of keys) {
    if (!p[param]) continue;
    if (prev) {
      const v = p[param].slice();
      for (let c = 0; c < 3; c++) {
        while (v[c] - prev[c] > 180) v[c] -= 360;
        while (v[c] - prev[c] < -180) v[c] += 360;
      }
      p[param] = v;
    }
    prev = p[param];
  }
}

/** Interpole un paramètre (nombre ou vecteur) entre les clés, spline cubique. */
function hermite(p0, p1, p2, p3, t0, t1, t2, t3, u) {
  const dt = t2 - t1;
  const m1 = t2 - t0 > 1e-6 ? ((p2 - p0) / (t2 - t0)) * dt : 0;
  const m2 = t3 - t1 > 1e-6 ? ((p3 - p1) / (t3 - t1)) * dt : 0;
  const u2 = u * u;
  const u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * p1 + (u3 - 2 * u2 + u) * m1 + (-2 * u3 + 3 * u2) * p2 + (u3 - u2) * m2;
}

function samplePose(keys, params, t, loop, length) {
  const n = keys.length;
  let k = 0;
  while (k < n - 2 && keys[k + 1][0] <= t) k++;
  const [t1, a] = keys[k];
  const [t2, b] = keys[Math.min(k + 1, n - 1)];
  const u = t2 > t1 ? THREE.MathUtils.clamp((t - t1) / (t2 - t1), 0, 1) : 0;
  const i0 = k > 0 ? k - 1 : loop ? n - 2 : 0;
  const i3 = k + 2 < n ? k + 2 : loop ? 1 : n - 1;
  let t0 = keys[i0][0];
  let t3 = keys[i3][0];
  if (loop && k === 0) t0 -= length;
  if (loop && k + 2 >= n) t3 += length;
  if (!loop && k === 0) t0 = t1 - (t2 - t1);
  if (!loop && k + 2 >= n) t3 = t2 + (t2 - t1);
  const c = keys[i0][1];
  const d = keys[i3][1];
  const out = {};
  for (const prm of params) {
    const vb = b[prm] ?? a[prm];
    const va = a[prm] ?? vb;
    const vc = c[prm] ?? va;
    const vd = d[prm] ?? vb;
    if (Array.isArray(va)) {
      out[prm] = [0, 1, 2].map((i) => hermite(vc[i], va[i], vb[i], vd[i], t0, t1, t2, t3, u));
    } else if (typeof va === 'number') {
      out[prm] = hermite(vc, va, vb, vd, t0, t1, t2, t3, u);
    }
  }
  return out;
}

function makeClip(solver, name, keys, length, loop) {
  keys = keys.map(([t, p]) => [t, Object.assign({}, p)]);
  unwrapAngles(keys, 'root_rot');
  const params = new Set();
  for (const [, p] of keys) for (const k in p) if (k[0] !== '_') params.add(k);
  const nSamples = Math.max(2, Math.round(length * SAMPLE_RATE) + 1);
  const times = new Float32Array(nSamples);
  const n = solver.n;
  const qv = Array.from({ length: n }, () => new Float32Array(nSamples * 4));
  const pv = { root: new Float32Array(nSamples * 3), pelvis: new Float32Array(nSamples * 3) };
  const outQ = Array.from({ length: n }, () => new THREE.Quaternion());
  const outP = Array.from({ length: n }, () => new THREE.Vector3());
  const iRoot = solver.idx.root;
  const iPelvis = solver.idx.pelvis;
  for (let s = 0; s < nSamples; s++) {
    const t = (s / (nSamples - 1)) * length;
    times[s] = t;
    solver.solve(samplePose(keys, params, t, loop, length), outQ, outP);
    for (let i = 0; i < n; i++) {
      // continuité des quaternions (évite les sauts de signe)
      if (s > 0) {
        const o = (s - 1) * 4;
        const dot = qv[i][o] * outQ[i].x + qv[i][o + 1] * outQ[i].y + qv[i][o + 2] * outQ[i].z + qv[i][o + 3] * outQ[i].w;
        if (dot < 0) outQ[i].set(-outQ[i].x, -outQ[i].y, -outQ[i].z, -outQ[i].w);
      }
      outQ[i].toArray(qv[i], s * 4);
    }
    outP[iRoot].toArray(pv.root, s * 3);
    outP[iPelvis].toArray(pv.pelvis, s * 3);
  }
  const tracks = [];
  for (let i = 0; i < n; i++) tracks.push(new THREE.QuaternionKeyframeTrack(`${solver.names[i]}.quaternion`, times, qv[i]));
  tracks.push(new THREE.VectorKeyframeTrack('root.position', times, pv.root));
  tracks.push(new THREE.VectorKeyframeTrack('pelvis.position', times, pv.pelvis));
  const clip = new THREE.AnimationClip(name, length, tracks);
  clip.userData = { loop };
  return clip;
}

let cache = null;

/** Applique sur un modèle les valeurs des pistes constantes retirées des animations. */
export function applyStaticPose(model, staticPose) {
  for (const name in staticPose) {
    const [node, prop] = name.split('.');
    const o = model.getObjectByName(node);
    if (o) o[prop].fromArray(staticPose[name]);
  }
}

/** Construit toutes les animations (une fois). */
export function buildLibrary(bones, fist) {
  if (cache) return cache;
  const t0 = performance.now();
  const s = new PoseSolver(bones, fist);
  const clips = {};
  const add = (name, keys, length, loop = false) => (clips[name] = makeClip(s, name, keys, length, loop));
  const g = A.guard();
  const gr = A.grip();
  const g2 = A.m(g, { hips: [g.hips[0], g.hips[1] - 0.012, g.hips[2]], spine: [13, 0, 0] });
  const gr2 = A.m(gr, { hips: [gr.hips[0], gr.hips[1] - 0.012, gr.hips[2]], spine: [16, 0, 0] });
  add('guard', [[0, g], [1.2, g2], [2.4, g]], 2.4, true);
  add('grip_idle', [[0, gr], [1.0, gr2], [2.0, gr]], 2.0, true);
  add('stand', [[0, A.stand()], [1, A.stand()]], 1, true);
  add('defend', [[0, A.defend()], [1, A.defend()]], 1, true);
  const dirs = { fwd: [0, 1], back: [0, -1], left: [1, 0], right: [-1, 0] };
  for (const d in dirs) {
    const sp = d === 'left' || d === 'right' ? 0.62 : 0.8;
    add('walk_' + d, A.walk(g, dirs[d], sp, 0.6), 0.6, true);
    add('gwalk_' + d, A.walk(gr, dirs[d], sp * 0.8, 0.7), 0.7, true);
  }
  // projections + variantes de chute
  for (const id in THROWS) {
    const tk = THROWS[id][0]();
    const last = tk[tk.length - 1];
    add(id + '_tori', tk, last[0]);
    ENDS[id + '_tori'] = { pos: last[1].root_pos || [0, 0, 0], yaw: (last[1].root_rot || [0, 0, 0])[1] };
    const uk = THROWS[id][1]();
    const ul = uk.keys[uk.keys.length - 1][0];
    for (const res in LAND) {
      const nm = ukeAnim(id, res);
      add(nm, variant(uk.keys, res), ul);
      ENDS[nm] = uk.end;
    }
  }
  ENDS.getup = { pos: A.GETUP_END, yaw: 0 };
  add('down', [[0, A.lying()], [1, A.lying()]], 1, true);
  add('getup', A.getup(), 1.4);
  add('rei', A.rei(), 2.6);
  add('victory', A.victory(), 1.7, true);
  add('defeat', A.defeat(), 2.0);
  add('attack_blocked', A.attackBlocked(), 1.1);
  add('defend_block', A.defendBlock(), 1.1);
  add('pin_tori', A.pinTori(), 1.6, true);
  add('pinned_uke', A.pinnedUke(), 0.9, true);
  // arbitre
  const rs = A.refStand();
  add('ref_idle', [[0, rs], [1.5, A.m(rs, { spine: [3, 0, 0] })], [3, rs]], 3, true);
  for (const d in dirs) add('rwalk_' + d, A.walk(rs, dirs[d], d === 'left' || d === 'right' ? 0.9 : 1.1, 0.7), 0.7, true);
  const gs = A.refGestures();
  for (const k in gs) add(k, gs[k], gs[k][gs[k].length - 1][0]);
  add('ref_osaekomi', A.refOsaekomi(), 1.6, true);
  add('ref_toketa', A.refToketa(), 1.4);
  // Pistes constantes dans TOUTES les animations (les doigts, fermés en permanence) :
  // inutile de les réévaluer à chaque image. On les retire et on applique leur valeur
  // une fois pour toutes sur le squelette (voir applyStaticPose).
  const staticPose = {};
  const first = Object.values(clips)[0];
  let removed = 0;
  for (const tr of first.tracks) {
    const v0 = tr.values.slice(0, tr.getValueSize());
    let constant = true;
    for (const c of Object.values(clips)) {
      const t = c.tracks.find((x) => x.name === tr.name);
      for (let i = 0; i < t.values.length && constant; i++) if (Math.abs(t.values[i] - v0[i % v0.length]) > 1e-5) constant = false;
      if (!constant) break;
    }
    if (constant) staticPose[tr.name] = Array.from(v0);
  }
  for (const c of Object.values(clips)) {
    const before = c.tracks.length;
    c.tracks = c.tracks.filter((t) => !(t.name in staticPose));
    removed += before - c.tracks.length;
  }
  cache = { clips, staticPose, ms: performance.now() - t0 };
  console.info(`[Anims] ${Object.keys(clips).length} animations générées en ${cache.ms.toFixed(0)} ms · ${Object.keys(staticPose).length} pistes constantes retirées par animation`);
  return cache;
}
