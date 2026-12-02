// Discovery has access to a source directory and two safe extracts. The observed
// periods live in a separate module used only by the comparison stage.
export const SOURCES = Object.freeze([
  Object.freeze({
    id: "theory", role: "Theory", title: "MIT OpenCourseWare · Physical Pendulum",
    locator: "Chapter 24, Appendix 24A · Eqs. 24.C.53, 24.C.59–60",
    detail: "The energy integral yields the amplitude-dependent ideal period. Its expansion gives a constant reference and a leading correction proportional to the squared release angle.",
    url: "https://www.ocw.mit.edu/courses/8-01sc-classical-mechanics-fall-2016/mit8_01scs22_chapter24.pdf#page=17",
    retrieved: "2026-12-02"
  }),
  Object.freeze({
    id: "apparatus", role: "Experiment", title: "Oliveira & Rodrigues · Simple pendulum",
    locator: "Cuadernos de Educación y Desarrollo, 2023 · Table 2, p. 17681",
    detail: "The authors report an effective length of 0.50 m and local gravity of 9.78 m/s². Table 2 lists nominal release angles and measured periods for this apparatus.",
    url: "https://ojs.cuadernoseducacion.com/ojs/index.php/ced/article/download/2316/1994#page=20",
    retrieved: "2026-12-02"
  })
]);

const MODEL_IDS = Object.freeze(["constant", "quadratic", "ideal"]);
const METHOD = Object.freeze({
  constant: "Small-angle reference: T₀ = 2π√(L/g).",
  quadratic: "Leading amplitude correction: T = T₀(1 + θ²/16), with θ in radians.",
  ideal: "Undamped ideal pendulum: evaluate the full energy integral using the arithmetic–geometric mean."
});
const BENEFIT = Object.freeze({
  constant: "Provides an angle-independent reference for every comparison.",
  quadratic: "Tests whether the leading finite-amplitude correction is sufficient.",
  ideal: "Tests whether retaining all ideal amplitude dependence improves agreement."
});
const BENCHMARK = Object.freeze({length: 0.50, gravity: 9.78});
const NUMBER = String.raw`[+-]?(?:\d+(?:\.\d+)?|\.\d+)(?:e[+-]?\d+)?`;
const LENGTH_UNITS = String.raw`(?:millimet(?:er|re)s?|mm|centimet(?:er|re)s?|cm|met(?:er|re)s?|m)\b(?!\s*[/^])`;
const GRAVITY_UNITS = String.raw`(?:[cm]?m\s*\/\s*s\s*\^?\s*2|[cm]?m\s*[·⋅ ]\s*s\s*\^?\s*-\s*2|met(?:er|re)s?\s+per\s+second\s+squared)\b`;
const NEXT_VALUE = String.raw`\s*(?:is\s+|of\s+|equals\s+|=\s*|:\s*|≈\s*)?(${NUMBER})\s*`;

function readQuantity(text, {names, units, dimension, example, shortSymbol}) {
  const labelled = new RegExp(String.raw`\b(?:${names}|${shortSymbol})\b${NEXT_VALUE}(${units})?`, "gi");
  const matches = [...text.matchAll(labelled)];
  if (matches.some(match => !match[2])) {
    throw new Error("Add units to the " + dimension + ", for example " + example + ".");
  }
  if (matches.length === 0) {
    // In natural-language notes an unlabelled quantity is acceptable when its
    // dimensional unit uniquely identifies it within this apparatus.
    const dimensional = new RegExp(String.raw`(?<![\w.+-])(${NUMBER})\s*(${units})`, "gi");
    matches.push(...text.matchAll(dimensional));
  }
  if (matches.length === 0) {
    throw new Error("Specify the " + dimension + " with units, for example " + example + ".");
  }
  const values = matches.map(([, amount, unit]) => {
    const scale = /^(cm|centimet)/i.test(unit) ? 0.01 : /^(mm|millimet)/i.test(unit) ? 0.001 : 1;
    const value = Number(amount) * scale;
    if (!Number.isFinite(value) || value <= 0) throw new Error("Use a positive, finite " + dimension + ".");
    return value;
  });
  if (values.some(value => Math.abs(value - values[0]) > Number.EPSILON * Math.max(value, values[0]) * 4)) {
    throw new Error("The note gives multiple values for " + dimension + ". Specify one value for this protocol.");
  }
  return values[0];
}

export function parseNote(text) {
  if (typeof text !== "string" || !text.trim() || text.length > 12_000) {
    throw new Error("Enter a research note of 1–12,000 characters with effective length and gravity.");
  }
  const clean = text.normalize("NFKC").replace(/−/g, "-");
  const length = readQuantity(clean, {names: "length", shortSymbol: "L", units: LENGTH_UNITS,
    dimension: "effective length", example: "L = 0.50 m"});
  const gravity = readQuantity(clean, {names: "gravity|gravitational acceleration", shortSymbol: "g",
    units: GRAVITY_UNITS, dimension: "gravity", example: "g = 9.78 m/s²"});
  const ranges = clean.matchAll(/\b(?:from|between|angles?|amplitudes?)\s*(?:of|from|between|=|:)?\s*(\d+(?:\.\d+)?)(\s*(?:°|deg(?:rees?)?|rad(?:ians?)?))?\s*(?:to|and|[-–—])\s*(\d+(?:\.\d+)?)(\s*(?:°|deg(?:rees?)?|rad(?:ians?)?))?/gi);
  for (const angleRange of ranges) {
    if (/^(?:from|between)\b/i.test(angleRange[0]) && !angleRange[2] && !angleRange[4]) {
      const before = clean.slice(0, angleRange.index).split(/[.!?;\n]/).at(-1);
      if (!/\b(?:angles?|amplitudes?|periods?|releases?|measurements?|pendulum)\b/i.test(before)) continue;
    }
    if (!angleRange[2] && !angleRange[4]) throw new Error("Specify the release-angle unit, for example 60–90°.");
    if (/rad/i.test(angleRange[2] ?? "") || /rad/i.test(angleRange[4] ?? "")) {
      throw new Error("Express the release-angle range in degrees for this protocol.");
    }
    if (Number(angleRange[1]) !== 60 || Number(angleRange[3]) !== 90) {
      throw new Error("This comparison scores 60–90°. Adjust the note to this range or use a different experiment.");
    }
  }
  const singleAngles = clean.matchAll(/\b(?:release\s+)?angle\s*(?:of|=|:)?\s*(\d+(?:\.\d+)?)(\s*(?:°|deg(?:rees?)?|rad(?:ians?)?))?/gi);
  for (const match of singleAngles) {
    const suffix = clean.slice(match.index + match[0].length);
    if (/^\s*(?:to\b|and\b|[-–—])\s*\d/.test(suffix)) continue; // processed above
    if (!match[2]) throw new Error("Specify the release-angle unit, for example 90°.");
    if (/rad/i.test(match[2])) throw new Error("Express the release angle in degrees for this protocol.");
    const angle = Number(match[1]);
    if (angle < 60 || angle > 90 || angle % 5 !== 0) throw new Error("Scoring uses 60° through 90° in 5° steps. Choose a reserved angle to test.");
  }
  const criteria = clean.matchAll(/\b(?:within|tolerance\s*(?:of|=|:)?|limit\s*(?:of|=|:)?)\s*(\d+(?:\.\d+)?)\s*(?:%|per\s*cent\b)/gi);
  if (Array.from(criteria).some(match => Number(match[1]) !== 2)) {
    throw new Error("The published-case protocol starts at 2%. Begin at 2% and re-score at 1% in the comparison.");
  }
  return {length, gravity};
}

// A strict two-column format keeps imports auditable. Row numbers identify
// the 1-based data record, even when a file is ordered differently.
export function parseCSV(text) {
  if (typeof text !== "string" || !text.trim() || text.length > 65_536) {
    throw new Error("Use a CSV up to 64 KiB with the header angle_deg,period_s.");
  }
  const [header, ...lines] = text.replace(/^\uFEFF/, "").trim().split(/\r\n?|\n/);
  const cells = line => line.split(",").map(cell => cell.trim().replace(/^"([^"]*)"$/, "$1"));
  const fields = cells(header).map(field => field.toLowerCase());
  const angleCol = fields.indexOf("angle_deg");
  const periodCol = fields.indexOf("period_s");
  if (fields.length !== 2 || angleCol < 0 || periodCol < 0) {
    throw new Error("Specify angle and period units in the CSV header: angle_deg,period_s.");
  }
  if (lines.length !== 19) throw new Error("Provide 19 observations at 1°, 5°, 10°, …, 90°.");
  const numeric = new RegExp("^" + NUMBER + "$", "i");
  const seen = new Set();
  return lines.map((line, index) => {
    const columns = cells(line);
    if (columns.length !== 2 || columns.some(cell => !numeric.test(cell))) {
      throw new Error("CSV line " + (index + 2) + " requires two numeric values.");
    }
    const angle = Number(columns[angleCol]), period = Number(columns[periodCol]);
    if (!Number.isFinite(period) || period <= 0 || !Number.isFinite(angle)) {
      throw new Error("Use finite angles and positive periods on CSV line " + (index + 2) + ".");
    }
    if (!(angle === 1 || (angle >= 5 && angle <= 90 && angle % 5 === 0)) || seen.has(angle)) {
      throw new Error("Use each reference angle once: 1°, 5°, 10°, …, 90°.");
    }
    seen.add(angle);
    return {angle, period, row: index + 1};
  }).sort((a, b) => a.angle - b.angle);
}

function requestedModels(note) {
  const lines = [...note.matchAll(/^\s*(?:candidates|models)\s*:\s*(.+)$/gim)];
  if (lines.length === 0) return [...MODEL_IDS];
  if (lines.length !== 1) throw new Error("Use a single Candidates: line for this protocol.");
  const named = lines[0][1].toLowerCase().replace(/[.;]\s*$/, "").split(",").map(id => id.trim());
  if (named.some(id => !MODEL_IDS.includes(id))) {
    throw new Error("Supported candidates are constant, quadratic and ideal. Put their IDs on a Candidates: line, separated by commas.");
  }
  return MODEL_IDS.filter(id => id === "constant" || named.includes(id));
}

export function getModelContext(note) {
  const apparatus = parseNote(note);
  if (/\b(?:model|simulate|estimate|include|fit|measure)\s+(?:the\s+)?(?:air resistance|damping|friction|drag)\b/i.test(note)) {
    throw new Error("This runner models an undamped pendulum. A damping experiment needs amplitude-versus-time observations and a corresponding evaluator.");
  }
  return {
    apparatus,
    question: "Which candidate period laws are adequate across 60–90 degrees on this apparatus?",
    target: "period in seconds",
    allowedModels: requestedModels(note)
  };
}

const SOURCE_IDS = SOURCES.map(source => source.id);
const directory = SOURCES.map(({id, role}) => ({id, role}));
const schemaFor = (key, ids, minItems) => ({
  type: "object", additionalProperties: false, required: [key],
  properties: {[key]: {type: "array", items: {type: "string", enum: ids},
    minItems, maxItems: ids.length, uniqueItems: true}}
});

function validateChoice(raw, key, allowed, required) {
  const data = JSON.parse(raw);
  const ids = data?.[key];
  if (!Array.isArray(ids) || !ids.length || ids.length > allowed.length ||
      new Set(ids).size !== ids.length || ids.some(id => !allowed.includes(id)) ||
      required.some(id => !ids.includes(id)) || Object.keys(data).length !== 1) {
    throw new Error("The proposal did not meet the evidence or executable-model constraints.");
  }
  return ids;
}

function proposalPrompt(context, extracts) {
  const methods = context.allowedModels.map(id => ({id, evaluator: METHOD[id]}));
  return [
    "Choose the plausible, distinct candidate tests supported by these extracts and evaluators. Include the constant reference and select a distinct test for each supported amplitude regime requested. Return a JSON object with modelIds only.",
    JSON.stringify({question: context, evidence: extracts, evaluators: methods})
  ].join("\n");
}

function selectedExtracts(ids) {
  return ids.map(id => {
    const {locator, detail} = SOURCES.find(source => source.id === id);
    return {id, locator, detail};
  });
}

// Common loop for the browser model and the reproducible reference recording.
// infer(prompt, schema, signal) must return only the model response text.
export async function runGroundedModel(context, infer, signal) {
  const requests = [];
  let repairRemaining = true;
  async function choose(stage, prompt, key, allowed, required) {
    const schema = schemaFor(key, allowed, required.length);
    for (;;) {
      signal?.throwIfAborted();
      const response = await infer(prompt, schema, signal);
      signal?.throwIfAborted();
      requests.push({stage, prompt, response});
      try {
        return validateChoice(response, key, allowed, required);
      } catch (error) {
        if (!repairRemaining) throw new Error("Local model proposal could not be validated after one repair. Try the deterministic baseline.");
        repairRemaining = false;
        prompt += "\nRepair the answer. Use each required ID exactly once: " + JSON.stringify(required) + ". Use only allowed IDs and the specified JSON key.";
      }
    }
  }
  const sourcePrompt = "Select the evidence tools needed to ground this apparatus comparison. Request one theory record and one apparatus record. Return sourceIds only.\n" + JSON.stringify({question: context, directory});
  const sourceIds = await choose("Source selection", sourcePrompt, "sourceIds", SOURCE_IDS, SOURCE_IDS);
  const cards = selectedExtracts(sourceIds);
  const modelIds = await choose("Candidate selection", proposalPrompt(context, cards), "modelIds", context.allowedModels, ["constant"]);
  return {sourceIds, modelIds: MODEL_IDS.filter(id => modelIds.includes(id)), requests};
}

const LANGUAGE_OPTIONS = {
  expectedInputs: [{type: "text", languages: ["en"]}], expectedOutputs: [{type: "text", languages: ["en"]}]
};

export async function localModelAvailable() {
  try {
    return typeof globalThis.LanguageModel?.availability === "function" &&
      await globalThis.LanguageModel.availability(LANGUAGE_OPTIONS) === "available";
  } catch {
    return false;
  }
}

export function isLoopbackPage() {
  const page = globalThis.location;
  return Boolean(page && ["http:", "https:"].includes(page.protocol) &&
    ["localhost", "127.0.0.1", "[::1]"].includes(page.hostname));
}

async function inferWithOllama(prompt, schema, signal) {
  if (!isLoopbackPage()) throw new Error("Open the workbench on localhost to use the local Ollama model.");
  let response;
  try {
    response = await fetch("http://127.0.0.1:11434/api/chat", {
      method: "POST", mode: "cors", credentials: "omit", redirect: "error", signal,
      referrerPolicy: "no-referrer", headers: {"Content-Type": "application/json"},
      body: JSON.stringify({model: "llama3.2:1b", stream: false, format: schema,
        options: {temperature: 0, seed: 42, num_predict: 192}, messages: [{role: "user", content: prompt}]})
    });
  } catch (error) {
    signal.throwIfAborted();
    throw new Error("Could not reach Ollama on this computer. Start an existing Ollama installation or choose the recorded proposal.");
  }
  if (!response.ok) {
    throw new Error("Local Ollama returned HTTP " + response.status + ". This mode requires an already installed llama3.2:1b model.");
  }
  const body = await response.json();
  if (typeof body.message?.content !== "string" || body.message.content.length > 4096) {
    throw new Error("Local Ollama returned an invalid response.");
  }
  return body.message.content;
}

function candidateRecords(ids) {
  return ids.map(id => ({
    id, prediction: METHOD[id], rationale: BENEFIT[id], sourceIds: ["theory", "apparatus"],
    domain: "Published pendulum apparatus, releases from 60° through 90°",
    rejection: "Reject adequacy if any reserved angle exceeds the locked relative-error limit."
  }));
}

// Actual local Ollama run on the public apparatus. Prompts and unedited
// responses are retained so a reader can inspect the discovery/scoring split.
export const SAVED_CASE = Object.freeze({
  "model": "llama3.2:1b",
  "modelDigest": "baf6a787fdffd633537aa2eb51cfd54cb93ff08e28040095462bb63daf552878",
  "temperature": 0,
  "seed": 42,
  "recordedAt": "2026-12-02T11:53:38.554Z",
  "sourceIds": [
    "apparatus",
    "theory"
  ],
  "modelIds": [
    "constant",
    "quadratic",
    "ideal"
  ],
  "requests": [
    {
      "stage": "Source selection",
      "prompt": "Select the evidence tools needed to ground this apparatus comparison. Request one theory record and one apparatus record. Return sourceIds only.\n{\"question\":{\"apparatus\":{\"length\":0.5,\"gravity\":9.78},\"question\":\"Which candidate period laws are adequate across 60–90 degrees on this apparatus?\",\"target\":\"period in seconds\",\"allowedModels\":[\"constant\",\"quadratic\",\"ideal\"]},\"directory\":[{\"id\":\"theory\",\"role\":\"Theory\"},{\"id\":\"apparatus\",\"role\":\"Experiment\"}]}",
      "response": "{\"sourceIds\": [\"apparatus\", \"theory\"]}"
    },
    {
      "stage": "Candidate selection",
      "prompt": "Choose the plausible, distinct candidate tests supported by these extracts and evaluators. Include the constant reference and select a distinct test for each supported amplitude regime requested. Return a JSON object with modelIds only.\n{\"question\":{\"apparatus\":{\"length\":0.5,\"gravity\":9.78},\"question\":\"Which candidate period laws are adequate across 60–90 degrees on this apparatus?\",\"target\":\"period in seconds\",\"allowedModels\":[\"constant\",\"quadratic\",\"ideal\"]},\"evidence\":[{\"id\":\"apparatus\",\"locator\":\"Cuadernos de Educación y Desarrollo, 2023 · Table 2, p. 17681\",\"detail\":\"The authors report an effective length of 0.50 m and local gravity of 9.78 m/s². Table 2 lists nominal release angles and measured periods for this apparatus.\"},{\"id\":\"theory\",\"locator\":\"Chapter 24, Appendix 24A · Eqs. 24.C.53, 24.C.59–60\",\"detail\":\"The energy integral yields the amplitude-dependent ideal period. Its expansion gives a constant reference and a leading correction proportional to the squared release angle.\"}],\"evaluators\":[{\"id\":\"constant\",\"evaluator\":\"Small-angle reference: T₀ = 2π√(L/g).\"},{\"id\":\"quadratic\",\"evaluator\":\"Leading amplitude correction: T = T₀(1 + θ²/16), with θ in radians.\"},{\"id\":\"ideal\",\"evaluator\":\"Undamped ideal pendulum: evaluate the full energy integral using the arithmetic–geometric mean.\"}]}",
      "response": "{\n    \"modelIds\": [\n        \"constant\",\n        \"quadratic\",\n        \"ideal\"\n    ]\n}"
    }
  ]
});

export async function discover({note, mode = "baseline", signal} = {}) {
  signal?.throwIfAborted();
  const context = getModelContext(note);
  let label, modelIds, sourceIds, requests = [];
  const trace = ["Parsed effective length and gravity with units."];
  if (mode === "baseline") {
    label = "Deterministic baseline";
    sourceIds = [...SOURCE_IDS];
    modelIds = [...context.allowedModels];
    trace.push("Retrieved two attributed source snapshots.", "Selected supported candidates using the fixed reference rules.");
  } else if (mode === "saved") {
    if (context.apparatus.length !== BENCHMARK.length || context.apparatus.gravity !== BENCHMARK.gravity ||
        context.allowedModels.length !== MODEL_IDS.length) {
      throw new Error("The recorded proposal uses L = 0.50 m, g = 9.78 m/s² and the full candidate catalog. Choose the deterministic baseline or local model for this note.");
    }
    label = "Recorded local model · Llama 3.2 1B";
    let cursor = 0;
    const replay = prompt => {
      const step = SAVED_CASE.requests[cursor++];
      if (step?.prompt !== prompt) throw new Error("This source snapshot differs from the recorded proposal. Use the deterministic baseline.");
      return step.response;
    };
    ({modelIds, sourceIds, requests} = await runGroundedModel(context, replay, signal));
    trace.push("Replayed the recorded Llama 3.2 1B source and candidate choices.", "Validated the recorded candidates against the supported numerical evaluators.");
  } else if (mode === "local" || mode === "ollama") {
    if (mode === "ollama" && !isLoopbackPage()) throw new Error("Open the workbench on localhost to use the local Ollama model.");
    if (mode === "local" && !await localModelAvailable()) throw new Error("A ready on-device language model is required. Choose the recorded proposal or deterministic baseline.");
    signal?.throwIfAborted();
    const controller = new AbortController();
    const forwardAbort = () => controller.abort(signal.reason);
    signal?.addEventListener("abort", forwardAbort, {once: true});
    const timer = setTimeout(() => controller.abort(new DOMException("Local model timed out after 60 seconds.", "TimeoutError")), 60_000);
    let session;
    try {
      let infer = inferWithOllama;
      if (mode === "local") {
        session = await globalThis.LanguageModel.create({...LANGUAGE_OPTIONS, signal: controller.signal});
        infer = (prompt, schema, activeSignal) => session.prompt(prompt, {signal: activeSignal, responseConstraint: schema});
      }
      ({modelIds, sourceIds, requests} = await runGroundedModel(context, infer, controller.signal));
      label = mode === "ollama" ? "Live local Ollama · Llama 3.2 1B" : "Live on-device browser model";
      trace.push(label + " selected two evidence records.", "Validated the model’s candidate IDs against the numerical evaluators.");
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener("abort", forwardAbort);
      session?.destroy();
    }
  } else {
    throw new Error("Unknown discovery mode.");
  }
  signal?.throwIfAborted();
  return {mode, label, modelIds, sourceIds, evidence: selectedExtracts(sourceIds), trace, context,
    requests, candidates: candidateRecords(modelIds)};
}
