import test from 'node:test';
import assert from 'node:assert/strict';
import { physicalProfiles } from './physical.mjs';

const profilesById = new Map(physicalProfiles.map(profile => [profile.id, profile]));

function near(actual, expected, tolerance) {
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} differs from ${expected} by more than ${tolerance}`);
}

function worstErrors(profile, scenario) {
  const errors = [0, 0];
  for (const x of profile.points(scenario)) {
    const reference = profile.reference(x, scenario);
    profile.predict(x, scenario).forEach((predicted, index) => {
      errors[index] = Math.max(errors[index], Math.abs(predicted - reference));
    });
  }
  return errors;
}

test('all eight JPL axes map to their sidereal periods in the published order', () => {
  const profile = profilesById.get('astronomer');
  const axes = [...profile.points('base'), ...profile.points('stress')];
  assert.deepEqual(axes, [0.38709927, 0.72333566, 1.00000261, 1.52371034, 5.202887, 9.53667594, 19.18916464, 30.06992276]);
  assert.deepEqual(axes.map(x => profile.reference(x)), [0.2408467, 0.61519726, 1.0000174, 1.8808476, 11.862615, 29.447498, 84.016846, 164.79132]);
  assert.throws(() => profile.reference(4), RangeError);
  assert.deepEqual(profile.predict(4), [4, 8]);
  const [linear, kepler] = worstErrors(profile, 'stress');
  near(linear, 134.72139724, 1e-8);
  near(kepler, 0.100255956, 1e-8);
});

test('emission temperatures close the independent radiation budget across both scenarios', () => {
  const profile = profilesById.get('climate-scientist');
  for (const albedo of [...profile.points('base'), ...profile.points('stress')]) {
    const temperature = profile.reference(albedo);
    near(4 * 5.670374419e-8 * temperature ** 4, 1361 * (1 - albedo), 1e-9);
  }
  near(profile.reference(0.3), 254.57814, 0.00001);
  near(profile.reference(0.6), 221.34086, 0.00001);
  const [linear, quadratic] = worstErrors(profile, 'stress');
  near(linear, 5.96105, 0.00001);
  near(quadratic, 1.57737, 0.00001);
});

test('first-order Bragg geometry returns the plane angle and respects the path difference', () => {
  const profile = profilesById.get('materials-scientist');
  near(profile.reference(0.2), 30, 1e-12);
  for (const wavelength of [...profile.points('base'), ...profile.points('stress')]) {
    const angleRadians = profile.reference(wavelength) * Math.PI / 180;
    near(0.4 * Math.sin(angleRadians), wavelength, 1e-12);
  }
  const [smallAngle, cubic] = worstErrors(profile, 'stress');
  near(smallAngle, 3.29935, 0.00001);
  near(cubic, 0.67687, 0.00001);
});

test('each profile has increasing finite inputs and its pressure test distinguishes the two hypotheses', () => {
  assert.equal(profilesById.size, 3);
  for (const profile of physicalProfiles) {
    for (const scenario of ['base', 'stress']) {
      const xs = profile.points(scenario);
      assert.ok(xs.length >= 4 && xs.length <= 20);
      assert.ok(xs.every((x, i) => Number.isFinite(x) && (i === 0 || x > xs[i - 1])));
      const passes = worstErrors(profile, scenario).map(error => error <= profile.metric.limit);
      assert.deepEqual(passes, scenario === 'stress' ? [false, true] : [true, true], `${profile.id} ${scenario}`);
    }
  }
});
