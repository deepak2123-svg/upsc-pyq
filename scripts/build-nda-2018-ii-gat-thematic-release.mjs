import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import audit from '../content/audits/nda-2018-ii-review.json' with { type: 'json' };
import register from '../content/audits/nda-2018-ii-paper-register.json' with { type: 'json' };
import key from '../content/audits/nda-2018-ii-key-transcriptions.json' with { type: 'json' };
import paper from '../content/nda-2018-ii-official-paper.json' with { type: 'json' };
import policy from '../content/nda-2018-ii-official-review-policy.json' with { type: 'json' };
import { acceptedAnswerOptions } from '../lib/answer-options.ts';
import { historicalPyqQuestions } from '../lib/pyq-catalog.ts';
import { questionEligible, questionReview } from '../lib/question-review.ts';
import { buildCompletePaperThematicRelease } from './build-complete-paper-thematic-release.mjs';
import { writeThematicPlacementRelease } from './build-thematic-placement-release.mjs';

const paperId = 'nda-2018-ii-gat';
const revision = paperId + '-thematic-v1';
export const nda2018IIGatBaseline = 'e883e18b8c2b7319aced33dcfec1a863a8686551';
const cwd = fileURLToPath(new URL('..', import.meta.url));
const paperPath = 'content/nda-2018-ii-official-paper.json';
const restorationUrl = new URL('../content/audits/nda-2018-ii-source-restoration.json', import.meta.url);
const sourcePdfUrl = 'https://www.upsc.gov.in/uploads/2026/07/general-ability-test-14.pdf';
const sourcePdfHash = '388d61af120f621257831f15c708378e0e1665e54a5c149db85c6b9ebf5c4cf7';
const servedKeyHash = 'fa39449a6cb1ebe58ff8834f4d1c0206f47075eda3c9edc6884d9c795948d42d';
const archivedKeyHash = '82312e055dfc5620d23e5ee578cd43c57c19d1b1546bc981c39ef791f5294fbd';
const seriesARenderHash = 'a47b3f7369c9ce30e8fb37a3b6cb7ee0bb8bb0870b215236d542b0607cc5d87a';
const archiveKeyUrl = /^https:\/\/web\.archive\.org\/web\/20190921174109id_\/https:\/\/(www\.)?upsc\.gov\.in\/sites\/default\/files\/AnsKey-NDA-II-18-GAT\.pdf$/;
const sha256 = value => createHash('sha256').update(value).digest('hex');
const sha256Json = value => sha256(JSON.stringify(value));
const readJson = path => JSON.parse(readFileSync(path, 'utf8'));
const hashPublicAsset = path => sha256(readFileSync(new URL('../public' + path, import.meta.url)));
const historicalRosterHash = 'a3605c30104bcafabc84205db1f55d675d3b1e61c8005b2bf7e9c262cf2ba273';
const restorableRecordHash = '39d606aff5b93fa8d4ecd08766453898072c4c5dd441cbf0d50f13db7674f5a8';
const printedRanges = [
  [2, 1, 5], [3, 6, 10], [4, 11, 15], [5, 16, 16], [6, 17, 20], [7, 21, 25], [8, 26, 35],
  [9, 36, 40], [10, 41, 45], [11, 46, 50], [13, 51, 56], [15, 57, 65], [17, 66, 73], [19, 74, 81],
  [21, 82, 89], [23, 90, 93], [25, 94, 97], [27, 98, 102], [29, 103, 108], [31, 109, 112], [33, 113, 117],
  [35, 118, 123], [37, 124, 130], [39, 131, 137], [41, 138, 144], [43, 145, 150],
];
const figures = new Map([
  [88, ['/figures/nda-2018-ii-q88-restored.png', '8fcf8a79c3612846bed38942fa2c81603ca1e3e496c8cb3cf5d697e4e75e4326']],
  [93, ['/figures/nda-2018-ii-q93-restored.png', 'ac15f39adc71929e178c29cd39c198f45c5cc11a8245f55ca83e99f424aaa57f']],
  [109, ['/figures/nda-2018-ii-q109.png', '368926bbe9d9560073d535a933dd41d69f2d2cbf8b2d48c87bd24c94e7209dfb']],
  [111, ['/figures/nda-2018-ii-q111.png', '7f080f669542cb1d53c598a362b9ec21ec1a210b6dd41ee9c029172cc7a846db']],
]);
const frozenFigures = [
  ['/figures/nda-2018-ii-q88.png', 'e487b65497210d7d58182427b0de4ef19ab0a3533ee074b4bb4687a75d3391a6'],
  ['/figures/nda-2018-ii-q93.png', '76fd93ebaf765d969d778125f08618e1f87bab1ea4f7a521f285aa2833ed54b2'],
];
const contentFields = [
  'sourceText', 'sourceTextHash', 'options', 'promptLines', 'sharedContext', 'requiresFigure',
  'figureKey', 'figureAfter', 'figureAlt', 'underlined', 'boldItalic', 'codeColumns', 'optionFigures',
];

function verifyBaseline(baseline, previousRecordHashes) {
  const git = (...args) => execFileSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 4 * 1024 * 1024 });
  assert.equal(git('rev-parse', '--verify', '--end-of-options', baseline + '^{commit}').trim(),
    nda2018IIGatBaseline, 'The supplied baseline must resolve to the reviewed NDA II 2018 release parent.');
  const oldPaper = JSON.parse(git('show', nda2018IIGatBaseline + ':' + paperPath));
  const oldRecordHashes = Object.fromEntries(oldPaper.questions.map(question => [question.id, sha256Json(question)]));
  assert.deepEqual(previousRecordHashes, oldRecordHashes, 'The restoration must bind every exact baseline record.');
}

function checkedAnswers(expected, keyReview) {
  const columns = key.firstPassColumns.map(column => column.split(' '));
  const rows = key.secondPassRows.map(row => row.split(' '));
  assert.equal(columns.length, 10);
  assert.ok(columns.every(column => column.length === 15));
  assert.equal(rows.length, 15);
  assert.ok(rows.every(row => row.length === 10));
  assert.deepEqual(keyReview.firstPassColumns, key.firstPassColumns, 'The archived column transcription changed.');
  assert.deepEqual(keyReview.secondPassRows, key.secondPassRows, 'The archived row transcription changed.');
  assert.deepEqual(keyReview.archivedVisualRows, key.secondPassRows, 'The archive and registered key transcriptions disagree.');
  const answers = columns.flat();
  assert.equal(answers.length, expected);
  assert.ok(answers.every(letter => /^[ABCD]$/.test(letter)), 'The Series A key scores all 150 slots.');
  assert.deepEqual(answers, columns.flatMap((_, column) => rows.map(row => row[column])));
  return answers;
}

export function nda2018IIGatSourceEvidence({ sourcePdf, archivedKeyPdf, baseline } = {}) {
  const restoration = readJson(restorationUrl);
  const { identity, original, pdfPageMapping } = register;
  const { exam, year, session, series, expected } = identity;
  const { sourceReview, keyReview } = restoration;
  const { evidence } = paper;
  assert.deepEqual([register.paperId, paper.paperId, audit.paperId, restoration.paperId], [paperId, paperId, paperId, paperId]);
  assert.deepEqual(identity, {
    exam: 'NDA', year: 2018, session: 'II', paper: 'GAT', paperCode: 'YPL-U-AVJ',
    series: 'A', language: 'English', examDate: '2018-09-09', expected: 150,
  });
  assert.deepEqual([pdfPageMapping.pages, pdfPageMapping.cover], [48, 48]);
  assert.equal(restoration.sourcePdfUrl, sourcePdfUrl);
  assert.deepEqual([original.sha256, restoration.sourcePdfSha256], [sourcePdfHash, sourcePdfHash]);
  if (sourcePdf) assert.equal(sha256(readFileSync(sourcePdf)), sourcePdfHash, 'The supplied PDF is not the checked Series A booklet.');
  assert.deepEqual(restoration.pageRanges, printedRanges, 'The visually verified source page map changed.');
  assert.deepEqual(restoration.sectionRanges, { partA: [1, 50], partB: [51, 150] });
  assert.deepEqual([restoration.durationMinutes, restoration.maximumMarks, restoration.wrongAnswerPenalty], [150, 600, [1, 3]]);
  assert.deepEqual([sourceReview.first, sourceReview.second], ['nda2018ii_source_a', 'nda2018ii_source_b']);
  assert.deepEqual([keyReview.reviewedBy, keyReview.secondReviewedBy], [sourceReview.first, sourceReview.second]);
  assert.deepEqual([keyReview.archiveSha256, keyReview.identicalSeriesAPageImageSha256], [archivedKeyHash, seriesARenderHash]);
  assert.match(keyReview.issuerArchiveUrl, archiveKeyUrl);
  if (archivedKeyPdf) assert.equal(sha256(readFileSync(archivedKeyPdf)), archivedKeyHash, 'The supplied PDF is not the checked UPSC key archive.');
  assert.deepEqual([
    evidence.status, evidence.issuer, evidence.series, evidence.session, evidence.subject, evidence.page,
    evidence.totalQuestions, evidence.scored, evidence.dropped, evidence.sha256,
    register.key.sha256, restoration.keyPdfSha256, key.sha256,
  ], ['official-final', 'Union Public Service Commission', 'A', 'II', 'GAT', 1, 150, 150, 0,
    servedKeyHash, servedKeyHash, servedKeyHash, servedKeyHash]);
  assert.equal(evidence.issuerArchiveUrl, keyReview.issuerArchiveUrl);
  assert.equal(evidence.asset, `/papers/${paperId}/official-final-key.pdf`);
  assert.equal(hashPublicAsset(evidence.asset), servedKeyHash, 'The served Series A key bytes changed.');
  assert.equal(sha256Json(key), 'd098257985a48bc19c6075b396e46bab83b478e65a51cb17ca7977e0b9e2c711');
  assert.equal(sha256Json(register.rawBefore), '6264ce48e64b892798830b6649ef7ece833b4c0de9e2435c5c5a570a359c8a6d', 'The frozen raw records changed.');
  assert.equal(sha256Json(paper.baselines), 'bfc33cbdea84c39d8fc4e803b99e792bee274a2caae30c165470b215b4c706cc', 'The 21 reused records changed.');
  assert.equal(sha256Json(restoration.previousRecordHashes), restorableRecordHash, 'The 150 source records no longer bind the reviewed baseline.');
  if (baseline) verifyBaseline(baseline, restoration.previousRecordHashes);

  const answers = checkedAnswers(expected, keyReview);
  const expectedQuestionNumbers = Array.from({ length: expected }, (_, index) => index + 1);
  assert.deepEqual(paper.questions.map(question => question.questionNumber), expectedQuestionNumbers);
  assert.deepEqual(audit.questionSlots.map(row => row.number), expectedQuestionNumbers);
  const ids = paper.questions.map(question => question.id);
  assert.equal(sha256Json(ids), historicalRosterHash, 'The original numbered canonical slots changed.');
  assert.equal(new Set(ids).size, expected);
  const reviewedContent = paper.questions.map(question => contentFields.map(field => question[field] ?? null));
  assert.equal(sha256Json(reviewedContent), 'a1535379efe73554bd054caf7f81d15177c42eb6c6f856ef56094c30d87c627f',
    'The checked wording, choices, formatting, shared contexts or figure references changed.');
  assert.deepEqual(Object.keys(policy).sort(), [...ids].sort());
  const { newSourceOccurrences, reusedSourceOccurrences, duplicateAliases, eligibleUniqueQuestionCount } = audit.reconciliation;
  assert.deepEqual([newSourceOccurrences, reusedSourceOccurrences, duplicateAliases, eligibleUniqueQuestionCount], [129, 21, 0, 150]);
  const runtime = historicalPyqQuestions.filter(question => question.exam === exam && question.year === year && question.paper === session);
  assert.deepEqual(runtime.map(question => question.id).sort(), [...ids].sort(), 'Runtime printed slots are missing or duplicated.');
  const catalogue = new Map(runtime.map(question => [question.id, question]));
  const corrections = new Map(restoration.records.map(record => [record.number, record]));
  assert.equal(corrections.size, restoration.records.length);
  assert.ok([...corrections.keys()].every(number => expectedQuestionNumbers.includes(number)));
  assert.deepEqual(audit.reconciliation.materialHistoricalRepairs,
    restoration.records.filter(record => record.material).map(record => record.questionId));
  assert.deepEqual(Object.keys(restoration.figures).map(Number), [...figures.keys()]);
  for (const [path, hash] of frozenFigures) assert.equal(hashPublicAsset(path), hash, `Saved figure bytes changed: ${path}`);

  const rows = paper.questions.map((question, index) => {
    const { id: questionId, questionNumber: number, source } = question;
    const label = `NDA II 2018 GAT Q${number}`;
    const canonical = catalogue.get(questionId);
    const slot = audit.questionSlots[index];
    const [printedPage] = printedRanges.find(([, first, last]) => first <= number && number <= last);
    const correction = corrections.get(number);
    const context = correction?.sharedContextId ? restoration.contexts[correction.sharedContextId] : undefined;
    const sourcePages = [...new Set([printedPage, ...(context?.sourcePages ?? [])])].sort((a, b) => a - b);
    const accepted = [answers[index]];
    assert.deepEqual([slot.canonicalQuestionId, slot.number, slot.disposition, slot.accountingAction],
      [questionId, number, 'official-final', Object.hasOwn(paper.baselines, questionId) ? 'reused' : 'new'], label);
    assert.ok(canonical && questionEligible(questionId), `Missing eligible source occurrence for ${label}.`);
    assert.deepEqual([canonical.exam, canonical.year, canonical.paper, canonical.questionNumber], [exam, year, session, number], label);
    assert.deepEqual(questionReview(questionId), policy[questionId], `The grading policy changed for ${label}.`);
    assert.equal(policy[questionId].status, 'official-final', label);
    if (correction) {
      assert.equal(correction.questionId, questionId, label);
      assert.equal(policy[questionId].contentRevision, correction.before.contentRevision + Number(Boolean(correction.material)),
        `Incorrect content revision for ${label}.`);
    }
    assert.deepEqual([
      source.exam, source.year, source.paper, source.questionNumber, source.bookletSeries, source.originalPdfSha256,
      source.keySha256, source.keyPage, source.originalPage, source.printedPage, source.answerStatus, source.optionsReordered,
    ], [exam, year, session, number, series, sourcePdfHash, servedKeyHash, 1, printedPage, printedPage, 'official-final', false], label);
    assert.equal(source.originalPdfUrl, sourcePdfUrl, label);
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
    if (number <= 56) assert.ok(context?.promptLines.length, `Missing printed directions or passage for ${label}.`);
    if (context) {
      assert.deepEqual(question.sharedContext, { id: correction.sharedContextId, label: context.label, promptLines: context.promptLines }, label);
      assert.deepEqual(question.promptLines.slice(0, context.promptLines.length), context.promptLines, label);
    } else assert.equal(question.sharedContext, undefined, label);

    const expectedFigure = figures.get(number);
    assert.ok(!question.optionFigures, `Unexpected option figure for ${label}.`);
    assert.equal(question.requiresFigure, Boolean(expectedFigure), label);
    assert.equal(question.figureKey ?? null, expectedFigure?.[0] ?? null, label);
    if (expectedFigure) {
      const [asset, assetHash] = expectedFigure;
      const figure = restoration.figures[number];
      assert.deepEqual([figure.sourcePage, figure.asset, figure.sha256], [printedPage, asset, assetHash], label);
      assert.deepEqual([source.figureAsset, source.figureSha256, question.figureAlt, question.figureAfter], [asset, assetHash, figure.alt, figure.after], label);
      assert.ok(figure.alt?.trim() && question.promptLines.includes(figure.after), `Missing figure text or anchor for ${label}.`);
      assert.equal(hashPublicAsset(asset), assetHash, `The checked source crop changed for ${label}.`);
    }
    return {
      number, questionId, paperId, expectedSourceTextHash: question.sourceTextHash,
      expectedOptionsHash: optionsHash, expectedAnswerHash: sha256Json(accepted),
      expectedSharedContextHash: question.sharedContext ? sha256Json(question.sharedContext) : null,
      expectedSourceDocumentHash: sourcePdfHash, expectedKeyDocumentHash: servedKeyHash,
      ...(expectedFigure ? { expectedFigureHash: sha256Json([question.figureKey, question.optionFigures]),
        expectedFigureAssetHash: expectedFigure[1] } : {}),
    };
  });
  return { rows, papers: [{ paperId, exam, year, expectedQuestionNumbers,
    questionSlots: rows.map(({ number, questionId }) => ({ number, questionId, disposition: 'official-final',
      evidence: `NDA II 2018 GAT archived UPSC final key, Series A, printed Q${number}, SHA-256 ${servedKeyHash}.`,
    })) }] };
}

export function buildNda2018IIGatThematicRelease(first, second, adjudication, sourceFiles) {
  return buildCompletePaperThematicRelease({
    paperId, exam: 'NDA', revision, source: nda2018IIGatSourceEvidence(sourceFiles),
    reviewerIds: ['nda2018ii_blind_a', 'nda2018ii_blind_b'], strictReview: true, equivalentProjectedLeaves: true,
  }, first, second, adjudication);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const { values, positionals } = parseArgs({ allowPositionals: true, options: {
      write: { type: 'boolean' }, check: { type: 'boolean' }, evidence: { type: 'string' },
      'source-pdf': { type: 'string' }, 'archived-key-pdf': { type: 'string' }, baseline: { type: 'string' },
    } });
    assert.ok([2, 3].includes(positionals.length) && !(values.write && values.check),
      'Usage: node --import tsx scripts/build-nda-2018-ii-gat-thematic-release.mjs [--write | --check] [--baseline REF] [--source-pdf FILE] [--archived-key-pdf FILE] [--evidence FILE] REVIEW_A.json REVIEW_B.json [ADJUDICATION.json]');
    const [first, second, adjudication] = positionals.map(readJson);
    const sourceVerifier = fileURLToPath(new URL('build-nda-2018-ii-official-paper.mjs', import.meta.url));
    execFileSync(process.execPath, [sourceVerifier, '--check'], { cwd, stdio: ['ignore', 'ignore', 'inherit'] });
    const result = buildNda2018IIGatThematicRelease(first, second, adjudication, {
      baseline: values.baseline ?? nda2018IIGatBaseline, sourcePdf: values['source-pdf'], archivedKeyPdf: values['archived-key-pdf'],
    });
    process.stdout.write(JSON.stringify(result.report, null, 2) + '\n');
    if (!result.release) {
      process.exitCode = 2;
    } else {
      if (values.evidence) writeFileSync(values.evidence, JSON.stringify(result.evidence, null, 2) + '\n', { flag: 'wx' });
      if (values.write || values.check) writeThematicPlacementRelease(result.release, { checkOnly: values.check });
    }
  } catch (error) {
    process.stderr.write(error.message + '\n');
    process.exitCode = 1;
  }
}
