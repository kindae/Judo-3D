// Tests unitaires de la qualité automatique (node --test).
import test from 'node:test';
import assert from 'node:assert/strict';
import { AutoQuality } from '../src/engine/autoquality.js';

/**
 * Appareil simulé : durée d'une image = fixe + coût des pixels x échelle².
 * La cadence visée est 60 img/s (16,7 ms) ; une image trop longue manque un
 * rafraîchissement et arrive avec l'intervalle suivant.
 */
function run(aq, seconds, cost) {
  const target = 1000 / 60;
  let t = 0;
  const scales = [];
  while (t < seconds * 1000) {
    const c = typeof cost === 'function' ? cost(t) : cost;
    const work = c.fixed + c.pixels * aq.scale * aq.scale;
    const frame = Math.ceil(work / target - 1e-9) * target;
    t += frame;
    aq.update(t, frame, target);
    scales.push(aq.scale);
  }
  return scales;
}

test('appareil assez rapide : la résolution ne baisse jamais', () => {
  const aq = new AutoQuality();
  const s = run(aq, 30, { fixed: 4, pixels: 9 });
  assert.equal(Math.min(...s), 1);
});

test('appareil trop lent : baisse jusqu\'à la plus haute résolution qui tient 60 img/s', () => {
  const aq = new AutoQuality();
  run(aq, 30, { fixed: 6, pixels: 16 }); // 22 ms à pleine résolution
  // 6 + 16 x s² <= 16,7 -> s <= 0,82
  assert.ok(aq.scale <= 0.82, `échelle ${aq.scale}`);
  assert.ok(aq.scale >= 0.65, `ne descend pas plus que nécessaire : ${aq.scale}`);
});

test('un seul changement de résolution suffit pour atteindre la bonne échelle', () => {
  const aq = new AutoQuality();
  const s = run(aq, 6, { fixed: 6, pixels: 40 }); // 46 ms à pleine résolution
  let changes = 0;
  for (let i = 1; i < s.length; i++) if (s[i] !== s[i - 1]) changes++;
  assert.ok(changes <= 2, `changements : ${changes}`);
  assert.ok(aq.scale < 0.65);
});

test('ne descend jamais sous le minimum', () => {
  const aq = new AutoQuality({ min: 0.55 });
  run(aq, 30, { fixed: 40, pixels: 40 });
  assert.equal(aq.scale, 0.55);
  assert.ok(aq.atMinimum());
});

test('la charge diminue : remonte jusqu\'à la pleine résolution', () => {
  const aq = new AutoQuality();
  run(aq, 90, (t) => (t < 15000 ? { fixed: 6, pixels: 16 } : { fixed: 3, pixels: 8 }));
  assert.equal(aq.scale, 1);
});

test('essai à la hausse raté : retour en arrière et attente plus longue', () => {
  const aq = new AutoQuality();
  const s = run(aq, 120, { fixed: 6, pixels: 16 });
  // pas d'oscillation permanente : peu de changements sur 2 minutes
  let changes = 0;
  for (let i = 1; i < s.length; i++) if (s[i] !== s[i - 1]) changes++;
  assert.ok(changes <= 10, `changements : ${changes}`);
  assert.ok(aq.failures >= 1);
});
