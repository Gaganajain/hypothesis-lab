import { circularOrbitPeriod } from '../../profiles/physical.mjs';

function prepare({ radius, mass }) {
  const period = circularOrbitPeriod(radius, mass);
  // Keep a one-solar-mass lap at eight display seconds across the full AU range.
  // The clock scale stays fixed when comparing stellar masses at the same radius.
  const yearsPerSecond = circularOrbitPeriod(radius) / 8;
  return { period, yearsPerSecond, displayDuration: period / yearsPerSecond };
}

export default {
  name: 'Orbital timing table',
  hint: 'Pull the planet along the logarithmic AU rail and release it. The clock stops on its return to 0°. Turn the brass dial to change stellar mass.',
  evidence: 'Circular two-body calculation in solar units',
  actionLabel: 'Release planet',
  inputs: [
    { key: 'radius', label: 'Orbit radius', unit: 'AU', min: 0.3, max: 32, step: 0.01, value: 4 },
    { key: 'mass', label: 'Stellar mass', unit: 'M☉', min: 0.5, max: 2, step: 0.05, value: 1 },
  ],
  prepare,
  duration(p, orbit = prepare(p)) { return orbit.displayDuration; },
  step(p, orbit = prepare(p)) { return orbit.displayDuration / 12; },
  sample(p, t, orbit = prepare(p)) {
    const crossed = t >= orbit.displayDuration - 1e-11;
    const elapsedYears = crossed ? orbit.period : Math.max(0, t) * orbit.yearsPerSecond;
    const phase = crossed ? 0 : 2 * Math.PI * elapsedYears / orbit.period;
    const laps = crossed ? 1 : 0;
    return {
      phase, elapsedYears, laps,
      metrics: [
        { label: 'Lap period', value: crossed ? orbit.period : (t > 0 ? 'Timing lap' : 'Awaiting release'), unit: crossed ? 'yr' : '', digits: 3 },
        { label: 'Simulation clock', value: elapsedYears, unit: 'yr', digits: 3 },
        { label: 'Completed laps', value: laps, digits: 0 },
        { label: 'Orbital longitude', value: phase * 180 / Math.PI, unit: '°', digits: 1 },
        { label: 'Scale at 1× playback', value: orbit.yearsPerSecond, unit: 'yr/display s', digits: 4 },
      ],
    };
  },
};
