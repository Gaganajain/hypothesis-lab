import test from 'node:test';
import assert from 'node:assert/strict';
import orbit from './instruments/astronomer.mjs';
import climate from './instruments/climate-scientist.mjs';
import crystal from './instruments/materials-scientist.mjs';
import { initialParams, updateParams } from './trials.mjs';
import { jplSiderealPeriod } from '../profiles/physical.mjs';

function near(actual, expected, tolerance = 1e-10) {
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} differs from ${expected}`);
}

test('the longitude gate times the first complete lap in model years at fixed display scale', () => {
  const p = initialParams(orbit);
  for (const mass of [0.5, 1, 2]) {
    const conditions = updateParams(orbit, p, { radius: 4, mass });
    const prepared = orbit.prepare(conditions);
    const duration = orbit.duration(conditions, prepared);
    const first = orbit.sample(conditions, 0, prepared);
    const quarter = orbit.sample(conditions, duration / 4, prepared);
    const almost = orbit.sample(conditions, duration - 1e-7, prepared);
    const lap = orbit.sample(conditions, duration, prepared);
    assert.equal(first.metrics[0].value, 'Awaiting release');
    assert.equal(almost.laps, 0);
    assert.equal(quarter.laps, 0);
    near(quarter.phase, Math.PI / 2);
    assert.equal(lap.laps, 1);
    assert.equal(lap.phase, 0);
    const circularSpeed = Math.sqrt(4 * Math.PI ** 2 * mass / conditions.radius);
    near(lap.metrics[0].value, 2 * Math.PI * conditions.radius / circularSpeed);
    near(lap.elapsedYears, 8 / Math.sqrt(mass));
    near(quarter.elapsedYears, lap.elapsedYears / 4);
    near(prepared.yearsPerSecond, 1);
    assert.deepEqual(orbit.sample(conditions, duration + 10), lap);
  }
});

test('free orbit readings cover both rail limits and JPL readings require a named tabulated configuration', () => {
  for (const radius of [0.3, 32]) {
    const p = updateParams(orbit, initialParams(orbit), { radius });
    near(orbit.sample(p, orbit.duration(p)).metrics[0].value, Math.sqrt(radius ** 3));
    assert.doesNotMatch(orbit.evidence, /JPL|published|tabulated/i);
  }
  assert.equal(jplSiderealPeriod('earth', 1.00000261, 1), 1.0000174);
  assert.equal(jplSiderealPeriod('mars', 1.00000261, 1), null);
  assert.equal(jplSiderealPeriod('earth', 1.00000261, 2), null);
  assert.equal(jplSiderealPeriod('earth', 1, 1), null);
  assert.equal(jplSiderealPeriod(undefined, 1.00000261, 1), null);
});

test('globe and lamp controls close the global radiation budget at both ends of their ranges', () => {
  for (const irradiance of [1000, 1361, 1700]) {
    for (const albedo of [0.2, 0.3, 0.6, 0.65]) {
      const p = updateParams(climate, initialParams(climate), { irradiance, albedo });
      const s = climate.sample(p);
      near(s.incoming * 4, irradiance);
      near(s.reflected / s.incoming, albedo);
      near(s.reflected + s.absorbed, s.incoming);
      near(s.temperature ** 4 * 5.670374419e-8, s.absorbed);
      if (irradiance === 1361 && albedo === 0.3) near(s.temperature, 254.57814, 1e-5);
      if (irradiance === 1361 && albedo === 0.6) near(s.temperature, 221.34086, 1e-5);
      if (albedo === 0.3) {
        near(s.calibration, s.temperature);
        near(s.metrics.find(m => m.label === 'Linear estimate').value, s.temperature);
        near(s.metrics.find(m => m.label === 'Quadratic estimate').value, s.temperature);
      }
    }
  }
});

test('crystal and detector angles stay coupled as the stage moves through a first-order peak', () => {
  const p = initialParams(crystal);
  const atPeak = crystal.sample(p);
  near(atPeak.peak, 30);
  near(atPeak.detector, 60);
  near(atPeak.pathDifference, p.wavelength);
  assert.equal(atPeak.aligned, true);
  const off = crystal.sample(updateParams(crystal, p, { angle: 10 }));
  assert.equal(off.aligned, false);
  near(off.detector, 20);
  near(off.pathDifference, 0.4 * Math.sin(Math.PI / 18));
  const other = updateParams(crystal, p, { spacing: 0.24, wavelength: 0.132 });
  const aligned = updateParams(crystal, other, crystal.actions(other)[0].patch);
  assert.equal(crystal.sample(aligned).aligned, true);
  near(Math.sin(crystal.sample(aligned).peak * Math.PI / 180), other.wavelength / (2 * other.spacing));
});

test('unreachable first-order reflections have an empty peak, including after a valid trial', () => {
  const p = initialParams(crystal);
  const limiting = updateParams(crystal, p, { spacing: 0.1, wavelength: 0.2, angle: 90 });
  assert.equal(crystal.sample(limiting).peak, 90);
  assert.equal(crystal.sample(limiting).aligned, true);
  const blocked = updateParams(crystal, limiting, { wavelength: 0.3 });
  const s = crystal.sample(blocked);
  assert.equal(s.peak, null);
  assert.equal(s.aligned, false);
  assert.equal(s.metrics[0].value, 'No first-order reflection');
  assert.deepEqual(crystal.actions(blocked), []);
  near(s.detector, 180);
  near(s.pathDifference, 0.2);
});
