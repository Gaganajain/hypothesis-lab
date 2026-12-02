import { braggPeak, crystalPathDifference } from '../../profiles/physical.mjs';

const angleStep = 0.1;
const noReflection = 'No first-order reflection';

export default {
  name: 'Crystal diffractometer',
  hint: 'Drag the top crystal plane to set its spacing. Turn the wavelength dial, then rotate the stage or detector. The green ray appears when the 0.1° stage resolves the first-order peak.',
  evidence: 'Ideal first-order diffraction geometry from Bragg’s law',
  actionLabel: 'Read diffraction',
  inputs: [
    { key: 'spacing', label: 'Crystal plane spacing', unit: 'nm', min: 0.10, max: 0.30, step: 0.001, value: 0.20 },
    { key: 'wavelength', label: 'X-ray wavelength', unit: 'nm', min: 0.024, max: 0.32, step: 0.001, value: 0.20 },
    { key: 'angle', label: 'Crystal stage angle', unit: '°', min: 0, max: 90, step: angleStep, value: 30 },
  ],
  actions({ wavelength, spacing }) {
    const peak = braggPeak(wavelength, spacing);
    return peak === null ? [] : [{ label: 'Set stage to peak', patch: { angle: Math.round(peak / angleStep) / 10 } }];
  },
  duration() { return 0; },
  step() { return 0; },
  sample({ wavelength, spacing, angle }) {
    const peak = braggPeak(wavelength, spacing);
    const detector = 2 * angle;
    const pathDifference = crystalPathDifference(spacing, angle);
    const aligned = peak !== null && Math.abs(angle - peak) <= angleStep / 2 + 1e-12;
    const condition = peak === null ? noReflection : aligned ? 'At peak' : 'Away from peak';
    return {
      peak, detector, pathDifference, aligned,
      metrics: [
        { label: 'First-order peak θ', value: peak ?? noReflection, unit: peak === null ? '' : '°', digits: 2 },
        { label: 'Crystal stage θ', value: angle, unit: '°', digits: 1 },
        { label: 'Detector arm 2θ', value: detector, unit: '°', digits: 1 },
        { label: 'Path difference', value: pathDifference, unit: 'nm', digits: 4 },
        { label: 'Detector condition', value: condition },
      ],
    };
  },
};
