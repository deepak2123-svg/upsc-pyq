import assert from 'node:assert/strict';
import test from 'node:test';
import { buildCds2025IiGkLegacyEvidence } from '../scripts/build-cds-2025-ii-gk-legacy-evidence.mjs';
import { buildCds2025IiGkRelease } from '../scripts/build-cds-2025-ii-gk-release.mjs';
import ledger from '../content/thematic-placement-releases.json' with { type: 'json' };

test('the publisher compiles both exact pilot layouts from independent reviewed evidence', () => {
  const { release, officialEvidence, legacyEvidence: evidence, legacyBaseline, report } = buildCds2025IiGkRelease();
  const publishedRelease = ledger.releases.find(row => row.revision === release.revision);
  assert.ok(publishedRelease, 'Missing pilot release: ' + release.revision);
  assert.deepEqual(publishedRelease, release);
  assert.deepEqual(report.errors, []);
  assert.deepEqual(report.counts, { papers: 1, expectedSlots: 120, eligibleSlots: 120, withdrawnSlots: 0,
    destinationDecisions: 1080, approvedMemberships: 373 });
  assert.equal(evidence.questions.filter(question => question.classificationTag === 'Static').length, 107);
  assert.equal(evidence.questions.filter(question => question.classificationTag === 'Event-based').length, 13);
  assert.deepEqual(evidence.questions.filter(question => question.timelinessAdjudication).map(question => question.number), [78, 101, 119]);
  assert.equal(evidence.questions.find(question => question.number === 117).eventDate, '2025-05-04');
  const q63 = evidence.questions.find(q => q.number === 63).decisions.find(row => row.viewId === 'cds-gk');
  assert.equal(q63.adjudication.reviewerId, 'codex_root_legacy_adjudicator');
  assert.equal(q63.adjudication.placements[0].leafId,
    'subtopic:history:modern-india-national-movement:colonial-economy:indigo-cultivation-and-literary-sources');
  assert.equal(q63.sourceReviews[0].placements[0].leafId, 'pdf-gs:history/modern-india/03/reviewed/indigo-cultivation-and-its-critics');
  const q68 = evidence.legacyProjection.find(row => row.questionId.endsWith('-068') && row.viewId === 'cds-gk');
  assert.equal(q68.leafId, 'subtopic:history:modern-india-national-movement:social-and-religious-reform:anti-caste-movements');
  assert.ok(q68.references.some(reference => reference.path.endsWith('-legacy-q68-review.json')));
  assert.equal(evidence.historicalMigrationCandidates.length, 6);
  assert.ok(evidence.historicalMigrationCandidates.every(row => new Set(row.reviewerIds).size === 2));
  assert.ok(evidence.historicalMigrationCandidates.every(row => !report.approved.some(member => member.questionId === row.questionId)));

  assert.equal(release.placements.length, 364);
  assert.equal(release.placements.filter(row => row.additionalLeafIds.length).length, 9);
  const history = 'subtopic:history:modern-india-national-movement:post-independence-india:';
  const diplomacy = history + 'post-independence-diplomatic-agreements';
  const honours = history + 'history-of-civilian-honours';
  const livelihoods = 'subtopic:social-development:poverty-inclusion:poverty-and-inequality:poverty-alleviation-and-livelihoods-programmes';
  const militaryExercises = 'subtopic:current-affairs:defence-security:exercises-and-operations:military-exercises';
  const correctedPlacements = [
    [11, 'pdf-gs:history/modern-india/16/' + diplomacy, diplomacy],
    [15, 'pdf-gs:polity/topics/02/reviewed/political-ideas-and-constitutions', 'subtopic:polity:constitutional-foundations:political-concepts:political-theory'],
    [18, 'pdf-gs:exam-specific/defence-awareness/' + militaryExercises, militaryExercises],
    [120, 'pdf-gs:development/topics/08/' + livelihoods, livelihoods],
  ];
  for (const [number, pdfLeaf, legacyLeaf] of correctedPlacements) {
    const question = officialEvidence.questions.find(row => row.number === number);
    const published = release.placements.filter(row => row.questionId === question.questionId);
    assert.equal(question.classificationTag, 'Static');
    assert.deepEqual(published.map(row => row.viewId), number === 18 ? ['cds-gk', 'nda-gs'] : ['cds-gk', 'cse-gs', 'nda-gs']);
    for (const row of published) {
      assert.equal(row.primaryLeafId, pdfLeaf);
      assert.equal(row.legacy.primaryLeafId, legacyLeaf);
      assert.deepEqual(row.additionalLeafIds, number === 15 ? ['pdf-gs:history/modern-india/16/' + honours] : []);
      assert.deepEqual(row.legacy.additionalLeafIds, number === 15 ? [honours] : []);
    }
    for (const row of question.decisions.filter(decision => decision.staticPlacementCorrection)) {
      assert.equal(new Set([...row.reviews, row.adjudication].map(review => review.reviewerId)).size, 3);
      assert.equal(row.staticPlacementCorrection.historicalDecision.reviews.length, 2);
      assert.ok(row.adjudication.placements.every(placement => !placement.leafId.startsWith('pdf-gs:current-events/')));
    }
  }
  const originalExercise = officialEvidence.questions.find(question => question.number === 18);
  const cseExercise = originalExercise.decisions.find(row => row.viewId === 'cse-gs');
  assert.equal(cseExercise.adjudication.decision, 'no-fit');
  assert.ok(cseExercise.staticPlacementCorrection.historicalDecision.reviews.some(review => review.decision === 'approved'));
  const q119 = release.placements.find(row => row.questionId.endsWith('-119') && row.viewId === 'cds-gk');
  assert.match(q119.legacy.primaryLeafId, /services-and-infrastructure:global-capability-centres$/);
  assert.deepEqual(q119.legacy.additionalLeafIds, ['subtopic:science:health-biotechnology:medical-technologies:public-health-technology']);

  const missingBoundary = { ...legacyBaseline, leaves: legacyBaseline.leaves.filter(leaf => leaf.leafId !== q119.legacy.primaryLeafId) };
  const incomplete = buildCds2025IiGkLegacyEvidence(officialEvidence, missingBoundary).report;
  assert.ok(incomplete.errors.some(error => error.includes('cds-2025-ii-gk-119 in cds-gk')));
  assert.throws(() => buildCds2025IiGkLegacyEvidence({
    ...officialEvidence,
    questions: [{ ...officialEvidence.questions[0], expectedOptionsHash: '0'.repeat(64) }, ...officialEvidence.questions.slice(1)],
  }, legacyBaseline), /Expected values to be strictly deep-equal/);
});
