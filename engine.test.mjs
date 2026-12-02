import test from 'node:test';
import assert from 'node:assert/strict';
import { ANGLES, SCORED_ANGLES, MODELS, lockRun, scoreRun } from './engine.mjs';
import { MEASUREMENTS, SOURCE } from './measurements.mjs';

const published = { length: 0.5, gravity: 9.78 };
const near = (value, expected, delta) =>
  assert.ok(Math.abs(value - expected) <= delta, `${value} differs from ${expected} by more than ${delta}`);

test('Table 2 covers the 19 printed angles with traceable, one-based data rows', () => {
  assert.equal(MEASUREMENTS.length, 19);
  assert.equal(ANGLES[0], 1);
  assert.deepEqual(MEASUREMENTS.map(row => row.angle), ANGLES);
  assert.equal(SOURCE.doi, '10.55905/cuadv15n12-137');
  assert.ok(MEASUREMENTS.every((row, i) => row.row === i + 1 && row.sourceId === SOURCE.id));
  assert.deepEqual(MEASUREMENTS.slice(-7).map(row => row.period), [1.512, 1.524, 1.549, 1.557, 1.589, 1.621, 1.641]);
});

test('each lock freezes the selected predictions before any measurements are passed in', () => {
  const angles = [...ANGLES];
  const modelIds = ['constant', 'quadratic'];
  const run = lockRun({ ...published, angles, modelIds });
  angles.pop();
  modelIds.reverse();
  assert.deepEqual(run.angles, ANGLES);
  assert.deepEqual(run.modelIds, ['constant', 'quadratic']);
  assert.throws(() => { run.predictions.constant[0] = 1; }, TypeError);
  assert.throws(() => { run.length = 0.495; }, TypeError);
  assert.equal('measurements' in run, false);
  assert.deepEqual(Object.keys(run.predictions), run.modelIds);
  assert.deepEqual(run.scoredAngles, [60, 65, 70, 75, 80, 85, 90]);
});

test('the seven high-angle observations reproduce the published-case benchmark at 2%', () => {
  const scores = scoreRun(lockRun(published), MEASUREMENTS);
  assert.deepEqual(scores.map(s => s.id), MODELS.map(m => m.id));
  assert.deepEqual(scores.map(s => s.within), [0, 7, 5]);
  assert.deepEqual(scores.map(s => s.pass), [false, true, false]);
  assert.deepEqual(scores.map(s => s.worstAngle), [90, 75, 90]);
  scores.forEach((s, i) => {
    assert.equal(s.total, 7);
    assert.deepEqual(s.points.map(p => p.angle), SCORED_ANGLES);
    near(s.rmseMs, [156.33, 8.22, 25.38][i], 0.005);
    near(s.worstPct, [13.426, 1.016, 2.187][i], 0.0005);
  });
  assert.ok(scores[0].points.every(p => p.signedPct < 0));
  assert.deepEqual(scoreRun(lockRun(published), [...MEASUREMENTS].reverse()), scores);
});

test('tightening the tolerance re-scores the identical lock and tests unrounded errors', () => {
  const run = lockRun(published);
  const before = JSON.stringify(run);
  const scores = scoreRun(run, MEASUREMENTS, 1);
  assert.deepEqual(scores.map(s => s.within), [0, 6, 1]);
  assert.deepEqual(scores.map(s => s.pass), [false, false, false]);
  const borderline = scores[1].points.find(p => p.angle === 75);
  assert.equal(borderline.observed, 1.557);
  near(borderline.predicted, 1.57282057, 1e-8);
  near(1000 * (borderline.predicted / 1.01 - borderline.observed), 0.248, 0.001);
  assert.equal(scoreRun(run, MEASUREMENTS, 1.016)[1].pass, false);
  assert.equal(scoreRun(run, MEASUREMENTS, scores[1].worstPct)[1].pass, true);
  assert.equal(JSON.stringify(run), before);
});

test('a length fork recomputes all curves and keeps the original reproducible', () => {
  const original = lockRun(published);
  const before = scoreRun(original, MEASUREMENTS);
  const child = lockRun({ ...published, length: 0.495, parentId: original.id });
  const scores = scoreRun(child, MEASUREMENTS);
  assert.equal(child.parentId, original.id);
  assert.notEqual(child.id, original.id);
  for (const id of child.modelIds) {
    child.predictions[id].forEach((t, i) => near(t / original.predictions[id][i], Math.sqrt(0.495 / 0.5), 1e-14));
  }
  assert.deepEqual(scores.map(s => s.within), [0, 7, 7]);
  assert.deepEqual(scores.map(s => s.pass), [false, true, true]);
  scores.forEach((s, i) => near(s.worstPct, [13.860, 0.802, 1.674][i], 0.0005));
  assert.deepEqual(scoreRun(original, MEASUREMENTS), before);
});

test('new sessions and irrelevant identity fields make identical predictions and decisions', () => {
  const identities = [
    {},
    { researcher: 'Researcher A', age: 26, gender: 'woman', region: 'A', disability: 'declared' },
    { researcher: 'Researcher B', age: 68, gender: 'man', region: 'B', disability: 'undeclared' },
    { caste: 'group A', religion: 'belief A', race: 'group A' },
    { caste: 'group B', religion: 'belief B', race: 'group B' },
  ];
  const [reference, ...runs] = identities.map(identity => lockRun({ ...published, ...identity }));
  for (const run of runs) {
    assert.notEqual(run.id, reference.id);
    assert.equal(run.parentId, null);
    assert.equal('researcher' in run, false);
    assert.deepEqual(run.modelIds, reference.modelIds);
    assert.deepEqual(run.predictions, reference.predictions);
    assert.deepEqual(scoreRun(run, MEASUREMENTS), scoreRun(reference, MEASUREMENTS));
  }
});

test('invalid SI inputs, missing rows, duplicate angles and unsupported models stop scoring', () => {
  for (const override of [
    { length: 0 }, { length: '50' }, { gravity: NaN }, { tolerance: -1 }, { tolerance: Infinity },
    { angles: ANGLES.slice(0, -1) }, { angles: [...ANGLES, 90] }, { angles: [null, ...ANGLES] },
    { modelIds: [] }, { modelIds: ['quadratic'] }, { modelIds: ['constant', 'unknown'] },
    { modelIds: ['constant', 'constant'] }, { modelIds: ['constant', '__proto__'] },
  ]) {
    assert.throws(() => lockRun({ ...published, ...override }));
  }
  const run = lockRun(published);
  assert.throws(() => scoreRun(run, MEASUREMENTS, NaN));
  assert.throws(() => scoreRun(run, MEASUREMENTS.slice(1)));
  for (const row of [{ angle: 90, period: 0 }, { angle: 75, period: 1 }, { angle: 90, period: null }]) {
    assert.throws(() => scoreRun(run, [...MEASUREMENTS.slice(0, -1), row]));
  }
});
