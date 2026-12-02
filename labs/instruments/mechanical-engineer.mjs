import { approximatePeaks, dampedPeriod, mountDisplacement, positivePeak } from '../../profiles/engineering.mjs';

const cycles = 5;

export default {
  name: 'Spring and damper',
  hint: 'Drag the brass carriage along the millimetre scale and release it. Turn the orange collar to change the damping.',
  evidence: 'Analytical calculation · ideal underdamped oscillator',
  actionLabel: 'Release mount',
  inputs: [
    { key: 'displacement', label: 'Release displacement', unit: 'mm', min: 1, max: 20, step: 0.5, value: 10 },
    { key: 'damping', label: 'Damping ratio', unit: 'ζ', min: 0.01, max: 0.30, step: 0.01, value: 0.02 },
  ],
  prepare({ displacement, damping }) {
    const period = dampedPeriod(damping);
    const peaks = Array.from({ length: cycles }, (_, i) => positivePeak(displacement, damping, i + 1));
    return { period, peaks };
  },
  duration: (_p, prepared) => cycles * prepared.period,
  step: (_p, prepared) => prepared.period / 4,
  sample({ displacement, damping }, t, { period, peaks }) {
    const time = Math.max(0, Math.min(t, cycles * period));
    const observed = Math.min(cycles, Math.floor(time / period + 1e-9));
    const mm = mountDisplacement(displacement, damping, time);
    const final = observed === cycles ? peaks[cycles - 1].mm : null;
    const errors = observed ? approximatePeaks(displacement, damping, observed).map(
      predicted => 100 * Math.abs(predicted - peaks[observed - 1].mm) / peaks[observed - 1].mm
    ) : [null, null];
    return {
      time, mm, period, peaks, observed,
      metrics: [
        { label: 'Fifth positive peak', value: final, unit: 'mm', digits: 4 },
        { label: 'Carriage displacement', value: mm, unit: 'mm', digits: 3 },
        { label: 'Elapsed time', value: time, unit: 's', digits: 3 },
        { label: 'Peaks recorded', value: observed, digits: 0 },
        { label: 'Damped period', value: period, unit: 's', digits: 4 },
        { label: 'Positive peaks in order', value: observed ? peaks.slice(0, observed).map(p => p.mm.toFixed(3)).join(', ') : '—', unit: 'mm' },
        { label: 'Natural-period peak error', value: errors[0], unit: '%', digits: 3 },
        { label: 'Corrected-period peak error', value: errors[1], unit: '%', digits: 3 },
      ],
    };
  },
};
