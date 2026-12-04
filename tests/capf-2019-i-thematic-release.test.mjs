import assert from 'node:assert/strict';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import key from '../content/audits/capf-2019-i/series-a-key.json' with { type: 'json' };
import { buildCapf2019ThematicRelease, capf2019SourceEvidence } from '../scripts/build-capf-2019-i-thematic-release.mjs';
import { sha256Json } from '../scripts/build-capf-thematic-source.mjs';
import { THEMATIC_TARGETS } from '../scripts/verify-thematic-coverage.mjs';

const source = capf2019SourceEvidence();
const wheelLeaf = 'subtopic:csat:general-mental-ability:mental-ability:logical-and-numerical-patterns';
const figureFixtures = [
  [113, 'map', '221db319935cfcfd17ad693081ed3e68c7b5c5f436aaf80a1888a1c31c42f060', 'A'],
  [116, 'number-wheel', 'fcbbaa4c95a44032a52d67041b6668e0978b22978bf338b8e7281cb4ec3a6796', 'D'],
  [120, 'map', 'f43f818ff7fe2ffebbff95091a0a146554e9435e90b2158558d4483f65b47fe7', 'C'],
];

// Test fixtures exercise the compiler without acting as semantic review records.
function packets() {
  return ['a', 'b'].map(suffix => ({
    paperId: 'capf-2019-i', reviewerId: `capf_2019_review_${suffix}`,
    rows: source.rows.map(({ number, questionId, expectedSourceTextHash }) => {
      const identity = { number, questionId, sourceTextHash: expectedSourceTextHash };
      if (number === 14) return { ...identity, disposition: 'withdrawn', rationale: 'Archived Series A final key marks Q14 X.' };
      const views = Object.fromEntries(THEMATIC_TARGETS.map(view => [view, {
        decision: 'no-fit', confidence: 'high', rationale: 'Unassigned in the publisher test fixture.',
      }]));
      if (number === 116) views['cse-csat'] = {
        decision: 'approved', confidence: 'high', primaryLeafId: wheelLeaf,
        rationale: 'Infer the missing value from the numerical rule encoded in the wheel.',
      };
      return { ...identity, tag: 'Static', concept: 'Publisher regression fixture', views };
    }),
  }));
}

test('CAPF 2019 source proof binds all 125 original slots and the sole withdrawal to the two archived key readings', () => {
  const { expectedQuestionNumbers, questionSlots } = source.papers[0];
  assert.deepEqual(expectedQuestionNumbers, Array.from({ length: 125 }, (_, index) => index + 1));
  assert.deepEqual(source.rows.map(row => row.number), expectedQuestionNumbers);
  assert.deepEqual(questionSlots.map(slot => slot.questionId), expectedQuestionNumbers.map(number => `capf-2019-i-${number}`));
  assert.equal(questionSlots.filter(slot => slot.disposition === 'official-final').length, 124);
  const withdrawn = questionSlots.filter(slot => slot.disposition === 'withdrawn');
  assert.deepEqual(withdrawn.map(slot => slot.number), [14]);
  assert.equal(withdrawn[0].expectedAnswerHash, sha256Json([]));
  assert.match(withdrawn[0].evidence, /marked X/);
  for (const row of source.rows) {
    assert.equal(row.expectedAnswerHash, sha256Json(key.cells[row.number]));
    assert.equal(row.expectedKeyDocumentHash, key.keyPdfSha256);
    for (const field of ['expectedSourceTextHash', 'expectedOptionsHash', 'expectedSourceDocumentHash']) {
      assert.match(row[field], /^[a-f0-9]{64}$/);
    }
  }
  const keyPath = fileURLToPath(new URL('../public/papers/capf-2019-i/archived-final-key.pdf', import.meta.url));
  assert.throws(() => capf2019SourceEvidence(keyPath), /Original CAPF booklet PDF changed/);
});

test('CAPF 2019 source proof preserves figure identity and printed option positions', () => {
  assert.deepEqual(source.rows.filter(row => row.expectedFigureHash).map(row => row.number), [113, 116, 120]);
  for (const [number, assetSuffix, hash, answer] of figureFixtures) {
    const row = source.rows[number - 1];
    const path = `/question-figures/capf-2019-i-q${number}-${assetSuffix}.png`;
    assert.equal(row.expectedFigureHash, sha256Json([path, null]));
    assert.equal(row.expectedFigureAssetHash, hash);
    assert.equal(row.expectedAnswerHash, sha256Json([answer]));
  }
  const originalOptions = [
    [112, { A: 'A B C D | 1 4 3 2', B: 'A B C D | 1 3 4 2', C: 'A B C D | 2 3 4 1', D: 'A B C D | 2 4 3 1' }],
    [113, { A: 'A B C D | 2 4 3 1', B: 'A B C D | 1 3 4 2', C: 'A B C D | 2 3 4 1', D: 'A B C D | 1 4 3 2' }],
    [116, { A: '12', B: '16', C: '32', D: '48' }],
    [120, { A: 'A B C D | 3 2 1 4', B: 'A B C D | 4 1 2 3', C: 'A B C D | 4 2 1 3', D: 'A B C D | 3 1 2 4' }],
  ];
  for (const [number, options] of originalOptions) {
    assert.equal(source.rows[number - 1].expectedOptionsHash, sha256Json(options), `Q${number}`);
  }
});

test('CAPF 2019 requires both distinct complete reviews and keeps Q14 withdrawn', () => {
  const [first, second] = packets();
  assert.throws(() => buildCapf2019ThematicRelease(first, { ...second, reviewerId: first.reviewerId }), /Expected independent identity/);
  assert.throws(() => buildCapf2019ThematicRelease(first, { ...second, rows: second.rows.filter(row => row.number !== 14) }),
    /Incomplete .* coverage/);
  second.rows[13].views = first.rows[115].views;
  assert.throws(() => buildCapf2019ThematicRelease(first, second), /explicit withdrawal with rationale and no placements for Q14/);
  delete second.rows[13].views;
  second.rows[115].sourceTextHash = '0'.repeat(64);
  assert.throws(() => buildCapf2019ThematicRelease(first, second), /Invalid source identity or hash.*Q116/);
});

test('CAPF 2019 compiles both layouts with complete per-view coverage and exact source hashes', () => {
  const result = buildCapf2019ThematicRelease(...packets());
  assert.deepEqual(result.report.unresolved, []);
  assert.equal(result.report.sourceSlots, 125);
  assert.equal(result.report.withdrawnSlots, 1);
  assert.equal(result.report.reviewedViewPairs, 124 * THEMATIC_TARGETS.length);
  assert.equal(result.release.sourceClassifications.length, 124);
  assert.ok(result.release.placements.every(row => row.questionId !== 'capf-2019-i-14'));
  const row = source.rows[115];
  const placement = result.release.placements.find(item => item.questionId === row.questionId && item.viewId === 'cse-csat');
  assert.equal(placement.primaryLeafId, wheelLeaf);
  assert.equal(placement.legacy.primaryLeafId, wheelLeaf);
  for (const field of ['expectedSourceTextHash', 'expectedOptionsHash', 'expectedAnswerHash']) assert.equal(placement[field], row[field]);
  for (const layout of ['pdf', 'legacy']) {
    const { papers, questions } = result.evidence.normalized[layout];
    assert.equal(papers[0].questionSlots[13].expectedAnswerHash, sha256Json([]));
    for (const [number, , hash] of figureFixtures) {
      assert.equal(questions.find(question => question.number === number).expectedFigureAssetHash, hash);
    }
  }
});
