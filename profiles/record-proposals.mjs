// Run with a local Ollama server: node profiles/record-proposals.mjs [profile-id ...]
import { readFile, writeFile } from 'node:fs/promises';
import { profiles } from './catalog.mjs';
import { proposalFormat, readProposal, researchIntake } from './research.mjs';

const endpoint = 'http://127.0.0.1:11434';
const model = 'llama3.2:1b';
const system = [
  'You are a research assistant preparing a falsifiable test before any results are available.',
  'Read the researcher’s note, candidate claims, source abstracts, and two scenario descriptions.',
  'Choose the single most informative stress-test question from testingOptions. Consider what new information a failure or a pass would give this researcher.',
  'Choose the indexed source that provides the strongest methodological or reference evidence for your selected question.',
  'Copy the question exactly, returning JSON with the integer sourceIndex and question. Its named candidate is the hypothesis to investigate.',
].join(' ');
const options = { temperature: 0, seed: 42, num_ctx: 3072, num_predict: 160 };
const resultFile = new URL('./recorded-proposals.json', import.meta.url);

async function ollama(path, body) {
  const request = body && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
  const result = await fetch(endpoint + path, request);
  if (!result.ok) throw new Error('Local Ollama returned ' + result.status + ' for ' + path);
  return result.json();
}

const [tags, version] = await Promise.all([ollama('/api/tags'), ollama('/api/version')]);
const installed = tags.models.find(entry => entry.name === model);
if (!installed) throw new Error('Install ' + model + ' in local Ollama before recording profiles.');
const requested = process.argv.slice(2);
if (requested.some(id => !profiles.some(profile => profile.id === id))) throw new Error('Unknown profile ID.');
let previous = {};
if (requested.length) {
  try {
    previous = JSON.parse(await readFile(resultFile, 'utf8')).records;
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
}

const records = { ...previous };
for (const profile of profiles.filter(profile => !requested.length || requested.includes(profile.id))) {
  const intake = researchIntake(profile);
  const reply = await ollama('/api/generate', {
    model, system, prompt: JSON.stringify(intake), format: proposalFormat(profile), options, stream: false,
  });
  if (!reply.done || reply.done_reason !== 'stop') throw new Error('Incomplete model response for ' + profile.id);
  const record = {
    model: reply.model, modelDigest: installed.digest, ollamaVersion: version.version,
    recordedAt: reply.created_at, intake, rawResponse: reply.response,
  };
  const proposal = readProposal(profile, record);
  records[profile.id] = record;
  console.log(profile.id, proposal.sourceIndex, proposal.focusIndex, proposal.question);
}
await writeFile(resultFile, JSON.stringify({ system, options, records }, null, 2) + '\n', 'utf8');
