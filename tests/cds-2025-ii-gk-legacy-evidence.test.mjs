import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { getLegacyPreparationInventory, getPreparationInventory } from '../lib/preparation-catalog.ts';
import { beforeThematicPlacementReleases } from '../lib/thematic-placement-releases.ts';
import { buildCds2025IiGkLegacyEvidence } from '../scripts/build-cds-2025-ii-gk-legacy-evidence.mjs';
import { buildThematicPlacementRelease } from '../scripts/build-thematic-placement-release.mjs';

function baselineFor(inventoryFor) {
  const leaves = [], runtime = [];
  for (const exam of ['CSE', 'CDS', 'NDA']) {
    const inventory = beforeThematicPlacementReleases(inventoryFor(exam));
    for (const view of inventory.preparationViews) for (const node of inventory.nodes) {
      if (node.kind !== 'subtopic' || node.legacyOnly || !view.subjectIds.includes(node.subjectId)) continue;
      leaves.push({ viewId: view.id, leafId: node.id });
      for (const questionId of node.questionIdsByExam.CDS.filter(id => id.startsWith('cds-2025-ii-gk-'))) {
        runtime.push({ questionId, viewId: view.id, leafId: node.id, exam: 'CDS', year: inventory.questionYearsById[questionId] });
      }
    }
  }
  return { leaves, runtime };
}

test('the publisher compiles both exact pilot layouts from independent reviewed evidence', () => {
  process.env.UPSC_PDF_GS_PREVIEW = '1';
  const officialBaseline = baselineFor(getPreparationInventory);
  const legacyBaseline = baselineFor(getLegacyPreparationInventory);
  const scratch = mkdtempSync(join(tmpdir(), 'cds-gk-legacy-evidence-'));
  let officialEvidence;
  try {
    const base = join(scratch, 'pdf-baseline.json');
    const output = join(scratch, 'pdf-evidence.json');
    writeFileSync(base, JSON.stringify(officialBaseline));
    const command = spawnSync(process.execPath, ['scripts/build-cds-2025-ii-gk-thematic-evidence.mjs', base, output], { encoding: 'utf8' });
    assert.equal(command.status, 0, command.stdout + command.stderr);
    officialEvidence = JSON.parse(readFileSync(output, 'utf8'));
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
  const { evidence, report } = buildCds2025IiGkLegacyEvidence(officialEvidence, legacyBaseline);
  assert.deepEqual(report.errors, []);
  assert.deepEqual(report.counts, { papers: 1, expectedSlots: 120, eligibleSlots: 120, withdrawnSlots: 0,
    destinationDecisions: 1080, approvedMemberships: 374 });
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

  const release = buildThematicPlacementRelease({
    revision: 'cds-2025-ii-gk-pilot', officialEvidence, officialBaseline, legacyEvidence: evidence, legacyBaseline,
  });
  assert.equal(release.placements.length, 365);
  assert.equal(release.placements.filter(row => row.additionalLeafIds.length).length, 9);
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
