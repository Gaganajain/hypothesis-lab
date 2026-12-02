import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { profiles } from './catalog.mjs';
import { prepareResearch, readProposal, researchIntake } from './research.mjs';

const fixture = JSON.parse(await readFile(new URL('./recorded-proposals.json', import.meta.url), 'utf8'));

test('each researcher recording replays its original model-selected source, hypothesis and question', async () => {
  assert.deepEqual(Object.keys(fixture.records).sort(), profiles.map(p => p.id).sort());
  const questions = new Set();
  for (const profile of profiles) {
    const record = fixture.records[profile.id];
    assert.match(record.modelDigest, /^[a-f0-9]{64}$/u);
    assert.ok(record.ollamaVersion);
    const raw = JSON.parse(record.rawResponse);
    const option = record.intake.testingOptions.find(item => item.question === raw.question);
    assert.ok(option);
    const proposal = await prepareResearch(profile);
    assert.deepEqual(proposal, {
      model: 'llama3.2:1b', recordedAt: record.recordedAt,
      sourceIndex: raw.sourceIndex, focusIndex: option.focusIndex, question: raw.question,
    });
    assert.ok(profile.sources[proposal.sourceIndex].url);
    assert.ok(profile.candidates[proposal.focusIndex].claim);
    questions.add(proposal.question);
  }
  assert.equal(questions.size, profiles.length);
});

test('the intake uses only note, protocol and source material available before a test', async () => {
  function withheld() { throw new Error('Research accessed an experimental result'); }
  for (const profile of profiles) {
    const unopened = { ...profile, points: withheld, predict: withheld, reference: withheld };
    const intake = researchIntake(unopened);
    assert.deepEqual(Object.keys(intake).sort(),
      ['role', 'context', 'note', 'userQuestion', 'candidates', 'scenarios', 'sources', 'variables', 'tolerance', 'testingOptions'].sort());
    assert.deepEqual(intake, fixture.records[profile.id].intake);
    await prepareResearch(unopened);
  }
});

test('replay rejects stale intake, out-of-bounds decisions and invalid questions', () => {
  const profile = profiles[0];
  const record = fixture.records[profile.id];
  const raw = JSON.parse(record.rawResponse);
  const replaceReply = replacement => ({ ...record, rawResponse: JSON.stringify({ ...raw, ...replacement }) });
  assert.throws(() => readProposal({ ...profile, note: 'Changed intake' }, record), /current profile/);
  for (const replacement of [
    { sourceIndex: -1 }, { sourceIndex: 99 }, { focusIndex: '0' }, { focusIndex: 100 },
    { question: 'Solved.' }, { question: 'Which test? Which result?' },
    { question: 'Is the measured temperature different in these crystals?' }, { verdict: 'supported' },
  ]) {
    assert.throws(() => readProposal(profile, replaceReply(replacement)));
  }
});
