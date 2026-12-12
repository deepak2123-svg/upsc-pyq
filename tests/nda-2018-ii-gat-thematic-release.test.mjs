import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import audit from '../content/audits/nda-2018-ii-review.json' with { type: 'json' };
import key from '../content/audits/nda-2018-ii-key-transcriptions.json' with { type: 'json' };
import paper from '../content/nda-2018-ii-official-paper.json' with { type: 'json' };
import published from '../content/thematic-placement-releases.json' with { type: 'json' };
import reviewedA from '../content/staging/nda-2018-ii-gat-thematic-review-a.json' with { type: 'json' };
import reviewedB from '../content/staging/nda-2018-ii-gat-thematic-review-b.json' with { type: 'json' };
import adjudication from '../content/staging/nda-2018-ii-gat-thematic-adjudication.json' with { type: 'json' };
import { buildNda2018IIGatThematicRelease, nda2018IIGatSourceEvidence } from '../scripts/build-nda-2018-ii-gat-thematic-release.mjs';
import { THEMATIC_TARGETS } from '../scripts/verify-thematic-coverage.mjs';

const source = nda2018IIGatSourceEvidence();
const restored = JSON.parse(readFileSync(new URL('../content/audits/nda-2018-ii-source-restoration.json', import.meta.url), 'utf8'));
const byNumber = number => paper.questions[number - 1];
const sha256Json = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const legacyLeaf = 'subtopic:history:medieval-india:sources-and-chronology:foreign-accounts';
const projectedLeaf = `pdf-gs:history/medieval-india/13/${legacyLeaf}`;
const gsViews = ['nda-gs', 'cds-gk', 'cse-gs'];

// These packets exercise the compiler only. They do not provide publication evidence.
function fixturePackets() {
  return ['nda2018ii_blind_a', 'nda2018ii_blind_b'].map((reviewerId, index) => ({
    paperId: paper.paperId,
    reviewerId,
    rows: source.rows.map(({ number, questionId, expectedSourceTextHash }) => {
      const views = Object.fromEntries(THEMATIC_TARGETS.map(viewId => [viewId, {
        decision: 'no-fit', confidence: 'high', rationale: 'No placement is exercised in this compiler fixture.',
      }]));
      if (number === 128) for (const viewId of gsViews) views[viewId] = {
        decision: 'approved', confidence: 'high', primaryLeafId: projectedLeaf,
        rationale: index === 0
          ? 'Identify the foreign traveller from Italy who visited the Vijayanagara kingdom.'
          : 'The traveller’s origin and visit to Vijayanagara are evidence from medieval foreign accounts.',
      };
      return { number, questionId, sourceTextHash: expectedSourceTextHash, tag: 'Static', concept: 'Compiler test fixture', views };
    }),
  }));
}

test('NDA II 2018 source retains all 150 final-key slots and historical IDs', () => {
  const { paperId, exam, year, expectedQuestionNumbers, questionSlots } = source.papers[0];
  assert.deepEqual([paperId, exam, year, expectedQuestionNumbers], [
    'nda-2018-ii-gat', 'NDA', 2018, Array.from({ length: 150 }, (_, index) => index + 1),
  ]);
  assert.deepEqual(questionSlots.map(slot => slot.questionId), paper.questions.map(question => question.id));
  assert.ok(questionSlots.every(slot => slot.disposition === 'official-final'));
  assert.deepEqual(questionSlots.filter(slot => slot.questionId.startsWith('cds-')).map(slot => [slot.number, slot.questionId]),
    [[141, 'cds-2018-2018-2-141'], [149, 'cds-2018-2018-2-149']]);
  assert.deepEqual(audit.questionSlots.filter(slot => slot.accountingAction === 'reused').map(slot => slot.number),
    [55, 56, 73, 74, 76, 77, 97, 98, 99, 100, 101, 102, 114, 115, 116, 117, 118, 119, 134, 141, 149]);
  assert.deepEqual(paper.questions.map(question => question.answer), key.firstPassColumns.flatMap(column => column.split(' ')));
  assert.deepEqual(restored.keyReview.archivedVisualRows, key.secondPassRows);
  const keyPath = fileURLToPath(new URL('../public/papers/nda-2018-ii-gat/official-final-key.pdf', import.meta.url));
  assert.throws(() => nda2018IIGatSourceEvidence({ sourcePdf: keyPath }), /not the checked Series A booklet/);
  assert.throws(() => nda2018IIGatSourceEvidence({ archivedKeyPdf: keyPath }), /not the checked UPSC key archive/);
});

test('NDA II 2018 binds restored source pages, shared contexts and all four figure crops', () => {
  assert.deepEqual([17, 18, 19, 20, 31, 32, 33, 34, 35, 131, 145].map(number => byNumber(number).source.originalPage),
    [6, 6, 6, 6, 8, 8, 8, 8, 8, 39, 43]);
  assert.deepEqual(byNumber(17).source.originalPages, [5, 6]);
  assert.ok([6, 7].every(page => byNumber(21).source.originalPages.includes(page)));
  assert.match(byNumber(21).sharedContext.promptLines.join('\n'), /Magda/);
  assert.match(byNumber(46).sharedContext.promptLines.join('\n'), /honeybee/i);
  assert.equal(new Set(source.rows.slice(0, 56).map(row => row.expectedSharedContextHash)).size, 10);
  assert.ok(source.rows.slice(56).every(row => row.expectedSharedContextHash === null));
  assert.deepEqual(source.rows.filter(row => row.expectedFigureAssetHash).map(row => row.number), [88, 93, 109, 111]);
  for (const number of [88, 93, 109, 111]) {
    const question = byNumber(number);
    const row = source.rows[number - 1];
    assert.equal(row.expectedFigureAssetHash, restored.figures[number].sha256);
    assert.equal(row.expectedFigureHash, sha256Json([question.figureKey, null]));
    assert.ok(question.promptLines.includes(question.figureAfter), `Q${number} figure lacks its original stem anchor`);
  }
});

test('NDA II 2018 compiler rejects stale, incomplete and reused review identities', () => {
  const [a, b] = fixturePackets();
  assert.throws(() => buildNda2018IIGatThematicRelease(a, { ...b, reviewerId: a.reviewerId }), /Expected independent identity/);
  assert.throws(() => buildNda2018IIGatThematicRelease(a, { ...b, rows: b.rows.slice(1) }), /Incomplete .*coverage/);
  b.rows[127].sourceTextHash = '0'.repeat(64);
  assert.throws(() => buildNda2018IIGatThematicRelease(a, b), /Invalid source identity or hash.*Q128/);
});

test('NDA II 2018 compiler withholds conflicting placements and accepts an independent adjudication', () => {
  const [a, b] = fixturePackets();
  b.rows[127].views['nda-gs'].confidence = 'medium';
  const unresolved = buildNda2018IIGatThematicRelease(a, b);
  assert.equal(unresolved.release, undefined);
  assert.deepEqual(unresolved.report.unresolved.map(item => [item.number, item.viewId, item.reasons]),
    [[128, 'nda-gs', ['below high confidence']]]);
  const adjudication = {
    paperId: paper.paperId,
    reviewerId: 'fixture_independent_adjudicator',
    questions: [{
      number: 128, questionId: a.rows[127].questionId, sourceTextHash: a.rows[127].sourceTextHash,
      views: { 'nda-gs': { ...a.rows[127].views['nda-gs'],
        competingRationale: 'Vijayanagara is the setting, but the question directly tests identification of a foreign traveller.' } },
    }],
  };
  assert.throws(() => buildNda2018IIGatThematicRelease(a, b, { ...adjudication, reviewerId: b.reviewerId }),
    /Adjudication requires an independent third identity/);
  const resolved = buildNda2018IIGatThematicRelease(a, b, adjudication);
  assert.deepEqual(resolved.report.unresolved, []);
  assert.equal(resolved.report.adjudicatedViews, 1);
});

test('NDA II 2018 compiler binds both taxonomy layouts to verified source and exact fixture membership', () => {
  const result = buildNda2018IIGatThematicRelease(...fixturePackets());
  assert.deepEqual(result.report.unresolved, []);
  assert.equal(result.release.revision, 'nda-2018-ii-gat-thematic-v1');
  assert.deepEqual([result.report.sourceSlots, result.report.reviewedViewPairs], [150, 150 * THEMATIC_TARGETS.length]);
  assert.equal(result.release.sourceClassifications.length, 150);
  const question = source.rows[127];
  const placements = result.release.placements.filter(row => row.primaryLeafId);
  assert.deepEqual(placements.map(row => row.viewId).sort(), [...gsViews].sort());
  for (const placement of placements) {
    assert.equal(placement.questionId, question.questionId);
    assert.equal(placement.primaryLeafId, projectedLeaf);
    assert.equal(placement.legacy.primaryLeafId, legacyLeaf);
    for (const field of ['expectedSourceTextHash', 'expectedOptionsHash', 'expectedAnswerHash']) {
      assert.equal(placement[field], question[field]);
    }
  }
  for (const layout of ['pdf', 'legacy']) {
    const reviewed = result.evidence.normalized[layout].questions;
    assert.equal(reviewed[108].expectedFigureAssetHash, source.rows[108].expectedFigureAssetHash);
    assert.equal(reviewed[20].expectedSharedContextHash, source.rows[20].expectedSharedContextHash);
  }
});

test('NDA II 2018 signed reviews reproduce the released taxonomy and named regressions', () => {
  const { release, report } = buildNda2018IIGatThematicRelease(reviewedA, reviewedB, adjudication);
  assert.deepEqual(report.unresolved, []);
  assert.deepEqual([report.reviewedViewPairs, report.adjudicatedViews, report.adjudicatedTags], [1350, 167, 1]);
  assert.deepEqual(published.releases.find(row => row.revision === release.revision), release);
  const approved = release.placements.filter(row => row.primaryLeafId !== null);
  assert.equal(new Set(approved.map(row => row.questionId)).size, 150);
  assert.equal(approved.length + approved.reduce((count, row) => count + row.additionalLeafIds.length, 0), 417);

  for (const [number, primary, additional] of [
    [73, ':rotation-and-time', ':latitudes-and-longitudes'],
    [75, ':sanctuaries', ':regional-place-mapping'],
    [116, ':road-and-rail-networks', undefined],
    [143, ':environmental-reports-and-indices', undefined],
  ]) {
    const rows = approved.filter(row => row.questionId === byNumber(number).id);
    assert.deepEqual(rows.map(row => row.viewId).sort(), [...gsViews].sort());
    for (const row of rows) for (const layout of [row, row.legacy]) {
      assert.ok(layout.primaryLeafId.endsWith(primary));
      assert.equal(layout.additionalLeafIds.length, additional ? 1 : 0);
      if (additional) assert.ok(layout.additionalLeafIds[0].endsWith(additional));
    }
  }
  const magnetism = approved.filter(row => row.questionId === byNumber(122).id);
  assert.deepEqual(magnetism.map(row => row.viewId).sort(), ['cds-gk', 'cse-gs', 'nda-science']);
  assert.ok(magnetism.every(row => row.primaryLeafId.endsWith(':magnetism') && row.legacy.primaryLeafId.endsWith(':magnetism')));
  assert.equal(release.sourceClassifications.find(row => row.questionId === byNumber(127).id).scope, 'defence-only');
  assert.equal(approved.some(row => row.questionId === byNumber(127).id && row.target === 'CSE'), false);
  assert.equal(release.sourceClassifications.find(row => row.questionId === byNumber(143).id).eventDate, '2018-06-14');
});
