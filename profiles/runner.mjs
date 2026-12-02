function finite(value, label) {
  if (!Number.isFinite(value)) throw new Error(`Cannot calculate ${label} for this test.`);
  return value;
}

export function lockProfile(profile, scenario) {
  if (!Object.hasOwn(profile.scenarios, scenario)) throw new Error('Select a supported scenario.');
  const points = profile.points(scenario);
  if (points.length < 2 || !points.every((x, i) => Number.isFinite(x) && (i === 0 || x > points[i - 1]))) {
    throw new Error('The experiment needs a strictly increasing grid of test inputs.');
  }
  const rows = points.map(x => {
    const predictions = profile.predict(x, scenario).map(value => finite(value, 'a prediction'));
    if (predictions.length !== profile.candidates.length) throw new Error('Each hypothesis needs one prediction per test input.');
    return Object.freeze({ x, predictions: Object.freeze(predictions) });
  });
  const candidates = Object.freeze(profile.candidates.map(candidate => Object.freeze({ ...candidate })));
  return Object.freeze({ id: profile.id, scenario, candidates, rows: Object.freeze(rows), metric: Object.freeze({ ...profile.metric }) });
}

function errorFor(prediction, reference, type) {
  const distance = Math.abs(prediction - reference);
  if (type === 'absolute') return distance;
  if (reference === 0) return distance === 0 ? 0 : Infinity;
  return distance / Math.abs(reference) * 100;
}

export async function revealProfile(profile, lock) {
  if (lock.id !== profile.id) throw new Error('This protocol belongs to a different researcher.');
  const rows = await Promise.all(lock.rows.map(async row => {
    const reference = finite(await profile.reference(row.x, lock.scenario), 'the reference');
    const errors = row.predictions.map(value => errorFor(value, reference, lock.metric.type));
    return { ...row, reference, errors };
  }));
  const scores = lock.candidates.map((candidate, index) => {
    const misses = rows.filter(row => row.errors[index] > lock.metric.limit);
    return { label: candidate.label, pass: misses.length === 0, within: rows.length - misses.length,
      total: rows.length, worst: Math.max(...rows.map(row => row.errors[index])), firstMiss: misses[0] ?? null };
  });
  return { rows, scores };
}
