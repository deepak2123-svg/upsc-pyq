import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import key from '../content/audits/capf-2024-i/series-a-key.json' with { type: 'json' };
import paper from '../content/capf-2024-i-official-paper.json' with { type: 'json' };
import policy from '../content/capf-2024-i-official-review-policy.json' with { type: 'json' };
import { acceptedAnswerOptions } from '../lib/answer-options.ts';
import { historicalPyqQuestions } from '../lib/pyq-catalog.ts';
import { questionEligible, questionReview } from '../lib/question-review.ts';
import { buildCompletePaperThematicRelease } from './build-complete-paper-thematic-release.mjs';
import { writeThematicPlacementRelease } from './build-thematic-placement-release.mjs';

const revision = 'capf-2024-i-thematic-v1';
const digest = value => createHash('sha256').update(value).digest('hex');
const digestJson = value => digest(JSON.stringify(value));
const readJson = path => JSON.parse(readFileSync(path, 'utf8'));
const materialFields = [
  'id', 'exam', 'year', 'paper', 'questionNumber', 'sourceText', 'sourceTextHash', 'promptLines',
  'options', 'sharedContext', 'figureKey', 'optionFigures', 'requiresFigure', 'acceptedAnswers', 'answer',
];
const paperMaterialHash = '2e4eefca75d13fa1b9894ae51489f2ba11a552fa273ffaf22e683ce74fc80fbf';

function officialCells(expectedNumbers) {
  const original = readFileSync(new URL('../public' + paper.evidence.asset, import.meta.url));
  assert.equal(digest(original), key.keyPdfSha256, 'Archived final key PDF changed.');
  assert.deepEqual([key.paperId, key.status, key.series, key.printed, key.scored, key.pdfPage, key.hash, key.keyPdfSha256],
    [paper.paperId, 'archived-final-key', 'A', 125, 124, paper.evidence.seriesPage, paper.evidence.sha256, paper.evidence.sha256],
    'Archived Series A final key does not match the paper register.');
  assert.deepEqual(Object.keys(key.cells).map(Number), expectedNumbers);
  const horizontal = key.transcriptions.horizontal.map(row => row.trim().split(/\s+/));
  const vertical = key.transcriptions.vertical.map(column => column.trim().split(/\s+/));
  assert.deepEqual(horizontal.map(row => row.length), [...Array(5).fill(7), ...Array(15).fill(6)]);
  assert.deepEqual(vertical.map(column => column.length), [...Array(6).fill(20), 5]);
  return expectedNumbers.map((number, index) => {
    const row = index % 20;
    const column = Math.floor(index / 20);
    const token = horizontal[row][column];
    assert.equal(token, vertical[column][row], `Archived final key readings differ in printed Q${number}.`);
    assert.match(token, /^(?:[ABCD]{1,4}|X)$/);
    const expected = token === 'X' ? [] : [...token];
    assert.deepEqual(key.cells[number], expected, `Stored key differs from both readings in printed Q${number}.`);
    return expected;
  });
}

export function capf2024SourceEvidence(sourcePdf) {
  assert.deepEqual([paper.paperId, paper.source.exam, paper.source.year, paper.source.paperNumber,
    paper.source.expectedQuestions, paper.source.bookletSeries, paper.source.bookletCode],
  ['capf-2024-i', 'CAPF', 2024, 'I', 125, 'A', 'KSCB-A-GAI']);
  const expectedQuestionNumbers = Array.from({ length: paper.source.expectedQuestions }, (_, index) => index + 1);
  assert.deepEqual(paper.questions.map(question => question.questionNumber), expectedQuestionNumbers);
  assert.deepEqual(Object.keys(policy).sort(), paper.questions.map(question => question.id).sort());
  if (sourcePdf) assert.equal(digest(readFileSync(sourcePdf)), paper.source.originalPdfSha256, 'Original CAPF booklet PDF changed.');
  assert.equal(digestJson(paper.questions.map(question => [...materialFields.map(field => question[field]), question.source])),
    paperMaterialHash, 'CAPF source material changed since the blind packets were prepared.');

  const catalogue = new Map(historicalPyqQuestions.map(question => [question.id, question]));
  const answers = officialCells(expectedQuestionNumbers);
  const questionSlots = [];
  const rows = paper.questions.map((original, index) => {
    const { id: questionId, questionNumber: number } = original;
    const label = `${paper.paperId} Q${number}`;
    const question = catalogue.get(questionId);
    const accepted = answers[index];
    const cleared = accepted.length > 0;
    const disposition = cleared ? 'official-final' : 'withdrawn';
    assert.ok(question, `Missing canonical record for ${label}.`);
    assert.equal(questionEligible(questionId), cleared, `Eligibility changed for ${label}.`);
    assert.deepEqual(questionReview(questionId), policy[questionId], `Answer review policy changed for ${label}.`);
    assert.equal(policy[questionId].status, disposition, `Answer disposition changed for ${label}.`);
    for (const field of [...materialFields, 'source']) {
      assert.deepEqual(question[field], original[field], `Canonical ${field} changed for ${label}.`);
    }
    const source = original.source;
    assert.deepEqual([source.exam, source.year, source.paper, source.questionNumber, source.bookletSeries, source.bookletCode],
      [paper.source.exam, paper.source.year, paper.source.paperNumber, number, paper.source.bookletSeries, paper.source.bookletCode],
      `Original source identity changed for ${label}.`);
    assert.deepEqual([source.originalPdfSha256, source.keySha256, source.answerStatus, source.optionsReordered],
      [paper.source.originalPdfSha256, paper.evidence.sha256, disposition, false],
      `Official source evidence changed for ${label}.`);
    assert.ok(paper.source.printedToPdfPageMap.some(entry => entry.pdfPage === source.originalPage
      && number >= entry.firstPrintedNumber && number <= entry.lastPrintedNumber), `Printed page changed for ${label}.`);
    assert.equal(digest(original.sourceText), original.sourceTextHash, `Source text hash changed for ${label}.`);
    assert.deepEqual(Object.keys(original.options), ['A', 'B', 'C', 'D'], `Original option sequence changed for ${label}.`);
    assert.deepEqual(source.officialAcceptedOptions, accepted, `Official answers changed for ${label}.`);
    assert.deepEqual(source.displayedAcceptedOptions, accepted, `Displayed answer mapping changed for ${label}.`);
    assert.deepEqual(cleared ? acceptedAnswerOptions(question) : question.acceptedAnswers, accepted, `Scoring changed for ${label}.`);
    if (!cleared) {
      assert.equal(source.officialDropMarker, 'X', `Missing official drop marker for ${label}.`);
      assert.equal(question.answer, '', `Withdrawn record retains a scoring answer for ${label}.`);
    }
    questionSlots.push({
      number, questionId, disposition,
      evidence: `CAPF 2024 Paper I archived official final key, Series A, printed Q${number}, SHA-256 ${paper.evidence.sha256}${cleared ? '.' : ', marked X.'}`,
    });
    return {
      number, questionId, paperId: paper.paperId, expectedSourceTextHash: original.sourceTextHash,
      expectedOptionsHash: digestJson(original.options), expectedAnswerHash: digestJson([...accepted].sort()),
      expectedSharedContextHash: original.sharedContext ? digestJson(original.sharedContext) : null,
      expectedFigureHash: original.figureKey || original.optionFigures ? digestJson([original.figureKey, original.optionFigures]) : null,
      expectedSourceDocumentHash: source.originalPdfSha256, expectedKeyDocumentHash: source.keySha256,
    };
  });
  assert.deepEqual(questionSlots.filter(slot => slot.disposition === 'withdrawn').map(slot => slot.number), [82]);
  assert.deepEqual(paper.evidence.droppedQuestions, [82]);
  assert.equal(paper.evidence.scored, 124);
  return {
    rows, papers: [{ paperId: paper.paperId, exam: paper.source.exam, year: paper.source.year, expectedQuestionNumbers, questionSlots }],
  };
}

export function buildCapf2024ThematicRelease(first, second, adjudication, { sourcePdf } = {}) {
  const source = capf2024SourceEvidence(sourcePdf);
  return buildCompletePaperThematicRelease({
    paperId: paper.paperId, exam: paper.source.exam, revision, source, strictReview: true, equivalentProjectedLeaves: true,
    reviewerIds: ['capf_2024_review_a', 'capf_2024_review_b'],
  }, first, second, adjudication);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const { values, positionals } = parseArgs({ allowPositionals: true, options: {
      write: { type: 'boolean' }, check: { type: 'boolean' }, evidence: { type: 'string' }, 'source-pdf': { type: 'string' },
    } });
    assert.ok([2, 3].includes(positionals.length) && !(values.write && values.check) && (!values.evidence || values.write),
      'Usage: node --import tsx scripts/build-capf-2024-i-thematic-release.mjs [--write | --check] [--source-pdf FILE] [--evidence FILE] REVIEW_A.json REVIEW_B.json [ADJUDICATION.json]');
    const [first, second, adjudication] = positionals.map(readJson);
    const result = buildCapf2024ThematicRelease(first, second, adjudication, { sourcePdf: values['source-pdf'] });
    process.stdout.write(JSON.stringify(result.report, null, 2) + '\n');
    if (!result.release) process.exitCode = 2;
    else if (values.write || values.check) {
      if (values.evidence) writeFileSync(values.evidence, JSON.stringify(result.evidence, null, 2) + '\n', { flag: 'wx' });
      writeThematicPlacementRelease(result.release, { checkOnly: values.check });
    }
  } catch (error) {
    process.stderr.write(error.message + '\n');
    process.exitCode = 1;
  }
}
