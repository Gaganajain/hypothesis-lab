import { SOURCES } from '../discovery.mjs';
import { lockRun, MODELS, SCORED_ANGLES } from '../engine.mjs';

const protocols = new Map();

export const physicist = {
  id: 'experimental-physicist', role: 'Experimental physicist', field: 'Classical mechanics',
  title: 'How much does the release angle change a pendulum’s period?',
  context: 'A researcher is calibrating a half-metre pendulum. At large angles, the textbook small-angle approximation starts to drift.',
  question: 'Which period law stays within 2% of every published observation between 60° and 90°?',
  note: 'Use 9.78 m/s² for gravity. Freeze every prediction before opening the seven measured periods from Table 2. Then change the assumed effective length by 5 mm and repeat.',
  evidenceKind: 'Published laboratory measurements', sources: SOURCES,
  axes: { x: 'Release angle (°)', y: 'Oscillation period (s)' }, metric: { type: 'percent', limit: 2 },
  candidates: MODELS.map(model => ({ label: model.name, claim: `${model.formula}. ${model.assumptions}` })),
  scenarios: {
    base: { label: '0.500 m effective length', detail: 'Use the paper’s nominal length and compare seven large-angle predictions.' },
    stress: { label: '0.495 m effective length', detail: 'Shorten the assumed effective length by 5 mm and compare against the same observations.' },
  },
  points: () => SCORED_ANGLES,
  predict(angle, scenario) {
    if (!protocols.has(scenario)) {
      protocols.set(scenario, lockRun({ length: scenario === 'stress' ? 0.495 : 0.5, gravity: 9.78, angles: SCORED_ANGLES }));
    }
    const { modelIds, predictions, angles } = protocols.get(scenario);
    return modelIds.map(id => predictions[id][angles.indexOf(angle)]);
  },
  async reference(angle) {
    const { MEASUREMENTS } = await import('../measurements.mjs');
    return MEASUREMENTS.find(row => row.angle === angle).period;
  },
  next: 'Measure the distance from the pivot to the bob’s centre of mass independently, then repeat the high-angle releases.',
};
