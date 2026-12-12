import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import restoration from '../content/audits/cse-2025-gs-i-display-restoration.json' with { type: 'json' };
import key from '../content/audits/cse-2025-gs-i-key-transcriptions.json' with { type: 'json' };
import draft from '../content/staging/cse-2025-gs-i-review-draft.json' with { type: 'json' };
import paper from '../content/cse-2025-gs-i-official-paper.json' with { type: 'json' };
import reviewA from '../content/staging/cse-2025-gs-i-thematic-review-a.json' with { type: 'json' };
import reviewB from '../content/staging/cse-2025-gs-i-thematic-review-b.json' with { type: 'json' };
import adjudication from '../content/staging/cse-2025-gs-i-thematic-adjudication.json' with { type: 'json' };
import thematic from '../content/thematic-placement-releases.json' with { type: 'json' };
import { buildCse2025GsIThematicRelease, cse2025GsISourceEvidence } from '../scripts/build-cse-2025-gs-i-thematic-release.mjs';
import { THEMATIC_TARGETS } from '../scripts/verify-thematic-coverage.mjs';

const source = cse2025GsISourceEvidence();
const gsViews = ['nda-gs', 'cds-gk', 'cse-gs'];
const geographyPath = 'pdf-gs:geography/physical-geography';
const legacyPath = 'subtopic:geography:physical-geography';
const composition = legacyPath + ':the-atmosphere-insolation-heat-budget-and-temperature:composition';
const rotation = legacyPath + ':latitudes-longitudes-time-and-motions-of-the-earth:rotation-and-time';
const landforms = legacyPath + ':geomorphic-processes-and-landforms:major-landform-types';
const examples = new Map([
  [26, { legacy: composition, projected: `${geographyPath}/07/${composition}`, answer: 'C', rationales: [
    'Locate atmospheric dust as a constituent and compare its concentration across latitude belts.',
    'Determining the atmospheric distribution of dust particles requires knowledge of atmospheric composition.',
  ] }],
  [33, { legacy: rotation, projected: `${geographyPath}/19/${rotation}`, answer: 'B', rationales: [
    'Relate long-term forces and changing mass distribution to rotational speed and the Earth’s axis.',
    'The task distinguishes mechanisms that change the duration of rotation and position of the rotation axis.',
  ] }],
]);
const sha256Json = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');

test('CSE 2025 GS I rebuilds the signed thematic ledger from both blind reviews and adjudication', () => {
  const result=buildCse2025GsIThematicRelease(reviewA,reviewB,adjudication);
  assert.equal(result.report.reviewedViewPairs,900);
  assert.deepEqual(result.report.unresolved,[]);
  assert.deepEqual(result.release,thematic.releases.find(row=>row.revision==='cse-2025-gs-i-thematic-v1'));
  assert.ok(result.release.sourceClassifications.every(row=>row.scope==='prelims'));
});

// Exercise two regressions with synthetic packets only. The other rows supply coverage fixtures and never reach the writer.
function fixturePackets() {
  return ['cse2025_blind_a', 'cse2025_blind_b'].map((reviewerId, index) => ({
    paperId: paper.paperId,
    reviewerId,
    rows: source.rows.map(({ number, questionId, expectedSourceTextHash }) => {
      const views = Object.fromEntries(THEMATIC_TARGETS.map(view => [view, {
        decision: 'no-fit', confidence: 'high', rationale: 'No placement is exercised by this compiler fixture.',
      }]));
      const example = examples.get(number);
      if (example) for (const view of gsViews) views[view] = {
        decision: 'approved', confidence: 'high', primaryLeafId: example.projected, rationale: example.rationales[index],
      };
      return { number, questionId, sourceTextHash: expectedSourceTextHash, tag: 'Static',
        concept: example?.rationales[index] ?? 'Compiler test fixture', views };
    }),
  }));
}

test('CSE 2025 GS I binds all 100 Series A slots and options to the final key and signed display text', () => {
  const { exam, year, expectedQuestionNumbers, questionSlots } = source.papers[0];
  assert.deepEqual([exam, year, expectedQuestionNumbers], ['CSE', 2025, Array.from({ length: 100 }, (_, index) => index + 1)]);
  assert.deepEqual(questionSlots.map(slot => slot.questionId), paper.questions.map(question => question.id));
  assert.ok(questionSlots.every(slot => slot.disposition === 'official-final'));
  assert.deepEqual(questionSlots.filter(slot => slot.questionId.startsWith('cds-')).map(slot => slot.number), [54, 55, 56, 66]);
  assert.deepEqual(paper.questions.map(question => question.answer), key.options);
  for (const [index, row] of source.rows.entries()) {
    const question = paper.questions[index];
    assert.deepEqual([
      row.expectedSourceTextHash, row.expectedDisplayPromptHash, row.expectedOptionsHash,
      row.expectedAnswerHash, row.expectedSharedContextHash, row.sourcePages,
    ], [question.sourceTextHash, sha256Json(question.promptLines), sha256Json(question.options),
      sha256Json([key.options[index]]), null, question.source.originalPages]);
  }
  for (const [number, { answer }] of examples) {
    const question = paper.questions[number - 1];
    assert.equal(question.answer, answer);
    assert.notEqual(question.sourceText, question.promptLines.join('\n'));
  }
  const keyPath = fileURLToPath(new URL('../public/papers/cse-2025-gs-i/official-final-key.pdf', import.meta.url));
  assert.throws(() => cse2025GsISourceEvidence({ sourcePdf: keyPath }), /not the checked Series A booklet/);
  assert.throws(() => cse2025GsISourceEvidence({ keyPdf: fileURLToPath(new URL(import.meta.url)) }), /not the checked UPSC final key/);
});

test('CSE 2025 GS I binds the reviewed display corrections to the signed before-lines without changing source text or choices', () => {
  assert.deepEqual(restoration.records.map(record => record.number), [23, 55, 70]);
  assert.deepEqual(restoration.reviewers.find(reviewer => reviewer.keyRows).keyRows.map(row => row.replace(/[\d\s]/g, '')),
    key.transcriptions[0].rows);
  assert.deepEqual(restoration.reviewers.find(reviewer => reviewer.keyColumns).keyColumns, key.transcriptions[1].columns);
  for (const record of restoration.records) {
    const index = record.number - 1;
    const original = draft.records[index].reproduction;
    const current = paper.questions[index];
    const corrected = [...original.promptLines];
    for (const { lineIndex, before, after } of record.edits) {
      assert.equal(corrected[lineIndex], before);
      corrected[lineIndex] = after;
    }
    assert.deepEqual([current.promptLines, current.options, current.sourceTextHash, current.answer],
      [corrected, original.options, record.expectedSourceTextHash, key.options[index]]);
    assert.deepEqual([
      source.rows[index].expectedDisplayPromptHash, source.rows[index].expectedOptionsHash,
    ], [sha256Json(corrected), record.expectedOptionsHash]);
    assert.notEqual(source.rows[index].expectedDisplayPromptHash, record.expectedPromptHash);
  }
});

test('CSE 2025 GS I compiler rejects reused reviewers and missing, duplicate or altered source identities', () => {
  const [a, b] = fixturePackets();
  assert.throws(() => buildCse2025GsIThematicRelease(a, { ...b, reviewerId: a.reviewerId }), /Expected independent identity/);
  assert.throws(() => buildCse2025GsIThematicRelease(a, { ...b, rows: b.rows.slice(0, -1) }), /Incomplete .*coverage/);
  assert.throws(() => buildCse2025GsIThematicRelease(a, { ...b, rows: [...b.rows, b.rows[0]] }), /Repeated .*Q1/);
  b.rows[20].questionId = 'cds-2025-2025-21';
  assert.throws(() => buildCse2025GsIThematicRelease(a, b), /Invalid source identity or hash.*Q21/);
  b.rows[20].questionId = a.rows[20].questionId;
  b.rows[25].sourceTextHash = '0'.repeat(64);
  assert.throws(() => buildCse2025GsIThematicRelease(a, b), /Invalid source identity or hash.*Q26/);
});

test('CSE 2025 GS I compiler withholds low-confidence and repeated rationales pending independent adjudication', () => {
  const [a, b] = fixturePackets();
  b.rows[25].views['cds-gk'].confidence = 'medium';
  b.rows[32].views['nda-gs'].rationale = b.rows[25].views['nda-gs'].rationale;
  const result = buildCse2025GsIThematicRelease(a, b);
  assert.equal(result.release, undefined);
  assert.deepEqual(result.report.unresolved.map(item => [item.number, item.viewId, item.reasons]), [
    [26, 'nda-gs', ['same approved rationale used for different questions']],
    [26, 'cds-gk', ['below high confidence', 'same approved rationale used for different questions']],
    [26, 'cse-gs', ['same approved rationale used for different questions']],
    [33, 'nda-gs', ['same approved rationale used for different questions']],
  ]);
  assert.throws(() => buildCse2025GsIThematicRelease(a, b, { paperId: paper.paperId, reviewerId: a.reviewerId }),
    /independent third identity/);
});

test('CSE 2025 GS I compiler replaces Q26 and Q33 landform memberships in both taxonomy layouts', () => {
  const { report, release, evidence } = buildCse2025GsIThematicRelease(...fixturePackets());
  assert.deepEqual(report.unresolved, []);
  assert.equal(release.revision, 'cse-2025-gs-i-thematic-v1');
  assert.deepEqual([report.sourceSlots, report.reviewedViewPairs, report.approvedMemberships],
    [100, 100 * THEMATIC_TARGETS.length, 6]);
  assert.deepEqual(release.sourceClassifications.map(row => row.questionId), source.rows.map(row => row.questionId));
  // Publisher evidence retains the original leaf IDs before the UI merges equivalent sibling labels.
  assert.deepEqual([evidence.previousMemberships.pdf.length, evidence.previousMemberships.legacy.length], [371, 402]);
  for (const [number, { projected, legacy }] of examples) {
    const row = source.rows[number - 1];
    const placements = release.placements.filter(placement => placement.questionId === row.questionId);
    assert.deepEqual(placements.map(placement => placement.viewId).sort(), [...gsViews].sort());
    for (const placement of placements) {
      assert.deepEqual([placement.primaryLeafId, placement.legacy.primaryLeafId], [projected, legacy]);
      assert.deepEqual([placement.additionalLeafIds, placement.legacy.additionalLeafIds], [[], []]);
      for (const field of ['expectedSourceTextHash', 'expectedOptionsHash', 'expectedAnswerHash']) {
        assert.equal(placement[field], row[field]);
      }
      if (placement.viewId === 'cse-gs') {
        assert.deepEqual(placement.previousLeafIds, [projected]);
      } else {
        assert.deepEqual(placement.previousLeafIds, [`${geographyPath}/04/${landforms}`]);
      }
      assert.deepEqual(placement.legacy.previousLeafIds, [landforms]);
    }
    assert.deepEqual(release.sourceClassifications.find(item => item.questionId === row.questionId),
      { questionId: row.questionId, scope: 'prelims', tag: 'Static' });
    for (const layout of ['pdf', 'legacy']) assert.equal(
      evidence.normalized[layout].questions[number - 1].expectedDisplayPromptHash, row.expectedDisplayPromptHash);
  }
});
