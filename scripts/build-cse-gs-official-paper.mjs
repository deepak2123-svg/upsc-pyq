import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';

const year = Number(process.argv[2]);
assert.ok(Number.isInteger(year) && year >= 2013, 'Supply the CSE Prelims examination year.');
const paperId = 'cse-'+year+'-gs-i';
const audit = 'content/audits/'+paperId;
const draftPath = 'content/staging/'+paperId+'-review-draft.json';
const read = path => JSON.parse(fs.readFileSync(path,'utf8'));
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const recordHash = record => hash(JSON.stringify(record));
const register = read(audit+'-paper-register.json');
const draft = read(draftPath);
const signoff = read(audit+'-source-signoff.json');
const key = read(audit+'-key-transcriptions.json');
const source = register.sourceIdentity;
const keyDocument = register.officialKeyDocuments[0];
const evidence = {
  status:keyDocument.type, series:source.bookletSeries, url:keyDocument.sourceUrl,
  asset:'/papers/'+paperId+'/official-'+(keyDocument.type==='official-final'?'final':'provisional')+'-key.pdf',
  sha256:keyDocument.downloadedSha256, droppedQuestions:keyDocument.droppedQuestions,
  ...(keyDocument.archiveVerifiedBy?.length && {archived:true}),
};
assert.ok(['official-final','official-provisional'].includes(evidence.status));
assert.ok([register.paperId,draft.paperId,signoff.paperId,key.paperId].every(id=>id===paperId));
assert.deepEqual([source.exam,source.year,source.paperNumber,source.session],['CSE',year,'I','Prelims']);
assert.equal(key.series,source.bookletSeries);
const expected = Array.from({length:keyDocument.expected},(_,i)=>i+1);
assert.deepEqual(register.expectedQuestionNumbers,expected);
assert.deepEqual(register.printedQuestionSlots.map(slot=>slot.number),expected);
assert.deepEqual(draft.records.map(question=>question.number),expected);
assert.deepEqual(signoff.reviewedNumbers,expected);
assert.equal(signoff.questionPaperSha256,source.originalPdfSha256);
assert.equal(signoff.reviewedDraftSha256,hash(fs.readFileSync(draftPath)));
assert.equal(signoff.keyPdfSha256,evidence.sha256);
assert.equal(key.keyPdfSha256,evidence.sha256);
assert.equal(hash(fs.readFileSync('public'+evidence.asset)),evidence.sha256);
const [rows,cols] = key.transcriptions;
assert.deepEqual(Array.from({length:cols.columns.length},(_,i)=>rows.rows.filter(row=>row.length>i).map(row=>row[i])).flat(),key.options);
assert.deepEqual(cols.columns.flatMap(col=>[...col]),key.options);
assert.equal(key.options.length,expected.length);
assert.ok(key.options.every(option=>/^[A-DX]$/.test(option)));
assert.deepEqual(expected.filter(n=>key.options[n-1]==='X'),evidence.droppedQuestions);
assert.equal(keyDocument.scored,expected.length-evidence.droppedQuestions.length);
const keyAnnotations = new Map((key.annotations ?? []).map(annotation=>[annotation.questionNumber,annotation]));
for (const [number,annotation] of keyAnnotations) {
  assert.ok(expected.includes(number));
  assert.equal(annotation.rawCell,key.options[number-1]+annotation.mark);
}

const displayRestorationPath = audit+'-display-restoration.json';
const displayRestorations = new Map();
if (fs.existsSync(displayRestorationPath)) {
  const restoration = read(displayRestorationPath);
  assert.deepEqual([restoration.paperId,restoration.originalPdfSha256,restoration.keyPdfSha256],
    [paperId,source.originalPdfSha256,evidence.sha256]);
  assert.equal(restoration.reviewers.length,2);
  assert.equal(new Set(restoration.reviewers.map(reviewer=>reviewer.id)).size,2);
  for (const reviewer of restoration.reviewers) {
    assert.ok(reviewer.id?.trim() && reviewer.method?.trim() && reviewer.reviewedAt?.trim());
    assert.match(reviewer.evidenceSha256,/^[a-f0-9]{64}$/);
    assert.deepEqual(reviewer.reviewedNumbers,expected);
  }
  const [columnReview,rowReview] = restoration.reviewers;
  assert.deepEqual(columnReview.keyColumns.flatMap(column=>[...column]),key.options);
  const rowCells = rowReview.keyRows.flatMap(row=>row.split(' ')).map(reference=>{
    const match = reference.match(/^(\d+)([A-DX])$/);
    assert.ok(match,'Malformed reviewed key cell: '+reference);
    return [Number(match[1]),match[2]];
  }).sort(([a],[b])=>a-b);
  assert.deepEqual(rowCells,expected.map(number=>[number,key.options[number-1]]));
  for (const correction of restoration.records) {
    assert.ok(expected.includes(correction.number) && !displayRestorations.has(correction.number));
    displayRestorations.set(correction.number,correction);
  }
}

const registry = read('content/taxonomy/upsc-prelims-v2-draft.json');
const taxonomy = new Map(registry.nodes.map(node=>[node.id,node]));
function placement(id) {
  const leaf=taxonomy.get(id);
  const chapter=taxonomy.get(leaf?.parentId);
  const section=taxonomy.get(chapter?.parentId);
  const subject=taxonomy.get(section?.parentId);
  assert.equal(leaf?.kind,'subpart',id);
  assert.equal(chapter?.kind,'chapter',id);
  assert.equal(section?.kind,'section',id);
  assert.equal(subject?.kind,'subject',id);
  return {subject:subject.label,head:section.label,chapter:chapter.label,subtopic:leaf.label,taxonomyId:id};
}
function economicMirror(id) {
  const common='syllabus:current-affairs/economy-development/';
  const economy='syllabus:economy/current-affairs/';
  if(id.startsWith(common))return id.replace(common,economy);
  if(id.startsWith(economy))return id.replace(economy,common);
  return null;
}

const importPolicy = read('content/prelims-import-review-policy.json');
const approvedImportStatuses = new Set(['official-final', 'official-provisional', 'reasoned-verified']);
const approvedImports = read('content/reviewed-prelims-imports.json').questions.filter(
  question => approvedImportStatuses.has(importPolicy[question.id]?.status),
);
const oldBank = new Map([...read('content/question-bank.json').questions, ...approvedImports].map(question=>[question.id,question]));
const oldPolicy = {
  ...read('content/question-review-policy.json'),
  ...importPolicy,
  ...read('content/prelims-question-alias-policy.json'),
  ...read('content/prelims-material-source-repair-policy.json'),
};
const reproductionOverrides = read('content/prelims-reproduction-overrides.json');
const materialSourceRepairs = read('content/prelims-material-source-repairs.json');
const policy = {}, baselines = {};
for(const alias of register.duplicateAliases) {
  const previous=oldBank.get(alias.aliasId);
  assert.equal(recordHash(previous),alias.expectedBeforeRecordHash,alias.aliasId);
  assert.equal(previous.source.answerStatus,'duplicate',alias.aliasId);
  policy[alias.aliasId]={status:'duplicate',revision:(oldPolicy[alias.aliasId]?.revision??0)+1,
    contentRevision:oldPolicy[alias.aliasId]?.contentRevision??0,preparationScope:'gs',
    ...(alias.sourceCorrection&&{sourceCorrection:alias.sourceCorrection})};
}
const questions = draft.records.map((record,index)=>{
  const {number,candidateId:id,sourcePages} = record;
  const {promptLines:signedPromptLines,options}=record.reproduction;
  const displayRestoration=displayRestorations.get(number);
  const {primaryId,additionalIds,rationale,tags,secondPass}=record.classification;
  const slot=register.printedQuestionSlots[index];
  assert.equal(slot.canonicalId,id);
  assert.equal(slot.accountingAction,record.reconciliation.candidateAction);
  assert.ok(sourcePages.includes(slot.pdfStartingPage));
  assert.deepEqual(Object.keys(options),['A','B','C','D']);
  assert.ok(signedPromptLines.length&&signedPromptLines.every(Boolean)&&Object.values(options).every(Boolean),id);
  assert.equal(secondPass.status,'approved',id);
  const primary=placement(primaryId);
  const mirrors=[primaryId,...additionalIds].map(economicMirror).filter(Boolean);
  const paths=[...new Set([...additionalIds,...mirrors])].filter(id=>id!==primaryId).map(placement);
  const previous=oldBank.get(id);
  const {reproductionRepair,sourceNumberCorrection,answerKeyCorrection}=record.reconciliation;
  assert.equal(Boolean(previous),slot.accountingAction==='reuse',id);
  const dropped=evidence.droppedQuestions.includes(number);
  const answer=dropped?'':key.options[index];
  const status=dropped?'withdrawn':evidence.status;
  assert.equal(slot.disposition,status,id);
  if(previous) {
    assert.equal(recordHash(previous),record.reconciliation.expectedBeforeRecordHash,id);
    assert.deepEqual([previous.exam,previous.year,previous.paper],['CSE',year,'GS-I']);
    if(sourceNumberCorrection) {
      assert.equal(sourceNumberCorrection.legacyNumber,previous.questionNumber,id);
      assert.equal(sourceNumberCorrection.printedNumber,number,id);
      assert.notEqual(previous.questionNumber,number,id);
      assert.ok(sourceNumberCorrection.reason.trim(),id);
    } else assert.equal(previous.questionNumber,number,id);
    baselines[id]={recordHash:recordHash(previous),sourceTextHash:previous.sourceTextHash,
      answer:previous.answer,...(reproductionRepair&&{beforeOptions:previous.options}),
      ...(sourceNumberCorrection&&{beforePrintedNumber:previous.questionNumber})};
  }
  if(answerKeyCorrection) {
    assert.equal(previous.answer,answerKeyCorrection.before,id);
    assert.equal(answer,answerKeyCorrection.official,id);
    assert.notEqual(previous.answer,answer,id);
    assert.deepEqual(previous.options,options,id);
    assert.ok(answerKeyCorrection.reason.trim(),id);
  }
  if(reproductionRepair) {
    const {option,oldText,officialText,acceptedOptionUnchanged}=reproductionRepair;
    assert.equal(previous.options[option],oldText,id);
    assert.equal(options[option],officialText,id);
    assert.equal(previous.answer,acceptedOptionUnchanged,id);
    assert.equal(answer,acceptedOptionUnchanged,id);
  }
  const reviewedSource=materialSourceRepairs[id]??reproductionOverrides[id]??previous;
  const sourceText=reviewedSource?.sourceText??signedPromptLines.join('\n');
  const sourceTextHash=reviewedSource?.sourceTextHash??hash(sourceText);
  let promptLines=signedPromptLines;
  if (displayRestoration) {
    assert.deepEqual([displayRestoration.questionId,displayRestoration.originalPage,displayRestoration.expectedSourceTextHash,
      displayRestoration.expectedPromptHash,displayRestoration.expectedOptionsHash],
      [id,sourcePages[0],sourceTextHash,recordHash(signedPromptLines),recordHash(options)],'Stale display reproduction at '+id);
    const {edits}=displayRestoration;
    assert.ok(edits.length && new Set(edits.map(edit=>edit.lineIndex)).size===edits.length,id);
    promptLines=[...signedPromptLines];
    for (const {lineIndex,before,after} of edits) {
      assert.ok(Number.isInteger(lineIndex) && lineIndex>=0 && lineIndex<signedPromptLines.length,id);
      assert.equal(signedPromptLines[lineIndex],before,id);
      assert.ok(typeof after==='string' && after.trim() && after!==before,id);
      promptLines[lineIndex]=after;
    }
  }
  policy[id]={status,revision:(oldPolicy[id]?.revision??0)+1,
    contentRevision:(oldPolicy[id]?.contentRevision??0)+Number(Boolean(reproductionRepair)),preparationScope:'gs',
    ...(oldPolicy[id]?.sourceCorrection&&{sourceCorrection:oldPolicy[id].sourceCorrection}),
    ...(sourceNumberCorrection&&{sourceCorrection:{exam:'CSE',year,paper:'GS-I',questionNumber:number}})};
  return {
    id,origin:'pyq',sourceTextLocked:true,sourceText,sourceTextHash,
    exam:'CSE',year,paper:'GS-I',questionNumber:number,preparationScope:'gs',
    subject:primary.subject,topic:primary.chapter,subtopic:primary.subtopic,taxonomyHead:primary.head,
    taxonomyChapter:primary.chapter,taxonomySubtopic:primary.subtopic,taxonomyId:primaryId,
    taxonomyVersion:registry.version,additionalPaths:paths,difficulty:previous?.difficulty??'Moderate',classificationTags:tags,
    promptLines,options,answer,acceptedAnswers:dropped?[]:[answer],
    explanation:dropped?'UPSC dropped this question from scoring in the Series '+evidence.series+' key.'
      : 'UPSC’s '+(status==='official-final'?'final':'provisional')+' key accepts option '+answer+' for Series '+evidence.series+' question '+number+'.',
    requiresFigure:false,figureKey:null,figureAlt:null,
    source:{
      exam:'CSE',year,session:'Prelims',paper:'GS-I',questionNumber:number,bookletSeries:source.bookletSeries,
      bookletCode:source.bookletCode,examinationDate:source.examinationDate,questionPaperUrl:source.originalPdfUrl,
      originalPdf:source.originalPdfUrl,originalPdfSha256:source.originalPdfSha256,originalPage:sourcePages[0],originalPages:sourcePages,
      answerStatus:status,answerSource:evidence.asset,keySha256:evidence.sha256,keyPage:key.keyPage,
      officialAcceptedOptions:dropped?[]:[answer],displayedAcceptedOptions:dropped?[]:[answer],
      optionsReordered:false,...(dropped&&{officialDropMarker:'X'}),classificationRationale:rationale,reviewedAt:signoff.reviewedAt,
      ...(sourceNumberCorrection&&{sourceNumberCorrection}),...(answerKeyCorrection&&{answerKeyCorrection}),
    },
  };
});
assert.equal(new Set(questions.map(question=>question.id)).size,expected.length);
assert.equal(Object.keys(baselines).length,register.reconciliation.reused);
assert.equal(questions.length-Object.keys(baselines).length,register.reconciliation.new);
const release={version:1,paperId,source,evidence,baselines,questions};
const review={
  paperId,sourceRegister:audit+'-paper-register.json',reviewSignoff:audit+'-source-signoff.json',
  expected:expected.length,reusedSourceOccurrences:register.reconciliation.reused,newSourceOccurrences:register.reconciliation.new,
  eligible:keyDocument.scored,withdrawn:evidence.droppedQuestions,unresolved:[],duplicateAliases:register.duplicateAliases,
  questionSlots:questions.map((question,index)=>({
    printedQuestionNumber:question.questionNumber,canonicalQuestionId:question.id,sourcePages:question.source.originalPages,
    accountingAction:register.printedQuestionSlots[index].accountingAction,disposition:policy[question.id].status,
    reproduction:{sourceTextHash:question.sourceTextHash,optionsHash:recordHash(question.options),
      ...draft.records[index].reconciliation.reproductionRepair,
      ...(displayRestorations.has(question.questionNumber)&&{displayRestoration:displayRestorationPath,
        promptLinesHash:recordHash(question.promptLines)}),
    ...(question.source.sourceNumberCorrection&&{sourceNumberCorrection:question.source.sourceNumberCorrection})},
    classification:draft.records[index].classification,
    answerEvidence:{keyPage:key.keyPage,keyCell:key.options[index],acceptedOptions:question.acceptedAnswers,
      ...(keyAnnotations.has(question.questionNumber)&&{cellAnnotation:keyAnnotations.get(question.questionNumber)}),
      displayedOptionText:question.options[question.answer]??null,...(question.source.answerKeyCorrection&&{correction:question.source.answerKeyCorrection})},
  })),
};
for(const [path,data] of [
  ['content/'+paperId+'-official-paper.json',release],
  ['content/'+paperId+'-official-review-policy.json',policy],
  [audit+'-review.json',review],
]) {
  const bytes=JSON.stringify(data,null,2)+'\n';
  if(process.argv.includes('--check'))assert.equal(fs.readFileSync(path,'utf8'),bytes,'Stale release artifact '+path);
  else fs.writeFileSync(path,bytes);
}
console.log('CSE '+year+' GS Paper I: '+expected.length+' source slots, '+keyDocument.scored+' scored, '+register.reconciliation.reused+' preserved canonical IDs.');
