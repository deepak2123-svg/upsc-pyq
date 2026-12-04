import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync, rmdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  buildThematicPlacementRelease, updateThematicPlacementReleases,
} from '../scripts/build-thematic-placement-release.mjs';
import { THEMATIC_TARGETS } from '../scripts/verify-thematic-coverage.mjs';

const questionId = 'capf-example-001';
const evidenceId = 'capf-example';
const source = { questionId, exam: 'CAPF', year: 2025 };
const expectedSourceTextHash = 'a'.repeat(64);
const expectedOptionsHash = 'c'.repeat(64);
const expectedAnswerHash = 'e'.repeat(64);
const before = { version: 1, releases: [] };

function evidence(prefix) {
  return {
    expectedPaperIds: [evidenceId],
    existingQuestionIds: [questionId, 'capf-example-002'],
    papers: [{
      paperId: evidenceId, exam: 'CAPF', year: 2025, expectedQuestionNumbers: [1, 2], questionSlots: [
        { number: 1, questionId, disposition: 'official-final', evidence: 'Official final answer key, question one.' },
        { number: 2, questionId: 'capf-example-002', disposition: 'withdrawn', evidence: 'Recorded as dropped in final answer key.' },
      ],
    }],
    questions: [{
      questionId, paperId: evidenceId, number: 1, expectedSourceTextHash, expectedOptionsHash, expectedAnswerHash,
      decisions: THEMATIC_TARGETS.map(viewId => ({
        viewId,
        reviews: ['a-reviewer', 'b-reviewer'].map(reviewerId => ({
          reviewerId,
          confidence: 'high',
          decision: viewId === 'nda-maths' ? 'approved' : 'no-fit',
          rationale: viewId === 'nda-maths' ? 'The question counts possible orderings of a group.' : 'This view has no corresponding assessed skill.',
          placements: viewId === 'nda-maths' ? [{ leafId: `${prefix}-${viewId}`, role: 'primary' }] : [],
        })),
      })),
    }],
  };
}

function baseline(prefix) {
  return {
    leaves: [
      ...THEMATIC_TARGETS.map(viewId => ({ viewId, leafId: `${prefix}-${viewId}` })),
      { viewId: 'nda-maths', leafId: `${prefix}-counting` },
    ],
    runtime: [
      { ...source, viewId: 'nda-maths', leafId: `${prefix}-counting` },
      ...(prefix === 'pdf' ? [{ ...source, viewId: 'nda-gs', leafId: 'pdf-nda-gs' }] : []),
    ],
  };
}

function fixture() {
  return {
    revision: 'pilot-1',
    officialEvidence: evidence('pdf'), officialBaseline: baseline('pdf'),
    legacyEvidence: evidence('legacy'), legacyBaseline: baseline('legacy'),
  };
}

test('builds stable before guards and reviewed placements in both layouts', () => {
  const input = fixture();
  const release = buildThematicPlacementRelease(input);
  assert.deepEqual(release, {
    revision: 'pilot-1',
    placements: [
      {
        questionId, target: 'NDA', viewId: 'nda-gs', expectedSourceTextHash, expectedOptionsHash, expectedAnswerHash,
        primaryLeafId: null, additionalLeafIds: [], previousLeafIds: ['pdf-nda-gs'],
        legacy: { primaryLeafId: null, additionalLeafIds: [], previousLeafIds: [] },
      },
      {
        questionId, target: 'NDA', viewId: 'nda-maths', expectedSourceTextHash, expectedOptionsHash, expectedAnswerHash,
        primaryLeafId: 'pdf-nda-maths', additionalLeafIds: [], previousLeafIds: ['pdf-counting'],
        legacy: { primaryLeafId: 'legacy-nda-maths', additionalLeafIds: [], previousLeafIds: ['legacy-counting'] },
      },
    ],
  });
  input.officialEvidence.questions[0].decisions.reverse();
  input.officialBaseline.runtime.reverse();
  assert.deepEqual(buildThematicPlacementRelease(input), release);
});

test('rejects divergent source dispositions and source text hashes', () => {
  const input = fixture();
  const slot = input.legacyEvidence.papers[0].questionSlots[0];
  slot.disposition = 'official-provisional';
  assert.throws(() => buildThematicPlacementRelease(input), /disagree on source slots or dispositions/);
  slot.disposition = 'official-final';
  input.legacyEvidence.questions[0].expectedSourceTextHash = 'b'.repeat(64);
  assert.throws(() => buildThematicPlacementRelease(input), /disagree on source question IDs or hashes/);
});

test('requires the same options hash in both reviewed layouts', () => {
  const input = fixture();
  input.legacyEvidence.questions[0].expectedOptionsHash = 'd'.repeat(64);
  assert.throws(() => buildThematicPlacementRelease(input), /disagree on source question IDs or hashes/);
  delete input.legacyEvidence.questions[0].expectedOptionsHash;
  assert.throws(() => buildThematicPlacementRelease(input), /Invalid expected options hash/);
});

test('requires the same accepted-answer hash in both reviewed layouts', () => {
  const input = fixture();
  input.legacyEvidence.questions[0].expectedAnswerHash = 'f'.repeat(64);
  assert.throws(() => buildThematicPlacementRelease(input), /disagree on source question IDs or hashes/);
  delete input.legacyEvidence.questions[0].expectedAnswerHash;
  assert.throws(() => buildThematicPlacementRelease(input), /Invalid expected accepted-answer hash/);
});

test('blocks a reopened decision even if two previous reviewers agreed', () => {
  const input = fixture();
  input.officialEvidence.questions[0].decisions[0].reopenReason = 'The independent crosswalk found the stem tests a different concept.';
  assert.throws(() => buildThematicPlacementRelease(input), /Reopened semantic decision/);
});

test('rejects divergent affirmative and no-fit decisions between layouts', () => {
  const input = fixture();
  const decision = input.legacyEvidence.questions[0].decisions[0];
  decision.reviews = decision.reviews.map(review => ({
    ...review, decision: 'no-fit', placements: [], rationale: 'This numerical pattern has no assessed topic here.',
  }));
  assert.throws(() => buildThematicPlacementRelease(input), /disagree on syllabus applicability/);
});

test('blocks publication if independently enumerated scope or semantic evidence is missing', () => {
  const input = fixture();
  delete input.officialEvidence.expectedPaperIds;
  assert.throws(() => buildThematicPlacementRelease(input), /expected source papers must be an array/);
  input.officialEvidence.expectedPaperIds = [evidenceId];
  input.officialEvidence.questions[0].decisions[0].reviews.pop();
  assert.throws(() => buildThematicPlacementRelease(input), /Expected two semantic reviews/);
});

test('an exact placement correction keeps the complete roster and excludes unreviewed destinations', () => {
  const input = fixture();
  const correctionScope = new Map([[questionId, new Set(['nda-maths'])]]);
  for (const evidence of [input.officialEvidence, input.legacyEvidence]) {
    const paper = evidence.papers[0];
    const unrelatedId = 'capf-example-003';
    paper.expectedQuestionNumbers.push(3);
    paper.questionSlots.push({ number: 3, questionId: unrelatedId, disposition: 'official-final', evidence: 'Recorded in the published key.' });
    evidence.existingQuestionIds.push(unrelatedId);
    evidence.questions[0].decisions = evidence.questions[0].decisions.filter(row => row.viewId === 'nda-maths');
  }
  assert.throws(() => buildThematicPlacementRelease(input), /Missing canonical question review/);
  assert.throws(() => buildThematicPlacementRelease(input, { correctionScope }), /Invalid PDF syllabus baseline membership/);
  input.officialBaseline.runtime = input.officialBaseline.runtime.filter(row => row.viewId === 'nda-maths');
  assert.deepEqual(buildThematicPlacementRelease(input, { correctionScope }).placements.map(row => row.viewId), ['nda-maths']);
  input.legacyEvidence.papers[0].questionSlots.pop();
  assert.throws(() => buildThematicPlacementRelease(input, { correctionScope }), /Missing source slot/);
});

test('rejects an invalid source attribution, duplicate or withdrawn baseline membership', () => {
  const input = fixture();
  const row = input.officialBaseline.runtime[0];
  input.officialBaseline.runtime.push({ ...row });
  assert.throws(() => buildThematicPlacementRelease(input), /Duplicate PDF syllabus baseline membership/);
  input.officialBaseline.runtime.pop();
  row.year = 2024;
  assert.throws(() => buildThematicPlacementRelease(input), /Invalid PDF syllabus baseline membership/);
  row.year = 2025;
  row.questionId = 'capf-example-002';
  assert.throws(() => buildThematicPlacementRelease(input), /Invalid PDF syllabus baseline membership/);
});

test('keeps existing release revisions immutable and checks without appending', () => {
  const release = buildThematicPlacementRelease(fixture());
  assert.throws(() => updateThematicPlacementReleases(before, release, { checkOnly: true }), /is missing/);
  const published = updateThematicPlacementReleases(before, release);
  assert.equal(updateThematicPlacementReleases(published, release, { checkOnly: true }), published);
  assert.equal(updateThematicPlacementReleases(published, release), published);
  assert.throws(() => updateThematicPlacementReleases(published, { ...release, placements: [] }), /differs from its reviewed evidence/);
  assert.deepEqual(before.releases, []);
});

test('publishes through the CLI only after validation and can verify the existing file in place', t => {
  const directory = mkdtempSync(join(tmpdir(), 'puraan-theme-publisher-'));
  t.after(() => {
    for (const file of readdirSync(directory)) rmSync(join(directory, file));
    rmdirSync(directory);
  });
  const input = fixture();
  const sourceFiles = ['officialEvidence', 'officialBaseline', 'legacyEvidence', 'legacyBaseline'].map(name => {
    const path = join(directory, name + '.json');
    writeFileSync(path, JSON.stringify(input[name]));
    return path;
  });
  const scriptPath = fileURLToPath(new URL('../scripts/build-thematic-placement-release.mjs', import.meta.url));
  const output = join(directory, 'release.json');
  const original = JSON.stringify(before);
  writeFileSync(output, original);
  const invoke = (...options) => spawnSync(process.execPath, [
    scriptPath, ...options, input.revision, ...sourceFiles, output,
  ], { encoding: 'utf8' });

  const missing = invoke('--check');
  assert.equal(missing.status, 1);
  assert.match(missing.stderr, /is missing/);
  assert.equal(readFileSync(output, 'utf8'), original);

  const written = invoke();
  assert.equal(written.status, 0, written.stderr);
  const published = readFileSync(output, 'utf8');
  assert.equal(invoke('--check').status, 0);
  assert.equal(invoke().status, 0);
  assert.equal(readFileSync(output, 'utf8'), published);

  input.legacyEvidence.questions[0].expectedSourceTextHash = 'b'.repeat(64);
  writeFileSync(sourceFiles[2], JSON.stringify(input.legacyEvidence));
  assert.equal(invoke().status, 1);
  assert.equal(readFileSync(output, 'utf8'), published);
});
