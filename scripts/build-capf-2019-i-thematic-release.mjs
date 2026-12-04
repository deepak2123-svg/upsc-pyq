import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import key from '../content/audits/capf-2019-i/series-a-key.json' with { type: 'json' };
import paper from '../content/capf-2019-i-official-paper.json' with { type: 'json' };
import policy from '../content/capf-2019-i-official-review-policy.json' with { type: 'json' };
import { legacyQuestions } from '../lib/combined-question-bank.ts';
import { buildCompletePaperThematicRelease } from './build-complete-paper-thematic-release.mjs';
import { capfThematicSourceEvidence, runCapfThematicPublisher, sha256, sha256Json } from './build-capf-thematic-source.mjs';

const revision = 'capf-2019-i-thematic-v1';
const originalBookletHash = '2e25c7c5a48f5c244fbef9be931ce0376b6c090128e5954ff27e7ce29a64174c';
const archivedKeyHash = '94c068123fe4e0dfa4cef321492bf3ba6d9cd941a76d3c7a6ead4b80add662ee';
const figureProofs = [
  { number: 113, page: 39, asset: '/question-figures/capf-2019-i-q113-map.png',
    hash: '221db319935cfcfd17ad693081ed3e68c7b5c5f436aaf80a1888a1c31c42f060',
    promptIndex: 6, anchor: 'List II (Location in map)', nextLine: 'Code :' },
  { number: 116, page: 41, asset: '/question-figures/capf-2019-i-q116-number-wheel.png',
    hash: 'fcbbaa4c95a44032a52d67041b6668e0978b22978bf338b8e7281cb4ec3a6796',
    promptIndex: 0, anchor: 'Consider the following figure :', nextLine: 'Find out the missing number from among the following :' },
  { number: 120, page: 43, asset: '/question-figures/capf-2019-i-q120-map.png',
    hash: 'f43f818ff7fe2ffebbff95091a0a146554e9435e90b2158558d4483f65b47fe7',
    promptIndex: 6, anchor: 'List II (Location in map)', nextLine: 'Code :' },
];

function verifyFigures(rows) {
  const figureQuestions = paper.questions.filter(question => question.requiresFigure || question.figureKey || question.optionFigures);
  assert.deepEqual(figureQuestions.map(question => question.questionNumber), figureProofs.map(figure => figure.number),
    'CAPF 2019 figure roster changed.');
  for (const { number, page, asset, hash, promptIndex, anchor, nextLine } of figureProofs) {
    const question = paper.questions[number - 1];
    const label = `CAPF 2019 Q${number}`;
    assert.deepEqual([question.requiresFigure, question.source.originalPage, question.figureKey, question.source.figureSha256],
      [true, page, asset, hash], `${label} source figure changed.`);
    assert.equal(sha256(readFileSync(new URL('../public' + asset, import.meta.url))), hash, `${label} figure PNG changed.`);
    assert.deepEqual([question.figureAfter, question.promptLines[promptIndex], question.promptLines[promptIndex + 1]],
      [anchor, anchor, nextLine], `${label} figure placement changed.`);
    rows[number - 1].expectedFigureAssetHash = hash;
  }
}

function verifyReusedSourceRows() {
  assert.equal(Object.keys(paper.baselines).length, 22, 'CAPF 2019 reused occurrence count changed.');
  const legacyById = new Map(legacyQuestions.map(question => [question.id, question]));
  const reusedIds = [];
  for (const question of paper.questions) {
    const baseline = paper.baselines[question.id];
    const legacy = legacyById.get(question.id);
    assert.equal(Boolean(legacy), Boolean(baseline), `CAPF 2019 legacy occurrence changed for ${question.id}.`);
    if (!legacy) continue;
    reusedIds.push(question.id);
    const { id, exam, year, paper: paperNumber, questionNumber, answer } = question;
    assert.deepEqual([legacy.id, legacy.exam, legacy.year, legacy.paper, legacy.questionNumber, legacy.answer],
      [id, exam, year, paperNumber, questionNumber, answer], `CAPF 2019 legacy identity or answer changed for ${id}.`);
    assert.equal(legacy.sourceTextHash, baseline.sourceTextHash, `CAPF 2019 legacy source hash changed for ${id}.`);
    assert.equal(sha256(legacy.sourceText), baseline.sourceTextHash, `CAPF 2019 legacy source text changed for ${id}.`);
    assert.deepEqual(legacy.options, baseline.options, `CAPF 2019 legacy options changed for ${id}.`);
  }
  assert.deepEqual(reusedIds.sort(), Object.keys(paper.baselines).sort(), 'CAPF 2019 reused source roster changed.');
  assert.equal(paper.questions.length - reusedIds.length, 103, 'CAPF 2019 new occurrences from the original-paper import changed.');
}

export function capf2019SourceEvidence(sourcePdf) {
  const { source: booklet, evidence } = paper;
  assert.deepEqual([
    booklet.originalPdfSha256, booklet.examinationDate, booklet.pdfPages, booklet.frontCoverPdfPage, booklet.englishInstructionsPdfPage,
    booklet.marksPerCorrect, booklet.wrongAnswerPenalty, booklet.printedMaximumMarks, booklet.timeMinutes, evidence.sha256,
  ], [originalBookletHash, '2019-08-18', 48, 1, 48, 2, '2/3', 250, 120, archivedKeyHash],
    'CAPF 2019 original booklet metadata or archived key changed.');
  const source = capfThematicSourceEvidence({
    paper, key, policy, year: 2019, bookletCode: 'GHY-F-BST', droppedQuestions: [14], keyRowsPerColumn: 15,
    materialHash: 'a74d2ae8d964a60c3ba9900d31906f908cbe3ca59736c3500f1ad1587f669283',
    additionalMaterialFields: ['underlined', 'boldItalic', 'codeColumns', 'figureAlt', 'figureAfter', 'sourceTextLocked'],
  }, sourcePdf);
  assert.equal(sha256Json(policy), 'd961c4f4b663b3551c15581a195fb89d3a0d803491af38f76d29c80e2b4cbf66', 'CAPF 2019 scoring policy changed.');
  assert.deepEqual(source.rows.map(row => row.questionId), source.rows.map(row => `${paper.paperId}-${row.number}`),
    'CAPF 2019 canonical IDs changed.');
  verifyReusedSourceRows();
  verifyFigures(source.rows);

  const withdrawn = source.papers[0].questionSlots[13];
  assert.equal(withdrawn.disposition, 'withdrawn');
  Object.assign(withdrawn, source.rows[13]);

  const match = paper.questions[111];
  assert.equal(match.source.originalPage, 37);
  assert.equal(match.promptLines[1], '| List I (Landform) | List II (Agent) |');
  assert.equal(match.promptLines.at(-1), 'Code :');
  const legacyOptions = paper.baselines[match.id].options;
  assert.deepEqual(match.options, Object.fromEntries(Object.entries(legacyOptions).map(([label, code]) => [label, 'A B C D | ' + code])),
    'CAPF 2019 Q112 must keep the original column labels and option values.');
  return source;
}

export function buildCapf2019ThematicRelease(first, second, adjudication, { sourcePdf } = {}) {
  return buildCompletePaperThematicRelease({
    paperId: paper.paperId, exam: paper.source.exam, revision, source: capf2019SourceEvidence(sourcePdf),
    strictReview: true, equivalentProjectedLeaves: true,
    reviewerIds: ['capf_2019_review_a', 'capf_2019_review_b'],
  }, first, second, adjudication);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runCapfThematicPublisher(paper.paperId, buildCapf2019ThematicRelease);
}
