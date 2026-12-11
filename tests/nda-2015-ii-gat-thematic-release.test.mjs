import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import key from '../content/audits/nda-2015-ii-key-transcriptions.json' with { type: 'json' };
import paper from '../content/nda-2015-ii-official-paper.json' with { type: 'json' };
import filedReviewA from '../content/staging/nda-2015-ii-gat-thematic-review-a.json' with { type: 'json' };
import filedReviewB from '../content/staging/nda-2015-ii-gat-thematic-review-b.json' with { type: 'json' };
import filedAdjudication from '../content/staging/nda-2015-ii-gat-thematic-adjudication.json' with { type: 'json' };
import releases from '../content/thematic-placement-releases.json' with { type: 'json' };
import { buildNda2015GatThematicRelease, nda2015GatSourceEvidence } from '../scripts/build-nda-2015-ii-gat-thematic-release.mjs';
import { THEMATIC_TARGETS } from '../scripts/verify-thematic-coverage.mjs';

const source = nda2015GatSourceEvidence();
const foreignAccounts = {
  pdf: 'pdf-gs:history/medieval-india/13/subtopic:history:medieval-india:sources-and-chronology:foreign-accounts',
  legacy: 'subtopic:history:medieval-india:sources-and-chronology:foreign-accounts',
};
const gsViews = ['nda-gs', 'cds-gk', 'cse-gs'];

// This fixture tests the compiler and leaves the filed semantic decisions untouched.
function fixturePackets() {
  return ['nda2015_blind_a', 'nda2015_blind_b'].map(reviewerId => ({
    paperId: paper.paperId,
    reviewerId,
    rows: source.rows.map(({ number, questionId, expectedSourceTextHash }) => {
      const views = Object.fromEntries(THEMATIC_TARGETS.map(view => [view, {
        decision: 'no-fit', confidence: 'high', rationale: 'No assignment in this compiler fixture.',
      }]));
      if (number === 137) for (const view of gsViews) views[view] = {
        decision: 'approved', confidence: 'high', primaryLeafId: foreignAccounts,
        rationale: 'Distinguish the reports of three foreign travellers about the places and institutions they described.',
      };
      return { number, questionId, sourceTextHash: expectedSourceTextHash, tag: 'Static', concept: 'Compiler regression fixture', views };
    }),
  }));
}

test('NDA II 2015 GAT binds the complete source roster and both key transcriptions', () => {
  const { exam, year, expectedQuestionNumbers, questionSlots } = source.papers[0];
  const answerCells = key.firstPassColumns.flatMap(column => column.split(' '));
  assert.deepEqual([exam, year, expectedQuestionNumbers.length], ['NDA', 2015, 150]);
  assert.deepEqual(questionSlots.map(row => row.questionId), paper.questions.map(question => question.id));
  assert.ok(questionSlots.every(slot => slot.disposition === 'official-final'));
  assert.equal(questionSlots.filter(slot => slot.questionId.startsWith('cds-')).length, 4);
  for (const [index, question] of paper.questions.entries()) assert.equal(question.answer, answerCells[index]);
  const keyPath = fileURLToPath(new URL('../public/papers/nda-2015-ii-gat/official-final-key.pdf', import.meta.url));
  assert.throws(() => nda2015GatSourceEvidence(keyPath), /not the checked Series A booklet/);
});

test('NDA II 2015 GAT binds corrected English order, restored options and printed figures', () => {
  const bySlot = number => paper.questions[number - 1];
  assert.match(bySlot(11).promptLines.join('\n'), /His uncle/);
  assert.match(bySlot(17).promptLines.join('\n'), /garrulous/);
  assert.match(bySlot(22).promptLines.join('\n'), /concealed/);
  assert.match(bySlot(27).promptLines.join('\n'), /dominant position/);
  assert.equal(new Set(source.rows.slice(0, 50).map(row => row.expectedSharedContextHash)).size, 6);
  assert.deepEqual(bySlot(2).underlined, ['Until you don’t finish']);
  assert.equal(bySlot(57).options.C, '−273 °C');
  assert.equal(bySlot(72).options.A, 'accepts OH⁻ from water releasing proton');
  assert.ok(Object.values(bySlot(105).options).every(option => option.includes('\\frac')));
  assert.deepEqual(source.rows.filter(row => row.expectedFigureHash).map(row => row.number), [75, 99]);
});

test('NDA II 2015 GAT rejects stale, missing and nonindependent review records', () => {
  const [a, b] = fixturePackets();
  assert.throws(() => buildNda2015GatThematicRelease(a, { ...b, reviewerId: a.reviewerId }), /Expected independent identity/);
  assert.throws(() => buildNda2015GatThematicRelease(a, { ...b, rows: b.rows.filter(row => row.number !== 137) }), /Incomplete .*coverage/);
  b.rows[136].sourceTextHash = '0'.repeat(64);
  assert.throws(() => buildNda2015GatThematicRelease(a, b), /Invalid source identity or hash.*Q137/);
});

test('NDA II 2015 GAT compiles both layouts and retires Q137 from the previous leaf', () => {
  const result = buildNda2015GatThematicRelease(...fixturePackets());
  assert.deepEqual(result.report.unresolved, []);
  assert.deepEqual([result.report.sourceSlots, result.report.reviewedViewPairs], [150, 150 * THEMATIC_TARGETS.length]);
  assert.equal(result.release.sourceClassifications.length, 150);
  const question = source.rows[136];
  for (const viewId of gsViews) {
    const row = result.release.placements.find(item => item.questionId === question.questionId && item.viewId === viewId);
    assert.equal(row.primaryLeafId, foreignAccounts.pdf);
    assert.equal(row.legacy.primaryLeafId, foreignAccounts.legacy);
    assert.ok(row.previousLeafIds.some(id => id.endsWith(':sessions-and-procedures')));
    assert.ok(row.legacy.previousLeafIds.some(id => id.endsWith(':sessions-and-procedures')));
    for (const field of ['expectedSourceTextHash', 'expectedOptionsHash', 'expectedAnswerHash']) assert.equal(row[field], question[field]);
  }
  assert.deepEqual(result.release.sourceClassifications.find(row => row.questionId === question.questionId),
    { questionId: question.questionId, scope: 'prelims', tag: 'Static' });
});

test('NDA II 2015 GAT reproduces the published ledger from the two filed reviews and adjudication', () => {
  const result = buildNda2015GatThematicRelease(filedReviewA, filedReviewB, filedAdjudication);
  assert.deepEqual(result.report.unresolved, []);
  assert.equal(result.report.reviewedViewPairs, 150 * THEMATIC_TARGETS.length);
  const published = releases.releases.find(row => row.revision === result.release.revision);
  assert.deepEqual(result.release, published);
});
