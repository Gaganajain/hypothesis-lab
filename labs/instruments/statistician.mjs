import { zeroEventProbability } from '../../profiles/quantitative.mjs';

const batchInterval = 1 / 64;

function prepare(p) {
  // Park–Miller with multiplier 48271, visiting trials in batch-major order.
  // The integer product is below 2^53 throughout the supported seed range.
  const outcomes = new Uint8Array(p.batchSize * p.batches);
  const zeroCounts = new Uint32Array(p.batches + 1);
  let state = p.seed;
  for (let batch = 0; batch < p.batches; batch++) {
    let events = 0;
    for (let trial = 0; trial < p.batchSize; trial++) {
      state = (state * 48271) % 2147483647;
      const event = state / 2147483647 < p.probability ? 1 : 0;
      outcomes[batch * p.batchSize + trial] = event;
      events += event;
    }
    zeroCounts[batch + 1] = zeroCounts[batch] + (events === 0 ? 1 : 0);
  }
  return { outcomes, zeroCounts, exact: zeroEventProbability(p.batchSize, p.probability) };
}

export default {
  name: 'Bernoulli batch sampler',
  hint: 'Turn the probability dial and tap the last socket you want in the batch. Pull the orange lever for one batch, or collect a series. Amber lamps mark events.',
  actionLabel: 'Collect batches',
  evidence: 'Seeded Bernoulli samples with an exact binomial comparison',
  version: 'park-miller-48271-batch-major-1',
  inputs: [
    { key: 'probability', label: 'Event probability', unit: '0–1', min: 0.01, max: 0.30, step: 0.01, value: 0.20 },
    { key: 'batchSize', label: 'Batch size', unit: 'trials', min: 2, max: 32, step: 1, value: 10 },
    { key: 'batches', label: 'Collection size', unit: 'batches', min: 1, max: 1000, step: 1, value: 300 },
    { key: 'seed', label: 'Random seed', unit: 'integer', min: 1, max: 999999, step: 1, value: 1729 },
  ],
  prepare,
  duration: p => p.batches * batchInterval,
  step: () => batchInterval,
  sample(p, time, run = prepare(p)) {
    const completed = Math.min(p.batches, Math.max(0, Math.floor(time / batchInterval + 1e-8)));
    const zeroBatches = run.zeroCounts[completed];
    const fraction = completed ? zeroBatches / completed : null;
    const last = completed ? run.outcomes.subarray((completed - 1) * p.batchSize, completed * p.batchSize) : [];
    const events = last.reduce((sum, event) => sum + event, 0);
    return {
      completed, last, fraction, exact: run.exact,
      metrics: [
        { label: 'Observed zero-event fraction', value: fraction ?? 'Awaiting first batch', unit: '0–1', digits: 5 },
        { label: 'Exact zero-event probability', value: run.exact, unit: '0–1', digits: 5 },
        { label: 'Batches sampled', value: completed, unit: 'batches', digits: 0 },
        { label: 'Zero-event batches', value: zeroBatches, unit: 'batches', digits: 0 },
        { label: 'Events in latest batch', value: completed ? events : 'Awaiting first batch', unit: 'events', digits: 0 },
        { label: 'Seed', value: p.seed, digits: 0 },
        { label: 'Latest trials · 1 = event', value: completed ? Array.from(last).join('').match(/.{1,8}/g).join(' ') : 'Empty rack' },
      ],
    };
  },
};
