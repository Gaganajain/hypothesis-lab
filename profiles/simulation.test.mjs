import assert from 'node:assert/strict';
import test from 'node:test';
import { ANGLES, lockRun } from '../engine.mjs';
import { findProfile, profiles } from './catalog.mjs';
import { calculateTrial } from './simulation.mjs';

test('each researcher explores real inputs in both conditions, including the astronomy table', async () => {
  for (const profile of profiles) {
    for (const scenario of ['base', 'stress']) {
      const x = profile.points(scenario).at(-1);
      const trial = await calculateTrial(profile, { scenario, x });
      assert.deepEqual(trial.values, profile.predict(x, scenario));
      assert.equal(trial.reference, await profile.reference(x, scenario));
      assert.equal(trial.labels.length, profile.candidates.length);
    }
  }
  const astronomy = findProfile('astronomer');
  await assert.rejects(calculateTrial(astronomy, { scenario: 'stress', x: 29 }), /available input/);
  await assert.rejects(calculateTrial(astronomy, { scenario: 'custom', x: 29 }), /listed test condition/);
});

test('changing denominations recalculates the predictions and leaves the previous trial intact', async () => {
  const math = findProfile('mathematician');
  const baseline = await calculateTrial(math, { scenario: 'base', x: 6 });
  const pressure = await calculateTrial(math, { scenario: 'stress', x: 6 });
  assert.deepEqual(baseline.values, [2, 2]);
  assert.deepEqual(pressure.values, [3, 2]);
  assert.equal(baseline.reference, 2);
  assert.equal(pressure.reference, 2);
});

test('custom pendulum conditions preserve model selection, CSV provenance and the locked protocol', async () => {
  const physicist = findProfile('experimental-physicist');
  const original = lockRun({ length: 0.8, gravity: 4, angles: ANGLES, modelIds: ['constant', 'ideal'] });
  const before = JSON.stringify(original);
  const context = { run: original, source: 'Local CSV', rows: [{ angle: 75, period: 2.345 }] };
  const trial = await calculateTrial(physicist, { scenario: 'custom', x: 75, length: 0.4, gravity: 4 }, context);
  const index = original.angles.indexOf(75);
  assert.deepEqual(trial.labels, ['Constant period', 'Full ideal model']);
  trial.values.forEach((value, modelIndex) => {
    const locked = original.predictions[original.modelIds[modelIndex]][index];
    assert.ok(Math.abs(value - locked / Math.SQRT2) < 1e-12);
  });
  assert.equal(trial.reference, 2.345);
  assert.match(trial.evidence, /Local CSV/);
  assert.equal(JSON.stringify(original), before);

  const absent = await calculateTrial(physicist, { scenario: 'base', x: 75 }, { source: 'Local CSV' });
  assert.equal(absent.reference, null);
  const paper = await calculateTrial(physicist, { scenario: 'custom', x: 75, length: 0.4, gravity: 4 });
  assert.equal(paper.reference, 1.557);
  assert.match(paper.evidence, /0.500 m/);
  await assert.rejects(calculateTrial(physicist, { scenario: 'custom', x: 75, length: 0, gravity: 4 }), /positive finite/);
});
