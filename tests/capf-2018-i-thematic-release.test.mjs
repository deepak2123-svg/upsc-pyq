import assert from 'node:assert/strict';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import key from '../content/audits/capf-2018-i/series-a-key.json' with { type: 'json' };
import paper from '../content/capf-2018-i-official-paper.json' with { type: 'json' };
import { buildCapf2018ThematicRelease, capf2018SourceEvidence } from '../scripts/build-capf-2018-i-thematic-release.mjs';
import { sha256Json } from '../scripts/build-capf-thematic-source.mjs';
import { THEMATIC_TARGETS } from '../scripts/verify-thematic-coverage.mjs';

const source = capf2018SourceEvidence();
const withdrawnNumbers = [41, 92, 108, 124];
const patternLeaf = 'subtopic:csat:general-mental-ability:mental-ability:logical-and-numerical-patterns';
const figures = [
  [17, 'segment', '66b2e84fd7c3330ad9c52a176bb0b2144bd9397fa9389b91c60c48391f623ba8', 'A'],
  [19, 'number-diagrams', '55f9f24f9398f1b6a6e8104732d8c984bfbe73a9a4dc7dca6fad73770f45810e', 'C'],
  [55, 'triangle', '054994e07470d59841962a897db14dddb0ad358285c3b928ac81287097a6efc8', 'D'],
];

// These packets exercise the compiler. The actual reviewers supply separate signed records.
function fixturePackets() {
  return ['a', 'b'].map(suffix => ({
    paperId: 'capf-2018-i', reviewerId: `capf2018_review_${suffix}`,
    rows: source.rows.map(({ number, questionId, expectedSourceTextHash }) => {
      const identity = { number, questionId, sourceTextHash: expectedSourceTextHash };
      if (withdrawnNumbers.includes(number)) return { ...identity, disposition: 'withdrawn', rationale: 'The archived Series A answer grid marks this slot X.' };
      const views = Object.fromEntries(THEMATIC_TARGETS.map(view => [view, {
        decision: 'no-fit', confidence: 'high', rationale: 'Unassigned in the publisher test fixture.',
      }]));
      if (number === 19) views['cse-csat'] = {
        decision: 'approved', confidence: 'high', primaryLeafId: patternLeaf,
        rationale: 'Identify the missing quadrant value from the common total shown by the circles.',
      };
      return { ...identity, tag: 'Static', concept: 'Publisher regression fixture', views };
    }),
  }));
}

test('CAPF 2018 binds every printed slot, the corrected source IDs and all four withdrawals to the archived key', () => {
  const { exam, year, expectedQuestionNumbers, questionSlots } = source.papers[0];
  assert.deepEqual([exam, year], ['CAPF', 2018]);
  assert.deepEqual(expectedQuestionNumbers, Array.from({ length: 125 }, (_, index) => index + 1));
  assert.deepEqual(source.rows.map(row => row.number), expectedQuestionNumbers);
  assert.equal(new Set(questionSlots.map(slot => slot.questionId)).size, 125);
  assert.equal(questionSlots.filter(slot => slot.disposition === 'official-final').length, 121);
  assert.deepEqual(questionSlots.filter(slot => slot.questionId.startsWith('cds-')).map(slot => slot.number), [74, 80, 82, 94, 95, 99, 106, 115, 117, 119]);
  assert.equal(questionSlots[115].questionId, 'capf-2018-i-116');
  assert.ok(questionSlots.every(slot => slot.questionId !== 'cds-2018-2018-116'));
  const withdrawn = questionSlots.filter(slot => slot.disposition === 'withdrawn');
  assert.deepEqual(withdrawn.map(slot => slot.number), withdrawnNumbers);
  for (const slot of withdrawn) {
    assert.equal(slot.expectedAnswerHash, sha256Json([]));
    assert.match(slot.evidence, /marked X/);
  }
  for (const row of source.rows) {
    assert.equal(row.expectedAnswerHash, sha256Json(key.cells[row.number]));
    assert.equal(row.expectedKeyDocumentHash, key.keyPdfSha256);
    assert.equal(row.expectedSourceDocumentHash, paper.source.originalPdfSha256);
    for (const field of ['expectedSourceTextHash', 'expectedOptionsHash']) assert.match(row[field], /^[a-f0-9]{64}$/);
  }
  const keyPath = fileURLToPath(new URL('../public/papers/capf-2018-i/archived-final-key.pdf', import.meta.url));
  assert.throws(() => capf2018SourceEvidence(keyPath), /Original CAPF booklet PDF changed/);
});

test('CAPF 2018 preserves the three original figures and all eight links to the single statement-directions block', () => {
  assert.deepEqual(source.rows.filter(row => row.expectedFigureHash).map(row => row.number), [17, 19, 55]);
  for (const [number, filename, hash, answer] of figures) {
    const row = source.rows[number - 1];
    assert.equal(row.expectedFigureHash, sha256Json([`/question-figures/capf-2018-i-q${number}-${filename}.png`, null]));
    assert.equal(row.expectedFigureAssetHash, hash);
    assert.equal(row.expectedAnswerHash, sha256Json([answer]));
  }
  const sharedRows = source.rows.filter(row => row.expectedSharedContextHash);
  assert.deepEqual(sharedRows.map(row => row.number), [59, 60, 61, 62, 63, 64, 65, 66]);
  assert.equal(new Set(sharedRows.map(row => row.expectedSharedContextHash)).size, 1);
  assert.equal(new Set(sharedRows.map(row => row.expectedOptionsHash)).size, 1);
});

test('CAPF 2018 rejects reused reviewer IDs, missing slots, changed hashes and placements for withdrawn items', () => {
  const [first, second] = fixturePackets();
  assert.throws(() => buildCapf2018ThematicRelease(first, { ...second, reviewerId: first.reviewerId }), /Expected independent identity/);
  assert.throws(() => buildCapf2018ThematicRelease(first, { ...second, rows: second.rows.filter(row => row.number !== 92) }), /Incomplete .* coverage/);
  second.rows[91].views = first.rows[18].views;
  assert.throws(() => buildCapf2018ThematicRelease(first, second), /explicit withdrawal with rationale and no placements for Q92/);
  delete second.rows[91].views;
  second.rows[73].sourceTextHash = '0'.repeat(64);
  assert.throws(() => buildCapf2018ThematicRelease(first, second), /Invalid source identity or hash.*Q74/);
});

test('CAPF 2018 compiles both layouts with complete per-view coverage and exact source hashes', () => {
  const result = buildCapf2018ThematicRelease(...fixturePackets());
  assert.deepEqual(result.report.unresolved, []);
  assert.equal(result.report.sourceSlots, 125);
  assert.equal(result.report.withdrawnSlots, 4);
  assert.equal(result.report.reviewedViewPairs, 121 * THEMATIC_TARGETS.length);
  assert.equal(result.release.sourceClassifications.length, 121);
  const excludedIds = new Set(['cds-2018-2018-116', ...withdrawnNumbers.map(number => source.rows[number - 1].questionId)]);
  assert.ok(result.release.placements.every(row => !excludedIds.has(row.questionId)));
  const row = source.rows[18];
  const placement = result.release.placements.find(item => item.questionId === row.questionId && item.viewId === 'cse-csat');
  assert.equal(placement.primaryLeafId, patternLeaf);
  assert.equal(placement.legacy.primaryLeafId, patternLeaf);
  for (const field of ['expectedSourceTextHash', 'expectedOptionsHash', 'expectedAnswerHash']) assert.equal(placement[field], row[field]);
  for (const layout of ['pdf', 'legacy']) {
    const { papers, questions } = result.evidence.normalized[layout];
    for (const number of withdrawnNumbers) assert.equal(papers[0].questionSlots[number - 1].expectedAnswerHash, sha256Json([]));
    for (const [number, , hash] of figures) {
      assert.equal(questions.find(question => question.number === number).expectedFigureAssetHash, hash);
    }
  }
});
