import test from "node:test";
import assert from "node:assert/strict";
import {discover, getModelContext, localModelAvailable, parseCSV, parseNote, runGroundedModel, SAVED_CASE} from "./discovery.mjs";

const sample = "Effective length 0.50 m; gravity 9.78 m/s². Which pendulum models predict every period from 60° to 90° within 2% of the measured value?";
const angles = [1, ...Array.from({length: 18}, (_, i) => (i + 1) * 5)];
const csv = ["angle_deg,period_s", ...angles.map(a => a + ",2.0")].join("\n");

test("read a stated length and gravitational acceleration in SI or scaled units", () => {
  for (const text of [sample, "L = 50 cm. g = 978 cm/s^2.", "A 500 mm pendulum, local acceleration 9.78 m/s²."]) {
    assert.deepEqual(parseNote(text), {length: 0.5, gravity: 9.78});
  }
  assert.equal(parseNote(sample.replace("0.50", "0.495")).length, 0.495);
});

test("ambiguous inputs, missing units and unsupported tests stop preparation", () => {
  for (const [text, error] of [
    [sample.replace("0.50 m", "0.50"), /units/],
    [sample.replace("m/s²", "feet/s²"), /units/],
    [sample.replaceAll("°", ""), /release-angle unit/],
    [sample + " Release angle 90.", /release-angle unit/],
    [sample + " Release angle 55°.", /Choose a reserved angle/],
    [sample.replace("60° to 90°", "15–45°"), /scores 60–90/],
    [sample.replace("2%", "1%"), /starts at 2%/],
    [sample.replace("2%", "1 percent"), /starts at 2%/],
    [sample + " Tolerance 1 per cent.", /starts at 2%/],
    ["L = 0.50 m, g = 9.78 m/s². Angles 15–45°. Tolerance 1%.", /scores 60–90/],
    [sample + " L = 0.60 m.", /multiple values/],
    [sample.replace("0.50", "-0.50"), /positive/],
    [sample.replace("0.50", "1e999"), /finite/],
    [sample + " Include damping.", /amplitude-versus-time/],
    [sample + "\nCandidates: magic", /Supported candidates/]
  ]) assert.throws(() => getModelContext(text), error);
});

test("CSV accepts exact angle grid, converts input order and keeps the source record number", () => {
  const reversed = ["period_s,angle_deg", ...angles.toReversed().map(a => '"2.0","' + a + '"')].join("\r\n");
  const result = parseCSV("\ufeff" + reversed);
  assert.deepEqual(result.map(r => r.angle), angles);
  assert.deepEqual(result[0], {angle: 1, period: 2, row: 19});
  assert.deepEqual(result[18], {angle: 90, period: 2, row: 1});
  assert.equal(parseCSV(csv).length, 19);
});

test("CSV rejects missing units, invalid periods, duplicate angles and mismatched grids", () => {
  for (const text of [csv.replace("angle_deg", "angle"), csv.replace("period_s", "period"),
    csv.replace("1,2.0", "0,2.0"), csv.replace("1,2.0", "5,2.0"), csv.split("\n").slice(0, -1).join("\n"),
    csv.replace("1,2.0", "1,0"), csv.replace("1,2.0", "1,1e1000"), csv.replace("1,2.0", "1,=2")]) {
    assert.throws(() => parseCSV(text));
  }
});

test("raw identity details and observations in the note never enter model context or source choice", async () => {
  const expected = await discover({note: sample});
  assert.deepEqual(await discover({note: sample + " Observer ages range from 25 to 50."}), expected);
  for (const descriptor of ["gender", "caste", "religion", "race", "region", "age", "disability"]) {
    const note = sample + "\nResearcher " + descriptor + " group B. Private field: unshared-observation = 1.557 seconds.";
    assert.deepEqual(await discover({note}), expected);
    assert.deepEqual(getModelContext(note), getModelContext(sample));
  }
  assert.deepEqual(expected.modelIds, ["constant", "quadratic", "ideal"]);
  assert.equal(expected.label, "Deterministic baseline");
  assert.deepEqual(expected.requests, []);
  const narrowed = await discover({note: sample + "\nCandidates: ideal"});
  assert.deepEqual(narrowed.modelIds, ["constant", "ideal"]);
});

test("recorded case revalidates the exact genuine local model prompts and responses", async () => {
  const result = await discover({mode: "saved", note: sample});
  assert.deepEqual(result.requests, SAVED_CASE.requests);
  assert.deepEqual(result.modelIds, ["constant", "quadratic", "ideal"]);
  assert.match(SAVED_CASE.modelDigest, /^[a-f0-9]{64}$/);
  assert.equal(SAVED_CASE.model, "llama3.2:1b");
  for (const {prompt} of result.requests) {
    assert.doesNotMatch(prompt, /1\.(512|524|549|557|589|621|641)\b|13\.43|2\.187|1\.016|passes all/i);
  }
  await assert.rejects(discover({mode: "saved", note: sample.replace("0.50", "0.495")}), /recorded proposal uses/);
});

test("model selection rejects unsupported output and consumes at most one shared repair", async () => {
  const context = getModelContext(sample);
  const answers = ['{"sourceIds":["theory"]}', '{"sourceIds":["theory","apparatus"]}', '{"modelIds":["unknown"]}'];
  await assert.rejects(runGroundedModel(context, async () => answers.shift()), /after one repair/);
  assert.equal(answers.length, 0);
  const repaired = ['{"sourceIds":["theory","apparatus"]}', 'invalid', '{"modelIds":["constant","ideal"]}'];
  const run = await runGroundedModel(context, async () => repaired.shift());
  assert.deepEqual(run.modelIds, ["constant", "ideal"]);
  assert.equal(run.requests.length, 3);
});

test("a cancelled discovery stops before model use or source lookup", async () => {
  const signal = AbortSignal.abort();
  for (const mode of ["baseline", "saved", "local", "ollama"]) {
    await assert.rejects(discover({note: sample, mode, signal}), {name: "AbortError"});
  }
  const controller = new AbortController();
  let calls = 0;
  await assert.rejects(runGroundedModel(getModelContext(sample), async () => {
    calls++; controller.abort(); return '{"sourceIds":["theory","apparatus"]}';
  }, controller.signal), {name: "AbortError"});
  assert.equal(calls, 1);
});

test("a public origin never probes Ollama; browser model downloads are skipped", async t => {
  Object.defineProperty(globalThis, "location", {configurable: true, value: new URL("https://example.org/demo")});
  let fetches = 0, creates = 0;
  t.mock.method(globalThis, "fetch", () => { fetches++; throw new Error("Unexpected request"); });
  globalThis.LanguageModel = {availability: async () => "downloadable", create: () => { creates++; }};
  t.after(() => { delete globalThis.location; delete globalThis.LanguageModel; });
  await assert.rejects(discover({note: sample, mode: "ollama"}), /localhost/);
  assert.equal(await localModelAvailable(), false);
  await assert.rejects(discover({note: sample, mode: "local"}), /ready on-device/);
  assert.equal(fetches, 0);
  assert.equal(creates, 0);
});
