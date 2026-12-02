/** Instrument definitions are plain modules so the numerical bench also works without WebGL. */
export function initialParams(lab) {
  return { ...structuredClone(lab.defaults ?? {}), ...Object.fromEntries(lab.inputs.map(i => [i.key, i.value])) };
}

export function updateParams(lab, current, patch) {
  const next = { ...current, ...patch };
  for (const input of lab.inputs) {
    const value = next[input.key];
    if (!Number.isFinite(value) || value < input.min || value > input.max ||
        (input.choices && !input.choices.some(c => c.value === value))) {
      throw new RangeError('Choose a supported value for ' + input.label.toLowerCase() + '.');
    }
    if (input.step && Math.abs((value-input.min)/input.step - Math.round((value-input.min)/input.step)) > 1e-6) {
      throw new RangeError(input.label + ' uses increments of ' + input.step + '.');
    }
  }
  return lab.normalize ? lab.normalize(next, patch) : next;
}

export function pinTrial(profile, lab, params, sample, time, parentId) {
  return Object.freeze({
    id: crypto.randomUUID(), parentId, profile, version: lab.version ?? 1,
    params: structuredClone(params), metrics: structuredClone(sample.metrics), time,
    evidence: lab.evidence, units: Object.fromEntries(lab.inputs.map(i => [i.key, i.unit ?? '']))
  });
}

export function formatReading(metric) {
  if (typeof metric.value !== 'number') return String(metric.value ?? '—');
  return Number.isFinite(metric.value) ? metric.value.toFixed(metric.digits ?? 2) : '—';
}
