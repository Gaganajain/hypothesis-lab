import { estimateEmissionTemperature, planetaryEnergyBalance } from '../../profiles/physical.mjs';

export default {
  name: 'Planetary radiation balance',
  hint: 'Turn the orange ring on the globe to change albedo. Turn the lamp dial to change irradiance. The three flux meters average over the whole sphere.',
  evidence: 'Analytical blackbody balance with uniform redistribution',
  actionLabel: 'Read equilibrium',
  inputs: [
    { key: 'albedo', label: 'Planetary albedo', unit: 'fraction', min: 0.20, max: 0.65, step: 0.01, value: 0.30 },
    { key: 'irradiance', label: 'Lamp irradiance', unit: 'W/m²', min: 1000, max: 1700, step: 1, value: 1361 },
  ],
  duration() { return 0; },
  step() { return 0; },
  sample({ albedo, irradiance }) {
    const balance = planetaryEnergyBalance(albedo, irradiance);
    const { calibration, linear, quadratic } = estimateEmissionTemperature(albedo, irradiance);
    return {
      ...balance, calibration,
      metrics: [
        { label: 'Effective emission temperature', value: balance.temperature, unit: 'K', digits: 2 },
        { label: 'Global mean incoming flux', value: balance.incoming, unit: 'W/m²', digits: 2 },
        { label: 'Global mean reflected flux', value: balance.reflected, unit: 'W/m²', digits: 2 },
        { label: 'Global mean absorbed flux', value: balance.absorbed, unit: 'W/m²', digits: 2 },
        { label: 'Linear estimate', value: linear, unit: 'K', digits: 2 },
        { label: 'Quadratic estimate', value: quadratic, unit: 'K', digits: 2 },
        { label: 'Calibration at albedo 0.30', value: calibration, unit: 'K', digits: 2 },
      ],
    };
  },
};
