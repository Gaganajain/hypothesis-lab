import test from 'node:test';
import assert from 'node:assert/strict';
import { profiles } from '../profiles/catalog.mjs';
import { hasInstrument, loadInstrument, loadScene } from './registry.mjs';
import { initialParams, updateParams, pinTrial } from './trials.mjs';

test('Every profile has a dedicated scene and a replayable numerical apparatus', async t => {
  assert.equal(new Set(profiles.map(profile => profile.id)).size, 10);
  for (const { id } of profiles) {
    await t.test(id, async () => {
      assert.ok(hasInstrument(id));
      const [instrument, build] = await Promise.all([loadInstrument(id), loadScene(id)]);
      assert.equal(typeof build, 'function');
      const params = updateParams(instrument, initialParams(instrument), {});
      const prepared = instrument.prepare?.(params);
      const end = instrument.duration(params, prepared);
      assert.ok(Number.isFinite(end) && end >= 0);
      const first = instrument.sample(params, end, prepared);
      assert.ok(first.metrics.length >= 2);
      for (const reading of first.metrics) {
        assert.ok(reading.label && reading.value !== undefined);
        if (typeof reading.value === 'number') assert.ok(Number.isFinite(reading.value));
      }
      const saved = pinTrial(id, instrument, params, first, end, null);
      const replay = instrument.sample(saved.params, end, instrument.prepare?.(saved.params));
      assert.deepEqual(replay.metrics, first.metrics);
      assert.ok(saved.evidence && instrument.hint && instrument.actionLabel);
    });
  }
  assert.equal(hasInstrument('unknown-profile'), false);
  assert.throws(() => loadScene('unknown-profile'), RangeError);
});
