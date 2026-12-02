const fullTurn = 2 * Math.PI;
const initialPeakMm = 10;
const naturalAngularFrequency = fullTurn * 2;
const dampingRatios = { base: 0.02, stress: 0.18 };

export function dampedPeriod(ratio) {
  return fullTurn / (naturalAngularFrequency * Math.sqrt(1 - ratio ** 2));
}

export function mountDisplacement(initialMm, ratio, timeSeconds) {
  const decay = ratio * naturalAngularFrequency;
  const angularFrequency = fullTurn / dampedPeriod(ratio);
  const phase = angularFrequency * timeSeconds;
  return initialMm * Math.exp(-decay * timeSeconds) *
    (Math.cos(phase) + decay / angularFrequency * Math.sin(phase));
}

export function positivePeak(initialMm, ratio, cycle) {
  const time = cycle * dampedPeriod(ratio);
  return { time, mm: initialMm * Math.exp(-ratio * naturalAngularFrequency * time) };
}

export function approximatePeaks(initialMm, ratio, cycle) {
  const exponent = -fullTurn * cycle * ratio;
  return [
    initialMm * Math.exp(exponent),
    initialMm * Math.exp(exponent * (1 + ratio ** 2 / 2)),
  ];
}

const mechanicalEngineer = {
  id: "mechanical-engineer",
  role: "Mechanical engineer",
  field: "Vibration dynamics",
  title: "How quickly does a mount stop ringing?",
  context: "An instrument mount behaves like a 2 Hz spring and viscous damper. It is released from rest at 10 mm. Its designer needs the next five positive displacement peaks.",
  question: "Does treating the damped period as the natural period predict each positive peak within 2%?",
  note: "I count whole cycles after release. I want to know whether the same shortcut survives a change of damper.",
  evidenceKind: "Analytical reference · ideal oscillator",
  sources: [{
    title: "MIT 18.03SC · Under, Over and Critical Damping",
    url: "https://ocw.mit.edu/courses/18-03sc-differential-equations-fall-2011/7e212064ad281d00e1dac893b1f722a7_MIT18_03SCF11_s13_2text.pdf#page=2",
    detail: "Case (i), equation 3 gives the exponential envelope and damped angular frequency. At release from rest, positive peaks recur one damped period apart.",
  }],
  axes: { x: "Cycles since release (cycles)", y: "Positive peak (mm)" },
  metric: { type: "percent", limit: 2 },
  candidates: [
    { label: "Natural period", claim: "Using the undamped period between peaks keeps every predicted amplitude within 2%." },
    { label: "Corrected period", claim: "Multiplying the natural period by 1 + ζ²/2 keeps every predicted amplitude within 2%." },
  ],
  scenarios: {
    base: { label: "Light damper", detail: "Damping ratio ζ = 0.02. Compare cycles 1 through 5 after release." },
    stress: { label: "Heavier damper", detail: "Raise the damping ratio to ζ = 0.18, keeping the stiffness, mass and release the same." },
  },
  points: () => [1, 2, 3, 4, 5],
  predict(cycle, scenarioId) {
    return approximatePeaks(initialPeakMm, dampingRatios[scenarioId], cycle);
  },
  reference(cycle, scenarioId) {
    return positivePeak(initialPeakMm, dampingRatios[scenarioId], cycle).mm;
  },
  next: "Record five positive peaks from a real mount at both damper settings. Measure the displacement noise floor before scoring the smallest peaks.",
};

export function rcTimeConstantMs(resistanceKohm, capacitanceMicrofarads) {
  return resistanceKohm * capacitanceMicrofarads;
}

export function rcVoltage(timeMs, tauMs) {
  return -Math.expm1(-timeMs / tauMs);
}

export function rcSolverTrace(tauMs, stepMs, steps) {
  const trace = [{ time: 0, euler: 0, heun: 0 }];
  let euler = 0;
  let heun = 0;
  for (let i = 1; i <= steps; i++) {
    euler += stepMs * (1 - euler) / tauMs;
    const startSlope = (1 - heun) / tauMs;
    const trial = heun + stepMs * startSlope;
    heun += stepMs * (startSlope + (1 - trial) / tauMs) / 2;
    trace.push({ time: i * stepMs, euler, heun });
  }
  return trace;
}

const electricalEngineer = {
  id: "electrical-engineer",
  role: "Electrical engineer",
  field: "Circuit simulation",
  title: "How coarse can a capacitor simulation be?",
  context: "A 1 V step charges an initially empty 1 μF capacitor through a 1 kΩ resistor. The circuit time constant is 1 ms, and the simulator must predict voltage within 30 mV.",
  question: "Which numerical method keeps every sampled voltage within 30 mV when the time step grows?",
  note: "I want to simulate the first 3 ms on a small controller. A larger step saves time, but it can distort the early charging curve.",
  evidenceKind: "Analytical reference · ideal RC circuit",
  sources: [{
    title: "MIT Physics · Direct-Current Circuits",
    url: "https://web.mit.edu/viz/guide/Chapter-7-Direct-Current%20Circuits.pdf#page=13",
    detail: "Section 7.6.1, equations 7.6.15–16 give the capacitor charging curve and its value after one RC time constant.",
  }],
  axes: { x: "Time after step (ms)", y: "Capacitor voltage (V)" },
  metric: { type: "absolute", limit: 0.03 },
  candidates: [
    { label: "Forward Euler", claim: "A single initial-slope update per step keeps each sample within 0.03 V." },
    { label: "Heun's method", claim: "Averaging the starting and predicted ending slopes keeps each sample within 0.03 V." },
  ],
  scenarios: {
    base: { label: "0.1 ms steps", detail: "Ten integration steps per time constant. Compare voltage every 0.5 ms." },
    stress: { label: "0.5 ms steps", detail: "Two integration steps per time constant. Keep the circuit and voltage checkpoints fixed." },
  },
  points: () => [0.5, 1, 1.5, 2, 2.5, 3],
  predict(timeMs, scenarioId) {
    const stepMs = scenarioId === "base" ? 0.1 : 0.5;
    const steps = Math.round(timeMs / stepMs);
    const { euler, heun } = rcSolverTrace(1, stepMs, steps)[steps];
    return [euler, heun];
  },
  reference: timeMs => rcVoltage(timeMs, 1),
  next: "Capture the charge curve on an oscilloscope, measure the actual resistor and capacitor, then score the two time steps against that trace.",
};

const sampleRateHz = 64;

export function cosineSamples(toneHz, clockHz) {
  return Array.from({ length: clockHz }, (_, index) => Math.cos(fullTurn * toneHz * index / clockHz));
}

export function oneSidedSpectrum(samples, clockHz) {
  const count = samples.length;
  const bins = [];
  let bestBin = 0;
  let bestPower = -1;
  for (let bin = 0; bin <= Math.floor(count / 2); bin++) {
    let real = 0;
    let imaginary = 0;
    for (let index = 0; index < count; index++) {
      const phase = fullTurn * bin * index / count;
      real += samples[index] * Math.cos(phase);
      imaginary -= samples[index] * Math.sin(phase);
    }
    const power = real ** 2 + imaginary ** 2;
    const scale = bin === 0 || bin === count / 2 ? 1 : 2;
    bins.push({ hz: bin * clockHz / count, amplitude: scale * Math.sqrt(power) / count });
    if (power > bestPower) {
      bestBin = bin;
      bestPower = power;
    }
  }
  return { bins, peak: bins[bestBin] };
}

export function foldedFrequency(toneHz, clockHz) {
  return Math.abs(toneHz - Math.round(toneHz / clockHz) * clockHz);
}

const signalProcessingEngineer = {
  id: "signal-processing-engineer",
  role: "Signal processing engineer",
  field: "Digital signal processing",
  title: "Where does a sampled tone appear?",
  context: "A recorder samples at 64 Hz. For each calibration tone it captures 64 noiseless, unit-amplitude cosine samples at zero starting phase. All tones land on exact 1 Hz frequency bins.",
  question: "Will the strongest peak in the one-sided spectrum still read the generator frequency above 32 Hz?",
  note: "I know the generator setting and the sample rate. I want to predict what the spectrum display will show before I inspect the sampled signal.",
  evidenceKind: "Synthetic samples · measured DFT peak",
  sources: [{
    title: "MIT 2.161 · Sampling and the Discrete Fourier Transform",
    url: "https://ocw.mit.edu/courses/2-161-signal-processing-continuous-and-discrete-fall-2008/80ec6fb9bd027f30adcdc16577e8ab16_samplingdft.pdf#page=5",
    detail: "Equation 6 describes frequency folding. Equation 15 defines the discrete Fourier transform used to measure the peak from generated samples.",
  }],
  axes: { x: "Generator frequency (Hz)", y: "Strongest spectral peak (Hz)" },
  metric: { type: "absolute", limit: 0.5 },
  candidates: [
    { label: "Generator frequency", claim: "The strongest spectral peak matches the generator setting within 0.5 Hz." },
    { label: "Folded frequency", claim: "The peak lies within 0.5 Hz of the distance to the nearest multiple of the 64 Hz sample rate." },
  ],
  scenarios: {
    base: { label: "Below 32 Hz", detail: "Sweep 4–28 Hz on a 1 Hz bin grid. The Nyquist frequency is 32 Hz." },
    stress: { label: "Cross 32 Hz", detail: "Sweep 20–48 Hz across Nyquist, with the same clock, record length and rectangular window." },
  },
  points: scenarioId => scenarioId === "base" ? [4, 8, 12, 16, 20, 24, 28] : [20, 24, 28, 32, 36, 40, 44, 48],
  predict(toneHz) {
    return [toneHz, foldedFrequency(toneHz, sampleRateHz)];
  },
  reference: toneHz => oneSidedSpectrum(cosineSamples(toneHz, sampleRateHz), sampleRateHz).peak.hz,
  next: "Record the same 40 Hz tone at 64 and 128 samples per second and compare the two peak locations. Keep the record length at one second in both runs.",
};

export const engineeringProfiles = [mechanicalEngineer, electricalEngineer, signalProcessingEngineer];
