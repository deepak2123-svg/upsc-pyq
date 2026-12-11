import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import key from '../content/audits/capf-2016-i/series-a-key.json' with { type: 'json' };
import paper from '../content/capf-2016-i-official-paper.json' with { type: 'json' };
import { buildCapf2016ThematicRelease, capf2016SourceEvidence } from '../scripts/build-capf-2016-i-thematic-release.mjs';
import { sha256Json } from '../scripts/build-capf-thematic-source.mjs';
import { THEMATIC_TARGETS } from '../scripts/verify-thematic-coverage.mjs';

const source = capf2016SourceEvidence();
const withdrawals = [92, 108];
const tableLeaf = 'subtopic:csat:data-interpretation:interpreting-data:tables';

// This synthetic fixture exercises the compiler without using review files or writing release data.
function fixturePackets() {
  return ['capf2016_review_a', 'capf2016_review_b'].map(reviewerId => ({
    paperId: paper.paperId,
    reviewerId,
    rows: source.rows.map(({ number, questionId, expectedSourceTextHash }) => {
      const identity = { number, questionId, sourceTextHash: expectedSourceTextHash };
      if (withdrawals.includes(number)) {
        return { ...identity, disposition: 'withdrawn', rationale: 'The archived Series A final key marks this slot X.' };
      }
      const views = Object.fromEntries(THEMATIC_TARGETS.map(view => [view, {
        decision: 'no-fit', confidence: 'high', rationale: 'No assignment in this compiler fixture.',
      }]));
      if (number === 56) views['cse-csat'] = {
        decision: 'approved', confidence: 'high', primaryLeafId: tableLeaf,
        rationale: 'Use the sport and batch totals to compare the claims about missing cells in the chart.',
      };
      return { ...identity, tag: 'Static', concept: 'Compiler regression fixture', views };
    }),
  }));
}

test('CAPF 2016 binds all 125 printed slots and both withdrawals to the official Series A key', () => {
  const { exam, year, expectedQuestionNumbers, questionSlots } = source.papers[0];
  assert.deepEqual([exam, year], ['CAPF', 2016]);
  assert.deepEqual(expectedQuestionNumbers, Array.from({ length: 125 }, (_, index) => index + 1));
  assert.deepEqual(source.rows.map(row => row.number), expectedQuestionNumbers);
  assert.deepEqual(questionSlots.map(slot => slot.questionId), expectedQuestionNumbers.map(number => `capf-2016-i-${number}`));
  assert.equal(questionSlots.filter(slot => slot.disposition === 'official-final').length, 123);
  assert.deepEqual(questionSlots.filter(slot => slot.disposition === 'withdrawn').map(slot => slot.number), withdrawals);
  assert.equal(Object.values(key.cells).filter(answers => answers.length > 1).length, 0);
  for (const number of withdrawals) {
    assert.equal(questionSlots[number - 1].expectedAnswerHash, sha256Json([]));
    assert.match(questionSlots[number - 1].evidence, /marked X/);
  }
  for (const row of source.rows) {
    const question = paper.questions[row.number - 1];
    assert.equal(row.expectedAnswerHash, sha256Json(key.cells[row.number]));
    assert.equal(row.expectedSourceTextHash, question.sourceTextHash);
    assert.equal(row.expectedOptionsHash, sha256Json(question.options));
    assert.equal(row.expectedKeyDocumentHash, key.keyPdfSha256);
    assert.equal(row.expectedSourceDocumentHash, paper.source.originalPdfSha256);
  }
  const keyPath = fileURLToPath(new URL('../public/papers/capf-2016-i/archived-final-key.pdf', import.meta.url));
  assert.throws(() => capf2016SourceEvidence(keyPath), /Original CAPF booklet PDF changed/);
});

test('CAPF 2016 preserves all seven stem figures and twelve option figure assets', () => {
  assert.deepEqual(source.rows.filter(row => row.expectedFigureAssetHash).map(row => row.number), [14, 15, 16, 51, 55, 58, 60]);
  assert.deepEqual(source.rows.filter(row => row.expectedOptionFigureAssetHashes).map(row => row.number), [1, 14, 55]);
  for (const row of source.rows) {
    const question = paper.questions[row.number - 1];
    assert.equal(row.expectedSharedContextHash, null);
    assert.equal(row.expectedFigureAssetHash, question.source.figureSha256);
    assert.deepEqual(row.expectedOptionFigureAssetHashes, question.source.optionFigureSha256);
    if (question.figureKey || question.optionFigures) {
      assert.equal(row.expectedFigureHash, sha256Json([question.figureKey, question.optionFigures]));
    }
  }
  assert.equal(paper.questions[55].promptLines[1], '| | Batch I | Batch II | Batch III | Total |');
  assert.equal(paper.questions[55].promptLines[6], '| Total | | | | |');
});

test('CAPF 2016 rejects incomplete, nonindependent, stale and withdrawn placement reviews', () => {
  const [first, second] = fixturePackets();
  assert.throws(() => buildCapf2016ThematicRelease(first, { ...second, reviewerId: first.reviewerId }), /Expected independent identity/);
  assert.throws(() => buildCapf2016ThematicRelease(first, { ...second, rows: second.rows.filter(row => row.number !== 108) }), /Incomplete .* coverage/);
  second.rows[107].views = first.rows[55].views;
  assert.throws(() => buildCapf2016ThematicRelease(first, second), /explicit withdrawal with rationale and no placements for Q108/);
  delete second.rows[107].views;
  second.rows[54].sourceTextHash = '0'.repeat(64);
  assert.throws(() => buildCapf2016ThematicRelease(first, second), /Invalid source identity or hash.*Q55/);
});

test('CAPF 2016 compiles all scored source slots and binds both layouts to the same original evidence', () => {
  const result = buildCapf2016ThematicRelease(...fixturePackets());
  assert.deepEqual(result.report.unresolved, []);
  assert.equal(result.report.revision, 'capf-2016-i-thematic-v1');
  assert.equal(result.report.sourceSlots, 125);
  assert.equal(result.report.withdrawnSlots, 2);
  assert.equal(result.report.reviewedViewPairs, 123 * THEMATIC_TARGETS.length);
  assert.equal(result.release.sourceClassifications.length, 123);
  const excluded = new Set(withdrawals.map(number => `${paper.paperId}-${number}`));
  assert.ok(result.release.placements.every(row => !excluded.has(row.questionId)));
  assert.ok(result.release.sourceClassifications.every(row => !excluded.has(row.questionId)));
  const row = source.rows[55];
  const placement = result.release.placements.find(item => item.questionId === row.questionId && item.viewId === 'cse-csat');
  assert.equal(placement.primaryLeafId, tableLeaf);
  assert.equal(placement.legacy.primaryLeafId, tableLeaf);
  for (const field of ['expectedSourceTextHash', 'expectedOptionsHash', 'expectedAnswerHash']) assert.equal(placement[field], row[field]);
  for (const layout of ['pdf', 'legacy']) {
    const { papers, questions } = result.evidence.normalized[layout];
    for (const number of withdrawals) assert.equal(papers[0].questionSlots[number - 1].expectedAnswerHash, sha256Json([]));
    const figureQuestion = questions.find(question => question.number === 55);
    assert.equal(figureQuestion.expectedFigureAssetHash, source.rows[54].expectedFigureAssetHash);
    assert.deepEqual(figureQuestion.expectedOptionFigureAssetHashes, source.rows[54].expectedOptionFigureAssetHashes);
  }
});
