import { cosineSamples, foldedFrequency, oneSidedSpectrum } from '../../profiles/engineering.mjs';

const captureSeconds = 3;

export default {
  name: 'Sampling bench',
  hint: 'Turn the generator dial, tap the clock selector and capture one second. Drag the amber spectrum cursor to read a bin.',
  evidence: 'Computed DFT · one second of synthetic 1 V cosine samples',
  actionLabel: 'Capture record',
  inputs: [
    { key: 'tone', label: 'Generator frequency', unit: 'Hz', min: 4, max: 60, step: 1, value: 40 },
    { key: 'clock', label: 'Sample clock', unit: 'samples/s', min: 64, max: 128, step: 64, value: 64,
      choices: [{ value: 64, label: '64 samples/s' }, { value: 128, label: '128 samples/s' }] },
    { key: 'cursor', label: 'Spectrum cursor', unit: 'Hz', min: 0, max: 64, maxFor: p => p.clock / 2, step: 1, value: 24 },
  ],
  inspectionInputs: ['cursor'],
  normalize(next, patch) {
    const nyquist = next.clock / 2;
    if (next.cursor > nyquist && !Object.hasOwn(patch, 'clock')) {
      throw new RangeError('The spectrum ends at ' + nyquist + ' Hz for this clock.');
    }
    return { ...next, cursor: Math.min(next.cursor, nyquist) };
  },
  prepare({ tone, clock }) {
    const samples = cosineSamples(tone, clock);
    return { samples, spectrum: oneSidedSpectrum(samples, clock) };
  },
  duration: () => captureSeconds,
  step: ({ clock }) => captureSeconds / clock,
  sample({ tone, clock, cursor }, t, { samples, spectrum }) {
    const recordTime = Math.max(0, Math.min(1, t / captureSeconds));
    const count = Math.min(samples.length, Math.floor(recordTime * clock + 1e-9));
    const complete = count === samples.length;
    return {
      recordTime, count, samples, spectrum, complete,
      metrics: [
        { label: 'Strongest DFT bin', value: complete ? spectrum.peak.hz : null, unit: 'Hz', digits: 0 },
        { label: 'Samples captured', value: count, unit: 'samples', digits: 0 },
        { label: 'Record time', value: recordTime, unit: 's', digits: 3 },
        { label: 'Cursor frequency', value: cursor, unit: 'Hz', digits: 0 },
        { label: 'Amplitude at cursor', value: complete ? spectrum.bins[cursor].amplitude : null, unit: 'V', digits: 3 },
        { label: 'Folding prediction', value: foldedFrequency(tone, clock), unit: 'Hz', digits: 0 },
        { label: 'Nyquist frequency', value: clock / 2, unit: 'Hz', digits: 0 },
      ],
    };
  },
};
