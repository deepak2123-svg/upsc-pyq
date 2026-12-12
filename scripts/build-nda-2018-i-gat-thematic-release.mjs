import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import audit from '../content/audits/nda-2018-i-review.json' with { type: 'json' };
import register from '../content/audits/nda-2018-i-paper-register.json' with { type: 'json' };
import key from '../content/audits/nda-2018-i-key-transcriptions.json' with { type: 'json' };
import restoration from '../content/audits/nda-2018-i-source-restoration.json' with { type: 'json' };
import paper from '../content/nda-2018-i-official-paper.json' with { type: 'json' };
import policy from '../content/nda-2018-i-official-review-policy.json' with { type: 'json' };
import { acceptedAnswerOptions } from '../lib/answer-options.ts';
import { historicalPyqQuestions } from '../lib/pyq-catalog.ts';
import { questionEligible, questionReview } from '../lib/question-review.ts';
import { buildCompletePaperThematicRelease } from './build-complete-paper-thematic-release.mjs';
import { writeThematicPlacementRelease } from './build-thematic-placement-release.mjs';

const paperId = 'nda-2018-i-gat';
const revision = paperId + '-thematic-v1';
const sourcePdfHash = '658d6dbc2f4c7d11e09c2f68cced9fba06a4d65a8bbc6a691313561113053198';
const servedKeyHash = 'be3c9a7c2cc57ce3b42904dfa576fe185dd4258782c244bd890c3e1b4e7db25b';
const archivedKeyHash = '72eae7f3a28fecbf2a1ed9d7dc9b958abcc31412e1a527fa6df46b7410c06e6a';
const sha256 = value => createHash('sha256').update(value).digest('hex');
const sha256Json = value => sha256(JSON.stringify(value));
const readJson = path => JSON.parse(readFileSync(path, 'utf8'));
const printedRanges = [
  [2, 1, 8], [3, 9, 16], [4, 17, 25], [5, 26, 31], [6, 32, 34], [7, 35, 37], [8, 38, 42], [9, 43, 50],
  [11, 51, 56], [13, 57, 63], [15, 64, 69], [17, 70, 75], [19, 76, 80], [21, 81, 86], [23, 87, 92],
  [25, 93, 98], [27, 99, 103], [29, 104, 110], [31, 111, 116], [33, 117, 121], [35, 122, 127],
  [37, 128, 133], [39, 134, 138], [41, 139, 145], [43, 146, 150],
];
const materialNumbers = [...Array.from({ length: 20 }, (_, index) => index + 1), 22, 32, 49, 70, 86];
const contentFields = [
  'sourceText', 'sourceTextHash', 'options', 'promptLines', 'sharedContext', 'requiresFigure',
  'figureKey', 'figureAfter', 'figureAlt', 'underlined', 'boldItalic', 'codeColumns', 'optionFigures',
];

function checkedAnswers(expected) {
  const columns = key.firstPassColumns.map(column => column.split(' '));
  const rows = key.secondPassRows.map(row => row.split(' '));
  assert.equal(columns.length, 10);
  assert.ok(columns.every(column => column.length === 15));
  assert.equal(rows.length, 15);
  assert.ok(rows.every(row => row.length === 10));
  assert.deepEqual(restoration.keyReview.archivedVisualRows, key.secondPassRows,
    'The archive page and the second key transcription must agree.');
  const answers = columns.flat();
  assert.equal(answers.length, expected);
  assert.ok(answers.every(letter => /^[ABCD]$/.test(letter)), 'The Series A key scores every printed slot.');
  assert.deepEqual(answers, columns.flatMap((_, column) => rows.map(row => row[column])));
  return answers;
}

export function nda2018GatSourceEvidence({ sourcePdf, archivedKeyPdf } = {}) {
  const { identity, original, pdfPageMapping } = register;
  const { exam, year, session, series, expected } = identity;
  assert.deepEqual([register.paperId, paper.paperId, audit.paperId, restoration.paperId], [paperId, paperId, paperId, paperId]);
  assert.deepEqual(identity, {
    exam: 'NDA', year: 2018, session: 'I', paper: 'GAT', paperCode: 'SRCY-U-ADN',
    series: 'A', language: 'English', examDate: '2018-04-22', expected: 150,
  });
  assert.deepEqual([pdfPageMapping.pages, pdfPageMapping.cover], [48, 48]);
  assert.deepEqual([original.sha256, restoration.sourcePdfSha256], [sourcePdfHash, sourcePdfHash]);
  if (sourcePdf) assert.equal(sha256(readFileSync(sourcePdf)), sourcePdfHash, 'The supplied PDF is not the checked Series A booklet.');
  assert.deepEqual(restoration.pageRanges, printedRanges, 'The checked source page map changed.');
  assert.deepEqual(restoration.sectionRanges, { partA: [1, 50], partB: [51, 150] });
  assert.deepEqual([restoration.durationMinutes, restoration.maximumMarks, restoration.wrongAnswerPenalty], [150, 600, [1, 3]]);
  const { sourceReview, keyReview } = restoration;
  assert.ok(sourceReview.first && sourceReview.second && sourceReview.first !== sourceReview.second);
  assert.equal(restoration.independentReviewIdentity, sourceReview.second);
  assert.deepEqual([keyReview.reviewedBy, keyReview.secondReviewedBy], [sourceReview.first, sourceReview.second]);
  assert.deepEqual([keyReview.archiveSha256, keyReview.identicalSeriesAPageImageSha256],
    [archivedKeyHash, 'fc379862c9fcbda6029534c2a0fd945f81760a88ed01bbd1d65e83d27ecb335a']);
  if (archivedKeyPdf) assert.equal(sha256(readFileSync(archivedKeyPdf)), archivedKeyHash, 'The supplied PDF is not the checked UPSC key archive.');
  const { evidence } = paper;
  assert.deepEqual([
    evidence.status, evidence.series, evidence.session, evidence.subject, evidence.page,
    evidence.totalQuestions, evidence.scored, evidence.dropped, evidence.sha256,
    register.key.sha256, restoration.keyPdfSha256, key.sha256,
  ], ['official-final', 'A', 'I', 'GAT', 1, 150, 150, 0, servedKeyHash, servedKeyHash, servedKeyHash, servedKeyHash]);
  assert.equal(evidence.issuerArchiveUrl, keyReview.issuerArchiveUrl);
  assert.equal(evidence.asset, `/papers/${paperId}/official-final-key.pdf`);
  assert.equal(sha256(readFileSync(new URL('../public' + evidence.asset, import.meta.url))), servedKeyHash,
    'The served UPSC key bytes changed.');
  assert.equal(sha256Json(key), 'c055671c07445d3e085bc6c2f0b79add23eb76685ed2479c0f4371ebe0249d4d');
  assert.equal(sha256Json(register.rawBefore.map(row => [row.id, row.sha256])),
    'aae47db85ab3625e2a5a20418501f7d480686f6ae6dc38b9913424c820303459', 'The 22 reused source occurrences changed.');

  const answers = checkedAnswers(expected);
  const expectedQuestionNumbers = Array.from({ length: expected }, (_, index) => index + 1);
  assert.deepEqual(paper.questions.map(question => question.questionNumber), expectedQuestionNumbers);
  assert.deepEqual(audit.questionSlots.map(row => row.number), expectedQuestionNumbers);
  const ids = paper.questions.map(question => question.id);
  assert.equal(sha256Json(ids), '2876ce3d635d043abdfb725bea8a922ef13e0bf30a15adaad9b166eef3ac4d8d',
    'The original numbered canonical slots changed.');
  const reviewedContent = paper.questions.map(question => contentFields.map(field => question[field] ?? null));
  assert.equal(sha256Json(reviewedContent), 'bc7b6eed748fff0f6445101aa8f3b9c7fd3fd73f69bfb981d34b58e2337aa374',
    'The checked question text, choices, shared directions or formatting changed.');
  assert.deepEqual(Object.keys(policy).sort(), [...ids].sort());
  const runtime = historicalPyqQuestions.filter(question => question.exam === exam && question.year === year && question.paper === session);
  assert.deepEqual(runtime.map(question => question.id).sort(), [...ids].sort(), 'Runtime printed slots are missing or duplicated.');
  const catalogue = new Map(runtime.map(question => [question.id, question]));
  const corrections = new Map(restoration.records.map(record => [record.number, record]));
  assert.equal(corrections.size, restoration.records.length);
  assert.deepEqual([...corrections.values()].filter(record => record.material).map(record => record.number), materialNumbers);
  assert.deepEqual(audit.reconciliation.materialHistoricalRepairs, materialNumbers.map(number => ids[number - 1]));
  assert.deepEqual(audit.reconciliation.formerShiftedWrongKeySlots, [2, 3, 4, 5, 6, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19]);

  const rows = paper.questions.map((question, index) => {
    const { id: questionId, questionNumber: number, source } = question;
    const label = `NDA I 2018 GAT Q${number}`;
    const canonical = catalogue.get(questionId);
    const slot = audit.questionSlots[index];
    const [printedPage] = printedRanges.find(([, first, last]) => first <= number && number <= last);
    const correction = corrections.get(number);
    const context = correction?.sharedContextId ? restoration.contexts[correction.sharedContextId] : undefined;
    const sourcePages = [...new Set([printedPage, ...(context?.sourcePages ?? [])])].sort((a, b) => a - b);
    const accepted = [answers[index]];
    assert.deepEqual([slot.canonicalQuestionId, slot.number, slot.disposition], [questionId, number, 'official-final'], label);
    assert.ok(canonical && questionEligible(questionId), `Missing eligible source occurrence for ${label}.`);
    assert.deepEqual([canonical.exam, canonical.year, canonical.paper, canonical.questionNumber], [exam, year, session, number], label);
    assert.deepEqual(questionReview(questionId), policy[questionId], `The grading policy changed for ${label}.`);
    assert.equal(policy[questionId].status, 'official-final', label);
    if (correction) assert.equal(policy[questionId].contentRevision,
      correction.before.contentRevision + Number(Boolean(correction.material)), `Incorrect content revision for ${label}.`);
    assert.deepEqual([
      source.exam, source.year, source.paper, source.questionNumber, source.bookletSeries, source.originalPdfSha256,
      source.keySha256, source.keyPage, source.originalPage, source.printedPage, source.answerStatus, source.optionsReordered,
    ], [exam, year, session, number, series, sourcePdfHash, servedKeyHash, 1, printedPage, printedPage, 'official-final', false], label);
    assert.equal(source.originalPdfUrl, restoration.sourcePdfUrl, label);
    assert.deepEqual(canonical.source, source, `Runtime provenance differs from the checked source for ${label}.`);
    assert.deepEqual([source.originalPages, slot.reproduction.sourcePages], [sourcePages, sourcePages], label);
    assert.deepEqual([source.officialAcceptedOptions, source.displayedAcceptedOptions, acceptedAnswerOptions(question), acceptedAnswerOptions(canonical)],
      [accepted, accepted, accepted, accepted], `The key cell or option order changed for ${label}.`);
    assert.deepEqual([slot.answerEvidence.officialAcceptedOptions, slot.answerEvidence.optionTexts],
      [accepted, accepted.map(letter => question.options[letter])], label);
    for (const field of contentFields) {
      assert.deepEqual(canonical[field] ?? null, question[field] ?? null, `Runtime ${field} differs from the checked source for ${label}.`);
    }
    assert.deepEqual(Object.keys(question.options), ['A', 'B', 'C', 'D'], label);
    assert.ok(Object.values(question.options).every(text => text.trim().length), `Missing printed option text for ${label}.`);
    assert.equal(question.sourceText, question.promptLines.join('\n'), label);
    assert.equal(sha256(question.sourceText), question.sourceTextHash, label);
    const optionsHash = sha256Json(question.options);
    assert.deepEqual([slot.reproduction.approved, slot.reproduction.sourceTextHash, slot.reproduction.optionsHash,
      slot.reproduction.printedPage], [true, question.sourceTextHash, optionsHash, printedPage], label);
    assert.ok(!question.requiresFigure && !question.figureKey && !question.optionFigures, `Unexpected figure for ${label}.`);
    if (number <= 50) {
      assert.ok(context?.promptLines.length >= 2, `Missing original directions for ${label}.`);
      assert.deepEqual(question.sharedContext, { id: correction.sharedContextId, label: context.label, promptLines: context.promptLines }, label);
      assert.deepEqual(question.promptLines.slice(0, context.promptLines.length), context.promptLines, label);
    }
    return {
      number, questionId, paperId, expectedSourceTextHash: question.sourceTextHash,
      expectedOptionsHash: optionsHash, expectedAnswerHash: sha256Json(accepted),
      expectedSharedContextHash: question.sharedContext ? sha256Json(question.sharedContext) : null,
      expectedSourceDocumentHash: sourcePdfHash, expectedKeyDocumentHash: servedKeyHash,
    };
  });
  return { rows, papers: [{ paperId, exam, year, expectedQuestionNumbers,
    questionSlots: rows.map(({ number, questionId }) => ({ number, questionId, disposition: 'official-final',
      evidence: `NDA I 2018 GAT archived UPSC final key, Series A, printed Q${number}, SHA-256 ${servedKeyHash}.`,
    })) }] };
}

export function buildNda2018GatThematicRelease(first, second, adjudication, sourceFiles) {
  return buildCompletePaperThematicRelease({
    paperId, exam: 'NDA', revision, source: nda2018GatSourceEvidence(sourceFiles),
    reviewerIds: ['nda2018_blind_a', 'nda2018_blind_b'], strictReview: true, equivalentProjectedLeaves: true,
  }, first, second, adjudication);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const { values, positionals } = parseArgs({ allowPositionals: true, options: {
      write: { type: 'boolean' }, check: { type: 'boolean' }, evidence: { type: 'string' },
      'source-pdf': { type: 'string' }, 'archived-key-pdf': { type: 'string' },
    } });
    assert.ok([2, 3].includes(positionals.length) && !(values.write && values.check) && (!values.evidence || values.write),
      `Usage: node --import tsx scripts/build-${paperId}-thematic-release.mjs [--write | --check] [--source-pdf FILE] [--archived-key-pdf FILE] [--evidence FILE] REVIEW_A.json REVIEW_B.json [ADJUDICATION.json]`);
    const [first, second, adjudication] = positionals.map(readJson);
    const sourceVerifier = fileURLToPath(new URL('build-nda-2018-i-official-paper.mjs', import.meta.url));
    execFileSync(process.execPath, [sourceVerifier, '--check'], {
      cwd: fileURLToPath(new URL('..', import.meta.url)), stdio: ['ignore', 'ignore', 'inherit'],
    });
    const result = buildNda2018GatThematicRelease(first, second, adjudication, {
      sourcePdf: values['source-pdf'], archivedKeyPdf: values['archived-key-pdf'],
    });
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
