import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import paper from '../content/cse-2025-gs-i-official-paper.json' with { type: 'json' };
import policy from '../content/cse-2025-gs-i-official-review-policy.json' with { type: 'json' };
import audit from '../content/audits/cse-2025-gs-i-review.json' with { type: 'json' };
import register from '../content/audits/cse-2025-gs-i-paper-register.json' with { type: 'json' };
import signoff from '../content/audits/cse-2025-gs-i-source-signoff.json' with { type: 'json' };
import key from '../content/audits/cse-2025-gs-i-key-transcriptions.json' with { type: 'json' };
import { acceptedAnswerOptions } from '../lib/answer-options.ts';
import { historicalPyqQuestions } from '../lib/pyq-catalog.ts';
import { questionEligible, questionReview } from '../lib/question-review.ts';
import { buildCompletePaperThematicRelease } from './build-complete-paper-thematic-release.mjs';
import { writeThematicPlacementRelease } from './build-thematic-placement-release.mjs';

const paperId = 'cse-2025-gs-i';
const revision = paperId + '-thematic-v1';
const bookletHash = '740c5046d191db8e3a10beb053ea369c581d1ca97d0629b80b42c8982b29a98b';
const keyHash = '38ff7113344aadc2b2e4391f6a46309dea539a2cfe65cd9a2b5a27fc01f430e2';
const restorationPath = 'content/audits/cse-2025-gs-i-display-restoration.json';
const expectedQuestionNumbers = Array.from({ length: 100 }, (_, index) => index + 1);
const tableNumbers = [3, 17, 39, 52, 55, 57, 79, 80, 84];
const mediaFields = ['sharedContext', 'figureKey', 'figureAfter', 'figureAlt', 'optionFigures'];
const displayFields = ['sourceTextLocked', 'sourceText', 'sourceTextHash', 'promptLines', 'options',
  'requiresFigure', 'underlined', 'boldItalic', 'codeColumns', ...mediaFields];
const sha256 = value => createHash('sha256').update(value).digest('hex');
const sha256Json = value => sha256(JSON.stringify(value));
const readJson = file => JSON.parse(readFileSync(file, 'utf8'));

function verifyKey(keyPdf) {
  const [document] = register.officialKeyDocuments;
  const { evidence } = paper;
  assert.deepEqual([
    register.officialKeyDocuments.length, document.type, document.bookletSeries, document.seriesPage,
    document.publicationDate, document.expected, document.scored, document.droppedQuestions,
  ], [1, 'official-final', 'A', 1, '2026-05-13', 100, 100, []]);
  assert.deepEqual([
    evidence.status, evidence.series, evidence.url, evidence.asset, evidence.droppedQuestions, key.series, key.keyPage,
  ], ['official-final', 'A', document.sourceUrl, `/papers/${paperId}/official-final-key.pdf`, [], 'A', 1]);
  assert.deepEqual([document.downloadedSha256, evidence.sha256, key.keyPdfSha256, signoff.keyPdfSha256],
    [keyHash, keyHash, keyHash, keyHash]);
  assert.equal(sha256(readFileSync(new URL('../public' + evidence.asset, import.meta.url))), keyHash,
    'The served UPSC final key bytes changed.');
  if (keyPdf) assert.equal(sha256(readFileSync(keyPdf)), keyHash, 'The supplied PDF is not the checked UPSC final key.');
  assert.equal(sha256Json(key), '91fb05e135ddf2cbabb2ca680242713fa8b701101196aea854f2824342a32fdf',
    'The checked Series A key transcripts changed.');

  const [{ rows }, { columns }] = key.transcriptions;
  assert.deepEqual(rows.map(row => row.length), [...Array(10).fill(7), ...Array(5).fill(6)]);
  assert.deepEqual(columns.map(column => column.length), [...Array(6).fill(15), 10]);
  const options = columns.flatMap(column => [...column]);
  assert.deepEqual(columns.flatMap((_, column) => rows.flatMap(row => row[column] ?? [])), options);
  assert.deepEqual(options, key.options);
  assert.ok(options.every(letter => /^[ABCD]$/.test(letter)), 'The Series A key scores every printed slot.');
}

function displayRestorations() {
  const restoration = readJson(new URL('../' + restorationPath, import.meta.url));
  assert.deepEqual([restoration.paperId, restoration.originalPdfSha256, restoration.keyPdfSha256],
    [paperId, bookletHash, keyHash], 'Display restoration must cite the checked booklet and final key.');
  const { reviewers, records } = restoration;
  assert.equal(reviewers.length, 2);
  assert.equal(new Set(reviewers.map(reviewer => reviewer.id.trim().toLowerCase())).size, reviewers.length);
  for (const reviewer of reviewers) {
    assert.ok(reviewer.id.trim() && reviewer.method.trim() && reviewer.reviewedAt.trim()
      && /^[a-f0-9]{64}$/.test(reviewer.evidenceSha256), 'Display restoration lacks complete source reviewer provenance.');
    assert.deepEqual(reviewer.reviewedNumbers, expectedQuestionNumbers);
  }
  const [{ rows }, { columns }] = key.transcriptions;
  const numberedRows = rows.map((row, rowIndex) => [...row]
    .map((letter, columnIndex) => (columnIndex * 15 + rowIndex + 1) + letter).join(' '));
  assert.deepEqual(reviewers.flatMap(reviewer => reviewer.keyRows ? [reviewer.keyRows] : []), [numberedRows],
    'The fresh row-wise visual transcription disagrees with the checked Series A key.');
  assert.deepEqual(reviewers.flatMap(reviewer => reviewer.keyColumns ? [reviewer.keyColumns] : []), [columns],
    'The fresh column-wise visual transcription disagrees with the checked Series A key.');
  const corrections = new Map(records.map(record => [record.number, record]));
  assert.ok(corrections.size === records.length && records.every(record => expectedQuestionNumbers.includes(record.number)),
    'A display restoration slot is duplicated or outside the numbered paper.');
  return corrections;
}

function checkedDisplayPrompt(record, restoration, question) {
  const prompt = record.reproduction.promptLines;
  if (!restoration) return prompt;
  const { questionNumber, id, sourceTextHash, options, source } = question;
  const label = `CSE 2025 GS Paper I Q${questionNumber} display restoration`;
  assert.deepEqual([
    restoration.number, restoration.questionId, restoration.originalPage, restoration.expectedPromptHash,
    restoration.expectedSourceTextHash, restoration.expectedOptionsHash,
  ], [questionNumber, id, source.originalPage, sha256Json(prompt), sourceTextHash, sha256Json(options)], label);
  const edits = new Map(restoration.edits.map(edit => [edit.lineIndex, edit]));
  assert.ok(edits.size && edits.size === restoration.edits.length, label);
  for (const [lineIndex, { before, after }] of edits) {
    assert.ok(Number.isInteger(lineIndex) && lineIndex >= 0 && lineIndex < prompt.length, label);
    assert.equal(prompt[lineIndex], before, label);
    assert.ok(typeof after === 'string' && after.trim() && after !== before, label);
  }
  return prompt.map((line, index) => edits.get(index)?.after ?? line);
}

export function cse2025GsISourceEvidence({ sourcePdf, keyPdf } = {}) {
  const identity = register.sourceIdentity;
  const { exam, year, session, bookletSeries, bookletCode, examinationDate, originalPdfUrl } = identity;
  assert.deepEqual([register.paperId, paper.paperId, audit.paperId, signoff.paperId, key.paperId], Array(5).fill(paperId));
  assert.deepEqual([
    exam, year, session, identity.paperName, identity.paperNumber, bookletSeries, bookletCode, identity.pageFooterCode,
    examinationDate, identity.language, identity.pdfPageCount, identity.coverPages,
  ], ['CSE', 2025, 'Prelims', 'General Studies Paper I', 'I', 'A', 'LVPK-O-PSO', 'LVPK-O-PSO/56A',
    '2025-05-25', 'English/Hindi; English practice transcription', 48, [1, 48]]);
  assert.deepEqual(paper.source, identity);
  assert.deepEqual([identity.originalPdfSha256, identity.suppliedPaperSha256, signoff.questionPaperSha256],
    [bookletHash, bookletHash, bookletHash]);
  if (sourcePdf) assert.equal(sha256(readFileSync(sourcePdf)), bookletHash, 'The supplied PDF is not the checked Series A booklet.');
  assert.equal(sha256Json(identity.printedToPdfPageMap), '88341130a001e00b688920fbe10b69d11ae1e987d58e9e89efa8734f949b9d93',
    'The checked printed-to-PDF page map changed.');
  verifyKey(keyPdf);

  const draftBytes = readFileSync(new URL('../content/staging/cse-2025-gs-i-review-draft.json', import.meta.url));
  assert.equal(sha256(draftBytes), signoff.reviewedDraftSha256, 'The signed reproduction draft bytes changed.');
  const draft = JSON.parse(draftBytes);
  assert.equal(draft.paperId, paperId);
  for (const numbers of [register.expectedQuestionNumbers, signoff.reviewedNumbers,
    register.printedQuestionSlots.map(slot => slot.number), audit.questionSlots.map(slot => slot.printedQuestionNumber),
    paper.questions.map(question => question.questionNumber), draft.records.map(record => record.number)]) {
    assert.deepEqual(numbers, expectedQuestionNumbers, 'There must be exactly one source record per printed number.');
  }
  const ids = paper.questions.map(question => question.id);
  assert.equal(sha256Json(ids), '04913c5d81f3f53511acfef48490c487d3658ed11029687a12b61c7b2fc9a926',
    'The original numbered canonical slots changed.');
  assert.equal(sha256Json(paper.questions.map(question => question.sourceTextHash)),
    '53a55768a27084c242a3b0f1ac57cb322f182d467afb0e472b34b7d57bd0149a', 'The frozen source-text hashes changed.');
  assert.equal(sha256Json(paper.baselines), 'ff3436a33cf3eb317d4281a474bb40a11a474ec4be661b190e6ddd6ca159f06e',
    'The historical source reconciliation changed.');
  assert.deepEqual(register.reconciliation, { reused: 52, new: 48, withdrawn: 0, unresolved: 0, legacyAliasesHeld: 2 });
  assert.deepEqual([audit.expected, audit.reusedSourceOccurrences, audit.newSourceOccurrences,
    audit.eligible, audit.withdrawn, audit.unresolved], [100, 52, 48, 100, [], []]);
  const aliases = register.duplicateAliases;
  assert.deepEqual(audit.duplicateAliases, aliases);
  assert.deepEqual(aliases.map(alias => [alias.aliasId, alias.canonicalId, alias.questionNumber, alias.disposition]), [
    ['cds-2025-2025-21', ids[20], 21, 'duplicate'],
    ['cds-2025-2025-52', ids[51], 52, 'duplicate'],
  ]);
  const allIds = [...ids, ...aliases.map(alias => alias.aliasId)].sort();
  assert.deepEqual(Object.keys(policy).sort(), allIds, 'The scoring policy contains unexpected source occurrences.');
  const runtime = historicalPyqQuestions.filter(question => question.exam === exam && question.year === year && question.paper === 'GS-I');
  assert.deepEqual(runtime.map(question => question.id).sort(), allIds, 'Runtime printed slots or historical aliases changed.');
  const catalogue = new Map(runtime.map(question => [question.id, question]));
  for (const { aliasId, questionNumber } of aliases) {
    assert.equal(catalogue.get(aliasId).questionNumber, questionNumber);
    assert.deepEqual(questionReview(aliasId), policy[aliasId]);
    assert.ok(policy[aliasId].status === 'duplicate' && !questionEligible(aliasId), `Historical alias ${aliasId} must remain held.`);
  }
  assert.deepEqual(paper.questions.filter(question => question.promptLines.some(line => line.startsWith('|')))
    .map(question => question.questionNumber), tableNumbers, 'The nine signed source tables changed.');

  const restorations = displayRestorations();
  const rows = paper.questions.map((question, index) => {
    const { id: questionId, questionNumber: number, source } = question;
    const label = `CSE 2025 GS Paper I Q${number}`;
    const slot = register.printedQuestionSlots[index];
    const reviewed = audit.questionSlots[index];
    const record = draft.records[index];
    const restoration = restorations.get(number);
    const canonical = catalogue.get(questionId);
    const answer = key.options[index];
    const accepted = [answer];
    const page = identity.printedToPdfPageMap.find(({ firstPrintedNumber, lastPrintedNumber }) =>
      firstPrintedNumber <= number && number <= lastPrintedNumber).pdfPage;
    const accounting = Object.hasOwn(paper.baselines, questionId) ? 'reuse' : 'new';
    assert.deepEqual([slot.canonicalId, reviewed.canonicalQuestionId, record.candidateId], Array(3).fill(questionId), label);
    assert.deepEqual([slot.accountingAction, reviewed.accountingAction, record.reconciliation.candidateAction],
      Array(3).fill(accounting), label);
    assert.deepEqual([slot.disposition, reviewed.disposition, policy[questionId].status], Array(3).fill('official-final'), label);
    assert.deepEqual(questionReview(questionId), policy[questionId], `Runtime grading policy changed for ${label}.`);
    assert.ok(questionEligible(questionId), `Missing eligible source occurrence for ${label}.`);
    for (const occurrence of [question, canonical]) {
      assert.deepEqual([occurrence.exam, occurrence.year, occurrence.paper, occurrence.questionNumber],
        [exam, year, 'GS-I', number], label);
      assert.deepEqual([occurrence.answer, acceptedAnswerOptions(occurrence)], [answer, accepted], label);
    }
    assert.deepEqual(canonical.source, source, `Runtime provenance changed for ${label}.`);
    assert.deepEqual([
      source.exam, source.year, source.session, source.paper, source.questionNumber, source.bookletSeries,
      source.bookletCode, source.examinationDate, source.questionPaperUrl, source.originalPdf, source.originalPdfSha256,
      source.originalPage, source.answerStatus, source.answerSource, source.keySha256, source.keyPage, source.optionsReordered,
    ], [exam, year, session, 'GS-I', number, bookletSeries, bookletCode, examinationDate, originalPdfUrl, originalPdfUrl,
      bookletHash, page, 'official-final', paper.evidence.asset, keyHash, 1, false], label);
    assert.equal(slot.pdfStartingPage, page, label);
    assert.deepEqual([source.originalPages, reviewed.sourcePages, record.sourcePages], Array(3).fill([page]), label);
    assert.deepEqual([source.officialAcceptedOptions, source.displayedAcceptedOptions, reviewed.answerEvidence.acceptedOptions],
      Array(3).fill(accepted), label);
    assert.deepEqual([
      slot.firstOfficialKeyTranscription, reviewed.answerEvidence.keyPage,
      reviewed.answerEvidence.keyCell, reviewed.answerEvidence.displayedOptionText,
    ], [answer, 1, answer, question.options[answer]], label);
    for (const field of displayFields) assert.deepEqual(canonical[field] ?? null, question[field] ?? null,
      `Runtime ${field} changed for ${label}.`);
    assert.deepEqual([question.promptLines, question.options],
      [checkedDisplayPrompt(record, restoration, question), record.reproduction.options], label);
    assert.ok(question.promptLines.length && question.promptLines.every(line => line.trim()), `Missing displayed prompt for ${label}.`);
    assert.deepEqual(Object.keys(question.options), ['A', 'B', 'C', 'D'], label);
    assert.ok(Object.values(question.options).every(value => value.trim()), `Missing printed option text for ${label}.`);
    assert.ok(question.sourceTextLocked && !question.requiresFigure && mediaFields.every(field => question[field] == null),
      `Frozen source or checked media changed for ${label}.`);
    // The historical source text and the signed display transcription are separately verified.
    assert.equal(sha256(question.sourceText), question.sourceTextHash, label);
    const displayPromptHash = sha256Json(question.promptLines);
    const optionsHash = sha256Json(question.options);
    assert.deepEqual([reviewed.reproduction.sourceTextHash, reviewed.reproduction.optionsHash],
      [question.sourceTextHash, optionsHash], label);
    if (restoration) assert.deepEqual([reviewed.reproduction.displayRestoration, reviewed.reproduction.promptLinesHash],
      [restorationPath, displayPromptHash], label);
    return {
      number, questionId, paperId, sourcePages: source.originalPages, expectedSourceTextHash: question.sourceTextHash,
      expectedDisplayPromptHash: displayPromptHash, expectedOptionsHash: optionsHash,
      expectedAnswerHash: sha256Json(accepted), expectedSharedContextHash: null,
      expectedSourceDocumentHash: bookletHash, expectedKeyDocumentHash: keyHash,
    };
  });
  return {
    rows, papers: [{ paperId, exam, year, expectedQuestionNumbers,
      questionSlots: rows.map(({ number, questionId }) => ({ number, questionId, disposition: 'official-final',
        evidence: `CSE 2025 GS Paper I UPSC final key, Series A, PDF page 1, printed Q${number}, SHA-256 ${keyHash}.`,
      })),
    }],
  };
}

export function buildCse2025GsIThematicRelease(first, second, adjudication, sourceFiles) {
  return buildCompletePaperThematicRelease({
    paperId, exam: 'CSE', revision, source: cse2025GsISourceEvidence(sourceFiles),
    reviewerIds: ['cse2025_blind_a', 'cse2025_blind_b'], strictReview: true, equivalentProjectedLeaves: true,
  }, first, second, adjudication);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const { values, positionals } = parseArgs({ allowPositionals: true, options: {
      write: { type: 'boolean' }, check: { type: 'boolean' }, evidence: { type: 'string' },
      'source-pdf': { type: 'string' }, 'key-pdf': { type: 'string' },
    } });
    assert.ok([2, 3].includes(positionals.length) && !(values.write && values.check) && (!values.evidence || values.write),
      `Usage: node --import tsx scripts/build-${paperId}-thematic-release.mjs [--write | --check] [--source-pdf FILE] [--key-pdf FILE] [--evidence FILE] REVIEW_A.json REVIEW_B.json [ADJUDICATION.json]`);
    const sourceFiles = { sourcePdf: values['source-pdf'], keyPdf: values['key-pdf'] };
    assert.ok(!values.write || (sourceFiles.sourcePdf && sourceFiles.keyPdf),
      'Writing a new thematic release requires the checked original booklet and final key PDFs.');
    const [first, second, adjudication] = positionals.map(readJson);
    const sourceVerifier = fileURLToPath(new URL('build-cse-gs-official-paper.mjs', import.meta.url));
    execFileSync(process.execPath, [sourceVerifier, '2025', '--check'], {
      cwd: fileURLToPath(new URL('..', import.meta.url)), stdio: ['ignore', 'ignore', 'inherit'],
    });
    const result = buildCse2025GsIThematicRelease(first, second, adjudication, sourceFiles);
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
