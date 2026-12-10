import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import key from '../content/audits/capf-2018-i/series-a-key.json' with { type: 'json' };
import paper from '../content/capf-2018-i-official-paper.json' with { type: 'json' };
import policy from '../content/capf-2018-i-official-review-policy.json' with { type: 'json' };
import { legacyQuestions } from '../lib/combined-question-bank.ts';
import { historicalPyqQuestions } from '../lib/pyq-catalog.ts';
import { questionEligible, questionReview } from '../lib/question-review.ts';
import { buildCompletePaperThematicRelease } from './build-complete-paper-thematic-release.mjs';
import { capfThematicSourceEvidence, runCapfThematicPublisher, sha256, sha256Json } from './build-capf-thematic-source.mjs';

const revision = 'capf-2018-i-thematic-v1';
const originalBookletHash = '14a0e8ddcd3c84d2f11ed8cd6d196724aa297aa82da5ad23d4d3182b425edbc5';
const archivedKeyHash = '8f33d17c2dd3b70bb1d21da0627f5ff0efeb842a00c0eb33b650e3602fb7c658';
const droppedQuestions = [41, 92, 108, 124];
const legacyIdNumbers = new Set([74, 80, 82, 94, 95, 99, 106, 115, 117, 119]);
const figureProofs = [
  { number: 17, page: 9, filename: 'segment', hash: '66b2e84fd7c3330ad9c52a176bb0b2144bd9397fa9389b91c60c48391f623ba8',
    anchor: 'Consider the following diagram :' },
  { number: 19, page: 9, filename: 'number-diagrams', hash: '55f9f24f9398f1b6a6e8104732d8c984bfbe73a9a4dc7dca6fad73770f45810e',
    anchor: 'Consider the following diagrams :' },
  { number: 55, page: 19, filename: 'triangle', hash: '054994e07470d59841962a897db14dddb0ad358285c3b928ac81287097a6efc8',
    anchor: 'Consider an equilateral triangle ABC as given in the following diagram :' },
];

function verifyFigures(rows) {
  const figureQuestions = paper.questions.filter(question => question.requiresFigure || question.figureKey || question.optionFigures);
  assert.deepEqual(figureQuestions.map(question => question.questionNumber), figureProofs.map(figure => figure.number),
    'CAPF 2018 figure roster changed.');
  for (const { number, page, filename, hash, anchor } of figureProofs) {
    const question = paper.questions[number - 1];
    const label = `CAPF 2018 Q${number}`;
    const asset = `/question-figures/capf-2018-i-q${number}-${filename}.png`;
    assert.deepEqual([question.requiresFigure, question.source.originalPage, question.figureKey, question.source.figureSha256],
      [true, page, asset, hash], `${label} source figure changed.`);
    assert.equal(sha256(readFileSync(new URL('../public' + asset, import.meta.url))), hash, `${label} figure PNG changed.`);
    assert.deepEqual([question.figureAfter, question.promptLines[0]], [anchor, anchor], `${label} figure position changed.`);
    rows[number - 1].expectedFigureAssetHash = hash;
  }
}

function verifySharedDirections() {
  const questions = paper.questions.filter(question => question.sharedContext);
  assert.deepEqual(questions.map(question => question.questionNumber), [59, 60, 61, 62, 63, 64, 65, 66]);
  const directions = [
    'Directions :',
    'The following eight (8) items consist of two statements, Statement I and Statement II.',
    'Examine these two statements carefully and select the correct answer using the code given below.',
    'Code :',
  ];
  const context = { id: 'capf-2018-i-59-66-statement-directions', label: 'Questions 59–66', promptLines: directions };
  const options = {
    A: 'Both the statements are individually true and Statement II is the correct explanation of Statement I',
    B: 'Both the statements are individually true but Statement II is not the correct explanation of Statement I',
    C: 'Statement I is true but Statement II is false',
    D: 'Statement I is false but Statement II is true',
  };
  for (const { questionNumber, sharedContext, promptLines, options: actualOptions } of questions) {
    assert.deepEqual(sharedContext, context, `CAPF 2018 shared context changed for Q${questionNumber}.`);
    assert.deepEqual(promptLines.slice(0, directions.length), directions, `CAPF 2018 standalone directions changed for Q${questionNumber}.`);
    assert.deepEqual(actualOptions, options, `CAPF 2018 shared option positions changed for Q${questionNumber}.`);
  }
}

function verifyCanonicalIds(rows) {
  const expectedIds = rows.map(({ number }) => legacyIdNumbers.has(number) ? `cds-2018-2018-${number}` : `${paper.paperId}-${number}`);
  assert.deepEqual(rows.map(row => row.questionId), expectedIds, 'CAPF 2018 canonical IDs changed.');
  assert.equal(sha256Json(paper.baselines), 'a444712dce26df734fddab084ba36a0f7621a5a0ecd8a5e63bd01b60b93d8179', 'CAPF 2018 legacy baseline changed.');
  const legacyById = new Map(legacyQuestions.map(question => [question.id, question]));
  const reusedIds = expectedIds.filter(id => legacyById.has(id));
  assert.deepEqual(reusedIds, Object.keys(paper.baselines), 'CAPF 2018 reused occurrence roster changed.');
  assert.equal(reusedIds.length, 33);
  assert.equal(rows.length - reusedIds.length, 92);
  for (const number of legacyIdNumbers) {
    const { id, exam, year, paper: paperNumber } = paper.questions[number - 1];
    assert.deepEqual(questionReview(id).sourceCorrection, { exam, year, paper: paperNumber, questionNumber: number },
      `CAPF 2018 legacy source correction changed for Q${number}.`);
  }

  const aliasId = 'cds-2018-2018-116';
  const alias = historicalPyqQuestions.find(question => question.id === aliasId);
  const canonical = paper.questions[115];
  assert.ok(alias, 'CAPF 2018 Q116 historical duplicate is missing.');
  assert.equal(questionReview(aliasId).status, 'duplicate');
  assert.equal(questionEligible(aliasId), false);
  assert.deepEqual([alias.exam, alias.year, alias.paper, alias.questionNumber], [canonical.exam, canonical.year, canonical.paper, canonical.questionNumber]);
  assert.deepEqual(alias.options, canonical.options, 'CAPF 2018 Q116 duplicate options changed.');
}

export function capf2018SourceEvidence(sourcePdf) {
  const { source: booklet, evidence } = paper;
  assert.deepEqual([
    booklet.originalPdfSha256, booklet.examinationDate, booklet.pdfPages, booklet.frontCoverPdfPage, booklet.englishInstructionsPdfPage,
    booklet.marksPerCorrect, booklet.wrongAnswerPenalty, booklet.printedMaximumMarks, booklet.timeMinutes, evidence.sha256,
  ], [originalBookletHash, '2018-08-12', 48, 1, 48, 2, '2/3', 250, 120, archivedKeyHash],
    'CAPF 2018 original booklet metadata or archived key changed.');
  const source = capfThematicSourceEvidence({
    paper, key, policy, year: 2018, bookletCode: 'BTS-U-GHYT', droppedQuestions, keyRowsPerColumn: 15,
    materialHash: 'f567508c695014586660bfdde469091d4f25198330f1fb2752361242afa29f4a',
    additionalMaterialFields: ['underlined', 'boldItalic', 'codeColumns', 'figureAlt', 'figureAfter', 'sourceTextLocked'],
  }, sourcePdf);
  assert.equal(sha256Json(policy), '7bd45206d13248deae4d54f0fade6df5ecf13e314ee1036c5f88c5bb528f90a9', 'CAPF 2018 scoring policy changed.');
  verifyCanonicalIds(source.rows);
  verifyFigures(source.rows);
  verifySharedDirections();
  for (const number of droppedQuestions) Object.assign(source.papers[0].questionSlots[number - 1], source.rows[number - 1]);
  return source;
}

export function buildCapf2018ThematicRelease(first, second, adjudication, { sourcePdf } = {}) {
  return buildCompletePaperThematicRelease({
    paperId: paper.paperId, exam: paper.source.exam, revision, source: capf2018SourceEvidence(sourcePdf),
    strictReview: true, equivalentProjectedLeaves: true,
    reviewerIds: ['capf2018_review_a', 'capf2018_review_b'],
  }, first, second, adjudication);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runCapfThematicPublisher(paper.paperId, buildCapf2018ThematicRelease);
}
