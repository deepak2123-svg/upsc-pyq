import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { buildCapf2024ThematicRelease, capf2024SourceEvidence } from '../scripts/build-capf-2024-i-thematic-release.mjs';
import { THEMATIC_TARGETS } from '../scripts/verify-thematic-coverage.mjs';

const source = capf2024SourceEvidence();
const cseMagnetism = {
  pdf: 'pdf-gs:science/topics/01/subtopic:science:physics:light-and-electricity:magnetism',
  legacy: 'subtopic:science:physics:light-and-electricity:magnetism',
};
const climateConference = {
  pdf: 'pdf-gs:current-events/topics/07/subtopic:current-affairs:environment-geography:climate-and-conservation-developments:climate-negotiations',
  legacy: 'subtopic:current-affairs:environment-geography:climate-and-conservation-developments:climate-negotiations',
};
const climateConventions = {
  pdf: 'pdf-gs:environment/topics/09/subtopic:environment:environmental-governance:international-framework:climate-conventions',
  legacy: 'subtopic:environment:environmental-governance:international-framework:climate-conventions',
};
const decision = (rationale, primaryLeafId) => primaryLeafId
  ? { decision: 'approved', confidence: 'high', rationale, primaryLeafId }
  : { decision: 'no-fit', confidence: 'high', rationale };

// Exercise the release gates with deliberately scoped fixtures. No fixture is written to the catalogue.
function packets() {
  return ['a', 'b'].map(suffix => ({
    paperId: 'capf-2024-i', reviewerId: 'capf_2024_review_' + suffix,
    rows: source.rows.map(({ number, questionId, expectedSourceTextHash }) => {
      const identity = { number, questionId, sourceTextHash: expectedSourceTextHash };
      if (number === 82) return { ...identity, disposition: 'withdrawn', rationale: 'Printed Q82 is marked X in the final Series A key.' };
      const views = Object.fromEntries(THEMATIC_TARGETS.map(view => [view, decision('Unassigned in the publisher fixture.')]));
      if (number === 10) views['cse-gs'] = decision('Induction requires applying the relation between changing magnetic flux and induced electromotive force.', cseMagnetism);
      return { ...identity, tag: 'Static', concept: 'Publisher fixture', views };
    }),
  }));
}

test('CAPF source evidence preserves 125 printed slots, two multiple-answer sets and the withdrawal', () => {
  const answerHash = options => createHash('sha256').update(JSON.stringify(options)).digest('hex');
  assert.equal(source.rows.length, 125);
  assert.equal(source.papers[0].questionSlots.filter(slot => slot.disposition === 'official-final').length, 124);
  assert.deepEqual(source.papers[0].questionSlots.filter(slot => slot.disposition === 'withdrawn').map(slot => slot.number), [82]);
  assert.equal(source.rows[81].expectedAnswerHash, answerHash([]));
  for (const number of [97, 105]) assert.equal(source.rows[number - 1].expectedAnswerHash, answerHash(['B', 'C']));
  assert.ok(source.rows.every(row => /^[a-f0-9]{64}$/.test(row.expectedSourceDocumentHash)
    && /^[a-f0-9]{64}$/.test(row.expectedOptionsHash)));
});

test('CAPF review files require independent complete coverage and reject withdrawn placements', () => {
  const [a, b] = packets();
  assert.throws(() => buildCapf2024ThematicRelease(a, { ...b, reviewerId: a.reviewerId }), /independent identity/);
  assert.throws(() => buildCapf2024ThematicRelease(a, { ...b, rows: b.rows.slice(1) }), /Incomplete .* coverage/);
  const withdrawn = b.rows[81];
  withdrawn.views = { 'cse-gs': decision('Publisher fixture with invalid withdrawn transfer.', cseMagnetism) };
  assert.throws(() => buildCapf2024ThematicRelease(a, b), /explicit withdrawal with rationale and no placements for Q82/);
});

test('CAPF layout pairs retain reviewed prior memberships, keep source hashes and omit the withdrawal', () => {
  const [a, b] = packets();
  b.rows[9].views['cse-gs'].primaryLeafId = cseMagnetism.pdf;
  const result = buildCapf2024ThematicRelease(a, b);
  assert.deepEqual(result.report.unresolved, []);
  assert.equal(result.report.reviewedViewPairs, 124 * THEMATIC_TARGETS.length);
  assert.equal(result.release.sourceClassifications.length, 124);
  assert.ok(result.release.placements.every(row => row.questionId !== 'capf-2024-i-82'));
  const placement = result.release.placements.find(row => row.questionId === 'capf-2024-i-10' && row.viewId === 'cse-gs');
  assert.deepEqual(placement.previousLeafIds, [cseMagnetism.pdf]);
  assert.deepEqual(placement.legacy.previousLeafIds, [cseMagnetism.legacy]);
  assert.equal(placement.primaryLeafId, cseMagnetism.pdf);
  assert.equal(placement.legacy.primaryLeafId, cseMagnetism.legacy);
  assert.equal(placement.expectedAnswerHash, source.rows[9].expectedAnswerHash);
});

test('an unavailable legacy leaf and a cross-subject current-events decision require adjudication', () => {
  const [a, b] = packets();
  b.rows[9].views['cse-gs'].primaryLeafId = { pdf: cseMagnetism.pdf, legacy: 'missing-magnetism' };
  for (const packet of [a, b]) {
    const conference = packet.rows[84];
    conference.tag = 'Event-based';
    conference.views['cse-gs'] = {
      ...decision('Identifies the hosts of four annual climate negotiations.', climateConference),
      additionalLeafId: climateConventions,
    };
  }
  const pending = buildCapf2024ThematicRelease(a, b);
  assert.equal(pending.release, undefined);
  const issue = number => pending.report.unresolved.find(row => row.number === number && row.viewId === 'cse-gs');
  assert.ok(issue(10).reasons.some(reason => reason.startsWith('unavailable in legacy')));
  assert.ok(issue(85).reasons.includes('Current Events proposal lacks specific event basis'));
  assert.ok(issue(85).reasons.includes('additional placement crosses subjects'));

  const decisionFor = (number, rationale, competingRationale, primaryLeafId) => ({
    number, questionId: a.rows[number - 1].questionId, sourceTextHash: a.rows[number - 1].sourceTextHash,
    views: { 'cse-gs': { ...decision(rationale, primaryLeafId), competingRationale } },
  });
  const resolutions = {
    paperId: 'capf-2024-i', reviewerId: 'third-reviewer-fixture',
    questions: [
      decisionFor(10, 'The same induction concept fits the two explicit paths.', 'The exact PDF-specific path is unavailable in legacy.', cseMagnetism),
      decisionFor(85, 'The task compares successive conference hosts.', 'Treaty obligations are not needed to identify hosts.', climateConference),
    ],
  };
  assert.throws(() => buildCapf2024ThematicRelease(a, b, resolutions), /final Current Events decision needs a specific event basis/);
  resolutions.questions[1].eventBasis = 'Identifies climate conferences COP26 to COP29 from dates and host decisions running from Glasgow 2021 to the announced Baku 2024 meeting.';
  const completed = buildCapf2024ThematicRelease(a, b, resolutions);
  assert.equal(completed.report.adjudicatedViews, 2);
  assert.deepEqual(completed.report.unresolved, []);
});
