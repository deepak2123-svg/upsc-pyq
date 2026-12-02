import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { reviewedCsatClassification } from './cse-csat-classification.mjs';

const paperId = 'cse-2026-csat';
const auditPath = 'content/audits/'+paperId;
const draftPath = 'content/staging/'+paperId+'-review-draft.json';
const readJson = path => JSON.parse(fs.readFileSync(path, 'utf8'));
const hash = content => createHash('sha256').update(content).digest('hex');

const register = readJson(auditPath+'-paper-register.json');
const draft = readJson(draftPath);
const signoff = readJson(auditPath+'-source-signoff.json');
const key = readJson(auditPath+'-key-transcriptions.json');
const source = register.sourceIdentity;
const keyDocument = register.officialKeyDocuments[0];
const evidence = {
  status: keyDocument.type,
  series: source.bookletSeries,
  url: keyDocument.mirrorProvenance.announcement,
  asset: '/papers/'+paperId+'/official-provisional-key.pdf',
  sha256: keyDocument.sha256,
  droppedQuestions: keyDocument.droppedQuestions,
};
const expectedNumbers = Array.from({length:80}, (_, index) => index + 1);
assert.equal([register.paperId, draft.paperId, signoff.paperId, key.paperId].every(id => id === paperId), true);
assert.deepEqual([source.exam, source.year, source.paperNumber, source.bookletSeries], ['CSE', 2026, 'II', 'A']);
assert.deepEqual(register.expectedQuestionNumbers, expectedNumbers);
assert.deepEqual(register.printedQuestionSlots.map(slot => slot.number), expectedNumbers);
assert.deepEqual(draft.records.map(record => record.number), expectedNumbers);
assert.deepEqual(signoff.reviewedNumbers, expectedNumbers);
assert.equal(signoff.questionPaperSha256, source.originalPdfSha256);
assert.equal(signoff.reviewedDraftSha256, hash(fs.readFileSync(draftPath)));
assert.equal(signoff.keyPdfSha256, evidence.sha256);
assert.equal(key.keyPdfSha256, evidence.sha256);
assert.equal(hash(fs.readFileSync('public'+evidence.asset)), evidence.sha256);
assert.deepEqual(evidence.droppedQuestions, []);
const [rowPass, columnPass] = key.transcriptions;
assert.deepEqual(Array.from({length:4}, (_, i) => rowPass.rows.map(row => row[i])).flat(), key.options);
assert.deepEqual(columnPass.columns.flatMap(column => [...column]), key.options);
assert.equal(key.options.length, expectedNumbers.length);
assert.ok(key.options.every(value => /^[A-D]$/.test(value)));

const oldBank = readJson('content/question-bank.json').questions;
const previousIds = new Set(oldBank.map(question => question.id));
assert.ok(!oldBank.some(q => q.exam === 'CSE' && q.year === 2026 && /^(?:GS[- ]?II|CSAT)$/i.test(q.source?.paper ?? q.paper)),
  'Reconcile any pre-existing 2026 CSAT occurrence before importing.');
const contexts = new Map(draft.sharedContexts.map(context => [context.id, context]));
assert.equal(contexts.size, 12);

const policy = {}, placements = [];
const classifications = new Map();
const questions = draft.records.map((record, index) => {
  const {number, candidateId:id, sourcePages} = record;
  const slot = register.printedQuestionSlots[index];
  const {promptLines: questionLines, options, sharedContextId} = record.reproduction;
  assert.equal(record.reconciliation.candidateAction, 'new');
  assert.ok(!previousIds.has(id));
  assert.equal(slot.canonicalId, id);
  assert.deepEqual(slot.sourcePages, sourcePages);
  assert.equal(slot.disposition, evidence.status);
  assert.deepEqual(Object.keys(options), ['A', 'B', 'C', 'D']);
  assert.ok(questionLines.length && questionLines.every(Boolean) && Object.values(options).every(Boolean));
  const context = contexts.get(sharedContextId);
  const expectedContext = draft.sharedContexts.find(group => group.first <= number && number <= group.last);
  assert.equal(context, expectedContext, id);
  if (context) assert.ok(context.pages.every(page => sourcePages.includes(page)));
  const sharedContext = context && {id:context.id, label:context.label, promptLines:context.promptLines};
  const promptLines = [...(sharedContext?.promptLines ?? []), ...questionLines];
  const answer = key.options[index];
  const sourceText = promptLines.join('\n');
  const sourceTextHash = hash(sourceText);
  const classification = reviewedCsatClassification(id, record.classification, sourceTextHash, hash(JSON.stringify(options)));
  classifications.set(id, classification);
  const {primaryId, section, chapter, leaf, rationale} = classification;
  assert.match(primaryId, /^subtopic:csat:/);
  assert.ok(rationale.trim());
  policy[id] = {status:evidence.status, revision:1, contentRevision:0, preparationScope:'csat'};
  placements.push({questionId:id, target:'CSE', status:'approved', subtopicId:primaryId, rationale});
  return {
    id, exam:'CSE', year:2026, paper:'GS-II', questionNumber:number, origin:'pyq',
    sourceText, sourceTextHash, sourceTextLocked:true, preparationScope:'csat',
    subject:'CSAT', topic:chapter, subtopic:leaf, taxonomyHead:section, taxonomyChapter:chapter,
    taxonomySubtopic:leaf, additionalPaths:[],
    difficulty:'Moderate', promptLines, options, ...(sharedContext && {sharedContext}),
    answer, acceptedAnswers:[answer],
    explanation:'UPSC’s provisional key accepts option '+answer+' for Series A question '+number+'.',
    requiresFigure:false, figureKey:null, figureAlt:null,
    source: {
      exam:'CSE', year:2026, session:'Prelims', paper:'GS-II', questionNumber:number,
      bookletSeries:source.bookletSeries, bookletCode:source.bookletCode, examinationDate:source.examinationDate,
      questionPaperUrl:source.originalPdfUrl, originalPdf:source.originalPdfUrl, originalPdfSha256:source.originalPdfSha256,
      originalPage:sourcePages.at(-1), originalPages:sourcePages,
      answerStatus:evidence.status, answerSource:evidence.asset, keySha256:evidence.sha256, keyPage:key.keyPage,
      officialAcceptedOptions:[answer], displayedAcceptedOptions:[answer], optionsReordered:false,
      classificationRationale:rationale, reviewedAt:signoff.reviewedAt,
    },
  };
});
assert.equal(new Set(questions.map(question => question.id)).size, expectedNumbers.length);

const release = {version:1, paperId, source, evidence, questions};
const review = {
  paperId, sourceRegister:auditPath+'-paper-register.json', reviewSignoff:auditPath+'-source-signoff.json',
  expected:80, reusedSourceOccurrences:0, newSourceOccurrences:80, eligible:80, withdrawn:[], unresolved:[],
  questionSlots:questions.map(question => ({
    printedQuestionNumber:question.questionNumber, canonicalQuestionId:question.id,
    sourcePages:question.source.originalPages, accountingAction:'new', disposition:evidence.status,
    reproduction:{sourceTextHash:question.sourceTextHash, optionsHash:hash(JSON.stringify(question.options)),
      sharedContextId:question.sharedContext?.id ?? null},
    classification:classifications.get(question.id),
    answerEvidence:{keyPage:key.keyPage, keyCell:question.answer, acceptedOptions:question.acceptedAnswers,
      displayedOptionText:question.options[question.answer]},
  })),
};
for (const [path, value] of [
  ['content/'+paperId+'-official-paper.json', release],
  ['content/'+paperId+'-official-review-policy.json', policy],
  ['content/'+paperId+'-preparation-placements.json', placements],
  [auditPath+'-review.json', review],
]) {
  const bytes = JSON.stringify(value, null, 2)+'\n';
  if (process.argv.includes('--check')) assert.equal(fs.readFileSync(path, 'utf8'), bytes, 'Stale CSE release artifact '+path);
  else fs.writeFileSync(path, bytes);
}
console.log('CSE 2026 CSAT: 80 Series A slots, 80 scored, 12 shared-context groups.');
