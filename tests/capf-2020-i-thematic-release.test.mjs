import assert from 'node:assert/strict';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import key from '../content/audits/capf-2020-i/series-a-key.json' with { type: 'json' };
import { buildCapf2020ThematicRelease, capf2020SourceEvidence } from '../scripts/build-capf-2020-i-thematic-release.mjs';
import { sha256Json } from '../scripts/build-capf-thematic-source.mjs';
import { THEMATIC_TARGETS } from '../scripts/verify-thematic-coverage.mjs';

const source = capf2020SourceEvidence();
const wheelLeaf = 'subtopic:csat:logical-reasoning-and-analytical-ability:analytical-reasoning:sequences-and-patterns';
const cultivationLeaf = 'subtopic:geography:human-economic-geography:resources-and-land-use:agricultural-systems';
const fixturePlacements = new Map([
  [84, ['cse-gs', `pdf-gs:development/topics/10/${cultivationLeaf}`, 'Match the local names of shifting cultivation with their countries.']],
  [123, ['cse-csat', wheelLeaf, 'Compare the pairs and inner numbers across the eight sectors to infer the missing entry.']],
]);

// Test fixtures exercise the compiler without acting as semantic review records.
function packets() {
  return ['a', 'b'].map(suffix => ({
    paperId: 'capf-2020-i', reviewerId: `capf_2020_review_${suffix}`,
    rows: source.rows.map(({ number, questionId, expectedSourceTextHash }) => {
      const views = Object.fromEntries(THEMATIC_TARGETS.map(view => [view, {
        decision: 'no-fit', confidence: 'high', rationale: 'Unassigned in the publisher test fixture.',
      }]));
      const placement = fixturePlacements.get(number);
      if (placement) {
        const [view, primaryLeafId, rationale] = placement;
        views[view] = { decision: 'approved', confidence: 'high', rationale, primaryLeafId };
      }
      return { number, questionId, sourceTextHash: expectedSourceTextHash, tag: 'Static', concept: 'Publisher regression fixture', views };
    }),
  }));
}

test('CAPF 2020 source proof binds every eligible printed slot to the archived Series A key', () => {
  const { expectedQuestionNumbers, questionSlots } = source.papers[0];
  assert.deepEqual(expectedQuestionNumbers, Array.from({ length: 125 }, (_, index) => index + 1));
  assert.deepEqual(source.rows.map(row => row.number), expectedQuestionNumbers);
  assert.deepEqual(questionSlots.map(slot => slot.questionId), expectedQuestionNumbers.map(number => `capf-2020-i-${number}`));
  assert.ok(questionSlots.every(slot => slot.disposition === 'official-final'));
  for (const row of source.rows) {
    assert.equal(row.expectedAnswerHash, sha256Json(key.cells[row.number]));
    assert.equal(row.expectedKeyDocumentHash, key.keyPdfSha256);
    for (const field of ['expectedSourceTextHash', 'expectedOptionsHash', 'expectedSourceDocumentHash']) {
      assert.match(row[field], /^[a-f0-9]{64}$/);
    }
  }
  const keyPath = fileURLToPath(new URL('../public/papers/capf-2020-i/archived-final-key.pdf', import.meta.url));
  assert.throws(() => capf2020SourceEvidence(keyPath), /Original CAPF booklet PDF changed/);
});

test('CAPF 2020 source proof preserves the Q84 code and the Q123 original wheel', () => {
  assert.equal(source.rows[83].expectedOptionsHash, sha256Json({
    A: 'A B C D | 4 3 2 1', B: 'A B C D | 4 2 3 1', C: 'A B C D | 1 2 3 4', D: 'A B C D | 1 3 2 4',
  }));
  assert.deepEqual(source.rows.filter(row => row.expectedFigureHash).map(row => row.number), [123]);
  const wheel = source.rows[122];
  assert.equal(wheel.expectedFigureHash, sha256Json(['/question-figures/capf-2020-i-q123-number-wheel.png', null]));
  assert.equal(wheel.expectedFigureAssetHash, '7a597cab38831f255408f56e37e8c81403263a22f3e733c7d1d3149429c81447');
  assert.equal(wheel.expectedOptionsHash, sha256Json({ A: '9', B: '7', C: '5', D: '3' }));
});

test('CAPF 2020 compiler rejects a reused reviewer, a missing slot and a stale source hash', () => {
  const [first, second] = packets();
  assert.throws(() => buildCapf2020ThematicRelease(first, { ...second, reviewerId: first.reviewerId }), /Expected independent identity/);
  assert.throws(() => buildCapf2020ThematicRelease(first, { ...second, rows: second.rows.slice(1) }), /Incomplete .* coverage/);
  second.rows[122].sourceTextHash = '0'.repeat(64);
  assert.throws(() => buildCapf2020ThematicRelease(first, second), /Invalid source identity or hash.*Q123/);
});

test('CAPF 2020 compiles both layouts with the exact source hashes and complete view coverage', () => {
  const result = buildCapf2020ThematicRelease(...packets());
  assert.deepEqual(result.report.unresolved, []);
  assert.equal(result.report.reviewedViewPairs, 125 * THEMATIC_TARGETS.length);
  assert.equal(result.release.sourceClassifications.length, 125);
  for (const [number, [viewId, primaryLeafId]] of fixturePlacements) {
    const row = source.rows[number - 1];
    const placement = result.release.placements.find(item => item.questionId === row.questionId && item.viewId === viewId);
    assert.equal(placement.primaryLeafId, primaryLeafId);
    assert.equal(placement.legacy.primaryLeafId, primaryLeafId.slice(primaryLeafId.lastIndexOf('/') + 1));
    for (const field of ['expectedSourceTextHash', 'expectedOptionsHash', 'expectedAnswerHash']) assert.equal(placement[field], row[field]);
  }
  assert.equal(result.evidence.normalized.pdf.questions[122].expectedFigureAssetHash, source.rows[122].expectedFigureAssetHash);
});
