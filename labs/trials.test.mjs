import test from 'node:test';
import assert from 'node:assert/strict';
import { initialParams, updateParams, pinTrial } from './trials.mjs';

const lab = { inputs: [{key:'length', label:'Length', min:.25, max:1.5, step:.005, value:.5}], defaults:{ tray:[] } };
test('trial presets stay independent and a pin survives later edits', () => {
  const a = initialParams(lab);
  const b = updateParams(lab, a, {length:.495});
  const result = { metrics:[{label:'Period', value:1.42, unit:'s', digits:3}] };
  const snap = pinTrial('pendulum', lab, a, result, 2, null);
  a.tray.push(2);
  result.metrics[0].value = 9;
  assert.equal(snap.params.length, .5);
  assert.equal(b.length,.495);
  assert.deepEqual(snap.params.tray,[]);
  assert.equal(snap.metrics[0].value,1.42);
  assert.deepEqual(initialParams(lab).tray,[]);
});
test('unsupported or nonfinite input cannot mutate the apparatus', () => {
  const p=initialParams(lab);
  for(const length of [0, Infinity, NaN]) assert.throws(()=>updateParams(lab,p,{length}));
  assert.equal(p.length,.5);
});
