import { binarySearchTrace, worstSearchProbes } from '../../profiles/quantitative.mjs';

const probeInterval = 0.625;

function prepare(p) {
  return {
    trace: binarySearchTrace(p.size, p.target),
    maximum: p.allTargets ? worstSearchProbes(p.size) : null,
  };
}

export default {
  name: 'Binary search rack',
  hint: 'Pick a numbered key and tap the probe to advance one comparison. Discarded keys drop into the rack. Pull the orange size stop to change the number of keys.',
  actionLabel: 'Run lookup',
  evidence: 'Instrumented lower-midpoint search and exhaustive all-target enumeration',
  version: 'lower-midpoint-inclusive-1',
  inputs: [
    { key: 'size', label: 'Rack size', unit: 'keys', min: 2, max: 128, step: 1, value: 8 },
    { key: 'target', label: 'Target key', unit: 'index', min: 0, max: 127, step: 1, value: 7 },
  ],
  defaults: { allTargets: false },
  inspectionInputs: ['allTargets'],
  normalize(next, patch) {
    if (next.target >= next.size) {
      if ('size' in patch && !('target' in patch)) return { ...next, target: next.size - 1 };
      throw new RangeError('Choose a target key from 0 to ' + (next.size - 1) + ' for this rack.');
    }
    return next;
  },
  actions: () => [{ label: 'All targets', patch: { allTargets: true } }],
  prepare,
  duration: (p, run = prepare(p)) => run.trace.length * probeInterval,
  step: () => probeInterval,
  sample(p, time, run = prepare(p)) {
    const probes = Math.min(run.trace.length, Math.max(0, Math.floor(time / probeInterval + 1e-8)));
    const visited = run.trace.slice(0, probes).map(probe => probe.middle);
    const middle = visited.at(-1) ?? null;
    const found = middle === p.target;
    const next = run.trace[probes];
    const low = found ? p.target : next.low;
    const high = found ? p.target : next.high;
    return {
      probes, middle, low, high, found, visited,
      metrics: [
        { label: 'Selected lookup count', value: probes, unit: 'probes', digits: 0 },
        { label: 'All-target maximum', value: run.maximum ?? 'Choose All targets', unit: 'probes', digits: 0 },
        { label: 'Current bounds', value: low + ' … ' + high },
        { label: 'Probe trace', value: visited.length ? visited.join(' → ') : 'Awaiting first probe' },
        { label: 'Lookup status', value: found ? 'Key found' : probes ? 'Searching' : 'Ready' },
      ],
    };
  },
};
