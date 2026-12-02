// Axes are the J2000 values in JPL Table 1. Periods come from its separate
// planetary physical parameters table, where they are derived from mean motions.
const planets = {
  mercury: { axis: 0.38709927, period: 0.2408467 },
  venus: { axis: 0.72333566, period: 0.61519726 },
  earth: { axis: 1.00000261, period: 1.0000174 },
  mars: { axis: 1.52371034, period: 1.8808476 },
  jupiter: { axis: 5.20288700, period: 11.862615 },
  saturn: { axis: 9.53667594, period: 29.447498 },
  uranus: { axis: 19.18916464, period: 84.016846 },
  neptune: { axis: 30.06992276, period: 164.79132 },
};
const planetIds = Object.keys(planets);

export function jplSiderealPeriod(planetId, axis, stellarMass) {
  const planet = Object.hasOwn(planets, planetId) && planets[planetId];
  return planet && planet.axis === axis && stellarMass === 1 ? planet.period : null;
}

// Solar units give GM_sun = 4π² AU³/yr² for this two-body model.
export function circularOrbitPeriod(axis, stellarMass = 1) {
  return axis ** 1.5 / Math.sqrt(stellarMass);
}

const astronomer = {
  id: 'astronomer', role: 'Astronomer', field: 'Orbital dynamics',
  title: 'Predict a planet’s orbital period',
  context: 'An observing team needs a rough period estimate from an orbit’s semimajor axis. Its planning tolerance is half an Earth year per planet.',
  question: 'Can a simple distance rule meet the same half-year deadline from Mercury through Neptune?',
  note: 'I have JPL’s orbit sizes. Lock both predictions using the Earth-unit normalization before comparing them with JPL’s published sidereal periods.',
  evidenceKind: 'Published planetary tables',
  sources: [
    { title: 'JPL · Approximate Positions of the Planets', url: 'https://ssd.jpl.nasa.gov/planets/approx_pos.html', detail: 'Table 1 provides J2000 semimajor axes in AU for its 1800–2050 fit. Its Earth entry represents the Earth–Moon barycenter.' },
    { title: 'JPL · Planetary Physical Parameters', url: 'https://ssd.jpl.nasa.gov/planets/phys_par.html', detail: 'The sidereal orbital period column gives years. JPL derives the periods from mean longitude rates. These are tabulated estimates.' },
    { title: 'NASA · Orbits and Kepler’s Laws', url: 'https://science.nasa.gov/solar-system/orbits-and-keplers-laws/', detail: 'Kepler’s third law links the square of orbital period to the cube of semimajor axis for orbits around a common central mass.' },
  ],
  axes: { x: 'Semimajor axis (AU)', y: 'Sidereal period (years)' },
  metric: { type: 'absolute', limit: 0.5 },
  candidates: [
    { label: 'Linear distance rule', claim: 'With period in years and axis a in AU, P = a predicts every period within 0.5 years.' },
    { label: 'Kepler’s third law', claim: 'With the same normalization, P = a^(3/2) predicts every period within 0.5 years.' },
  ],
  scenarios: {
    base: { label: 'Inner planets', detail: 'Score Mercury, Venus, Earth and Mars in order of increasing semimajor axis.' },
    stress: { label: 'Outer planets', detail: 'Keep the same rules and half-year tolerance for Jupiter, Saturn, Uranus and Neptune.' },
  },
  points(scenarioId) {
    const ids = scenarioId === 'stress' ? planetIds.slice(4) : planetIds.slice(0, 4);
    return ids.map(id => planets[id].axis);
  },
  predict(axis) { return [axis, circularOrbitPeriod(axis)]; },
  reference(axis) {
    const planetId = planetIds.find(id => planets[id].axis === axis);
    const period = jplSiderealPeriod(planetId, axis, 1);
    if (period === null) throw new RangeError('No tabulated orbital period at this semimajor axis.');
    return period;
  },
  next: 'Extract two successive Neptune longitude crossings from a JPL Horizons ephemeris and compare the elapsed time with the tabulated mean period.',
};

const solarIrradiance = 1361; // W/m² at the top of the atmosphere
const stefanBoltzmann = 5.670374419e-8; // W/(m² K⁴), rounded CODATA value
const referenceAlbedo = 0.3;

export function planetaryEnergyBalance(albedo, irradiance = solarIrradiance) {
  const incoming = irradiance / 4;
  const reflected = incoming * albedo;
  const absorbed = incoming * (1 - albedo);
  return { incoming, reflected, absorbed, temperature: (absorbed / stefanBoltzmann) ** 0.25 };
}

export function estimateEmissionTemperature(albedo, irradiance = solarIrradiance) {
  const calibration = planetaryEnergyBalance(referenceAlbedo, irradiance).temperature;
  const displacement = (albedo - referenceAlbedo) / (1 - referenceAlbedo);
  const linear = calibration * (1 - displacement / 4);
  const quadratic = linear - calibration * 3 * displacement ** 2 / 32;
  return { calibration, linear, quadratic };
}

const climateScientist = {
  id: 'climate-scientist', role: 'Climate scientist', field: 'Planetary energy balance',
  title: 'Cool a model planet by brightening it',
  context: 'An idealized planet receives 1,361 W/m² of sunlight and emits as a blackbody. Its globally averaged absorbed sunlight balances its outgoing radiation.',
  question: 'How far can we change planetary reflectivity and still estimate the effective emission temperature within 2 K?',
  note: 'I calibrated my approximations at albedo 0.30. Keep incoming sunlight fixed and compare both against the exact energy balance as the planet brightens.',
  evidenceKind: 'Analytical energy-balance benchmark',
  sources: [
    { title: 'UCAR · Earth’s Albedo and the Sun’s Brightness', url: 'https://scied.ucar.edu/interactive/albedo-brightness', detail: 'The energy balance exercise relates albedo to effective emission temperature and uses 1,361 W/m² for full solar brightness.' },
    { title: 'NIST · 2022 CODATA constants', url: 'https://physics.nist.gov/cuu/pdf/all.pdf#page=6', detail: 'The Stefan–Boltzmann constant sets the emitted flux. Here σ = 5.670374419 × 10⁻⁸ W/(m² K⁴).' },
  ],
  axes: { x: 'Planetary albedo (fraction)', y: 'Effective emission temperature (K)' },
  metric: { type: 'absolute', limit: 2 },
  candidates: [
    { label: 'Linear response', claim: 'The tangent to the energy balance at albedo 0.30 predicts each emission temperature within 2 K.' },
    { label: 'Quadratic response', claim: 'Adding the second-order curvature term about albedo 0.30 predicts each temperature within 2 K.' },
  ],
  scenarios: {
    base: { label: 'Near Earth’s albedo', detail: 'Vary the reflected fraction from 0.24 to 0.36 and compare with the exact blackbody solution.' },
    stress: { label: 'Brighter planet', detail: 'Increase albedo from 0.40 to 0.60. The plotted temperatures come from an idealized calculation.' },
  },
  points(scenarioId) { return scenarioId === 'stress' ? [0.4, 0.45, 0.5, 0.55, 0.6] : [0.24, 0.27, 0.3, 0.33, 0.36]; },
  predict(albedo) {
    const { linear, quadratic } = estimateEmissionTemperature(albedo);
    return [linear, quadratic];
  },
  reference(albedo) { return planetaryEnergyBalance(albedo).temperature; },
  next: 'Use CERES measurements of reflected sunlight and outgoing longwave flux for the same months to compare this balance with Earth’s observed radiation budget.',
};

const planeSpacing = 0.2; // nm, specified for the ideal crystal
const degreesPerRadian = 180 / Math.PI;

export function braggPeak(wavelength, spacing = planeSpacing) {
  const ratio = wavelength / (2 * spacing);
  return ratio > 1 ? null : Math.asin(ratio) * degreesPerRadian;
}

export function crystalPathDifference(spacing, angle) {
  return 2 * spacing * Math.sin(angle / degreesPerRadian);
}

const materialsScientist = {
  id: 'materials-scientist', role: 'Materials scientist', field: 'X-ray diffraction',
  title: 'Locate a crystal’s diffraction peak',
  context: 'A first-order reflection comes from ideal crystal planes 0.200 nm apart. The angle reported here is the Bragg angle θ between the incoming beam and those planes.',
  question: 'At which wavelengths does a small-angle estimate miss the ideal Bragg angle by more than one degree?',
  note: 'I want to set the incident angle for a wavelength scan. Compare the two approximations with exact plane geometry and report angles in degrees.',
  evidenceKind: 'Analytical diffraction geometry',
  sources: [
    { title: 'IUCr · Online Dictionary of Crystallography', url: 'https://dictionary.iucr.org/Bragg%27s_law', detail: 'Bragg’s law gives 2d sin θ = nλ. The scan uses first order, n = 1, and assumes a fixed spacing of 0.200 nm.' },
  ],
  axes: { x: 'X-ray wavelength (nm)', y: 'Bragg angle θ (degrees)' },
  metric: { type: 'absolute', limit: 1 },
  candidates: [
    { label: 'Small-angle rule', claim: 'Using θ ≈ u radians, with u = λ/(2d), puts every Bragg angle within 1° of the exact value.' },
    { label: 'Cubic correction', claim: 'Using θ ≈ u + u³/6 radians puts every Bragg angle within 1° of the exact value.' },
  ],
  scenarios: {
    base: { label: 'Short wavelengths', detail: 'Scan 0.024–0.080 nm with the crystal spacing fixed. All plotted references are calculated angles.' },
    stress: { label: 'Longer wavelengths', detail: 'Scan 0.120–0.260 nm to reach larger angles with the same crystal planes.' },
  },
  points(scenarioId) { return scenarioId === 'stress' ? [0.12, 0.16, 0.2, 0.24, 0.26] : [0.024, 0.04, 0.056, 0.072, 0.08]; },
  predict(wavelength) {
    const ratio = wavelength / (2 * planeSpacing);
    return [ratio * degreesPerRadian, (ratio + ratio ** 3 / 6) * degreesPerRadian];
  },
  reference(wavelength) { return braggPeak(wavelength); },
  next: 'Measure the detector peak at 0.200 nm on a reference crystal with certified 0.200 nm plane spacing. Divide the measured 2θ by two to recover the Bragg angle.',
};

export const physicalProfiles = [astronomer, climateScientist, materialsScientist];
