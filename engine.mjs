// Deterministic operations in SI units. Observation values enter only in scoreRun.
export const ANGLES = Object.freeze([1, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80, 85, 90]);
export const SCORED_ANGLES = Object.freeze([60, 65, 70, 75, 80, 85, 90]);
export const MODELS = Object.freeze([
  Object.freeze({
    id: 'constant', name: 'Constant period', formula: 'T₀ = 2π√(L/g)',
    assumptions: 'Small release angle, constant effective length and negligible friction.',
  }),
  Object.freeze({
    id: 'quadratic', name: 'Quadratic correction', formula: 'T = T₀(1 + θ²/16)',
    assumptions: 'Keep the first correction in release angle θ (radians), neglecting fourth and higher powers.',
  }),
  Object.freeze({
    id: 'ideal', name: 'Full ideal model', formula: 'T = T₀ / AGM(1, cos(θ/2))',
    assumptions: 'Undamped point mass released from rest on a massless, inextensible string.',
  }),
]);

function requirePositive(value, label) {
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error(`Supply a positive finite ${label}.`);
  }
}

function validateTolerance(tolerance) {
  if (!Number.isFinite(tolerance) || tolerance < 0) {
    throw new Error('Supply a finite, nonnegative error tolerance in percent.');
  }
}

function arithmeticGeometricMean(a, b) {
  // Restricting release angles to 0–90° keeps the inputs positive and bounded.
  for (let i = 0; i < 16; i++) {
    const arithmetic = (a + b) / 2;
    const geometric = Math.sqrt(a * b);
    if (Math.abs(arithmetic - geometric) <= Number.EPSILON * arithmetic) return arithmetic;
    a = arithmetic;
    b = geometric;
  }
  throw new Error('The arithmetic–geometric mean failed to converge.');
}

const operations = {
  constant: (base) => base,
  quadratic: (base, theta) => base * (1 + theta ** 2 / 16),
  ideal: (base, theta) => base / arithmeticGeometricMean(1, Math.cos(theta / 2)),
};

function periodFromBase(model, angle, base) {
  const period = operations[model](base, angle * Math.PI / 180);
  requirePositive(period, 'calculable period in seconds');
  return period;
}

export function periodAtAngle(model, angle, length, gravity) {
  requirePositive(length, 'effective length in metres');
  requirePositive(gravity, 'gravitational acceleration in m/s²');
  if (!Object.hasOwn(operations, model) || !Number.isFinite(angle) || angle < 0 || angle > 90) {
    throw new RangeError('Select a supported period model and a release angle from 0° to 90°.');
  }
  return periodFromBase(model, angle, 2 * Math.PI * Math.sqrt(length / gravity));
}

export function lockRun({
  length, gravity, modelIds = MODELS.map(model => model.id),
  angles = ANGLES, parentId = null, tolerance = 2,
}) {
  requirePositive(length, 'effective length in metres');
  requirePositive(gravity, 'gravitational acceleration in m/s²');
  validateTolerance(tolerance);
  if (!Array.isArray(modelIds) || modelIds.length > MODELS.length || !modelIds.includes('constant') ||
      new Set(modelIds).size !== modelIds.length || !modelIds.every(id => Object.hasOwn(operations, id))) {
    throw new Error('Select the constant baseline and up to two distinct supported amplitude models.');
  }
  if (!Array.isArray(angles) || angles.length > 181 ||
      !angles.every((angle, i) => Number.isFinite(angle) && angle >= 0 && angle <= 90 && (i === 0 || angle > angles[i - 1])) ||
      !SCORED_ANGLES.every(angle => angles.includes(angle))) {
    throw new Error('Use sorted, unique release angles in degrees (0–90°), including 60°, 65°, 70°, 75°, 80°, 85° and 90°.');
  }
  const predictions = {};
  const base = 2 * Math.PI * Math.sqrt(length / gravity);
  for (const id of modelIds) {
    predictions[id] = Object.freeze(angles.map(angle => periodFromBase(id, angle, base)));
  }
  // A new ID identifies the lock event. It never participates in a numerical decision.
  const id = Array.from(crypto.getRandomValues(new Uint8Array(12)),
    byte => byte.toString(16).padStart(2, '0')).join('');
  return Object.freeze({
    id, parentId, length, gravity, tolerance, angles: Object.freeze([...angles]),
    modelIds: Object.freeze([...modelIds]), predictions: Object.freeze(predictions),
    scoredAngles: SCORED_ANGLES, solver: 'pendulum-agm-v1', precision: 'IEEE 754 binary64',
    units: Object.freeze({ length: 'm', gravity: 'm/s²', angle: 'deg', period: 's', tolerance: '%' }),
    formulas: Object.freeze(Object.fromEntries(MODELS.filter(model => modelIds.includes(model.id)).map(model => [model.id, model.formula]))),
    metric: '100 × (prediction − observation) / observation; all seven absolute errors ≤ tolerance',
    parameterFitting: false,
  });
}

export function scoreRun(run, rows, tolerance = run.tolerance) {
  validateTolerance(tolerance);
  if (!Array.isArray(rows) || rows.length !== run.angles.length) {
    throw new Error('Supply one measured period for every locked angle.');
  }
  const byAngle = new Map();
  for (const row of rows) {
    if (!row || !run.angles.includes(row.angle) || byAngle.has(row.angle)) {
      throw new Error('Measurement angles must match the locked angles exactly once.');
    }
    requirePositive(row.period, 'measured period in seconds');
    byAngle.set(row.angle, row);
  }
  return run.modelIds.map(id => {
    const points = run.scoredAngles.map(angle => {
      const observed = byAngle.get(angle).period;
      const predicted = run.predictions[id][run.angles.indexOf(angle)];
      const signedPct = (predicted - observed) / observed * 100;
      if (!Number.isFinite(signedPct)) throw new Error('Measured period exceeds the numerical range for this comparison.');
      return { angle, observed, predicted, signedPct };
    });
    const worst = points.reduce((a, b) => Math.abs(a.signedPct) >= Math.abs(b.signedPct) ? a : b);
    const within = points.filter(point => Math.abs(point.signedPct) <= tolerance).length;
    const rmseMs = Math.hypot(...points.map(point => point.predicted - point.observed)) / Math.sqrt(points.length) * 1000;
    if (!Number.isFinite(rmseMs)) throw new Error('Period differences exceed the numerical range for RMSE in milliseconds.');
    return { id, points, rmseMs, worstPct: Math.abs(worst.signedPct), worstAngle: worst.angle,
      within, total: points.length, pass: within === points.length };
  });
}
