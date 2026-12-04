import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { acceptedAnswerOptions } from '../lib/answer-options.ts';
import { historicalPyqQuestions } from '../lib/pyq-catalog.ts';
import { questionEligible, questionReview } from '../lib/question-review.ts';
import { writeThematicPlacementRelease } from './build-thematic-placement-release.mjs';

export const sha256 = value => createHash('sha256').update(value).digest('hex');
export const sha256Json = value => sha256(JSON.stringify(value));

const materialFields = [
  'id', 'exam', 'year', 'paper', 'questionNumber', 'sourceText', 'sourceTextHash', 'promptLines',
  'options', 'sharedContext', 'figureKey', 'optionFigures', 'requiresFigure', 'acceptedAnswers', 'answer',
];

function reconcileKey(paper, key, expectedNumbers, scored, rowsPerColumn) {
  const { evidence } = paper;
  const archivedKey = readFileSync(new URL('../public' + evidence.asset, import.meta.url));
  assert.equal(sha256(archivedKey), key.keyPdfSha256, 'Archived final key PDF changed.');
  assert.deepEqual([key.paperId, key.status, key.series, key.printed, key.scored, key.pdfPage, key.keyPdfSha256, key.keySource],
    [paper.paperId, 'archived-final-key', evidence.series, expectedNumbers.length, scored, evidence.seriesPage, evidence.sha256, evidence.url],
    'Archived Series A final key does not match the paper register.');
  if (key.hash !== undefined) assert.equal(key.hash, evidence.sha256, 'Archived key register hashes differ.');
  assert.deepEqual(Object.keys(key.cells).map(Number), expectedNumbers);

  const horizontal = key.transcriptions.horizontal.map(row => row.trim().split(/\s+/));
  const vertical = key.transcriptions.vertical.map(column => column.trim().split(/\s+/));
  const { length: cellCount } = expectedNumbers;
  const expectedRowSizes = Array.from({ length: rowsPerColumn }, (_, row) => Math.ceil((cellCount - row) / rowsPerColumn));
  const expectedColumnSizes = Array.from({ length: Math.ceil(cellCount / rowsPerColumn) }, (_, column) =>
    Math.min(rowsPerColumn, cellCount - column * rowsPerColumn));
  assert.deepEqual(horizontal.map(row => row.length), expectedRowSizes, 'Archived final key row layout changed.');
  assert.deepEqual(vertical.map(column => column.length), expectedColumnSizes, 'Archived final key column layout changed.');
  return expectedNumbers.map((number, index) => {
    const row = index % rowsPerColumn;
    const column = Math.floor(index / rowsPerColumn);
    const token = horizontal[row][column];
    assert.equal(token, vertical[column][row], `Archived final key readings differ in printed Q${number}.`);
    assert.match(token, /^(?:[ABCD]{1,4}|X)$/);
    const accepted = token === 'X' ? [] : [...token];
    assert.deepEqual(key.cells[number], accepted, `Stored key differs from both readings in printed Q${number}.`);
    return accepted;
  });
}

export function capfThematicSourceEvidence({ paper, key, policy, year, bookletCode, materialHash,
  droppedQuestions, additionalMaterialFields = [], keyRowsPerColumn = 20 }, sourcePdf) {
  const { paperId, source: booklet, evidence, questions } = paper;
  assert.deepEqual([paperId, booklet.exam, booklet.year, booklet.paperNumber, booklet.expectedQuestions, booklet.bookletSeries, booklet.bookletCode],
    [`capf-${year}-i`, 'CAPF', year, 'I', 125, 'A', bookletCode]);
  if (sourcePdf) assert.equal(sha256(readFileSync(sourcePdf)), booklet.originalPdfSha256, 'Original CAPF booklet PDF changed.');
  assert.equal(sha256Json(questions.map(question => [
    ...materialFields.map(field => question[field]), question.source, ...additionalMaterialFields.map(field => question[field]),
  ])), materialHash, 'CAPF source material changed since the blind packets were prepared.');

  const expectedQuestionNumbers = Array.from({ length: booklet.expectedQuestions }, (_, index) => index + 1);
  assert.deepEqual(questions.map(question => question.questionNumber), expectedQuestionNumbers);
  assert.deepEqual(Object.keys(policy).sort(), questions.map(question => question.id).sort());
  const scored = booklet.expectedQuestions - droppedQuestions.length;
  const answers = reconcileKey(paper, key, expectedQuestionNumbers, scored, keyRowsPerColumn);
  const catalogue = new Map(historicalPyqQuestions.map(question => [question.id, question]));
  const questionSlots = [];

  const rows = questions.map((original, index) => {
    const { id: questionId, questionNumber: number, source } = original;
    const label = `${paperId} Q${number}`;
    const question = catalogue.get(questionId);
    const accepted = answers[index];
    const cleared = accepted.length > 0;
    const disposition = cleared ? 'official-final' : 'withdrawn';
    assert.ok(question, `Missing canonical record for ${label}.`);
    assert.equal(questionEligible(questionId), cleared, `Eligibility changed for ${label}.`);
    assert.deepEqual(questionReview(questionId), policy[questionId], `Answer review policy changed for ${label}.`);
    assert.equal(policy[questionId].status, disposition, `Answer disposition changed for ${label}.`);
    for (const field of [...materialFields, 'source', ...additionalMaterialFields]) {
      assert.deepEqual(question[field], original[field], `Canonical ${field} changed for ${label}.`);
    }
    assert.deepEqual([source.exam, source.year, source.paper, source.questionNumber, source.bookletSeries, source.bookletCode],
      [booklet.exam, booklet.year, booklet.paperNumber, number, booklet.bookletSeries, booklet.bookletCode],
      `Original source identity changed for ${label}.`);
    assert.deepEqual([source.originalPdfSha256, source.keySha256, source.answerStatus, source.optionsReordered],
      [booklet.originalPdfSha256, evidence.sha256, disposition, false], `Official source evidence changed for ${label}.`);
    assert.ok(booklet.printedToPdfPageMap.some(entry => entry.pdfPage === source.originalPage
      && number >= entry.firstPrintedNumber && number <= entry.lastPrintedNumber), `Printed page changed for ${label}.`);
    assert.equal(sha256(original.sourceText), original.sourceTextHash, `Source text hash changed for ${label}.`);
    assert.deepEqual(Object.keys(original.options), ['A', 'B', 'C', 'D'], `Original option sequence changed for ${label}.`);
    assert.deepEqual(source.officialAcceptedOptions, accepted, `Official answers changed for ${label}.`);
    assert.deepEqual(source.displayedAcceptedOptions, accepted, `Displayed answer mapping changed for ${label}.`);
    assert.deepEqual(cleared ? acceptedAnswerOptions(question) : question.acceptedAnswers, accepted, `Scoring changed for ${label}.`);
    if (!cleared) {
      assert.equal(source.officialDropMarker, 'X', `Missing official drop marker for ${label}.`);
      assert.equal(question.answer, '', `Withdrawn record retains a scoring answer for ${label}.`);
    }
    questionSlots.push({ number, questionId, disposition,
      evidence: `CAPF ${year} Paper I archived official final key, Series A, printed Q${number}, SHA-256 ${evidence.sha256}${cleared ? '.' : ', marked X.'}`,
    });
    return {
      number, questionId, paperId, expectedSourceTextHash: original.sourceTextHash,
      expectedOptionsHash: sha256Json(original.options), expectedAnswerHash: sha256Json([...accepted].sort()),
      expectedSharedContextHash: original.sharedContext ? sha256Json(original.sharedContext) : null,
      expectedFigureHash: original.figureKey || original.optionFigures ? sha256Json([original.figureKey, original.optionFigures]) : null,
      expectedSourceDocumentHash: source.originalPdfSha256, expectedKeyDocumentHash: source.keySha256,
    };
  });
  assert.deepEqual(questionSlots.filter(slot => slot.disposition === 'withdrawn').map(slot => slot.number), droppedQuestions);
  assert.deepEqual(evidence.droppedQuestions, droppedQuestions);
  assert.equal(evidence.scored, scored);
  return { rows, papers: [{ paperId, exam: booklet.exam, year, expectedQuestionNumbers, questionSlots }] };
}

export function runCapfThematicPublisher(paperId, build) {
  try {
    const { values, positionals } = parseArgs({ allowPositionals: true, options: {
      write: { type: 'boolean' }, check: { type: 'boolean' }, evidence: { type: 'string' }, 'source-pdf': { type: 'string' },
    } });
    assert.ok([2, 3].includes(positionals.length) && !(values.write && values.check) && (!values.evidence || values.write),
      `Usage: node --import tsx scripts/build-${paperId}-thematic-release.mjs [--write | --check] [--source-pdf FILE] [--evidence FILE] REVIEW_A.json REVIEW_B.json [ADJUDICATION.json]`);
    const [first, second, adjudication] = positionals.map(path => JSON.parse(readFileSync(path, 'utf8')));
    const result = build(first, second, adjudication, { sourcePdf: values['source-pdf'] });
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
