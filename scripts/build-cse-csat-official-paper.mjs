import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { reviewedCsatClassification } from './cse-csat-classification.mjs';

const year = Number(process.argv.find(arg => /^\d{4}$/.test(arg)));
assert.ok(Number.isInteger(year), 'Pass the CSE exam year.');
const paperId = 'cse-'+year+'-csat';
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
const scoringExclusion = keyDocument.scoringExclusion;
const evidence = {
  status: keyDocument.type,
  series: source.bookletSeries,
  url: keyDocument.sourceUrl ?? keyDocument.officialUrl,
  asset: '/papers/'+paperId+'/official-final-key.pdf',
  sha256: keyDocument.sha256,
  ...(keyDocument.archiveVerifiedBy?.length && {archived:true}),
  droppedQuestions: keyDocument.droppedQuestions,
  ...(scoringExclusion && {scoringExclusion}),
};
assert.deepEqual([source.exam, source.year, source.paperNumber], ['CSE', year, 'II']);
assert.equal(evidence.status,'official-final');
assert.equal(key.series,source.bookletSeries);
assert.equal(keyDocument.bookletSeries,source.bookletSeries);
assert.equal(key.keyPage,keyDocument.seriesPage);
assert.ok([register,draft,signoff,key].every(item => item.paperId===paperId));
const expectedNumbers = register.expectedQuestionNumbers;
assert.deepEqual(expectedNumbers, Array.from({length:keyDocument.printed}, (_, index) => index+1));
assert.deepEqual(register.printedQuestionSlots.map(slot => slot.number), expectedNumbers);
assert.deepEqual(draft.records.map(record => record.number), expectedNumbers);
assert.deepEqual(signoff.reviewedNumbers, expectedNumbers);
assert.equal(signoff.questionPaperSha256, source.originalPdfSha256);
assert.equal(signoff.reviewedDraftSha256, hash(fs.readFileSync(draftPath)));
assert.equal(signoff.keyPdfSha256, evidence.sha256);
assert.equal(key.keyPdfSha256, evidence.sha256);
assert.equal(hash(fs.readFileSync('public'+evidence.asset)), evidence.sha256);

const [rowPass, columnPass] = key.transcriptions;
assert.deepEqual(rowPass.rows.map(row => row.length), Array.from(
  {length: Math.max(...columnPass.columns.map(column => column.length))},
  (_, row) => columnPass.columns.filter(column => row < column.length).length,
));
const byRow = columnPass.columns.flatMap((column, index) => rowPass.rows.slice(0,column.length).map(row => row[index]));
assert.deepEqual(byRow, key.options);
assert.deepEqual(columnPass.columns.flatMap(column => [...column]), key.options);
assert.equal(key.options.length, expectedNumbers.length);
assert.deepEqual(expectedNumbers.filter(number => key.options[number-1]==='-'), evidence.droppedQuestions);
assert.deepEqual(expectedNumbers.filter(number => key.options[number-1]===''), scoringExclusion?.questionNumbers ?? []);
assert.ok(!scoringExclusion || (scoringExclusion.reason.trim() && new URL(scoringExclusion.sourceUrl).protocol==='https:'));
assert.equal(keyDocument.scored,expectedNumbers.length-evidence.droppedQuestions.length-(scoringExclusion?.questionNumbers.length??0));

const oldBank = readJson('content/question-bank.json').questions;
const previousIds = new Set(oldBank.map(question => question.id));
assert.ok(!oldBank.some(question => {
  const origin = question.source ?? question;
  return (origin.exam ?? question.exam)==='CSE' && (origin.year ?? question.year)===year &&
    /^(?:GS[- ]?II|CSAT|(?:Paper )?II)$/i.test(origin.paper ?? question.paper);
}), 'Reconcile pre-existing CSE CSAT occurrences before importing.');
const contexts = new Map(draft.sharedContexts.map(context => [context.id, context]));
assert.equal(contexts.size, draft.sharedContexts.length);
assert.ok(draft.sharedContexts.every(context => context.promptLines.length && context.promptLines.every(Boolean)));
const figureAssets = new Map((register.originalFigureAssets ?? []).map(asset => [asset.asset, asset]));
for (const asset of figureAssets.values()) {
  assert.ok(asset.asset.startsWith('/question-figures/'+paperId+'/'));
  assert.equal(hash(fs.readFileSync('public'+asset.asset)),asset.sha256);
}

const policy = {};
const placements = [];
const classifications = new Map();
const questions = draft.records.map((record, index) => {
  const {number, candidateId:id, sourcePages, questionPage} = record;
  const slot = register.printedQuestionSlots[index];
  const {promptLines:questionLines, options, sharedContextId, figure, optionFigures} = record.reproduction;
  const excludedByRule = scoringExclusion?.questionNumbers.includes(number);
  const acceptedAnswers = excludedByRule || key.options[index]==='-' ? [] : [...key.options[index]];
  assert.ok(acceptedAnswers.every(answer => /^[A-D]$/.test(answer)));
  assert.ok(acceptedAnswers.length || excludedByRule || evidence.droppedQuestions.includes(number));
  assert.equal(new Set(acceptedAnswers).size,acceptedAnswers.length);
  const answer = acceptedAnswers[0] ?? null;
  const status = answer ? evidence.status : 'withdrawn';
  assert.equal(record.reconciliation.candidateAction,'new');
  assert.ok(!previousIds.has(id));
  assert.equal(slot.canonicalId,id);
  assert.deepEqual(slot.sourcePages,sourcePages);
  assert.equal(slot.questionPage,questionPage);
  assert.ok(sourcePages.includes(questionPage));
  assert.equal(slot.disposition,status);
  assert.deepEqual(Object.keys(options),['A','B','C','D']);
  assert.ok(questionLines.length && questionLines.every(Boolean) && Object.values(options).every(Boolean));
  const context = contexts.get(sharedContextId);
  const expectedContext = draft.sharedContexts.find(group => group.first<=number && number<=group.last);
  assert.equal(context,expectedContext,id);
  if (context) assert.ok(context.pages.every(page => sourcePages.includes(page)));
  const sharedContext = context && {id:context.id,label:context.label,promptLines:context.promptLines};
  const promptLines = [...(sharedContext?.promptLines ?? []),...questionLines];
  if (figure) {
    assert.ok(figure.alt && promptLines.includes(figure.after),id+' figure placement');
    assert.ok(sourcePages.includes(figureAssets.get(figure.src)?.pdfPage),id+' figure page');
  }
  if (optionFigures) {
    assert.deepEqual(Object.keys(optionFigures),Object.keys(options));
    for (const asset of Object.values(optionFigures)) {
      assert.ok(sourcePages.includes(figureAssets.get(asset)?.pdfPage),id+' option figure page');
    }
  }
  const sourceText = promptLines.join('\n');
  const sourceTextHash = hash(sourceText);
  const classification = reviewedCsatClassification(id, record.classification, sourceTextHash, hash(JSON.stringify(options)));
  classifications.set(id, classification);
  const {primaryId, section, chapter, leaf, rationale} = classification;
  assert.match(primaryId, /^subtopic:csat:/);
  assert.ok(rationale.trim());
  policy[id] = {status,revision:1,contentRevision:0,preparationScope:'csat',
    ...(excludedByRule && {exclusionReason:scoringExclusion.reason+'.'}),
  };
  if (answer) placements.push({questionId:id,target:'CSE',status:'approved',subtopicId:primaryId,rationale});
  const explanation = answer
    ? 'UPSC’s final key accepts '+acceptedAnswers.join(' or ')+' for Series '+evidence.series+' question '+number+'.'
    : excludedByRule ? scoringExclusion.reason+'.' : 'UPSC excluded this question from scoring in the final key.';
  return {
    id,exam:'CSE',year,paper:'GS-II',questionNumber:number,origin:'pyq',
    sourceText,sourceTextHash,sourceTextLocked:true,preparationScope:'csat',
    subject:'CSAT',topic:chapter,subtopic:leaf,taxonomyHead:section,taxonomyChapter:chapter,
    taxonomySubtopic:leaf,additionalPaths:[],difficulty:'Moderate',
    promptLines,options,...(sharedContext && {sharedContext}),answer,acceptedAnswers,explanation,
    requiresFigure:Boolean(figure),figureKey:figure?.src ?? null,figureAlt:figure?.alt ?? null,
    ...(figure && {figureAfter:figure.after}),
    ...(optionFigures && {optionFigures}),
    source: {
      exam:'CSE',year,session:'Prelims',paper:'GS-II',questionNumber:number,
      bookletSeries:source.bookletSeries,bookletCode:source.bookletCode,examinationDate:source.examinationDate,
      questionPaperUrl:source.originalPdfUrl,originalPdf:source.originalPdfUrl,originalPdfSha256:source.originalPdfSha256,
      originalPage:questionPage,originalPages:sourcePages,
      answerStatus:status,answerSource:evidence.asset,keySha256:evidence.sha256,keyPage:key.keyPage,
      officialAcceptedOptions:acceptedAnswers,displayedAcceptedOptions:acceptedAnswers,optionsReordered:false,
      classificationRationale:rationale,reviewedAt:signoff.reviewedAt,
    },
  };
});
assert.equal(new Set(questions.map(question => question.id)).size,expectedNumbers.length);
assert.equal(placements.length,keyDocument.scored);
const release = {version:1,paperId,source,evidence,questions};
const review = {
  paperId,sourceRegister:auditPath+'-paper-register.json',reviewSignoff:auditPath+'-source-signoff.json',
  expected:expectedNumbers.length,reusedSourceOccurrences:0,newSourceOccurrences:questions.length,
  eligible:placements.length,withdrawn:evidence.droppedQuestions,unresolved:[],
  ...(scoringExclusion && {scoringExclusion}),
  questionSlots:questions.map((question,index) => ({
    printedQuestionNumber:question.questionNumber,canonicalQuestionId:question.id,
    sourcePages:question.source.originalPages,accountingAction:'new',disposition:question.source.answerStatus,
    reproduction:{sourceTextHash:question.sourceTextHash,optionsHash:hash(JSON.stringify(question.options)),
      ...(question.requiresFigure && {figure:figureAssets.get(question.figureKey)}),
      ...(question.optionFigures && {optionFigures:Object.fromEntries(Object.entries(question.optionFigures)
        .map(([letter,asset])=>[letter,figureAssets.get(asset)]))}),
      sharedContextId:question.sharedContext?.id ?? null},
    classification:classifications.get(question.id),
    answerEvidence:{keyPage:key.keyPage,keyCell:key.options[index],acceptedOptions:question.acceptedAnswers,
      displayedOptionText:question.acceptedAnswers.map(answer => question.options[answer])},
  })),
};
for (const [path,value] of [
  ['content/'+paperId+'-official-paper.json',release],
  ['content/'+paperId+'-official-review-policy.json',policy],
  ['content/'+paperId+'-preparation-placements.json',placements],
  [auditPath+'-review.json',review],
]) {
  const bytes = JSON.stringify(value,null,2)+'\n';
  if (process.argv.includes('--check')) assert.equal(fs.readFileSync(path,'utf8'),bytes,'Stale CSE release artifact '+path);
  else fs.writeFileSync(path,bytes);
}
console.log('CSE '+year+' CSAT: '+questions.length+' Series '+evidence.series+' slots, '+placements.length+' scored, '+contexts.size+' shared-context groups.');
