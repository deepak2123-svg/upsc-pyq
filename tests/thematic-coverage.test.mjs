import assert from 'node:assert/strict';
import test from 'node:test';
import { THEMATIC_TARGETS, verifyThematicCoverage, verifyThematicEvidence } from '../scripts/verify-thematic-coverage.mjs';

const primary = { leafId: 'permutations', role: 'primary' };
const additional = { leafId: 'counting', role: 'additional' };

function review(reviewerId, decision, placements = []) {
  const rationale = decision === 'approved' ? 'Counts distinct orderings of selected letters.' : 'The view does not assess this concept.';
  return { reviewerId, decision, confidence: 'high', placements, rationale };
}

function fixture() {
  const paperId = 'capf-example-paper';
  const questionId = 'capf-example-paper-1';
  const targets = [...THEMATIC_TARGETS];
  const firstView = THEMATIC_TARGETS[0];
  const firstDecision = { viewId: firstView, reviews: [
    review('Reviewer A', 'approved', [primary, additional]),
    review('Reviewer B', 'approved', [additional, primary]),
  ] };
  return {
    targets,
    expectedPaperIds: [paperId],
    existingQuestionIds: [questionId],
    papers: [{
      paperId, exam: 'CAPF', year: 2025, expectedQuestionNumbers: [1, 2], questionSlots: [
        { number: 1, questionId, disposition: 'official-final', evidence: 'Official final key, Series A, question 1.' },
        { number: 2, disposition: 'withdrawn', evidence: 'Official final key, Series A, question 2.' },
      ],
    }],
    questions: [{
      questionId, paperId, number: 1,
      decisions: [firstDecision, ...targets.slice(1).map(viewId => ({
        viewId, reviews: [review('Reviewer A', 'no-fit'), review('Reviewer B', 'no-fit')],
      }))],
    }],
    leaves: [
      { viewId: firstView, leafId: 'counting' },
      ...targets.map(viewId => ({ viewId, leafId: 'permutations' })),
    ],
    runtime: [primary, additional].map(placement => ({ questionId, exam: 'CAPF', year: 2025, viewId: firstView, ...placement })),
  };
}

test('accepts exact source and runtime membership with agreed decisions and an evidenced withdrawal', () => {
  const input = fixture();
  const report = verifyThematicCoverage(input);
  assert.deepEqual(report.errors, []);
  assert.deepEqual(report.counts, {
    papers: 1, expectedSlots: 2, eligibleSlots: 1, withdrawnSlots: 1,
    destinationDecisions: THEMATIC_TARGETS.length, approvedMemberships: 2, runtimeMemberships: 2,
  });
  assert.deepEqual(report.approved, [...input.runtime].reverse());
});

test('accounts for an official withdrawal while failing on an unexplained exclusion', () => {
  const input = fixture();
  delete input.papers[0].questionSlots[1].evidence;
  assert.match(verifyThematicCoverage(input).errors.join('\n'), /Withdrawal evidence missing/);
  input.papers[0].questionSlots[1].disposition = 'quarantined';
  assert.match(verifyThematicCoverage(input).errors.join('\n'), /Unresolved source disposition/);
});

test('blocks a withdrawn question from reaching thematic runtime membership', () => {
  const input = fixture();
  input.papers[0].questionSlots[1].questionId = 'capf-example-paper-2';
  input.runtime.push({ ...input.runtime[0], questionId: 'capf-example-paper-2' });
  const errors = verifyThematicCoverage(input).errors.join('\n');
  assert.match(errors, /Withdrawn question in runtime membership.*capf-example-paper-2/);
  assert.match(errors, /Unexpected runtime membership.*capf-example-paper-2/);
});

test('fails when the ledger omits an original question or places an existing ID in no paper', () => {
  const input = fixture();
  input.papers[0].questionSlots.shift();
  const errors = verifyThematicCoverage(input).errors.join('\n');
  assert.match(errors, /Missing source slot in capf-example-paper: 1/);
  assert.match(errors, /Existing canonical question has no source slot/);
  assert.match(errors, /Question review does not match a source slot/);
});

test('fails when the checked corpus omits an expected paper', () => {
  const input = fixture();
  input.expectedPaperIds.push('second-paper');
  assert.match(verifyThematicCoverage(input).errors.join('\n'), /Missing source paper: second-paper/);
});

test('requires an independent paper list when the corpus option is enabled', () => {
  const input = fixture();
  delete input.expectedPaperIds;
  assert.deepEqual(verifyThematicEvidence(input).errors, []);
  const errors = verifyThematicEvidence(input, { requirePaperScope: true }).errors.join('\n');
  assert.match(errors, /expected source papers must be an array/);
});

test('fails when one supported destination is omitted from both the input and question decisions', () => {
  const input = fixture();
  input.targets.pop();
  input.questions[0].decisions.pop();
  const errors = verifyThematicCoverage(input).errors.join('\n');
  assert.match(errors, /Missing destination view: cse-csat/);
  assert.match(errors, /Missing destination decision for capf-example-paper-1: cse-csat/);
});

test('fails when the same reviewer supplies both decisions', () => {
  const input = fixture();
  input.questions[0].decisions[0].reviews[1].reviewerId = ' reviewer a ';
  assert.match(verifyThematicCoverage(input).errors.join('\n'), /Reviewer identities must differ/);
});

test('rejects missing confidence and placeholder evidence', () => {
  const input = fixture();
  input.papers[0].questionSlots[0].evidence = ' TBD ';
  delete input.questions[0].decisions[0].reviews[0].confidence;
  input.questions[0].decisions[0].reviews[1].rationale = 'none';
  const errors = verifyThematicEvidence(input).errors.join('\n');
  assert.match(errors, /Source disposition evidence missing/);
  assert.match(errors, /Missing or invalid confidence/);
  assert.match(errors, /Incomplete semantic review/);
});

test('requires a distinct third reviewer and a competing rationale on disagreement', () => {
  const input = fixture();
  const decision = input.questions[0].decisions[0];
  decision.reviews[1] = review('Reviewer B', 'no-fit');
  assert.match(verifyThematicCoverage(input).errors.join('\n'), /Adjudication required/);
  decision.adjudication = {
    ...review('Reviewer A', 'approved', [primary, additional]),
    competingRationale: 'The question uses arrangements, which appear explicitly in this syllabus.',
  };
  assert.match(verifyThematicCoverage(input).errors.join('\n'), /Adjudication needs a third identity/);
  decision.adjudication.reviewerId = 'Reviewer C';
  assert.deepEqual(verifyThematicCoverage(input).errors, []);
});

test('requires adjudication for a low-confidence agreement and blocks a remaining taxonomy gap', () => {
  const input = fixture();
  const decision = input.questions[0].decisions[0];
  decision.reviews[1].confidence = 'low';
  assert.match(verifyThematicCoverage(input).errors.join('\n'), /Adjudication required/);
  decision.adjudication = {
    ...review('Reviewer C', 'gap'),
    competingRationale: 'Neither existing leaf covers the material.',
  };
  assert.match(verifyThematicCoverage(input).errors.join('\n'), /Unresolved taxonomy gap/);
});

test('retains extra tentative placements as evidence and requires a bounded final decision', () => {
  const input = fixture();
  const decision = input.questions[0].decisions[0];
  const extra = { leafId: 'arrangements', role: 'additional' };
  input.leaves.push({ viewId: decision.viewId, leafId: extra.leafId });
  for (const reviewer of decision.reviews) reviewer.placements.push(extra);
  assert.match(verifyThematicCoverage(input).errors.join('\n'), /Adjudication required/);
  decision.adjudication = {
    ...review('Reviewer C', 'approved', [primary, additional]),
    competingRationale: 'The extra leaf would repeat the ordering skill already covered by the primary placement.',
  };
  assert.deepEqual(verifyThematicCoverage(input).errors, []);
  decision.adjudication.placements.push(extra);
  assert.match(verifyThematicCoverage(input).errors.join('\n'), /at most one additional placement/);
});

test('fails on a leaf outside the approved destination', () => {
  const input = fixture();
  input.leaves.shift();
  const errors = verifyThematicCoverage(input).errors.join('\n');
  assert.match(errors, /Invalid destination leaf.*counting/);
  assert.match(errors, /Invalid entry in runtime memberships/);
});

test('explicitly enabling unavailable proposals preserves reviewer evidence and still requires a valid final leaf', () => {
  const input = fixture();
  const decision = input.questions[0].decisions[0];
  const unavailable = { leafId: 'unavailable', role: 'primary' };
  decision.reviews[0].placements = [unavailable];
  decision.reviews[1].placements = [unavailable];
  const options = { adjudicateUnavailableProposals: true };
  assert.match(verifyThematicEvidence(input, options).errors.join('\n'), /Adjudication required/);
  decision.adjudication = { ...review('Reviewer C', 'approved', [unavailable]),
    competingRationale: 'The ordering skill needs the registered counting leaf.' };
  assert.match(verifyThematicEvidence(input, options).errors.join('\n'), /Invalid destination leaf for adjudication/);
  decision.adjudication.placements = [primary, additional];
  assert.deepEqual(verifyThematicCoverage(input, options).errors, []);
  assert.match(verifyThematicEvidence(input).errors.join('\n'), /Invalid destination leaf/);
});

test('catches an unapproved replacement even when the runtime membership count matches', () => {
  const input = fixture();
  input.runtime[0].year = 2024;
  const report = verifyThematicCoverage(input);
  assert.equal(report.counts.approvedMemberships, report.counts.runtimeMemberships);
  assert.match(report.errors.join('\n'), /Missing runtime membership.*2025/);
  assert.match(report.errors.join('\n'), /Unexpected runtime membership.*2024/);
});

test('catches missing and repeated runtime pairs and verifies placement roles when provided', () => {
  const input = fixture();
  input.runtime[1] = { ...input.runtime[0], role: 'additional' };
  const errors = verifyThematicCoverage(input).errors.join('\n');
  assert.match(errors, /Missing runtime membership.*counting/);
  assert.match(errors, /Duplicate entry in runtime memberships/);
  input.runtime[0].role = 'additional';
  assert.match(verifyThematicCoverage(input).errors.join('\n'), /Incorrect runtime placement role/);
});

test('validates evidence and derives approved rows before the runtime export exists', () => {
  const input = fixture();
  const expected = input.runtime;
  delete input.runtime;
  const report = verifyThematicEvidence(input);
  assert.deepEqual(report.errors, []);
  assert.deepEqual(report.approved, [...expected].reverse());
  assert.match(verifyThematicCoverage(input).errors.join('\n'), /runtime memberships must be an array/);
});
