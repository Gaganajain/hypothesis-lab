import assert from 'node:assert/strict';
import test from 'node:test';
import { lockRun, scoreRun, SCORED_ANGLES } from '../engine.mjs';
import { findProfile, profiles } from './catalog.mjs';
import { lockProfile, revealProfile } from './runner.mjs';

const profileIds = [
  'mathematician', 'experimental-physicist', 'astronomer', 'mechanical-engineer', 'electrical-engineer',
  'signal-processing-engineer', 'statistician', 'computer-scientist', 'climate-scientist', 'materials-scientist',
];

test('all ten catalog entries execute distinct baseline and stress experiments', async () => {
  assert.deepEqual(profiles.map(profile => profile.id).sort(), [...profileIds].sort());
  assert.equal(new Set(profiles.map(profile => profile.role)).size, profileIds.length);
  for (const profile of profiles) {
    assert.equal(findProfile(profile.id), profile);
    const runs = [];
    for (const scenario of ['base', 'stress']) {
      const result = await revealProfile(profile, lockProfile(profile, scenario));
      assert.deepEqual(result.rows.map(row => row.x), profile.points(scenario));
      assert.ok(result.rows.every(row => Number.isFinite(row.reference) && row.errors.every(Number.isFinite)));
      assert.deepEqual(result.scores.map(score => score.label), profile.candidates.map(candidate => candidate.label));
      for (const score of result.scores) {
        assert.equal(score.total, result.rows.length);
        assert.equal(score.pass, score.within === score.total);
        assert.equal(score.firstMiss === null, score.pass);
      }
      runs.push(result);
    }
    assert.notDeepEqual(runs[0].rows, runs[1].rows, `${profile.id} needs a numerically distinct stress test`);
    assert.ok(runs[1].scores.some(score => !score.pass), `${profile.id} needs a stress-test counterexample`);
  }
});

test('locking copies the grid, criterion and named predictions before the first reference lookup', async () => {
  const grid = [1, 2];
  const scratch = [0, 0];
  const predictedInputs = [];
  const revealedInputs = [];
  const fixture = {
    id: 'lock-test', scenarios: { base: {} }, metric: { type: 'absolute', limit: 0 },
    candidates: [{ label: 'Single', claim: 'y = x' }, { label: 'Double', claim: 'y = 2x' }],
    points: () => grid,
    predict(x) {
      predictedInputs.push(x);
      scratch[0] = x;
      scratch[1] = x * 2;
      return scratch;
    },
    async reference(x, scenario) {
      revealedInputs.push([x, scenario]);
      return 2 * x;
    },
  };

  const lock = lockProfile(fixture, 'base');
  assert.deepEqual(predictedInputs, [1, 2]);
  assert.deepEqual(revealedInputs, []);
  assert.ok(lock.rows.every(row => !Object.hasOwn(row, 'reference')));
  for (const node of [lock, lock.metric, lock.candidates, ...lock.candidates, lock.rows, ...lock.rows, ...lock.rows.map(row => row.predictions)]) {
    assert.ok(Object.isFrozen(node));
  }

  grid.splice(0, 2, 10, 20);
  scratch.fill(999);
  fixture.metric.limit = 999;
  fixture.candidates[0].label = 'Renamed';
  fixture.candidates[0].claim = 'A later claim';
  fixture.candidates.pop();
  fixture.predict = () => { throw new Error('Predictions were already locked'); };

  const result = await revealProfile(fixture, lock);
  assert.deepEqual(revealedInputs, [[1, 'base'], [2, 'base']]);
  assert.deepEqual(result.rows.map(row => [row.x, row.predictions, row.reference]), [[1, [1, 2], 2], [2, [2, 4], 4]]);
  assert.deepEqual(result.scores.map(score => [score.label, score.within, score.pass]), [['Single', 0, false], ['Double', 2, true]]);
  assert.equal(lock.candidates[0].claim, 'y = x');
  assert.equal(result.scores[0].firstMiss.x, 1);
  await assert.rejects(revealProfile({ ...fixture, id: 'different-researcher' }, lock), /different researcher/);
  assert.equal(revealedInputs.length, 2);
});

test('the physicist reproduces the original published-data scorer at both effective lengths', async () => {
  const physicist = findProfile('experimental-physicist');
  const baseline = lockProfile(physicist, 'base');
  const stress = lockProfile(physicist, 'stress');
  const { MEASUREMENTS } = await import('../measurements.mjs');
  const expectedPeriods = [1.512, 1.524, 1.549, 1.557, 1.589, 1.621, 1.641];
  for (const [lock, length, within] of [[baseline, 0.5, [0, 7, 5]], [stress, 0.495, [0, 7, 7]]]) {
    const original = lockRun({ length, gravity: 9.78 });
    const originalScores = scoreRun(original, MEASUREMENTS);
    const result = await revealProfile(physicist, lock);
    assert.deepEqual(result.rows.map(row => row.x), SCORED_ANGLES);
    assert.deepEqual(result.rows.map(row => row.reference), expectedPeriods);
    assert.deepEqual(result.scores.map(score => score.within), within);
    for (const [index, score] of result.scores.entries()) {
      const expected = originalScores[index];
      assert.deepEqual(result.rows.map(row => row.predictions[index]), expected.points.map(point => point.predicted));
      assert.equal(score.pass, expected.pass);
      assert.equal(score.worst, expected.worstPct);
      assert.equal(score.firstMiss?.x, expected.points.find(point => Math.abs(point.signedPct) > original.tolerance)?.angle);
    }
  }
});
