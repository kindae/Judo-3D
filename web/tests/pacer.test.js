// Tests unitaires du régulateur de cadence (node --test).
import test from 'node:test';
import assert from 'node:assert/strict';
import { FramePacer, baseDivisor, snapRefresh, legacyLimiter } from '../src/engine/pacer.js';

/** Simule un écran à `hz` pendant `seconds` ; retourne les instants des images rendues. */
function simulate(pacer, hz, seconds, { jitter = 0, workMs = 2, onFrame } = {}) {
  const period = 1000 / hz;
  const rendered = [];
  let seed = 1;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 2;
  for (let i = 1; i <= hz * seconds; i++) {
    const now = i * period + rnd() * jitter;
    const dt = pacer.tick ? pacer.tick(now) : pacer(now);
    if (dt > 0) {
      rendered.push(now);
      const w = typeof workMs === 'function' ? workMs(now) : workMs;
      const prev = rendered.length > 1 ? now - rendered[rendered.length - 2] : period;
      if (pacer.report) pacer.report(now, w, prev);
      if (onFrame) onFrame(now, dt);
    }
  }
  return rendered;
}

function stats(times, skipSeconds = 1) {
  const t = times.filter((x) => x > skipSeconds * 1000);
  const d = t.slice(1).map((x, i) => x - t[i]);
  const mean = d.reduce((a, b) => a + b, 0) / d.length;
  const sd = Math.sqrt(d.reduce((a, b) => a + (b - mean) ** 2, 0) / d.length);
  return { fps: 1000 / mean, mean, sd, min: Math.min(...d), max: Math.max(...d) };
}

test('fréquences d\'écran courantes reconnues', () => {
  assert.equal(snapRefresh(59.94), 60);
  assert.equal(snapRefresh(143.9), 144);
  assert.equal(snapRefresh(89.5), 90);
  assert.equal(snapRefresh(74.8), 75);
});

test('diviseurs : cadence régulière proche du plafond', () => {
  assert.equal(baseDivisor(60, 60), 1);
  assert.equal(baseDivisor(120, 60), 2);
  assert.equal(baseDivisor(144, 60), 2); // 72 img/s
  assert.equal(baseDivisor(90, 60), 1); // 90 img/s plutôt que 45
  assert.equal(baseDivisor(75, 60), 1);
  assert.equal(baseDivisor(60, 30), 2);
  assert.equal(baseDivisor(144, Infinity), 1);
});

test('ancienne limite fixe : 37,5 img/s à 75 Hz et 48 img/s à 144 Hz (le défaut corrigé)', () => {
  assert.ok(Math.abs(stats(simulate(legacyLimiter(60), 75, 5)).fps - 37.5) < 0.5);
  assert.ok(Math.abs(stats(simulate(legacyLimiter(60), 144, 5)).fps - 48) < 0.5);
});

for (const hz of [60, 75, 90, 120, 144, 165, 240]) {
  test(`ordinateur ${hz} Hz : toute la fréquence, intervalles réguliers`, () => {
    const s = stats(simulate(new FramePacer({ capFps: Infinity }), hz, 5, { jitter: 0.4 }));
    assert.ok(Math.abs(s.fps - hz) / hz < 0.02, `img/s ${s.fps}`);
    assert.ok(s.max - s.min < 1000 / hz, `écart ${s.max - s.min}`);
  });
}

for (const [hz, want] of [[60, 60], [75, 75], [90, 90], [120, 60], [144, 72]]) {
  test(`téléphone ${hz} Hz plafonné à 60 : ${want} img/s réguliers`, () => {
    const s = stats(simulate(new FramePacer({ capFps: 60 }), hz, 5, { jitter: 0.4 }));
    assert.ok(Math.abs(s.fps - want) / want < 0.02, `img/s ${s.fps}`);
    assert.ok(s.sd < 1.0, `écart-type ${s.sd}`);
  });
}

test('économie d\'énergie : 30 img/s réguliers à 60 et 120 Hz', () => {
  for (const hz of [60, 120]) {
    const s = stats(simulate(new FramePacer({ capFps: 30 }), hz, 5));
    assert.ok(Math.abs(s.fps - 30) < 0.6, `${hz} Hz : ${s.fps}`);
  }
});

test('appareil trop lent : descend à une cadence régulière inférieure', () => {
  // travail de 22 ms par image sur un écran 60 Hz : 60 img/s impossible -> 30 img/s
  const p = new FramePacer({ capFps: 60 });
  const times = simulate(p, 60, 8, { workMs: 22 });
  assert.equal(p.targetFps(), 30);
  const s = stats(times, 4);
  assert.ok(Math.abs(s.fps - 30) < 0.6, `img/s ${s.fps}`);
});

test('la marge revient : remonte à la cadence supérieure', () => {
  const p = new FramePacer({ capFps: 60 });
  simulate(p, 60, 20, { workMs: (t) => (t < 6000 ? 22 : 4) });
  assert.equal(p.targetFps(), 60);
});

test('pas simulé quantifié sur la période de l\'écran', () => {
  const p = new FramePacer({ capFps: 60 });
  const dts = [];
  simulate(p, 120, 3, { jitter: 0.5, onFrame: (t, dt) => t > 1000 && dts.push(dt) });
  for (const d of dts) assert.ok(Math.abs(d - 1000 / 60) < 0.01, `pas ${d}`);
});

test('une image isolée très longue (réallocation, ramasse-miettes) ne fait pas chuter la cadence', () => {
  const p = new FramePacer({ capFps: 60 });
  // écran 60 Hz, travail léger, mais une image de 800 ms à t = 3 s
  const period = 1000 / 60;
  let t = 0;
  let last = 0;
  for (let i = 0; i < 60 * 8; i++) {
    t += period;
    if (Math.abs(t - 3000) < period / 2) t += 800;
    if (p.tick(t)) {
      p.report(t, 3, last ? t - last : period);
      last = t;
    }
  }
  assert.equal(p.targetFps(), 60);
});
