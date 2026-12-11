import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import key from '../content/audits/capf-2016-i/series-a-key.json' with { type: 'json' };
import paper from '../content/capf-2016-i-official-paper.json' with { type: 'json' };
import policy from '../content/capf-2016-i-official-review-policy.json' with { type: 'json' };
import { legacyQuestions } from '../lib/combined-question-bank.ts';
import { historicalPyqQuestions } from '../lib/pyq-catalog.ts';
import { buildCompletePaperThematicRelease } from './build-complete-paper-thematic-release.mjs';
import { capfThematicSourceEvidence, runCapfThematicPublisher, sha256, sha256Json } from './build-capf-thematic-source.mjs';

const revision = 'capf-2016-i-thematic-v1';
const originalBookletHash = '43ff94ed6fd7bc8ab79a44ec7bda735005a3c8d37a0806a1c7617c54da803869';
const archivedKeyHash = 'bfe431edbbb583af8441e411ef1cf98f17df810b7ea1dba11b008afcc24f0f6f';
const droppedQuestions = [92, 108];
const stemFigureNumbers = [14, 15, 16, 51, 55, 58, 60];
const optionFigureNumbers = [1, 14, 55];

function verifyFigureAssets(rows) {
  const stemFigures = paper.questions.filter(question => question.requiresFigure || question.figureKey || question.source.figureSha256);
  assert.deepEqual(stemFigures.map(question => question.questionNumber), stemFigureNumbers);
  for (const question of stemFigures) {
    const { questionNumber: number, figureKey, figureAfter, promptLines, source } = question;
    assert.equal(question.requiresFigure, true, `Missing required CAPF 2016 Q${number} figure.`);
    assert.ok(figureAfter && promptLines.includes(figureAfter), `Missing CAPF 2016 Q${number} figure anchor.`);
    const assetHash = sha256(readFileSync(new URL('../public' + figureKey, import.meta.url)));
    assert.equal(assetHash, source.figureSha256, `CAPF 2016 Q${number} figure PNG changed.`);
    rows[number - 1].expectedFigureAssetHash = assetHash;
  }
  const optionFigures = paper.questions.filter(question => question.optionFigures || question.source.optionFigureSha256);
  assert.deepEqual(optionFigures.map(question => question.questionNumber), optionFigureNumbers);
  for (const { questionNumber: number, optionFigures: options, source } of optionFigures) {
    assert.deepEqual(Object.keys(options), ['A', 'B', 'C', 'D'], `CAPF 2016 Q${number} option figure order changed.`);
    const assetHashes = Object.fromEntries(Object.entries(options).map(([letter, path]) =>
      [letter, sha256(readFileSync(new URL('../public' + path, import.meta.url)))]));
    assert.deepEqual(assetHashes, source.optionFigureSha256, `CAPF 2016 Q${number} option figure PNGs changed.`);
    rows[number - 1].expectedOptionFigureAssetHashes = assetHashes;
  }
}

export function capf2016SourceEvidence(sourcePdf) {
  const { source: booklet, evidence } = paper;
  assert.deepEqual([
    booklet.originalPdfSha256, booklet.examinationDate, booklet.pdfPages, booklet.frontCoverPdfPage, booklet.englishInstructionsPdfPage,
    booklet.marksPerCorrect, booklet.wrongAnswerPenalty, booklet.printedMaximumMarks, booklet.timeMinutes, evidence.sha256,
  ], [originalBookletHash, '2016-06-26', 48, 1, 1, 2, '2/3', 250, 120, archivedKeyHash],
  'CAPF 2016 booklet or archived key metadata changed.');
  assert.equal(sha256Json(booklet.printedToPdfPageMap), 'b28ef8b4db62faa7f4cee0e5c33bfabb7bac9c3e5e8539cd12495c2e9d8e5f85',
    'CAPF 2016 printed-to-PDF page map changed.');
  assert.equal(sha256Json(key), 'a7c841740e9dbf949ea03cff49107345126f072e6e1b35c0aa2f557acf58ee87',
    'CAPF 2016 archived key register changed.');

  // The archived import stores one unspaced character per cell in each column.
  const spacedKey = { ...key, transcriptions: {
    ...key.transcriptions, vertical: key.transcriptions.vertical.map(column => Array.from(column).join(' ')),
  } };
  const source = capfThematicSourceEvidence({
    paper, key: spacedKey, policy, year: 2016, bookletCode: 'B-ABNG-P-HBJ', droppedQuestions, keyRowsPerColumn: 15,
    materialHash: 'b1ea8dd26c755a607ffe9397f13f1f55ce10f95f91f74e6c22de9d6567787edc',
    additionalMaterialFields: ['underlined', 'boldItalic', 'codeColumns', 'figureAlt', 'figureAfter', 'sourceTextLocked'],
  }, sourcePdf);
  assert.equal(sha256Json(policy), '8cefd95c0b265a965378c3d4c69a88eb7923dbf8ef92a65a220c2599cb1a0032',
    'CAPF 2016 scoring policy changed.');
  assert.deepEqual(paper.baselines, {});
  const expectedIds = source.rows.map(row => `${paper.paperId}-${row.number}`);
  const matchesPaper = question => question.exam === 'CAPF' && question.year === 2016 && question.paper === 'I';
  assert.deepEqual(source.rows.map(row => row.questionId), expectedIds, 'CAPF 2016 canonical IDs changed.');
  assert.deepEqual(historicalPyqQuestions.filter(matchesPaper).map(question => question.id).sort(), expectedIds.sort(),
    'CAPF 2016 runtime occurrence roster changed.');
  assert.ok(!legacyQuestions.some(matchesPaper), 'CAPF 2016 legacy occurrence roster changed.');
  assert.ok(source.rows.every(row => row.expectedSharedContextHash === null), 'CAPF 2016 shared context roster changed.');
  assert.ok(paper.questions.every(question => question.source.keyPage === evidence.seriesPage && question.source.answerSource === evidence.asset),
    'CAPF 2016 per-question archived key linkage changed.');
  assert.ok(Object.values(key.cells).every(answers => answers.length <= 1), 'CAPF 2016 accepted answer roster changed.');
  verifyFigureAssets(source.rows);
  for (const number of droppedQuestions) Object.assign(source.papers[0].questionSlots[number - 1], source.rows[number - 1]);
  return source;
}

export function buildCapf2016ThematicRelease(first, second, adjudication, { sourcePdf } = {}) {
  return buildCompletePaperThematicRelease({
    paperId: paper.paperId, exam: paper.source.exam, revision, source: capf2016SourceEvidence(sourcePdf),
    strictReview: true, equivalentProjectedLeaves: true,
    reviewerIds: ['capf2016_review_a', 'capf2016_review_b'],
  }, first, second, adjudication);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runCapfThematicPublisher(paper.paperId, buildCapf2016ThematicRelease);
}
