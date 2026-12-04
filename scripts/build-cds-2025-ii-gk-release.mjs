import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, rmdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import paper from '../content/staging/cds-2025-ii-gk-official-paper.json' with { type: 'json' };
import { cdsGkThematicRevision } from '../lib/cds-gk-pilot-release.ts';
import { getLegacyPreparationInventory, getPreparationInventory } from '../lib/preparation-catalog.ts';
import { PREPARATION_EXAMS } from '../lib/preparation-exams.ts';
import { beforeThematicPlacementReleases } from '../lib/thematic-placement-releases.ts';
import { buildCds2025IiGkLegacyEvidence } from './build-cds-2025-ii-gk-legacy-evidence.mjs';
import { buildThematicPlacementRelease, writeThematicPlacementRelease } from './build-thematic-placement-release.mjs';

function baselineFor(inventoryFor, ids) {
  const leaves = [], runtime = [];
  for (const exam of PREPARATION_EXAMS) {
    const inventory = beforeThematicPlacementReleases(inventoryFor(exam));
    for (const view of inventory.preparationViews) for (const node of inventory.nodes) {
      if (node.kind !== 'subtopic' || node.legacyOnly || !view.subjectIds.includes(node.subjectId)) continue;
      leaves.push({ viewId: view.id, leafId: node.id });
      for (const questionId of node.questionIdsByExam.CDS.filter(id => ids.has(id))) {
        runtime.push({ questionId, viewId: view.id, leafId: node.id, exam: 'CDS', year: inventory.questionYearsById[questionId] });
      }
    }
  }
  return { leaves, runtime };
}

export function buildCds2025IiGkRelease() {
  const ids = new Set(paper.questions.map(question => question.id));
  const prior = process.env.UPSC_PDF_GS_PREVIEW;
  const scratch = mkdtempSync(join(tmpdir(), 'cds-gk-thematic-release-'));
  const base = join(scratch, 'pdf-baseline.json');
  const output = join(scratch, 'pdf-evidence.json');
  try {
    process.env.UPSC_PDF_GS_PREVIEW = '1';
    const officialBaseline = baselineFor(getPreparationInventory, ids);
    const legacyBaseline = baselineFor(getLegacyPreparationInventory, ids);
    writeFileSync(base, JSON.stringify(officialBaseline));
    const builder = fileURLToPath(new URL('./build-cds-2025-ii-gk-thematic-evidence.mjs', import.meta.url));
    const command = spawnSync(process.execPath, [builder, base, output], { encoding: 'utf8' });
    assert.equal(command.status, 0, command.stdout + command.stderr);
    const officialEvidence = JSON.parse(readFileSync(output, 'utf8'));
    const { evidence: legacyEvidence, report } = buildCds2025IiGkLegacyEvidence(officialEvidence, legacyBaseline);
    assert.deepEqual(report.errors, []);
    assert.equal(report.counts.expectedSlots, paper.questions.length);
    const release = buildThematicPlacementRelease({ revision: cdsGkThematicRevision, officialEvidence, officialBaseline, legacyEvidence, legacyBaseline });
    const viewsByQuestion = Map.groupBy(release.placements.filter(row => row.primaryLeafId), row => row.questionId);
    release.sourceClassifications = officialEvidence.questions.map(({ questionId, classificationTag, eventDate, eventPeriod }) => {
      const views = viewsByQuestion.get(questionId) ?? [];
      if (classificationTag === 'Static') {
        assert.ok(views.every(row => [row.primaryLeafId, ...row.additionalLeafIds].every(leaf => !leaf.startsWith('pdf-gs:current-events/'))),
          'Static question still uses a Current Events leaf: ' + questionId);
      }
      const scope = views.some(row => row.target === 'CSE') ? 'prelims' : views.length ? 'defence-only' : 'original-paper-only';
      return { questionId, scope, tag: classificationTag, ...(eventDate ? { eventDate } : {}), ...(eventPeriod ? { eventPeriod } : {}) };
    });
    return { release, officialEvidence, legacyEvidence, legacyBaseline, report };
  } finally {
    if (prior === undefined) delete process.env.UPSC_PDF_GS_PREVIEW;
    else process.env.UPSC_PDF_GS_PREVIEW = prior;
    rmSync(base, { force: true });
    rmSync(output, { force: true });
    rmdirSync(scratch);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { values } = parseArgs({ options: { check: { type: 'boolean' } } });
  const { release, report } = buildCds2025IiGkRelease();
  writeThematicPlacementRelease(release, { checkOnly: values.check });
  console.log(JSON.stringify({ revision: release.revision, ...report.counts, checkOnly: values.check === true }));
}
