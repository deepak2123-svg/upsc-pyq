import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';

const paperId = 'cse-2026-gs-i';
const read = (path) => JSON.parse(fs.readFileSync(path, 'utf8'));
const hash = (value) => crypto.createHash('sha256')
  .update(typeof value === 'string' || Buffer.isBuffer(value) ? value : JSON.stringify(value))
  .digest('hex');
const checkpoint = read('content/audits/'+paperId+'-paper-register.json');
const draft = read('content/staging/'+paperId+'-review-draft.json');
const key = read('content/audits/'+paperId+'-key-transcriptions.json');
const signoff = read('content/audits/'+paperId+'-source-signoff.json');
const registry = read('content/taxonomy/upsc-prelims-v2-draft.json');
const oldPolicy = read('content/question-review-policy.json');
const oldBank = new Map(read('content/question-bank.json').questions.map(question => [question.id, question]));
const taxonomy = new Map(registry.nodes.map(node => [node.id, node]));
const source = checkpoint.sourceIdentity;
const sourceKey = checkpoint.officialKeyDocuments[0];
const keyAsset = '/papers/'+paperId+'/official-provisional-key.pdf';
const evidence = {
  status: 'official-provisional',
  series: 'A',
  url: sourceKey.mirrorProvenanceIfApplicable.announcement,
  asset: keyAsset,
  sha256: sourceKey.sha256,
  droppedQuestions: [64],
};

const expected = Array.from({ length: 100 }, (_, index) => index + 1);
assert.deepEqual(checkpoint.expectedQuestionNumbers, expected);
assert.deepEqual(draft.records.map(record => record.number), expected);
assert.deepEqual(signoff.reviewedNumbers, expected, 'Every numbered slot must pass source review.');
assert.equal(signoff.questionPaperSha256, source.originalPdfSha256);
assert.equal(signoff.keyPdfSha256, sourceKey.sha256);
assert.equal(signoff.reviewedDraftSha256, hash(fs.readFileSync('content/staging/'+paperId+'-review-draft.json')));
assert.equal(hash(fs.readFileSync('public'+keyAsset)), evidence.sha256);
const [rowPass, columnPass] = key.transcriptions;
assert.deepEqual(Array.from({length: 5}, (_, i) => rowPass.rows.map(row => row[i])).flat(), key.options);
assert.deepEqual(columnPass.columns.flatMap(column => [...column]), key.options);
assert.deepEqual(expected.filter(number => key.options[number - 1] === 'X'), evidence.droppedQuestions);
assert.ok(key.options.every(option => /^[ABCDX]$/.test(option)));

function placement(id) {
  const leaf = taxonomy.get(id);
  const chapter = taxonomy.get(leaf?.parentId);
  const section = taxonomy.get(chapter?.parentId);
  const subject = taxonomy.get(section?.parentId);
  assert.equal(leaf?.kind, 'subpart', id);
  assert.equal(chapter?.kind, 'chapter', id);
  assert.equal(section?.kind, 'section', id);
  assert.equal(subject?.kind, 'subject', id);
  return { subject: subject.label, head: section.label, chapter: chapter.label, subtopic: leaf.label, taxonomyId: id };
}

function economicMirror(id) {
  const sharedPrefix = 'syllabus:current-affairs/economy-development/';
  const economyPrefix = 'syllabus:economy/current-affairs/';
  if (id.startsWith(sharedPrefix)) return id.replace(sharedPrefix, economyPrefix);
  if (id.startsWith(economyPrefix)) return id.replace(economyPrefix, sharedPrefix);
  return null;
}

const baselines = {};
const policy = {};
const questions = draft.records.map(record => {
  const { number, candidateId: id } = record;
  const raw = oldBank.get(id);
  const reused = record.reconciliation.candidateAction === 'reuse';
  assert.equal(Boolean(raw), reused, id);
  if (reused) {
    assert.equal(hash(raw), record.reconciliation.expectedBeforeRecordHash, id);
    assert.deepEqual([raw.exam, raw.year, raw.paper, raw.questionNumber], ['CSE', 2026, 'GS-I', number]);
    assert.deepEqual(raw.options, record.reproduction.options, id);
    assert.equal(raw.answer, key.options[number - 1], id);
    baselines[id] = { recordHash: hash(raw), sourceTextHash: raw.sourceTextHash, answer: raw.answer };
  }

  const { promptLines, options } = record.reproduction;
  const { primaryId, additionalIds, rationale } = record.classification;
  const primary = placement(primaryId);
  assert.ok(rationale && Array.isArray(additionalIds), id);
  const mirrors = [primaryId, ...additionalIds].map(economicMirror).filter(Boolean);
  const secondaryIds = [...new Set([...additionalIds, ...mirrors])].filter(value => value !== primaryId);
  assert.deepEqual(Object.keys(options), ['A', 'B', 'C', 'D']);
  assert.ok(promptLines.length && Object.values(options).every(Boolean), id);
  const sourceText = raw?.sourceText ?? promptLines.join('\n');
  const dropped = evidence.droppedQuestions.includes(number);
  const answer = dropped ? '' : key.options[number - 1];
  const status = dropped ? 'withdrawn' : evidence.status;
  policy[id] = {
    status,
    revision: (oldPolicy[id]?.revision ?? 0) + 1,
    contentRevision: oldPolicy[id]?.contentRevision ?? 0,
    preparationScope: 'gs',
  };
  return {
    id, origin: 'pyq', sourceTextLocked: true, sourceText, sourceTextHash: raw?.sourceTextHash ?? hash(sourceText),
    exam: 'CSE', year: 2026, paper: 'GS-I', questionNumber: number, preparationScope: 'gs',
    subject: primary.subject, topic: primary.chapter, subtopic: primary.subtopic, taxonomyHead: primary.head,
    taxonomyChapter: primary.chapter, taxonomySubtopic: primary.subtopic, taxonomyId: primaryId,
    taxonomyVersion: registry.version, additionalPaths: secondaryIds.map(placement),
    difficulty: raw?.difficulty ?? 'Moderate', classificationTags: record.classification.tags,
    promptLines, options, answer, acceptedAnswers: dropped ? [] : [answer],
    explanation: dropped ? 'UPSC dropped this question in the Series A provisional answer key.'
      : 'UPSC’s provisional key accepts option '+answer+' for Series A question '+number+'.',
    requiresFigure: false, figureKey: null, figureAlt: null,
    source: {
      exam: 'CSE', year: 2026, session: 'Prelims', paper: 'GS-I', questionNumber: number, bookletSeries: 'A',
      bookletCode: source.bookletCode, examinationDate: source.examinationDate,
      questionPaperUrl: source.originalPdfUrl, originalPdf: source.originalPdfUrl,
      originalPdfSha256: source.originalPdfSha256, originalPage: record.sourcePages[0], originalPages: record.sourcePages,
      answerStatus: status, answerSource: keyAsset, keySha256: evidence.sha256, keyPage: 1,
      officialAcceptedOptions: dropped ? [] : [answer], displayedAcceptedOptions: dropped ? [] : [answer],
      officialDropMarker: dropped ? 'X' : null, optionsReordered: false,
      classificationRationale: rationale, reviewedAt: signoff.reviewedAt,
    },
  };
});
assert.equal(Object.keys(baselines).length, 35);

const releaseFile = 'content/'+paperId+'-official-paper.json';
if (fs.existsSync(releaseFile)) assert.deepEqual(read(releaseFile).baselines, baselines, 'Existing records changed since review.');
const release = { version: 1, paperId, source, evidence, baselines, questions };
const review = {
  paperId,
  sourceRegister: 'content/audits/'+paperId+'-paper-register.json',
  reviewSignoff: 'content/audits/'+paperId+'-source-signoff.json',
  expected: 100,
  reusedSourceOccurrences: 35,
  newSourceOccurrences: 65,
  eligible: 99,
  withdrawn: [64],
  duplicateAliases: checkpoint.duplicateAliases,
  questionSlots: questions.map((question, index) => ({
    printedQuestionNumber: question.questionNumber,
    canonicalQuestionId: question.id,
    sourcePages: question.source.originalPages,
    accountingAction: baselines[question.id] ? 'reused' : 'new',
    disposition: policy[question.id].status,
    reproduction: { sourceTextHash: question.sourceTextHash, optionsHash: hash(question.options) },
    classification: draft.records[index].classification,
    answerEvidence: {
      keyPage: 1, keyCell: key.options[index], acceptedOptions: question.acceptedAnswers,
      displayedOptionText: question.options[question.answer] ?? null,
    },
  })),
};
for (const [path, value] of [[releaseFile, release], ['content/'+paperId+'-official-review-policy.json', policy],
  ['content/audits/'+paperId+'-review.json', review]]) {
  const bytes = JSON.stringify(value, null, 2)+'\n';
  if (process.argv.includes('--check')) assert.equal(fs.readFileSync(path, 'utf8'), bytes, 'Stale CSE release artifact '+path);
  else fs.writeFileSync(path, bytes);
}
console.log('CSE 2026 GS Paper I: 100 source slots, 99 scored, Q64 withdrawn, 35 preserved IDs.');
