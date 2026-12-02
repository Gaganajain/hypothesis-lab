import test from 'node:test';
import assert from 'node:assert/strict';
import { oneSidedSpectrum } from '../profiles/engineering.mjs';
import { loadInstrument } from './registry.mjs';
import { initialParams, updateParams } from './trials.mjs';

const [mount, circuit, sampler] = await Promise.all(
  ['mechanical-engineer', 'electrical-engineer', 'signal-processing-engineer'].map(loadInstrument)
);

function trial(lab, patch = {}) {
  const params = updateParams(lab, initialParams(lab), patch);
  const prepared = lab.prepare(params);
  const duration = lab.duration(params, prepared);
  const read = time => lab.sample(params, time, prepared);
  return { params, duration, read, final: read(duration) };
}

function close(actual, expected, tolerance = 1e-10) {
  assert.ok(Math.abs(actual - expected) < tolerance, actual + ' differs from ' + expected);
}

test('release starts at rest, records five later positive maxima and scales each amplitude', () => {
  const light = trial(mount, { displacement: 10, damping: 0.02 });
  const heavy = trial(mount, { displacement: 10, damping: 0.18 });
  const doubled = trial(mount, { displacement: 20, damping: 0.18 });
  assert.equal(heavy.read(0).mm, 10);
  assert.equal(heavy.read(0).observed, 0);
  assert.equal(heavy.read(0).metrics[0].value, null);
  close((heavy.read(1e-7).mm - heavy.read(0).mm) / 1e-7, 0, 0.0001);
  assert.equal(heavy.final.observed, 5);
  assert.equal(heavy.final.peaks.length, 5);
  for (const [i, { time, mm }] of heavy.final.peaks.entries()) {
    assert.equal(heavy.read(time - 1e-4).observed, i);
    assert.equal(heavy.read(time).observed, i + 1);
    assert.ok(heavy.read(time - 1e-4).mm < mm);
    if (i < 4) assert.ok(heavy.read(time + 1e-4).mm < mm);
    close(heavy.read(time).mm, mm);
    close(doubled.final.peaks[i].mm, 2 * mm);
    assert.ok(light.final.peaks[i].mm > mm);
  }
  const error = label => heavy.final.metrics.find(m => m.label === label).value;
  close(error('Natural-period peak error'), 9.84464, 0.00001);
  close(error('Corrected-period peak error'), 0.22906, 0.00001);
});

test('an RC time constant reads 0.63212 V and a coarse step separates Euler and Heun', () => {
  const original = trial(circuit, { resistance: 1, capacitance: 1, stepFraction: 0.5 });
  const doubled = trial(circuit, { resistance: 2, capacitance: 1, stepFraction: 0.5 });
  assert.equal(original.final.tau, 1);
  assert.equal(original.final.elapsedMs, 1);
  assert.equal(original.final.stepMs, 0.5);
  close(original.final.voltage, 0.63212055882856);
  assert.equal(original.final.euler, 0.75);
  assert.equal(original.final.heun, 0.609375);
  assert.equal(doubled.final.elapsedMs, 2);
  close(doubled.final.voltage, original.final.voltage);
  assert.equal(original.read(0).voltage, 0);
  assert.equal(original.read(0).euler, 0);
  assert.equal(original.read(0).heun, 0);
});

test('all RC components use a common time grid for analytical, Euler and Heun readings', () => {
  for (const resistance of [0.5, 1, 2]) for (const capacitance of [0.5, 1, 2]) {
    const tau = resistance * capacitance;
    for (const h of [0.1, 0.5]) for (const checkpoint of [0.5, 1, 1.5, 2, 2.5, 3]) {
      const { final, duration, read } = trial(circuit, { resistance, capacitance, stepFraction: h, checkpoint });
      const n = checkpoint / h;
      close(final.tau, tau);
      close(final.checkpointMs, checkpoint * tau);
      close(final.voltage, 1 - Math.exp(-checkpoint));
      close(final.euler, 1 - (1 - h) ** n);
      close(final.heun, 1 - (1 - h + h * h / 2) ** n);
      const between = read(duration * (1 - 0.08 / checkpoint));
      close(between.checkpointMs, (checkpoint - 0.5) * tau);
    }
  }
});

test('a one-second capture measures the 40 Hz alias from its samples and keeps cursor amplitudes calibrated', () => {
  for (const [clock, peak] of [[64, 24], [128, 40]]) {
    const record = trial(sampler, { tone: 40, clock, cursor: peak });
    assert.equal(record.read(0).count, 0);
    assert.equal(record.read(record.duration / 2).count, clock / 2);
    assert.equal(record.read(record.duration / 2).metrics[0].value, null);
    assert.equal(record.final.count, clock);
    assert.equal(record.final.recordTime, 1);
    assert.equal(record.final.samples.length, clock);
    assert.equal(record.final.spectrum.peak.hz, peak);
    close(record.final.spectrum.bins[peak].amplitude, 1);
    assert.equal(record.final.metrics[0].value, peak);
    assert.ok(record.final.spectrum.bins[peak - 1].amplitude < 1e-12);
  }
  const nyquist = trial(sampler, { tone: 32, clock: 64, cursor: 32 }).final.spectrum;
  assert.equal(nyquist.peak.hz, 32);
  close(nyquist.peak.amplitude, 1);
  const high = trial(sampler, { tone: 60, clock: 128, cursor: 60 }).params;
  assert.equal(updateParams(sampler, high, { clock: 64 }).cursor, 32);
  assert.throws(() => updateParams(sampler, { ...high, clock: 64, cursor: 32 }, { cursor: 33 }), /32 Hz/);
});

test('the spectral measurement accepts sample values without access to the generator setting', () => {
  const samples = Array.from({ length: 128 }, (_, i) =>
    0.3 * Math.cos(2 * Math.PI * 7 * i / 128) + 0.8 * Math.sin(2 * Math.PI * 36 * i / 128));
  const result = oneSidedSpectrum(samples, 128);
  assert.equal(result.peak.hz, 36);
  close(result.peak.amplitude, 0.8);
  close(result.bins[7].amplitude, 0.3);
});

test('reaching the same model time via different display cadences reproduces all engineering readings', () => {
  for (const [lab, patch] of [[mount, { displacement: 7.5, damping: 0.13 }],
    [circuit, { resistance: 0.5, capacitance: 2, stepFraction: 0.1, checkpoint: 2.5 }],
    [sampler, { tone: 43, clock: 128, cursor: 43 }]]) {
    const first = trial(lab, patch);
    for (const frames of [24, 97]) {
      const replay = trial(lab, patch);
      for (let frame = 0; frame < frames; frame++) replay.read(frame / frames * replay.duration);
      assert.deepEqual(replay.read(replay.duration).metrics, first.final.metrics);
    }
  }
});
