import assert from 'node:assert/strict';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import key from '../content/audits/nda-2018-i-key-transcriptions.json' with { type: 'json' };
import restoration from '../content/audits/nda-2018-i-source-restoration.json' with { type: 'json' };
import paper from '../content/nda-2018-i-official-paper.json' with { type: 'json' };
import { buildNda2018GatThematicRelease, nda2018GatSourceEvidence } from '../scripts/build-nda-2018-i-gat-thematic-release.mjs';
import { THEMATIC_TARGETS } from '../scripts/verify-thematic-coverage.mjs';

const source = nda2018GatSourceEvidence();
const legacyForeignAccounts = 'subtopic:history:medieval-india:sources-and-chronology:foreign-accounts';
const projectedForeignAccounts = `pdf-gs:history/medieval-india/13/${legacyForeignAccounts}`;
const gsViews = ['nda-gs', 'cds-gk', 'cse-gs'];
const byNumber = number => paper.questions[number - 1];

// Only the Q134 placement is exercised. These artificial packets are compiler fixtures and must never be published.
function fixturePackets() {
  return ['nda2018_blind_a', 'nda2018_blind_b'].map((reviewerId, index) => ({
    paperId: paper.paperId,
    reviewerId,
    rows: source.rows.map(({ number, questionId, expectedSourceTextHash }) => {
      const views = Object.fromEntries(THEMATIC_TARGETS.map(viewId => [viewId, {
        decision: 'no-fit', confidence: 'high', rationale: 'No placement is exercised by this compiler fixture.',
      }]));
      if (number === 134) for (const viewId of gsViews) views[viewId] = {
        decision: 'approved', confidence: 'high', primaryLeafId: projectedForeignAccounts,
        rationale: index === 0
          ? 'Identify the regions of origin of foreign travellers Marco Polo, Ibn Battuta, Nikitin and Seydi Ali Reis.'
          : 'Match medieval travellers such as Nikitin and Ibn Battuta with their home countries.',
      };
      return { number, questionId, sourceTextHash: expectedSourceTextHash, tag: 'Static', concept: 'Compiler test fixture', views };
    }),
  }));
}

test('NDA I 2018 source binds all 150 original slots and both UPSC key transcriptions', () => {
  const { exam, year, expectedQuestionNumbers, questionSlots } = source.papers[0];
  assert.deepEqual([exam, year, expectedQuestionNumbers.length], ['NDA', 2018, 150]);
  assert.deepEqual(questionSlots.map(slot => slot.questionId), paper.questions.map(question => question.id));
  assert.ok(questionSlots.every(slot => slot.disposition === 'official-final'));
  assert.deepEqual(questionSlots.filter(slot => slot.questionId.startsWith('cds-')).map(slot => slot.number), [34, 137, 138]);
  assert.deepEqual(paper.questions.map(question => question.answer), key.firstPassColumns.flatMap(column => column.split(' ')));
  assert.deepEqual(restoration.keyReview.archivedVisualRows, key.secondPassRows);
  const keyPath = fileURLToPath(new URL('../public/papers/nda-2018-i-gat/official-final-key.pdf', import.meta.url));
  assert.throws(() => nda2018GatSourceEvidence({ sourcePdf: keyPath }), /not the checked Series A booklet/);
  assert.throws(() => nda2018GatSourceEvidence({ archivedKeyPdf: keyPath }), /not the checked UPSC key archive/);
});

test('NDA I 2018 binds restored English directions, underlining and corrected options to the printed slots', () => {
  assert.match(byNumber(1).promptLines.at(-1), /I do not want you to lead a life of sycophancy/);
  assert.deepEqual(byNumber(1).underlined, ['sycophancy']);
  assert.equal(byNumber(22).options.A, 'request of the Defence Attorney,');
  assert.equal(byNumber(32).options.B, 'R S P Q');
  assert.deepEqual(byNumber(32).source.originalPages, [5, 6]);
  assert.match(byNumber(49).promptLines.at(-1), /_{6} manuscript/);
  assert.equal(byNumber(49).options.D, 'filled');
  assert.equal(byNumber(70).options.D, 'Ribosome');
  assert.equal(byNumber(86).options.A, 'Hybridisation of each carbon atom is sp³');
  assert.equal(byNumber(86).options.B, 'Hybridisation of each carbon atom is sp²');
  assert.deepEqual(byNumber(134).promptLines.slice(1, 6), [
    '| Traveller | Country from |', '| 1. Marco Polo | Italy |', '| 2. Ibn Battuta | Morocco |',
    '| 3. Nikitin | Russia |', '| 4. Seydi Ali Reis | Turkey |',
  ]);
  assert.equal(new Set(source.rows.slice(0, 50).map(row => row.expectedSharedContextHash)).size, 8);
  assert.ok(source.rows.slice(50).every(row => row.expectedSharedContextHash === null));
  assert.ok(source.rows.every(row => !row.expectedFigureHash));
  assert.deepEqual(restoration.records.filter(record => record.material).map(record => record.number),
    [...Array.from({ length: 20 }, (_, index) => index + 1), 22, 32, 49, 70, 86]);
});

test('NDA I 2018 compiler rejects stale, incomplete and reused review identities', () => {
  const [a, b] = fixturePackets();
  assert.throws(() => buildNda2018GatThematicRelease(a, { ...b, reviewerId: a.reviewerId }), /Expected independent identity/);
  assert.throws(() => buildNda2018GatThematicRelease(a, { ...b, rows: b.rows.slice(0, -1) }), /Incomplete .*coverage/);
  b.rows[133].sourceTextHash = '0'.repeat(64);
  assert.throws(() => buildNda2018GatThematicRelease(a, b), /Invalid source identity or hash.*Q134/);
});

test('NDA I 2018 compiler withholds the release when adjudication is required', () => {
  const [a, b] = fixturePackets();
  b.rows[133].views['nda-gs'].confidence = 'medium';
  const result = buildNda2018GatThematicRelease(a, b);
  assert.equal(result.release, undefined);
  assert.deepEqual(result.report.unresolved.map(item => [item.number, item.viewId, item.reasons]),
    [[134, 'nda-gs', ['below high confidence']]]);
});

test('NDA I 2018 compiler binds both taxonomy layouts to source hashes and the exact reviewed view inventory', () => {
  const result = buildNda2018GatThematicRelease(...fixturePackets());
  assert.deepEqual(result.report.unresolved, []);
  assert.equal(result.release.revision, 'nda-2018-i-gat-thematic-v1');
  assert.deepEqual([result.report.sourceSlots, result.report.reviewedViewPairs], [150, 150 * THEMATIC_TARGETS.length]);
  assert.equal(result.release.sourceClassifications.length, 150);
  const question = source.rows[133];
  for (const viewId of gsViews) {
    const placement = result.release.placements.find(row => row.questionId === question.questionId && row.viewId === viewId);
    assert.equal(placement.primaryLeafId, projectedForeignAccounts);
    assert.equal(placement.legacy.primaryLeafId, legacyForeignAccounts);
    for (const field of ['expectedSourceTextHash', 'expectedOptionsHash', 'expectedAnswerHash']) {
      assert.equal(placement[field], question[field]);
    }
    const infrastructureAliases = [
      'pdf-gs:current-events/topics/20/subtopic:current-affairs:economy-development:sectoral-developments:infrastructure-projects',
      'pdf-gs:current-events/topics/20/subtopic:economy:current-affairs:sectoral-developments:infrastructure-projects',
    ];
    const before113 = result.release.placements.find(row => row.questionId === byNumber(113).id && row.viewId === viewId);
    const before141 = result.release.placements.find(row => row.questionId === byNumber(141).id && row.viewId === viewId);
    assert.deepEqual(before113.previousLeafIds, infrastructureAliases);
    assert.deepEqual(before141.previousLeafIds, [...infrastructureAliases,
      'pdf-gs:geography/indian-geography/12/subtopic:geography:indian-geography:industry-and-transport:road-and-rail-networks',
    ]);
    for (const number of [131, 132]) {
      const oldPlacements = result.release.placements.find(row => row.questionId === byNumber(number).id && row.viewId === viewId);
      assert.deepEqual(oldPlacements.previousLeafIds, ['pdf-gs:polity/topics/02/reviewed/constituent-assembly']);
    }
  }
  assert.deepEqual(result.release.sourceClassifications.find(row => row.questionId === question.questionId),
    { questionId: question.questionId, scope: 'prelims', tag: 'Static' });
});
