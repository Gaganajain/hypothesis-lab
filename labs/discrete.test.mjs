import assert from 'node:assert/strict';
import test from 'node:test';
import coinLab from './instruments/mathematician.mjs';
import batchLab from './instruments/statistician.mjs';
import searchLab from './instruments/computer-scientist.mjs';
import { initialParams, pinTrial, updateParams } from './trials.mjs';
import { binarySearchTrace, enumerateMinimumChange, largestFirstChange, worstSearchProbes } from '../profiles/quantitative.mjs';

const reading = (sample, label) => sample.metrics.find(metric => metric.label === label).value;
function action(lab, params, label) {
  const { patch } = lab.actions(params).find(item => item.label === label);
  return updateParams(lab, params, typeof patch === 'function' ? patch(params) : patch);
}

test('the manual, largest-first and enumerated trays retain separate combinations', () => {
  const base = initialParams(coinLab);
  assert.deepEqual(coinLab.prepare(base).greedy, [5, 1]);
  let p = action(coinLab, base, 'Load 1 / 3 / 4');
  p = action(coinLab, action(coinLab, p, 'Add 3-unit coin'), 'Add 3-unit coin');
  const run = coinLab.prepare(p);
  assert.deepEqual(run.exact, [3, 3]);
  for (const [step, expected] of [[], [4], [4, 1], [4, 1, 1]].entries()) {
    assert.deepEqual(coinLab.sample(p, step * coinLab.step(p), run).greedy, expected);
  }
  const final = coinLab.sample(p, coinLab.duration(p, run), run);
  assert.deepEqual(final.tray, [3, 3]);
  assert.equal(reading(final, 'Tray value'), 6);
  assert.equal(reading(final, 'Remainder'), 0);
  assert.equal(reading(final, 'Largest-first coins issued'), 3);
  assert.equal(reading(final, 'Exact minimum'), 2);
  const pin = pinTrial('mathematician', coinLab, p, final, coinLab.duration(p, run), null);
  const over = action(coinLab, p, 'Add 4-unit coin');
  assert.equal(reading(coinLab.sample(over, 0), 'Remainder'), -4);
  const undone = action(coinLab, over, 'Undo last coin');
  assert.deepEqual(undone.tray, pin.params.tray);
  assert.throws(() => updateParams(coinLab, p, { middle: 4 }), /distinct/);
  assert.deepEqual(p.tray, [3, 3]);
  assert.equal(reading(coinLab.sample(action(coinLab, p, 'Empty my tray'), 0), 'Remainder'), 6);
  assert.deepEqual(initialParams(coinLab).tray, []);
});

test('enumerated witnesses reach every supported target and match an independent minimum recurrence', () => {
  for (let mid = 2; mid < 20; mid++) {
    for (let high = mid + 1; high <= 20; high++) {
      const denoms = [1, mid, high];
      const best = [0];
      for (let target = 1; target <= 64; target++) {
        best[target] = 1 + Math.min(...denoms.filter(c => c <= target).map(c => best[target - c]));
        const answer = enumerateMinimumChange(target, denoms);
        assert.equal(answer.length, best[target]);
        assert.equal(answer.reduce((total, coin) => total + coin, 0), target);
        assert.equal(largestFirstChange(target, denoms).reduce((total, coin) => total + coin, 0), target);
      }
    }
  }
});

test('one step takes one full Bernoulli batch and the exact comparison uses the independent binomial law', () => {
  const p = updateParams(batchLab, initialParams(batchLab), { seed: 1, batches: 3 });
  const data = batchLab.prepare(p);
  assert.equal(batchLab.sample(p, 0, data).fraction, null);
  const first = batchLab.sample(p, batchLab.step(p), data);
  assert.deepEqual([...first.last], [1, 1, 0, 0, 0, 1, 0, 0, 0, 0]);
  assert.equal(reading(first, 'Events in latest batch'), 3);
  assert.equal(first.completed, 1);
  assert.equal(first.fraction, 0);
  assert.ok(Math.abs(first.exact - 0.1073741824) < 1e-12);
  const rare = updateParams(batchLab, p, { probability: 0.01 });
  assert.ok(Math.abs(batchLab.sample(rare, 0).exact - 0.9043820750088044) < 1e-12);
});

test('seeded sampling reproduces the prefix, the full collection and a pinned replay', () => {
  const p = initialParams(batchLab);
  const data = batchLab.prepare(p);
  const shorter = updateParams(batchLab, p, { batches: 17 });
  assert.deepEqual(data.outcomes.slice(0, 170), batchLab.prepare(shorter).outcomes);
  assert.notDeepEqual(data.outcomes, batchLab.prepare({ ...p, seed: p.seed + 1 }).outcomes);
  let zeroCount = 0;
  for (let b = 1; b <= p.batches; b++) {
    const sample = batchLab.sample(p, b * batchLab.step(p), data);
    if (!sample.last.some(Boolean)) zeroCount++;
    assert.equal(sample.fraction, zeroCount / b);
  }
  const t = batchLab.duration(p);
  const end = batchLab.sample(p, t, data);
  assert.equal(zeroCount, 35);
  assert.equal(end.completed, 300);
  const saved = pinTrial('statistician', batchLab, p, end, t, null);
  assert.deepEqual(batchLab.sample(saved.params, saved.time).metrics, saved.metrics);
  assert.equal(batchLab.sample(p, t + 2).completed, 300);
});

test('each probe uses the current inclusive bounds and retracts the discarded keys', () => {
  const p = initialParams(searchLab);
  const run = searchLab.prepare(p);
  const expected = [[null, 0, 7], [3, 4, 7], [5, 6, 7], [6, 7, 7], [7, 7, 7]];
  for (const [step, state] of expected.entries()) {
    const s = searchLab.sample(p, step * searchLab.step(p), run);
    assert.deepEqual([s.middle, s.low, s.high], state);
    assert.equal(s.probes, step);
    assert.equal(s.found, step === 4);
  }
  assert.deepEqual(run.trace.map(probe => probe.middle), [3, 5, 6, 7]);
  assert.equal(run.maximum, null);
  const measured = action(searchLab, updateParams(searchLab, p, { target: 3 }), 'All targets');
  const selected = searchLab.sample(measured, searchLab.duration(measured));
  assert.equal(reading(selected, 'Selected lookup count'), 1);
  assert.equal(reading(selected, 'All-target maximum'), 4);
  const smaller = updateParams(searchLab, action(searchLab, p, 'All targets'), { size: 7 });
  assert.equal(smaller.target, 6);
  assert.equal(searchLab.prepare(smaller).maximum, 3);
  assert.throws(() => updateParams(searchLab, smaller, { target: 7 }), /0 to 6/);
});

test('every rack key is found and the independently measured maxima match the comparison-tree bound', () => {
  for (let size = 2; size <= 128; size++) {
    assert.equal(worstSearchProbes(size), 1 + Math.floor(Math.log2(size)));
    for (let target = 0; target < size; target++) {
      const trace = binarySearchTrace(size, target);
      assert.equal(trace.at(-1).middle, target);
      for (const { low, high, middle } of trace) {
        assert.ok(target >= low && target <= high);
        assert.equal(middle, Math.floor((low + high) / 2));
      }
    }
  }
});
