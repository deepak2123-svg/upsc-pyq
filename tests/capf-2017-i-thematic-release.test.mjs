import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import key from '../content/audits/capf-2017-i/series-a-key.json' with { type: 'json' };
import paper from '../content/capf-2017-i-official-paper.json' with { type: 'json' };
import { buildCapf2017ThematicRelease, capf2017SourceEvidence } from '../scripts/build-capf-2017-i-thematic-release.mjs';
import { sha256Json } from '../scripts/build-capf-thematic-source.mjs';
import { THEMATIC_TARGETS } from '../scripts/verify-thematic-coverage.mjs';

const source = capf2017SourceEvidence();
const tableLeaf = 'subtopic:csat:data-interpretation:interpreting-data:tables';
const figures = [
  [116, 'dice', '7ece04f011c237ae79718ac772fb9b2f3c31d91569db93c536abb51cee2be477', 'B'],
  [117, 'rectangles', '8e056076eaa63f2b839c55640dba65f30b9062bf2ea0696d90a007ffbb9cdf0a', 'B'],
  [120, 'map', 'b76adfcac2c733fd5acb58bf37f4ecd5fa96ccc28c87a6b6fe439c8b65c9320c', 'D'],
];

// The compiler fixture never supplies a release review or writes a placement ledger.
function fixturePackets() {
  return ['capf2017_review_a', 'capf2017_review_b'].map(reviewerId => ({
    paperId: paper.paperId,
    reviewerId,
    rows: source.rows.map(({ number, questionId, expectedSourceTextHash }) => {
      const identity = { number, questionId, sourceTextHash: expectedSourceTextHash };
      if (number === 25) return { ...identity, disposition: 'withdrawn', rationale: 'The archived Series A final key marks Q25 X.' };
      const views = Object.fromEntries(THEMATIC_TARGETS.map(view => [view, {
        decision: 'no-fit', confidence: 'high', rationale: 'No assignment in this compiler fixture.',
      }]));
      if (number === 110) views['cse-csat'] = {
        decision: 'approved', confidence: 'high', primaryLeafId: tableLeaf,
        rationale: 'Read the initial and final Electrical sector values from the table and calculate percentage growth.',
      };
      return { ...identity, tag: 'Static', concept: 'Compiler regression fixture', views };
    }),
  }));
}

test('CAPF 2017 binds all printed slots, corrected IDs and Q25 withdrawal to the archived final key', () => {
  const { exam, year, expectedQuestionNumbers, questionSlots } = source.papers[0];
  assert.deepEqual([exam, year], ['CAPF', 2017]);
  assert.deepEqual(expectedQuestionNumbers, Array.from({ length: 125 }, (_, index) => index + 1));
  assert.deepEqual(source.rows.map(row => row.number), expectedQuestionNumbers);
  assert.equal(new Set(questionSlots.map(slot => slot.questionId)).size, 125);
  assert.equal(questionSlots.filter(slot => slot.disposition === 'official-final').length, 124);
  assert.deepEqual(questionSlots.filter(slot => slot.questionId.startsWith('cds-')).map(slot => slot.number), [12, 41]);
  assert.equal(questionSlots[25].questionId, 'capf-2017-i-26');
  assert.ok(questionSlots.every(slot => slot.questionId !== 'cds-2017-2017-26'));
  assert.deepEqual(questionSlots.filter(slot => slot.disposition === 'withdrawn').map(slot => slot.number), [25]);
  assert.equal(questionSlots[24].expectedAnswerHash, sha256Json([]));
  assert.match(questionSlots[24].evidence, /marked X/);
  assert.match(paper.questions[24].promptLines[0], /in 1823/);
  for (const row of source.rows) {
    assert.equal(row.expectedAnswerHash, sha256Json(key.cells[row.number]));
    assert.equal(row.expectedKeyDocumentHash, key.keyPdfSha256);
    assert.equal(row.expectedSourceDocumentHash, paper.source.originalPdfSha256);
    for (const field of ['expectedSourceTextHash', 'expectedOptionsHash']) assert.match(row[field], /^[a-f0-9]{64}$/);
  }
  const keyPath = fileURLToPath(new URL('../public/papers/capf-2017-i/archived-final-key.pdf', import.meta.url));
  assert.throws(() => capf2017SourceEvidence(keyPath), /Original CAPF booklet PDF changed/);
});

test('CAPF 2017 binds the shared directions, shared investment table and all three original figures', () => {
  const sharedRows = source.rows.filter(row => row.expectedSharedContextHash);
  assert.deepEqual(sharedRows.map(row => row.number), [1, 2, 3, 4, 5, 6, 7, 110, 111, 112]);
  const first = sharedRows.slice(0, 7);
  const table = sharedRows.slice(7);
  assert.equal(new Set(first.map(row => row.expectedSharedContextHash)).size, 1);
  assert.equal(new Set(first.map(row => row.expectedOptionsHash)).size, 1);
  assert.equal(new Set(table.map(row => row.expectedSharedContextHash)).size, 1);
  assert.notEqual(table[0].expectedSharedContextHash, first[0].expectedSharedContextHash);
  assert.deepEqual(source.rows.filter(row => row.expectedFigureAssetHash).map(row => row.number), [116, 117, 120]);
  for (const [number, filename, hash, answer] of figures) {
    const row = source.rows[number - 1];
    assert.equal(row.expectedFigureHash, sha256Json(['/question-figures/capf-2017-i-q' + number + '-' + filename + '.png', null]));
    assert.equal(row.expectedFigureAssetHash, hash);
    assert.equal(row.expectedAnswerHash, sha256Json([answer]));
  }
});

test('CAPF 2017 release rejects incomplete, nonindependent and stale reviews and withdrawn placements', () => {
  const [first, second] = fixturePackets();
  assert.throws(() => buildCapf2017ThematicRelease(first, { ...second, reviewerId: first.reviewerId }), /Expected independent identity/);
  assert.throws(() => buildCapf2017ThematicRelease(first, { ...second, rows: second.rows.filter(row => row.number !== 25) }), /Incomplete .* coverage/);
  second.rows[24].views = first.rows[109].views;
  assert.throws(() => buildCapf2017ThematicRelease(first, second), /explicit withdrawal with rationale and no placements for Q25/);
  delete second.rows[24].views;
  second.rows[11].sourceTextHash = '0'.repeat(64);
  assert.throws(() => buildCapf2017ThematicRelease(first, second), /Invalid source identity or hash.*Q12/);
});

test('CAPF 2017 compiles the exact source evidence and complete preparation decisions in both layouts', () => {
  const result = buildCapf2017ThematicRelease(...fixturePackets());
  assert.deepEqual(result.report.unresolved, []);
  assert.equal(result.report.sourceSlots, 125);
  assert.equal(result.report.withdrawnSlots, 1);
  assert.equal(result.report.reviewedViewPairs, 124 * THEMATIC_TARGETS.length);
  assert.equal(result.release.sourceClassifications.length, 124);
  const excludedIds = new Set(['cds-2017-2017-26', 'capf-2017-i-25']);
  assert.ok(result.release.placements.every(row => !excludedIds.has(row.questionId)));
  const row = source.rows[109];
  const placement = result.release.placements.find(item => item.questionId === row.questionId && item.viewId === 'cse-csat');
  assert.equal(placement.primaryLeafId, tableLeaf);
  assert.equal(placement.legacy.primaryLeafId, tableLeaf);
  for (const field of ['expectedSourceTextHash', 'expectedOptionsHash', 'expectedAnswerHash']) assert.equal(placement[field], row[field]);
  for (const layout of ['pdf', 'legacy']) {
    const { papers, questions } = result.evidence.normalized[layout];
    assert.equal(papers[0].questionSlots[24].expectedAnswerHash, sha256Json([]));
    assert.equal(questions.find(question => question.number === 110).expectedSharedContextHash, row.expectedSharedContextHash);
    for (const [number, , hash] of figures) {
      assert.equal(questions.find(question => question.number === number).expectedFigureAssetHash, hash);
    }
  }
});
