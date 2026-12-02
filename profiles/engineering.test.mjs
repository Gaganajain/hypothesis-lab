import assert from "node:assert/strict";
import test from "node:test";
import { engineeringProfiles } from "./engineering.mjs";

const [mechanical, electrical, signal] = engineeringProfiles;

function maximumErrors(profile, scenario) {
  const maxima = [0, 0];
  for (const x of profile.points(scenario)) {
    const reference = profile.reference(x, scenario);
    const scale = profile.metric.type === "percent" ? 100 / reference : 1;
    profile.predict(x, scenario).forEach((prediction, index) => {
      maxima[index] = Math.max(maxima[index], Math.abs(prediction - reference) * scale);
    });
  }
  return maxima;
}

function close(actual, expected, tolerance = 1e-10) {
  assert.ok(Math.abs(actual - expected) <= tolerance, `Expected ${actual} within ${tolerance} of ${expected}`);
}

test("oscillator peak reference agrees with independent time integration of the heavy damper", () => {
  const dt = 0.0001;
  const omega = 4 * Math.PI;
  const acceleration = (x, v) => -(omega ** 2) * x - 2 * 0.18 * omega * v;
  let displacement = 10;
  let velocity = 0;
  const peaks = [];
  // Midpoint integration detects turning points without using an analytical peak time.
  for (let step = 0; step < 30000; step++) {
    const midpointPosition = displacement + dt * velocity / 2;
    const midpointVelocity = velocity + dt * acceleration(displacement, velocity) / 2;
    const newVelocity = velocity + dt * acceleration(midpointPosition, midpointVelocity);
    displacement += dt * midpointVelocity;
    if (velocity > 0 && newVelocity <= 0) peaks.push(displacement);
    velocity = newVelocity;
  }
  assert.equal(peaks.length, 5);
  peaks.forEach((peak, index) => close(mechanical.reference(index + 1, "stress"), peak, 1e-5));
  assert.ok(maximumErrors(mechanical, "base").every(error => error < 2));
  const [naturalError, correctedError] = maximumErrors(mechanical, "stress");
  close(naturalError, 9.84464, 0.00001);
  close(correctedError, 0.22906, 0.00001);
});

test("RC integrators take two coarse steps per time constant and compare against the ideal charge", () => {
  close(electrical.reference(1, "base"), 0.63212055883);
  close(electrical.reference(1, "stress"), 0.63212055883);
  assert.deepEqual(electrical.predict(1, "stress"), [0.75, 0.609375]);
  assert.ok(maximumErrors(electrical, "base").every(error => error <= 0.03));
  const [eulerError, heunError] = maximumErrors(electrical, "stress");
  close(eulerError, 0.11787944117);
  close(heunError, 0.02274555883);
});

test("sampled spectra fold bins above 32 Hz and include the unambiguous Nyquist cosine", () => {
  const measured = signal.points("stress").map(tone => signal.reference(tone, "stress"));
  assert.deepEqual(measured, [20, 24, 28, 32, 28, 24, 20, 16]);
  assert.deepEqual(signal.predict(40, "stress"), [40, 24]);
  assert.deepEqual(maximumErrors(signal, "base"), [0, 0]);
  assert.deepEqual(maximumErrors(signal, "stress"), [32, 0]);
});
