// Tests unitaires des règles de score (FIJ) et de la boutique.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Scoreboard } from '../src/game/scoreboard.js';
import { alignment, byId } from '../src/game/technique.js';

test('ippon : victoire immédiate', () => {
  const b = new Scoreboard();
  assert.equal(b.addScore(0, 'ippon'), 'IPPON !');
  assert.equal(b.winner, 0);
});

test('deux waza-ari = waza-ari-awasete-ippon', () => {
  const b = new Scoreboard();
  b.addScore(1, 'waza-ari');
  assert.equal(b.winner, -1);
  assert.equal(b.addScore(1, 'waza-ari'), 'WAZA-ARI-AWASETE-IPPON !');
  assert.equal(b.winner, 1);
});

test('les yuko ne s\'additionnent pas en waza-ari', () => {
  const b = new Scoreboard();
  for (let i = 0; i < 5; i++) b.addScore(0, 'yuko');
  b.addScore(1, 'waza-ari');
  assert.equal(b.winner, -1);
  b.timeLeft = 0;
  assert.equal(b.onTimeUp(), false);
  assert.equal(b.winner, 1, 'un waza-ari bat cinq yuko');
});

test('osaekomi : 5 s yuko, 10 s waza-ari, 20 s ippon ; golden score : 5 s', () => {
  const b = new Scoreboard();
  assert.equal(b.osaekomiResult(4.9), '');
  assert.equal(b.osaekomiResult(5), 'yuko');
  assert.equal(b.osaekomiResult(10), 'waza-ari');
  assert.equal(b.osaekomiResult(20), 'ippon');
  b.golden = true;
  assert.equal(b.osaekomiResult(5), 'yuko');
  assert.equal(b.osaekomiLimit(), 5);
});

test('3 shido = hansoku-make', () => {
  const b = new Scoreboard();
  b.addShido(0);
  b.addShido(0);
  assert.equal(b.addShido(0), 'HANSOKU-MAKE !');
  assert.equal(b.winner, 1);
});

test('égalité à la fin du temps : golden score, premier score gagnant', () => {
  const b = new Scoreboard();
  b.addScore(0, 'yuko');
  b.addScore(1, 'yuko');
  assert.equal(b.onTimeUp(), true);
  assert.equal(b.golden, true);
  b.addScore(1, 'yuko');
  assert.equal(b.winner, 1);
});

test('déséquilibre : O-soto-gari demande un uke en arrière, De-ashi marche des deux côtés', () => {
  const osoto = byId('o_soto_gari');
  assert.ok(alignment(osoto, [0, -0.8]) > 0.7);
  assert.equal(alignment(osoto, [0, 0.8]), 0);
  const deashi = byId('de_ashi_barai');
  assert.ok(Math.abs(alignment(deashi, [0.6, 0]) - alignment(deashi, [-0.6, 0])) < 1e-9);
});
