import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const paperId = 'nda-2018-ii-gat';
const figureNumbers = [88, 93, 109, 111];
const hash = value => createHash('sha256')
  .update(typeof value === 'string' || Buffer.isBuffer(value) ? value : JSON.stringify(value)).digest('hex');

export const restorationPath = 'content/audits/nda-2018-ii-source-restoration.json';

export function restoreNda2018IIGatSource(questions, policy, evidence, original, key, restoration) {
  const { sourceReview, keyReview, pageRanges, records, contexts, figures, previousRecordHashes } = restoration;
  assert.deepEqual([restoration.paperId, restoration.sourcePdfSha256, restoration.keyPdfSha256],
    [paperId, original.sha256, evidence.sha256]);
  assert.ok(sourceReview.first && sourceReview.second && sourceReview.first !== sourceReview.second);
  assert.deepEqual([keyReview.reviewedBy, keyReview.secondReviewedBy], [sourceReview.first, sourceReview.second]);
  assert.deepEqual(keyReview.archivedVisualRows, key.secondPassRows);
  assert.deepEqual(restoration.sectionRanges, { partA: [1, 50], partB: [51, 150] });
  assert.deepEqual([restoration.durationMinutes, restoration.maximumMarks, restoration.wrongAnswerPenalty], [150, 600, [1, 3]]);

  const pageNumbers = pageRanges.flatMap(([page, first, last]) =>
    Array.from({ length: last - first + 1 }, (_, index) => [first + index, page]));
  assert.deepEqual(pageNumbers.map(([number]) => number), questions.map(question => question.questionNumber));
  const pages = new Map(pageNumbers);
  const corrections = new Map(records.map(record => [record.number, record]));
  assert.equal(corrections.size, records.length);
  assert.ok(records.every(record => pages.has(record.number)));
  assert.deepEqual(Object.keys(previousRecordHashes), questions.map(question => question.id));
  assert.deepEqual(Object.keys(figures).map(Number), figureNumbers);
  for (const [number, figure] of Object.entries(figures)) {
    assert.equal(figure.sourcePage, pages.get(Number(number)));
    assert.match(figure.asset, /^\/figures\/nda-2018-ii-q\d+(?:-restored)?\.png$/);
    assert.equal(hash(readFileSync('public' + figure.asset)), figure.sha256);
  }

  return questions.map(question => {
    const { id, questionNumber: number } = question;
    assert.equal(hash(question), previousRecordHashes[id], `Frozen source changed at Q${number}.`);
    const correction = corrections.get(number);
    const figure = figures[number];
    const currentPolicy = policy[id];
    if (correction) {
      assert.equal(correction.questionId, id);
      assert.deepEqual(correction.before, {
        sourceTextHash: question.sourceTextHash,
        optionsHash: hash(question.options),
        underlineHash: hash(question.underlined),
        contentRevision: currentPolicy.contentRevision,
      }, `Correction evidence changed at Q${number}.`);
      assert.ok(correction.reason.trim(), `Missing correction evidence at Q${number}.`);
    }
    const contextId = correction?.sharedContextId;
    const context = contextId ? contexts[contextId] : undefined;
    assert.ok(!contextId || context, `Missing shared context at Q${number}.`);
    const promptLines = context ? [...context.promptLines, ...correction.promptLines] : correction?.promptLines ?? question.promptLines;
    const sourceText = promptLines.join('\n');
    const sourceTextHash = hash(sourceText);
    const underlined = correction?.underlined ?? question.underlined;
    const options = correction?.options ?? question.options;
    const page = pages.get(number);
    const originalPages = [...new Set([page, ...(context?.sourcePages ?? [])])].sort((a, b) => a - b);
    const boldItalic = correction?.boldItalic ?? question.boldItalic;
    assert.deepEqual(Object.keys(options), ['A', 'B', 'C', 'D']);
    assert.ok(Object.values(options).every(option => typeof option === 'string' && option.trim()));
    assert.ok(underlined.every(span => sourceText.includes(span)), `Missing original underlining at Q${number}.`);
    assert.ok(!figure || promptLines.includes(figure.after), `Missing figure anchor at Q${number}.`);
    if (correction?.material) {
      currentPolicy.revision++;
      currentPolicy.contentRevision++;
    }
    const correctionMetadata = correction ? {
      previousSourceEvidence: {
        sourceTextHash: correction.before.sourceTextHash,
        optionsHash: correction.before.optionsHash,
        answerHash: hash(question.source.officialAcceptedOptions),
        sharedContextHash: question.sharedContext ? hash(question.sharedContext) : null,
      },
      ...(!correction.material && sourceTextHash !== question.sourceTextHash ? { restoredFromSourceTextHash: question.sourceTextHash } : {}),
    } : {};
    return {
      ...question, sourceText, sourceTextHash, promptLines, options, underlined,
      ...(boldItalic ? { boldItalic } : {}),
      ...(context ? { sharedContext: { id: contextId, label: context.label, promptLines: context.promptLines } } : {}),
      ...(figure ? { requiresFigure: true, figureKey: figure.asset, figureAlt: figure.alt, figureAfter: figure.after } : {}),
      explanation: `Official UPSC final key, Series A Q${number}: ${question.answer} (${options[question.answer]}).`,
      source: {
        ...question.source, ...correctionMetadata, originalPdfUrl: restoration.sourcePdfUrl,
        originalPage: page, originalPages, printedPage: page, reviewedAt: sourceReview.reviewedAt, secondPass: sourceReview.method,
        ...(figure ? { figureAsset: figure.asset, figureSha256: figure.sha256 } : {}),
      },
    };
  });
}
