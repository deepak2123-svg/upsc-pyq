import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import key from '../content/audits/capf-2017-i/series-a-key.json' with { type: 'json' };
import paper from '../content/capf-2017-i-official-paper.json' with { type: 'json' };
import policy from '../content/capf-2017-i-official-review-policy.json' with { type: 'json' };
import { legacyQuestions } from '../lib/combined-question-bank.ts';
import { historicalPyqQuestions } from '../lib/pyq-catalog.ts';
import { questionEligible, questionReview } from '../lib/question-review.ts';
import { buildCompletePaperThematicRelease } from './build-complete-paper-thematic-release.mjs';
import { capfThematicSourceEvidence, runCapfThematicPublisher, sha256, sha256Json } from './build-capf-thematic-source.mjs';

const revision = 'capf-2017-i-thematic-v1';
const originalBookletHash = 'eff8c8df57b4f2a8b68119375cdb7cd1a0d393781d088af34495c04fd6ea6369';
const archivedKeyHash = 'b4c13761774a1e5d0cb0c4adf783c8d521fb270a8fc73da131a2858e3c1097c5';
const droppedQuestions = [25];
const legacyIdNumbers = new Set([12, 41]);
const figureProofs = [
  { number: 116, page: 39, filename: 'dice', hash: '7ece04f011c237ae79718ac772fb9b2f3c31d91569db93c536abb51cee2be477', anchorIndex: 0 },
  { number: 117, page: 41, filename: 'rectangles', hash: '8e056076eaa63f2b839c55640dba65f30b9062bf2ea0696d90a007ffbb9cdf0a', anchorIndex: 0 },
  { number: 120, page: 41, filename: 'map', hash: 'b76adfcac2c733fd5acb58bf37f4ecd5fa96ccc28c87a6b6fe439c8b65c9320c', anchorIndex: 6 },
];
const sharedContextProofs = [
  { first: 1, last: 7, hash: '1d47a200ec1b41b8c8dc442d4e20a5b7546e17983b6733e2a608f8433098f613' },
  { first: 110, last: 112, hash: 'bfce32982df8cbc7dbc373acfaa9d6c49e337f31b9d4a95e2169a2b41d09daf7' },
];
const statementOptionsHash = '95e46b2e30976697b53c764345956de3e9fd37777a9180f60355e59bd7c5c617';

function verifyFigures(rows) {
  const figureQuestions = paper.questions.filter(question => question.requiresFigure || question.figureKey || question.optionFigures);
  assert.deepEqual(figureQuestions.map(question => question.questionNumber), figureProofs.map(figure => figure.number),
    'CAPF 2017 figure roster changed.');
  for (const { number, page, filename, hash, anchorIndex } of figureProofs) {
    const question = paper.questions[number - 1];
    const label = 'CAPF 2017 Q' + number;
    const asset = '/question-figures/capf-2017-i-q' + number + '-' + filename + '.png';
    assert.deepEqual([question.requiresFigure, question.source.originalPage, question.figureKey, question.source.figureSha256],
      [true, page, asset, hash], label + ' source figure changed.');
    assert.equal(sha256(readFileSync(new URL('../public' + asset, import.meta.url))), hash, label + ' figure PNG changed.');
    assert.equal(question.figureAfter, question.promptLines[anchorIndex], label + ' figure position changed.');
    rows[number - 1].expectedFigureAssetHash = hash;
  }
}

function verifySharedContext(rows) {
  const expectedNumbers = sharedContextProofs.flatMap(({ first, last }) =>
    Array.from({ length: last - first + 1 }, (_, index) => first + index));
  assert.deepEqual(rows.filter(row => row.expectedSharedContextHash).map(row => row.number), expectedNumbers,
    'CAPF 2017 shared directions and investment table range changed.');
  for (const { first, last, hash } of sharedContextProofs) {
    for (const row of rows.slice(first - 1, last)) {
      const { sharedContext, promptLines } = paper.questions[row.number - 1];
      const label = 'CAPF 2017 Q' + row.number;
      assert.equal(row.expectedSharedContextHash, hash, label + ' shared context changed.');
      assert.deepEqual(promptLines.slice(0, sharedContext.promptLines.length), sharedContext.promptLines,
        label + ' standalone context changed.');
    }
  }
  for (const row of rows.slice(0, 7)) {
    assert.equal(row.expectedOptionsHash, statementOptionsHash, 'CAPF 2017 assertion and reason choices changed.');
  }
}

function verifyCanonicalIds(rows) {
  const expectedIds = rows.map(({ number }) => legacyIdNumbers.has(number)
    ? 'cds-2017-2017-' + number : paper.paperId + '-' + number);
  assert.deepEqual(rows.map(row => row.questionId), expectedIds, 'CAPF 2017 canonical IDs changed.');
  assert.equal(sha256Json(paper.baselines), '11758f1e3cd465a3777953c86bc52c5c28168106bb7d409e7f062f69bd9a3bc3',
    'CAPF 2017 legacy baseline changed.');
  const legacyIds = new Set(legacyQuestions.map(question => question.id));
  const reusedIds = expectedIds.filter(id => legacyIds.has(id));
  assert.deepEqual(reusedIds, Object.keys(paper.baselines), 'CAPF 2017 reused occurrence roster changed.');
  assert.equal(reusedIds.length, 31);
  assert.equal(rows.length - reusedIds.length, 94);
  for (const number of legacyIdNumbers) {
    const { id, exam, year, paper: paperNumber } = paper.questions[number - 1];
    assert.deepEqual(questionReview(id).sourceCorrection, { exam, year, paper: paperNumber, questionNumber: number },
      'CAPF 2017 source correction changed for Q' + number + '.');
  }

  const aliasId = 'cds-2017-2017-26';
  const alias = historicalPyqQuestions.find(question => question.id === aliasId);
  const canonical = paper.questions[25];
  assert.ok(alias, 'CAPF 2017 Q26 historical duplicate is missing.');
  assert.equal(questionReview(aliasId).status, 'duplicate');
  assert.equal(questionEligible(aliasId), false);
  assert.deepEqual([alias.exam, alias.year, alias.paper, alias.questionNumber],
    [canonical.exam, canonical.year, canonical.paper, canonical.questionNumber]);
  assert.deepEqual(alias.options, canonical.options, 'CAPF 2017 Q26 duplicate options changed.');
}

export function capf2017SourceEvidence(sourcePdf) {
  const { source: booklet, evidence } = paper;
  assert.deepEqual([
    booklet.originalPdfSha256, booklet.examinationDate, booklet.pdfPages, booklet.frontCoverPdfPage, booklet.englishInstructionsPdfPage,
    booklet.marksPerCorrect, booklet.wrongAnswerPenalty, booklet.printedMaximumMarks, booklet.timeMinutes, evidence.sha256,
  ], [originalBookletHash, '2017-07-23', 48, 1, 48, 2, '2/3', 250, 120, archivedKeyHash],
    'CAPF 2017 original booklet metadata or archived key changed.');
  assert.equal(sha256Json(booklet.printedToPdfPageMap), 'de7033b8e11dad1f85ddb1fa89e5261a7d5b14dfd649c79d716e856dff394663',
    'CAPF 2017 printed-to-PDF page map changed.');
  const source = capfThematicSourceEvidence({
    paper, key, policy, year: 2017, bookletCode: 'U-GIA-JBOS', droppedQuestions, keyRowsPerColumn: 15,
    materialHash: '369232287f674972ca2be4364d8be43031427245b28fed76cd68f24a0aea3272',
    additionalMaterialFields: ['underlined', 'boldItalic', 'codeColumns', 'figureAlt', 'figureAfter', 'sourceTextLocked'],
  }, sourcePdf);
  assert.equal(sha256Json(policy), '536d3e59b1ec7656e813cdf37c46add974492b96eab14a3d5133cb263614e4ed',
    'CAPF 2017 scoring policy changed.');
  verifyCanonicalIds(source.rows);
  verifyFigures(source.rows);
  verifySharedContext(source.rows);
  for (const number of droppedQuestions) Object.assign(source.papers[0].questionSlots[number - 1], source.rows[number - 1]);
  return source;
}

export function buildCapf2017ThematicRelease(first, second, adjudication, { sourcePdf } = {}) {
  return buildCompletePaperThematicRelease({
    paperId: paper.paperId, exam: paper.source.exam, revision, source: capf2017SourceEvidence(sourcePdf),
    strictReview: true, equivalentProjectedLeaves: true,
    reviewerIds: ['capf2017_review_a', 'capf2017_review_b'],
  }, first, second, adjudication);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runCapfThematicPublisher(paper.paperId, buildCapf2017ThematicRelease);
}
