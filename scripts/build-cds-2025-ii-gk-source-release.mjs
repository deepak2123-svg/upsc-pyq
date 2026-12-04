import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  buildCds2025IiGkSourceRoster,
  readArchivedCds2025IiGkTranscript,
} from './build-cds-2025-ii-gk-review-packet.mjs';

const paperId = 'cds-2025-ii-gk';
const sourceRegistryPath = 'content/staging/cds-2025-ii-gk-source-reconciliation.json';
const secondVisualPath = 'content/staging/cds-2025-ii-gk-second-visual-review.json';
const sha256 = (value) => createHash('sha256').update(value).digest('hex');
const printContent = (questions) => questions.map((question) => [
  question.questionNumber, question.sourcePdfPage, question.promptLines, Object.values(question.options),
]);

function verifyFinalKey(answerKey, questions) {
  const { archivedColumnTranscription, rowReread } = answerKey;
  assert.equal(archivedColumnTranscription.length, 6);
  assert.equal(rowReread.length, 20);
  assert.ok(archivedColumnTranscription.every((column) => /^[A-D]{20}$/.test(column)));
  assert.ok(rowReread.every((row) => /^[A-D]{6}$/.test(row)));
  assert.equal(answerKey.comparedCells, questions.length);
  assert.equal(answerKey.scoredSlots, questions.length);
  assert.deepEqual(answerKey.mismatches, []);

  const rowReadingInQuestionOrder = questions.map((_, index) => rowReread[index % 20][Math.floor(index / 20)]).join('');
  assert.equal(rowReadingInQuestionOrder, archivedColumnTranscription.join(''), 'Series A key transcriptions differ');
  assert.equal(questions.map((question) => question.acceptedAnswers[0]).join(''), rowReadingInQuestionOrder);
}

export function buildCds2025IiGkSourceRelease({ archivedBytes, sourceRegistryBytes, secondVisualBytes }) {
  const registry = JSON.parse(sourceRegistryBytes);
  const secondVisual = JSON.parse(secondVisualBytes);
  const { sourceIdentity, answerKey, baseline, reproductionCorrections } = registry;
  const { reviewedDraft, source: secondSource, coverage } = secondVisual;

  assert.equal(registry.paperId, paperId);
  assert.equal(secondVisual.paperId, paperId);
  assert.equal(registry.visualComparison.secondVisualPassReference, secondVisualPath);
  assert.equal(secondVisual.review.priorReviewerId, registry.visualComparison.reviewerId);
  assert.notEqual(secondVisual.review.reviewerId, registry.visualComparison.reviewerId);
  assert.equal(reviewedDraft.correctionEvidence, sourceRegistryPath);
  assert.equal(reviewedDraft.archivedCommit, baseline.commit);
  assert.equal(reviewedDraft.archiveFile, baseline.paperPath);
  assert.equal(reviewedDraft.archivedFileSha256, sha256(archivedBytes), 'Second visual archive hash differs');
  assert.deepEqual([
    secondSource.exam, secondSource.year, secondSource.session, secondSource.paper,
    secondSource.bookletSeries, secondSource.bookletCode, secondSource.pdfSha256, secondSource.pdfPages,
  ], [
    sourceIdentity.exam, sourceIdentity.year, sourceIdentity.session, sourceIdentity.paperName,
    sourceIdentity.bookletSeries, sourceIdentity.bookletCode, sourceIdentity.questionPaperSha256, sourceIdentity.pdfPageCount,
  ]);
  assert.deepEqual(secondSource.scoring, {
    maximumMarks: 100, equalMarksPerQuestion: true, numberOfQuestions: 120,
    wrongAnswerPenaltyFraction: '1/3', durationMinutes: 120,
  });
  assert.equal(coverage.stemsCompared, 120);
  assert.equal(coverage.optionsCompared, 480);
  assert.equal(coverage.requiredIllustrationsFound, 0);
  assert.deepEqual(coverage.openWordingOrOptionOrderDifferences, []);
  assert.equal(secondVisual.renderVerification.matchingPageHashes, coverage.questionPagesCompared);
  assert.deepEqual([
    baseline.existingSamePaperOccurrencesFound, baseline.existingCanonicalIdCollisionsFound,
    baseline.existingSameOccurrenceAliasesFound,
  ], [0, 0, 0], 'Source reconciliation must account for any pre-existing records');

  // The two later text adjustments are directly recorded in the second visual pass.
  // Verify the earlier immutable comparison separately before applying the current registry.
  const secondPassNumbers = new Set(reviewedDraft.stagedCorrectionsVerified);
  const visualCorrections = reproductionCorrections.filter((row) => secondPassNumbers.has(row.questionNumber));
  const addedCorrections = reproductionCorrections.filter((row) => !secondPassNumbers.has(row.questionNumber));
  assert.equal(visualCorrections.length, secondPassNumbers.size);
  assert.deepEqual(addedCorrections.map((row) => row.questionNumber), [4, 120]);
  assert.deepEqual(
    secondVisual.presentationFindings.filter((finding) => finding.questionNumber).map((finding) => finding.questionNumber),
    [4, 120],
  );
  const visualRoster = buildCds2025IiGkSourceRoster({
    archivedBytes, evidence: { ...registry, reproductionCorrections: visualCorrections },
  });
  assert.equal(
    sha256(JSON.stringify(printContent(visualRoster.questions))),
    reviewedDraft.effectiveContentSha256,
    'Second visual comparison content hash differs',
  );

  const roster = buildCds2025IiGkSourceRoster({ archivedBytes, evidence: registry });
  const { paper, questions: rosterQuestions, durationMinutes, maximumMarks, wrongAnswerPenaltyFraction } = roster;
  assert.deepEqual([paper.id, paper.exam, paper.year, paper.session, paper.paperName, paper.bookletSeries],
    [paperId, 'CDS', 2025, 'II', 'General Knowledge', 'A']);
  assert.deepEqual([rosterQuestions.length, durationMinutes, maximumMarks, wrongAnswerPenaltyFraction],
    [120, 120, 100, '1/3']);
  verifyFinalKey(answerKey, rosterQuestions);

  assert.ok(rosterQuestions[3].promptLines.some((line) => line.includes('$106^{th}$')), 'Q4 lost its superscript');
  assert.ok(rosterQuestions[119].promptLines.some((line) => line.includes('SM&ID')), 'Q120 lost its original acronym');
  const q116 = rosterQuestions[115];
  assert.deepEqual(q116.options, {
    A: '1 and 2 only', B: '2 and 3 only', C: '1, 2 and 3', D: '3 only',
  }, 'Q116 must use the visually verified Series A options');
  assert.deepEqual(q116.acceptedAnswers, ['C'], 'Q116 must retain the official Series A answer');
  assert.equal(q116.sourcePdfPage, 41);

  const printedDetails = new Map(secondVisual.originalDetailsPreserved.map((row) => [row.questionNumber, row.detail]));
  const questions = rosterQuestions.map((record) => {
    const { questionNumber, sourcePdfPage, acceptedAnswers } = record;
    const answer = acceptedAnswers[0];
    const note = printedDetails.get(questionNumber);
    return {
      ...record, origin: 'pyq', sourceTextLocked: true, exam: paper.exam, year: paper.year,
      paper: paper.session, answer, requiresFigure: false, figureKey: null, figureAlt: null,
      explanation: `UPSC's Series ${paper.bookletSeries} final key accepts option ${answer} for question ${questionNumber}.`,
      source: {
        exam: paper.exam, year: paper.year, session: paper.session, paper: paper.session,
        paperName: paper.paperName, questionNumber, bookletSeries: paper.bookletSeries,
        bookletCode: sourceIdentity.bookletCode, examinationDate: sourceIdentity.examinationDate,
        questionPaperUrl: paper.pdfUrl, originalPdf: paper.pdfUrl, originalPdfSha256: paper.pdfSha256,
        originalPage: sourcePdfPage, originalPages: [sourcePdfPage],
        answerStatus: answerKey.status, answerSource: answerKey.url, keyPage: answerKey.seriesAPage,
        keySha256: answerKey.sha256, officialAcceptedOptions: acceptedAnswers,
        displayedAcceptedOptions: acceptedAnswers, optionsReordered: false,
        ...(note ? { printedDetail: note } : {}),
      },
    };
  });
  const slots = questions.map((question) => ({
    number: question.questionNumber, questionId: question.id, sourcePdfPage: question.sourcePdfPage,
    accountingAction: 'new', disposition: answerKey.status, sourceTextHash: question.sourceTextHash,
    optionsHash: question.optionsHash, answerHash: question.answerHash,
  }));
  assert.deepEqual(slots.map((slot) => slot.number), Array.from({ length: 120 }, (_, index) => index + 1));
  assert.equal(new Set(slots.map((slot) => slot.questionId)).size, 120);
  const policy = Object.fromEntries(slots.map(({ questionId, disposition }) => [
    questionId, { status: disposition, revision: 1, contentRevision: 0, preparationScope: 'original-paper-only' },
  ]));

  const marksPerQuestion = maximumMarks / questions.length;
  const release = {
    version: 1, paperId, publicationStatus: 'staged-source-only',
    source: {
      ...sourceIdentity,
      structuredLanguage: paper.language,
      section: { label: paper.paperName, firstQuestion: 1, lastQuestion: questions.length },
    },
    evidence: {
      issuer: answerKey.issuer, status: answerKey.status, releaseDate: answerKey.releaseDate,
      ...roster.answerKey, totalQuestions: questions.length, scored: answerKey.scoredSlots,
      droppedNumbers: answerKey.droppedNumbers,
      registry: { path: sourceRegistryPath, sha256: sha256(sourceRegistryBytes) },
      secondVisualReview: { path: secondVisualPath, sha256: sha256(secondVisualBytes) },
      visualComparisonSha256: reviewedDraft.effectiveContentSha256,
      effectiveContentSha256: sha256(JSON.stringify(printContent(rosterQuestions))),
    },
    scoring: {
      maximumMarks, durationMinutes, correctAnswerMarksFraction: `${maximumMarks}/${questions.length}`,
      marksPerQuestion, wrongAnswerPenaltyFraction, negativeMarksPerQuestion: marksPerQuestion / 3,
    },
    sourceRegister: { slots, sha256: sha256(JSON.stringify(slots)) },
    questions,
  };
  return { release, policy };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const args = process.argv.slice(2);
    const check = args[0] === '--check';
    const outputArgs = args.slice(check ? 1 : 0);
    assert.ok(!outputArgs.length || (outputArgs.length === 2 && outputArgs[0] === '--out' && outputArgs[1]),
      'Usage: node scripts/build-cds-2025-ii-gk-source-release.mjs [--check] [--out DIRECTORY]');
    const { release, policy } = buildCds2025IiGkSourceRelease({
      archivedBytes: readArchivedCds2025IiGkTranscript(),
      sourceRegistryBytes: readFileSync(new URL('../' + sourceRegistryPath, import.meta.url)),
      secondVisualBytes: readFileSync(new URL('../' + secondVisualPath, import.meta.url)),
    });
    const outputDirectory = outputArgs[1] ?? join(tmpdir(), 'upscpuraan-cds-2025-ii-gk-source-release');
    if (!check) mkdirSync(outputDirectory, { recursive: true });
    for (const [filename, data] of [
      [paperId + '-official-paper.json', release],
      [paperId + '-official-review-policy.json', policy],
    ]) {
      const path = join(outputDirectory, filename);
      const bytes = JSON.stringify(data, null, 2) + '\n';
      if (check) assert.equal(readFileSync(path, 'utf8'), bytes, 'Stale staged artifact ' + path);
      else writeFileSync(path, bytes);
    }
    console.log(JSON.stringify({ outputDirectory, sourceSlots: release.questions.length, checked: check }));
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}
