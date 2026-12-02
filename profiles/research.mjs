// Both questions in each pair can be answered by the executable stress protocol.
// The model can ask whether the criterion holds, or look for the first failure.
const stressQuestions = {
  mathematician: [
    method => `With 1-, 3- and 4-unit coins, does ${method} give the enumerated minimum coin count for every target amount?`,
    method => `What is the smallest tested amount, if any, for which ${method} uses more coins than the enumerated minimum with 1-, 3- and 4-unit coins?`,
  ],
  'experimental-physicist': [
    method => `At an assumed length of 0.495 m, does ${method} predict each published period from 60° to 90° within 2%?`,
    method => `After shortening the assumed length by 5 mm, at which tested release angle, if any, does ${method} first miss the measured period by more than 2%?`,
  ],
  astronomer: [
    method => `For the four outer planets, does ${method} predict each published sidereal period within half a year?`,
    method => `Moving outward from Jupiter, which planet, if any, is the first whose published period differs from ${method} by more than half a year?`,
  ],
  'mechanical-engineer': [
    method => `With damping ratio 0.18, does ${method} predict each of the first five positive peak amplitudes within 2% of the damped-oscillator solution?`,
    method => `At damping ratio 0.18, on which cycle, if any, does ${method} first miss the positive peak amplitude by more than 2%?`,
  ],
  'electrical-engineer': [
    method => `With 0.5 ms integration steps, does ${method} predict every sampled capacitor voltage within 30 mV of the charging curve?`,
    method => `At which voltage checkpoint, if any, does ${method} first deviate from the exact charging curve by over 30 mV when using 0.5 ms steps?`,
  ],
  'signal-processing-engineer': [
    method => `Across the 20–48 Hz generator sweep, does ${method} predict each measured spectral peak within 0.5 Hz at a 64 Hz sample rate?`,
    method => `At which generator setting, if any, does ${method} first miss the measured spectral peak by more than 0.5 Hz during the sweep across 32 Hz?`,
  ],
  statistician: [
    method => `When the event probability rises to 20%, does ${method} keep the chance of zero events within one percentage point of the exact binomial probability at every batch size?`,
    method => `At 20% event probability, which tested batch size, if any, is the first where ${method} misses the exact zero-event probability by more than one percentage point?`,
  ],
  'computer-scientist': [
    method => `For arrays whose sizes are powers of two, does ${method} exactly predict the most midpoint probes used by a successful lookup?`,
    method => `What is the smallest power-of-two array size tested, if any, where ${method} disagrees with the largest counted number of midpoint probes?`,
  ],
  'climate-scientist': [
    method => `As albedo increases from 0.40 to 0.60, does ${method} predict each effective emission temperature within 2 K of the energy balance?`,
    method => `Over the brighter-planet scan, at which albedo, if any, does ${method} first depart from the exact effective emission temperature by more than 2 K?`,
  ],
  'materials-scientist': [
    method => `Over the 0.120–0.260 nm wavelength scan, does ${method} predict the first-order Bragg angle within one degree of the exact geometry?`,
    method => `Across the longer-wavelength scan, at which wavelength, if any, does ${method} first miss the exact Bragg angle by more than one degree?`,
  ],
};

function testingOptions(profile) {
  return profile.candidates.flatMap(({ label }, focusIndex) =>
    stressQuestions[profile.id].map(frame => ({ focusIndex, question: frame('“' + label + '”') })));
}

// The research stage receives claims and source summaries. Measurements, generated
// reference values, predictions and scores belong to the separate experiment runner.
export function researchIntake(profile) {
  return {
    role: profile.role,
    context: profile.context,
    note: profile.note,
    userQuestion: profile.question,
    candidates: profile.candidates.map(({ label, claim }, focusIndex) => ({ focusIndex, label, claim })),
    scenarios: profile.scenarios,
    sources: profile.sources.map(({ title, detail }, sourceIndex) => ({ sourceIndex, title, abstract: detail })),
    variables: profile.axes,
    tolerance: profile.metric,
    testingOptions: testingOptions(profile),
  };
}

export function proposalFormat(profile) {
  return {
    type: 'object',
    properties: {
      sourceIndex: { type: 'integer', enum: profile.sources.map((_, i) => i) },
      question: { type: 'string', enum: testingOptions(profile).map(option => option.question) },
    },
    required: ['sourceIndex', 'question'],
    additionalProperties: false,
  };
}

export function readProposal(profile, record) {
  if (!record || !record.model || !Number.isFinite(Date.parse(record.recordedAt)) ||
      JSON.stringify(record.intake) !== JSON.stringify(researchIntake(profile))) {
    throw new Error('This research proposal needs a recording for the current profile.');
  }
  const reply = JSON.parse(record.rawResponse);
  if (!reply || Object.keys(reply).length !== 2 ||
      !Number.isInteger(reply.sourceIndex) || !profile.sources[reply.sourceIndex] ||
      typeof reply.question !== 'string') {
    throw new Error('The recorded source or hypothesis falls outside the available evidence.');
  }
  const choice = testingOptions(profile).find(option => option.question === reply.question);
  if (!choice) {
    throw new Error('The researcher must supply one bounded testing question.');
  }
  return {
    model: record.model,
    recordedAt: record.recordedAt,
    sourceIndex: reply.sourceIndex,
    focusIndex: choice.focusIndex,
    question: choice.question,
  };
}

const fixtureURL = new URL('./recorded-proposals.json', import.meta.url);
let recordings;

async function loadRecordings() {
  if (fixtureURL.protocol === 'file:' && typeof process !== 'undefined' && process.versions?.node) {
    const { readFile } = await import('node:fs/promises');
    return JSON.parse(await readFile(fixtureURL, 'utf8'));
  }
  const response = await fetch(fixtureURL);
  if (!response.ok) throw new Error('The recorded researcher proposals could not be loaded.');
  return response.json();
}

export async function prepareResearch(profile) {
  recordings ??= loadRecordings().catch(error => {
    recordings = undefined;
    throw error;
  });
  const { records } = await recordings;
  return readProposal(profile, records[profile.id]);
}
