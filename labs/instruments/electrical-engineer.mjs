import { rcSolverTrace, rcTimeConstantMs, rcVoltage } from '../../profiles/engineering.mjs';

const secondsPerMillisecond = 2;
const componentValues = [0.5, 1, 2];
const choices = (values, unit) => values.map(value => ({ value, label: value + ' ' + unit }));

export default {
  name: 'RC charging bench',
  hint: 'Tap the resistor or capacitor to fit the next size. Close the brass switch to charge. Two display seconds advance the circuit by 1 ms.',
  evidence: 'Analytical calculation · ideal RC circuit with Euler and Heun integration',
  actionLabel: 'Close switch',
  inputs: [
    { key: 'resistance', label: 'Resistance', unit: 'kΩ', min: 0.5, max: 2, step: 0.5, value: 1, choices: choices(componentValues, 'kΩ') },
    { key: 'capacitance', label: 'Capacitance', unit: 'µF', min: 0.5, max: 2, step: 0.5, value: 1, choices: choices(componentValues, 'µF') },
    { key: 'stepFraction', label: 'Integration step', unit: 'τ', min: 0.1, max: 0.5, step: 0.1, value: 0.5, choices: choices([0.1, 0.5], 'τ') },
    { key: 'checkpoint', label: 'Stop at', unit: 'τ', min: 0.5, max: 3, step: 0.5, value: 1 },
  ],
  actions: () => [{ label: 'Discharge capacitor', patch: {} }],
  prepare({ resistance, capacitance, stepFraction }) {
    const tau = rcTimeConstantMs(resistance, capacitance);
    const stepMs = stepFraction * tau;
    const trace = rcSolverTrace(tau, stepMs, Math.round(3 / stepFraction));
    return { tau, stepMs, trace };
  },
  duration: (p, { tau }) => p.checkpoint * tau * secondsPerMillisecond,
  step: (_p, { tau }) => 0.5 * tau * secondsPerMillisecond,
  sample({ checkpoint }, t, { tau, stepMs, trace }) {
    const elapsedMs = Math.max(0, Math.min(t / secondsPerMillisecond, checkpoint * tau));
    // Half-tau checkpoints fall on both supported solver grids at every component setting.
    const checkpointsPassed = Math.floor(elapsedMs / (0.5 * tau) + 1e-9);
    const checkpointMs = checkpointsPassed * 0.5 * tau;
    const numerical = trace[Math.round(checkpointMs / stepMs)];
    const voltage = rcVoltage(elapsedMs, tau);
    return {
      tau, stepMs, trace, elapsedMs, checkpointMs, voltage, euler: numerical.euler, heun: numerical.heun,
      metrics: [
        { label: 'Capacitor voltage', value: voltage, unit: 'V', digits: 5 },
        { label: 'Circuit time', value: elapsedMs, unit: 'ms', digits: 3 },
        { label: 'Time constant', value: tau, unit: 'ms', digits: 3 },
        { label: 'Numerical step', value: stepMs, unit: 'ms', digits: 3 },
        { label: 'Solver checkpoint', value: checkpointMs, unit: 'ms', digits: 3 },
        { label: 'Analytical at checkpoint', value: rcVoltage(checkpointMs, tau), unit: 'V', digits: 5 },
        { label: 'Euler at checkpoint', value: numerical.euler, unit: 'V', digits: 6 },
        { label: 'Heun at checkpoint', value: numerical.heun, unit: 'V', digits: 6 },
      ],
    };
  },
};
