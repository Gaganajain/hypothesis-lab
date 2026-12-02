import assert from 'node:assert/strict';
import test from 'node:test';
import { quantitativeProfiles } from './quantitative.mjs';

const [math, stats, computing] = quantitativeProfiles;

function passes(profile, scenario) {
  const points = profile.points(scenario);
  return profile.candidates.map((_, candidate) => points.every(x =>
    Math.abs(profile.predict(x, scenario)[candidate] - profile.reference(x, scenario)) <= profile.metric.limit
  ));
}

test('coin search reproduces hand-counted minima and the smallest greedy counterexample', () => {
  assert.equal(math.reference(10, 'base'), 1);
  assert.deepEqual(math.points('stress').map(x => math.reference(x, 'stress')), [
    1, 2, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3,
  ]);
  const firstMiss = math.points('stress').find(x => math.predict(x, 'stress')[0] !== math.reference(x, 'stress'));
  assert.equal(firstMiss, 6);
  assert.deepEqual(math.predict(6, 'stress'), [3, 2]);
  assert.deepEqual(passes(math, 'base'), [true, true]);
  assert.deepEqual(passes(math, 'stress'), [false, true]);
});

test('the rare-event correction stays within one percentage point after prevalence changes', () => {
  // Four trials with a 1/5 event probability yield 4^4 zero-event outcomes among 5^4 equally likely outcomes.
  assert.ok(Math.abs(stats.reference(4, 'stress') - 256 / 625) < 1e-12);
  assert.ok(Math.abs(stats.reference(2, 'base') - 0.9801) < 1e-12);
  const [poisson, corrected] = stats.predict(4, 'stress');
  assert.ok(Math.abs(poisson - 0.44932896411722156) < 1e-12);
  assert.ok(Math.abs(corrected - 0.4147829116815814) < 1e-12);
  assert.deepEqual(passes(stats, 'base'), [true, true]);
  assert.deepEqual(passes(stats, 'stress'), [false, true]);
});

test('counted searches expose the extra probe on a power-of-two boundary', () => {
  assert.deepEqual([1, 2, 3, 4, 5, 7, 8, 9].map(n => computing.reference(n, 'base')), [1, 2, 2, 3, 3, 3, 4, 4]);
  assert.deepEqual(computing.predict(7, 'base'), [3, 3]);
  assert.deepEqual(computing.predict(8, 'stress'), [3, 4]);
  assert.equal(computing.reference(128, 'stress'), 8);
  assert.deepEqual(passes(computing, 'base'), [true, true]);
  assert.deepEqual(passes(computing, 'stress'), [false, true]);
});
