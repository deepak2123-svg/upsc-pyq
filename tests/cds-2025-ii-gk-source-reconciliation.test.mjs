import assert from 'node:assert/strict';
import test from 'node:test';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import evidence from '../content/staging/cds-2025-ii-gk-source-reconciliation.json' with { type: 'json' };
import second from '../content/staging/cds-2025-ii-gk-second-visual-review.json' with { type: 'json' };
import { getPreparationInventory, getLegacyPreparationInventory } from '../lib/preparation-catalog.ts';
import { formatPracticePrompt } from '../lib/practice-prompt.ts';
import { beforeThematicPlacementReleases } from '../lib/thematic-placement-releases.ts';
import { buildCds2025IiGkReviewPackets, buildCds2025IiGkSourceRoster, readArchivedCds2025IiGkTranscript } from '../scripts/build-cds-2025-ii-gk-review-packet.mjs';

test('CDS II 2025 GK reconciles 120 printed slots and both final-key transcriptions', () => {
  const numbers = Array.from({ length: 120 }, (_, index) => index + 1);
  const sourceSlots = evidence.sourcePageRanges.flatMap(({ first, last, pdfPage }) =>
    Array.from({ length: last - first + 1 }, (_, index) => ({ number: first + index, pdfPage })));
  assert.deepEqual(sourceSlots.map(slot => slot.number), numbers);
  assert.deepEqual([...new Set(sourceSlots.map(slot => slot.pdfPage))],
    Array.from({ length: 21 }, (_, index) => 3 + 2 * index));
  assert.equal(evidence.sourceIdentity.expectedSlots, sourceSlots.length);
  assert.equal(evidence.answerKey.comparedCells, sourceSlots.length);
  assert.deepEqual(evidence.answerKey.droppedNumbers, []);
  assert.deepEqual(evidence.answerKey.mismatches, []);
  const archived = evidence.answerKey.archivedColumnTranscription;
  const reread = evidence.answerKey.rowReread;
  assert.equal(archived.length, 6);
  assert.equal(reread.length, 20);
  assert.ok(archived.every(column => /^[A-D]{20}$/.test(column)));
  assert.ok(reread.every(row => /^[A-D]{6}$/.test(row)));
  const officialLetters = numbers.map(number => reread[(number - 1) % 20][Math.floor((number - 1) / 20)]);
  assert.equal(archived.join(''), officialLetters.join(''));
  for (const correction of evidence.reproductionCorrections) {
    assert.equal(sourceSlots[correction.questionNumber - 1].pdfPage, correction.pdfPage);
    assert.match(correction.expectedSourceTextHash, /^[0-9a-f]{64}$/);
    assert.match(correction.expectedOptionsHash, /^[0-9a-f]{64}$/);
    if (correction.options) assert.ok(correction.options[officialLetters[correction.questionNumber - 1]]);
  }
  assert.equal(evidence.workflowState, 'source-review-complete');
  assert.equal(evidence.visualComparison.secondVisualPass, 'passed');
  assert.notEqual(evidence.visualComparison.reviewerId, second.review.reviewerId);
  assert.equal(second.source.pdfSha256, evidence.sourceIdentity.questionPaperSha256);
  assert.equal(second.renderVerification.matchingPageHashes, 21);
  assert.ok(evidence.checksOutstanding.length > 0);
});

test('CDS II 2025 GK staged corrections preserve matching rows and printed option order', () => {
  const corrections = new Map(evidence.reproductionCorrections.map(row => [row.questionNumber, row]));
  for (const number of [3, 52, 90, 109]) {
    const correction = corrections.get(number);
    const table = formatPracticePrompt(correction.promptLines).find(block => block.kind === 'data-table');
    assert.equal(table.rows.length, 4);
    assert.deepEqual(table.rows.map(row => row[1][0]), ['1', '2', '3', '4']);
    assert.deepEqual(correction.codeColumns, ['A', 'B', 'C', 'D']);
    assert.deepEqual(Object.keys(correction.options), correction.codeColumns);
    assert.ok(Object.values(correction.options).every(option => /^[1-4]( [1-4]){3}$/.test(option)));
  }
  const publishers = formatPracticePrompt(corrections.get(52).promptLines).find(block => block.kind === 'data-table');
  assert.equal(publishers.rows[1][1], '2. Pherozeshah Mehta');
  assert.equal(publishers.rows[2][1], '3. Indulal Yagnik');
  for (const number of [57, 97]) {
    const table = formatPracticePrompt(corrections.get(number).promptLines).find(block => block.kind === 'pair-table');
    assert.deepEqual(table.rows.map(row => row.marker), ['I.', 'II.', 'III.', 'IV.']);
  }
  assert.ok(corrections.get(4).promptLines.some(line => line.includes('106^{th}')));
  assert.ok(corrections.get(120).promptLines.some(line => line.includes('SM&ID')));
  assert.deepEqual(corrections.get(116).options, {
    A: '1 and 2 only', B: '2 and 3 only', C: '1, 2 and 3', D: '3 only',
  });
});

test('the durable transcript reproduces all blind packets and keeps answers and legacy placements out', () => {
  const archivedBytes = readArchivedCds2025IiGkTranscript();
  const packets = buildCds2025IiGkReviewPackets({ archivedBytes, evidence });
  assert.deepEqual(packets.map(packet => packet.questions.length), [25, 25, 25, 25, 20]);
  assert.ok(packets.every(packet => packet.sourceReviewStatus === 'source-verified'));
  const questions = packets.flatMap(packet => packet.questions);
  assert.deepEqual(questions.map(question => question.questionNumber), Array.from({ length: 120 }, (_, i) => i + 1));
  assert.ok(questions.every(question => !('officialAnswer' in question) && !('taxonomyId' in question)));
  assert.throws(() => buildCds2025IiGkReviewPackets({ archivedBytes: Buffer.from('{}'), evidence }), /SHA-256/);
});

test('the pilot source roster retains booklet numbering, marking rules and the official answer set', () => {
  const roster = buildCds2025IiGkSourceRoster({ archivedBytes: readArchivedCds2025IiGkTranscript(), evidence });
  assert.equal(roster.paper.bookletSeries, 'A');
  assert.equal(roster.maximumMarks, 100);
  assert.equal(roster.durationMinutes, 120);
  assert.equal(roster.wrongAnswerPenaltyFraction, '1/3');
  assert.equal(roster.questions.map(question => question.acceptedAnswers[0]).join(''), evidence.answerKey.archivedColumnTranscription.join(''));
  assert.equal(roster.questions[115].options.B, '2 and 3 only');
  assert.ok(roster.questions.every(question => /^[a-f0-9]{64}$/.test(question.answerHash) && !('taxonomyId' in question)));
});

test('the two reopened decisions use the correct leaves in both layouts and preserve the earlier review history', () => {
  process.env.UPSC_PDF_GS_PREVIEW = '1';
  const leaves = [];
  const fertiliserChemistry = 'subtopic:science:chemistry:materials-and-applications:fertiliser-chemistry';
  const pdfFertiliser = 'pdf-gs:science/topics/02/' + fertiliserChemistry;
  const ndaFertiliser = 'subtopic:science:chemistry:everyday-and-industrial-chemistry:fertilisers';
  const biotechnology = 'subtopic:current-affairs:science-technology-health:biotechnology-and-public-health:biotechnology-advances';
  const pdfBiotechnology = 'pdf-gs:current-events/topics/12/' + biotechnology;
  for (const exam of ['NDA', 'CDS', 'CSE']) {
    const projected = getPreparationInventory(exam);
    const legacy = getLegacyPreparationInventory(exam);
    for (const inventory of [projected, legacy]) {
      const institute = inventory.nodes.find(node => node.id.endsWith(':national-academic-and-public-service-institutions'));
      const book = inventory.nodes.find(node => /[:/]military-books-and-authors$/.test(node.id));
      assert.equal(Boolean(institute), exam !== 'CSE');
      assert.equal(Boolean(book), exam === 'CDS');
    }
    assert.equal(legacy.nodes.some(node => node.id === fertiliserChemistry), exam !== 'NDA');
    assert.equal(projected.nodes.some(node => node.id === pdfFertiliser), exam !== 'NDA');
    assert.equal(projected.nodes.filter(node => node.id === ndaFertiliser).length, exam === 'NDA' ? 1 : 0);
    assert.ok(legacy.nodes.some(node => node.id === biotechnology));
    // Review evidence uses the exact historical leaf IDs, as the release builder does.
    const baseline = beforeThematicPlacementReleases(projected);
    for (const view of baseline.preparationViews) {
      for (const node of baseline.nodes) {
        if (node.kind === 'subtopic' && !node.legacyOnly && view.subjectIds.includes(node.subjectId)) {
          leaves.push({ viewId: view.id, leafId: node.id });
        }
      }
    }
  }
  const dir = mkdtempSync(join(tmpdir(), 'cds-thematic-evidence-test-'));
  try {
    const inventoryPath = join(dir, 'inventory.json');
    const outputPath = join(dir, 'evidence.json');
    writeFileSync(inventoryPath, JSON.stringify({ leaves }));
    const result = spawnSync(process.execPath, ['scripts/build-cds-2025-ii-gk-thematic-evidence.mjs', inventoryPath, outputPath], { encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr + result.stdout);
    const report = JSON.parse(result.stdout);
    assert.deepEqual(report.counts, {
      papers: 1, expectedSlots: 120, eligibleSlots: 120, withdrawnSlots: 0, destinationDecisions: 1080, approvedMemberships: 373,
    });
    assert.deepEqual(report.errors, []);
    const { questions } = JSON.parse(readFileSync(outputPath, 'utf8'));
    const fertiliserQuestion = questions[35];
    const riceQuestion = questions[116];
    assert.equal(fertiliserQuestion.classificationTag, 'Static');
    assert.equal(fertiliserQuestion.eventDate, undefined);
    assert.equal(riceQuestion.classificationTag, 'Event-based');
    assert.equal(riceQuestion.eventDate, '2025-05-04');
    assert.ok(riceQuestion.eventSources.some(row => row.url.includes('PRID=2126802')));
    for (const [question, pdfLeaf, legacyLeaf] of [
      [fertiliserQuestion, pdfFertiliser, fertiliserChemistry],
      [riceQuestion, pdfBiotechnology, biotechnology],
    ]) {
      for (const viewId of ['cds-gk', 'cse-gs']) {
        const decision = question.decisions.find(row => row.viewId === viewId);
        assert.equal(new Set(decision.reviews.map(review => review.reviewerId)).size, 2);
        assert.ok(decision.reviews.every(review => review.decision === 'approved'));
        assert.deepEqual(decision.reviews.map(review => review.placements),
          [[{ leafId: pdfLeaf, role: 'primary' }], [{ leafId: pdfLeaf, role: 'primary' }]]);
        assert.equal(decision.legacyPrimaryLeafId, legacyLeaf);
        assert.deepEqual(decision.reopening.historicalDecision.reviews.map(review => review.reviewerId),
          ['pilot_semantic_a', 'pilot_semantic_b']);
      }
    }
    const scienceDecision = riceQuestion.decisions.find(row => row.viewId === 'nda-science');
    assert.ok(scienceDecision.reviews.every(review => review.decision === 'no-fit' && review.placements.length === 0));
    assert.equal(scienceDecision.legacyPrimaryLeafId, null);
    assert.ok(scienceDecision.reopening.historicalDecision.reviews.every(review => review.decision === 'approved'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
