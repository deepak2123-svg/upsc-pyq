import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import audit from '../content/audits/nda-2015-ii-review.json' with { type: 'json' };
import register from '../content/audits/nda-2015-ii-paper-register.json' with { type: 'json' };
import key from '../content/audits/nda-2015-ii-key-transcriptions.json' with { type: 'json' };
import paper from '../content/nda-2015-ii-official-paper.json' with { type: 'json' };
import policy from '../content/nda-2015-ii-official-review-policy.json' with { type: 'json' };
import { acceptedAnswerOptions } from '../lib/answer-options.ts';
import { historicalPyqQuestions } from '../lib/pyq-catalog.ts';
import { questionEligible, questionReview } from '../lib/question-review.ts';
import { buildCompletePaperThematicRelease } from './build-complete-paper-thematic-release.mjs';
import { writeThematicPlacementRelease } from './build-thematic-placement-release.mjs';

const paperId = 'nda-2015-ii-gat';
const revision = paperId + '-thematic-v1';
const sourcePdfHash = '80a9dea947218c693dbb82d7381af4f9f3d971cccf2ca340a5f2b81c89309583';
const keyPdfHash = 'f2983a8fe3109d00a8602fa69ade4dc82a6dfccbc5e978328ef53931097761c6';
const catalogue = new Map(historicalPyqQuestions.map(question => [question.id, question]));
const sha256 = value => createHash('sha256').update(value).digest('hex');
const sha256Json = value => sha256(JSON.stringify(value));
const readJson = path => JSON.parse(readFileSync(path, 'utf8'));
const printedPages = [
  [2, 12], [3, 21], [4, 32], [5, 50], [6, 58], [8, 67], [10, 76], [12, 85],
  [14, 93], [16, 101], [18, 107], [20, 119], [22, 129], [24, 137], [26, 144], [28, 150],
];
const expectedFigureHashes = new Map([
  [75, 'cc7a661ecc6d7040c3bc2c7a11a0e5f4621a2454113eb167197171734416e1db'],
  [99, '2121c3a8c6bfa376da25bff66c2a925cb28824740d7c467e1d62b1fcf22f6936'],
]);
const contentFields = [
  'sourceText', 'sourceTextHash', 'options', 'promptLines', 'sharedContext', 'requiresFigure',
  'figureKey', 'figureAfter', 'figureAlt', 'underlined', 'boldItalic', 'codeColumns', 'optionFigures',
];

function officialAnswers(expectedCount) {
  const first = key.firstPassColumns.flatMap(column => column.split(' '));
  const second = key.secondPassRows.map(row => row.split(' '));
  assert.equal(first.length, expectedCount);
  assert.equal(second.length, 15);
  assert.ok(second.every(row => row.length === 10));
  assert.ok(first.every(answer => /^[ABCD]$/.test(answer)), 'The Series A key scores all 150 printed questions.');
  assert.deepEqual(first, first.map((_, index) => second[index % 15][Math.floor(index / 15)]),
    'The two independent Series A key transcriptions disagree.');
  return first;
}

export function nda2015GatSourceEvidence(sourcePdf) {
  const { identity, original, pdfPageMapping } = register;
  const { exam, year, session, series, expected } = identity;
  assert.deepEqual([register.paperId, paper.paperId, audit.paperId], [paperId, paperId, paperId]);
  assert.deepEqual(identity, {
    exam: 'NDA', year: 2015, session: 'II', paper: 'GAT', paperCode: 'B-QGC-O-JBU',
    series: 'A', language: 'English', examDate: '2015-09-27', expected: 150,
  });
  assert.equal(pdfPageMapping.pages, 32);
  assert.equal(original.sha256, sourcePdfHash, 'The printed NDA GAT booklet hash changed.');
  if (sourcePdf) assert.equal(sha256(readFileSync(sourcePdf)), sourcePdfHash, 'The supplied PDF is not the checked Series A booklet.');
  assert.deepEqual([
    paper.evidence.status, paper.evidence.series, paper.evidence.session, paper.evidence.subject,
    paper.evidence.page, paper.evidence.totalQuestions, paper.evidence.scored, paper.evidence.dropped,
    paper.evidence.sha256, register.key.sha256, key.sha256,
  ], ['official-final', 'A', 'II', 'GAT', 1, 150, 150, 0, keyPdfHash, keyPdfHash, keyPdfHash]);
  assert.equal(sha256(readFileSync(new URL('../public' + paper.evidence.asset, import.meta.url))), keyPdfHash,
    'The served archival UPSC key bytes changed.');
  assert.equal(sha256Json(key), '8fff7ed7ff1995591179e00eb255040de8913c321ca64d906d2bc5816ac9f5fa',
    'The checked two-pass key record changed.');
  assert.equal(sha256Json(register.rawBefore.map(({ id, sha256: digest }) => [id, digest])),
    '5091aa682b1af2a9df1ee955f93289372c125e6d721350918428a372ce413c15', 'The 25 reused source identities changed.');
  const answerCells = officialAnswers(expected);
  const expectedQuestionNumbers = Array.from({ length: expected }, (_, index) => index + 1);
  assert.deepEqual(paper.questions.map(row => row.questionNumber), expectedQuestionNumbers);
  assert.deepEqual(audit.questionSlots.map(row => row.number), expectedQuestionNumbers);
  const ids = paper.questions.map(row => row.id);
  assert.equal(sha256Json(ids), '5effd8ae17b77510434c6bb1a001e59bd4a918213e64443ad5d9f9b587bcfde1',
    'A printed slot no longer uses its original canonical ID.');
  assert.deepEqual(Object.keys(policy).sort(), [...ids].sort());
  assert.deepEqual(historicalPyqQuestions.filter(question => question.exam === exam && question.year === year && question.paper === session)
    .map(question => question.id).sort(), [...ids].sort(), 'The runtime roster contains missing or duplicate source occurrences.');
  assert.ok(paper.questions.slice(0, 50).every(question => question.sharedContext?.promptLines.length >= 2),
    'Restore the printed English directions and slot order before certifying thematic placements.');
  for (const question of paper.questions.slice(0, 50)) {
    assert.deepEqual(question.promptLines.slice(0, question.sharedContext.promptLines.length), question.sharedContext.promptLines,
      `The directions must render with Q${question.questionNumber}.`);
  }
  const figureNumbers = paper.questions.filter(question => question.requiresFigure || question.figureKey).map(question => question.questionNumber);
  assert.deepEqual(figureNumbers, [...expectedFigureHashes.keys()], 'Restore both printed figures before certifying thematic placements.');

  const rows = paper.questions.map((originalQuestion, index) => {
    const { id: questionId, questionNumber: number, source } = originalQuestion;
    const canonical = catalogue.get(questionId);
    const slot = audit.questionSlots[index];
    const label = `NDA 2015 II GAT Q${number}`;
    const [pdfPage] = printedPages.find(([, last]) => number <= last);
    const accepted = [answerCells[index]];
    assert.deepEqual([slot.canonicalQuestionId, slot.number, slot.disposition], [questionId, number, 'official-final'], label);
    assert.ok(canonical && questionEligible(questionId), `Missing eligible source record for ${label}.`);
    assert.deepEqual(questionReview(questionId), policy[questionId], `The runtime grading policy changed for ${label}.`);
    assert.equal(policy[questionId].status, 'official-final', label);
    assert.deepEqual([canonical.exam, canonical.year, canonical.paper, canonical.questionNumber], [exam, year, session, number], label);
    assert.deepEqual([
      source.exam, source.year, source.paper, source.questionNumber, source.bookletSeries, source.originalPdfSha256,
      source.keySha256, source.keyPage, source.originalPage, source.printedPage, source.answerStatus, source.optionsReordered,
    ], [exam, year, session, number, series, sourcePdfHash, keyPdfHash, 1, pdfPage, pdfPage, 'official-final', false], label);
    assert.deepEqual(canonical.source.originalPages, source.originalPages, `Runtime source pages changed for ${label}.`);
    assert.ok(source.originalPages.includes(pdfPage), `The recorded source pages omit the printed slot for ${label}.`);
    assert.deepEqual(slot.reproduction.sourcePages, source.originalPages, label);
    assert.deepEqual(
      [source.officialAcceptedOptions, source.displayedAcceptedOptions, acceptedAnswerOptions(originalQuestion), acceptedAnswerOptions(canonical)],
      [accepted, accepted, accepted, accepted], `The original key cell or option order changed for ${label}.`,
    );
    for (const field of contentFields) {
      assert.deepEqual(canonical[field] ?? null, originalQuestion[field] ?? null, `Runtime ${field} differs from the checked source for ${label}.`);
    }
    assert.equal(sha256(originalQuestion.sourceText), originalQuestion.sourceTextHash, label);
    assert.deepEqual(Object.keys(originalQuestion.options), ['A', 'B', 'C', 'D'], label);
    assert.ok(Object.values(originalQuestion.options).every(text => text.trim().length), `Missing printed option text for ${label}.`);
    assert.deepEqual([slot.reproduction.sourceTextHash, slot.reproduction.optionsHash],
      [originalQuestion.sourceTextHash, sha256Json(originalQuestion.options)], label);
    assert.equal(originalQuestion.optionFigures, undefined, `Unexpected option figure for ${label}.`);
    let expectedFigureAssetHash;
    if (originalQuestion.figureKey) {
      assert.ok(originalQuestion.figureAfter && originalQuestion.promptLines.includes(originalQuestion.figureAfter), `Missing figure anchor for ${label}.`);
      expectedFigureAssetHash = sha256(readFileSync(new URL('../public' + originalQuestion.figureKey, import.meta.url)));
      assert.equal(expectedFigureAssetHash, expectedFigureHashes.get(number), `The extracted original figure changed for ${label}.`);
      assert.equal(expectedFigureAssetHash, source.figureSha256, `The recorded figure provenance changed for ${label}.`);
    }
    return {
      number, questionId, paperId, expectedSourceTextHash: originalQuestion.sourceTextHash,
      expectedOptionsHash: sha256Json(originalQuestion.options), expectedAnswerHash: sha256Json(accepted),
      expectedSharedContextHash: originalQuestion.sharedContext ? sha256Json(originalQuestion.sharedContext) : null,
      expectedSourceDocumentHash: sourcePdfHash, expectedKeyDocumentHash: keyPdfHash,
      ...(expectedFigureAssetHash ? {
        expectedFigureHash: sha256Json([originalQuestion.figureKey, originalQuestion.optionFigures]),
        expectedFigureAssetHash,
      } : {}),
    };
  });
  return { rows, papers: [{ paperId, exam, year, expectedQuestionNumbers,
    questionSlots: rows.map(({ number, questionId }) => ({ number, questionId, disposition: 'official-final',
      evidence: `NDA II 2015 GAT archived UPSC final key, Series A, printed Q${number}, SHA-256 ${keyPdfHash}.`,
    })) }] };
}

export function buildNda2015GatThematicRelease(first, second, adjudication, { sourcePdf } = {}) {
  // The blind packets listed directions separately from the per-slot prompt. The
  // catalogue prefixes those same lines so each standalone question renders them.
  const bindReviewedPrompt = row => {
    const original = paper.questions[row.number - 1];
    if (!original?.sharedContext || original.id !== row.questionId) return row;
    const reviewedPrompt = original.promptLines.slice(original.sharedContext.promptLines.length).join('\n');
    return row.sourceTextHash === sha256(reviewedPrompt) ? { ...row, sourceTextHash: original.sourceTextHash } : row;
  };
  const bindPacket = packet => Array.isArray(packet?.rows) ? { ...packet, rows: packet.rows.map(bindReviewedPrompt) } : packet;
  const boundAdjudication = Array.isArray(adjudication?.questions)
    ? { ...adjudication, questions: adjudication.questions.map(bindReviewedPrompt) } : adjudication;
  return buildCompletePaperThematicRelease({
    paperId, exam: 'NDA', revision, source: nda2015GatSourceEvidence(sourcePdf),
    reviewerIds: ['nda2015_blind_a', 'nda2015_blind_b'], strictReview: true, equivalentProjectedLeaves: true,
  }, bindPacket(first), bindPacket(second), boundAdjudication);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const { values, positionals } = parseArgs({ allowPositionals: true, options: {
      write: { type: 'boolean' }, check: { type: 'boolean' }, evidence: { type: 'string' }, 'source-pdf': { type: 'string' },
    } });
    assert.ok([2, 3].includes(positionals.length) && !(values.write && values.check) && (!values.evidence || values.write),
      `Usage: node --import tsx scripts/build-${paperId}-thematic-release.mjs [--write | --check] [--source-pdf FILE] [--evidence FILE] REVIEW_A.json REVIEW_B.json [ADJUDICATION.json]`);
    const [first, second, adjudication] = positionals.map(readJson);
    const sourceVerifier = fileURLToPath(new URL('build-nda-2015-ii-official-paper.mjs', import.meta.url));
    execFileSync(process.execPath, [sourceVerifier, '--check'], {
      cwd: fileURLToPath(new URL('..', import.meta.url)), stdio: ['ignore', 'ignore', 'inherit'],
    });
    const result = buildNda2015GatThematicRelease(first, second, adjudication, { sourcePdf: values['source-pdf'] });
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
