import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { questions as transcripts, directions, reviewedUnderlined, reviewedPromptLines } from './nda-2018-i-transcription.mjs';
import { classifications } from './nda-2018-i-classification.mjs';

const read = path => JSON.parse(readFileSync(path,'utf8'));
const sha256 = value => createHash('sha256').update(typeof value === 'string' || Buffer.isBuffer(value) ? value : JSON.stringify(value)).digest('hex');
const slug = value => value.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
const write = (path,data) => {
  const serialized = JSON.stringify(data,null,2)+'\n';
  if (process.argv.includes('--check')) assert.equal(readFileSync(path,'utf8'),serialized,path);
  else writeFileSync(path,serialized);
};
const original = { path:'C:/Users/iamdj/Documents/Book PYP/.tmp/full_reaudit_reference/NDA/2018-1_series_a.pdf',
  sha256:'658d6dbc2f4c7d11e09c2f68cced9fba06a4d65a8bbc6a691313561113053198' };
const paperId = 'nda-2018-i-gat';
const registerPath = 'content/audits/nda-2018-i-paper-register.json';
const key = read('content/audits/nda-2018-i-key-transcriptions.json');
const restoration = read('content/audits/nda-2018-i-source-restoration.json');
assert.deepEqual([restoration.paperId,restoration.sourcePdfSha256,restoration.keyPdfSha256],[paperId,original.sha256,key.sha256]);
assert.ok(restoration.sourceReview.first && restoration.sourceReview.second && restoration.sourceReview.first !== restoration.sourceReview.second);
const evidence = { status:'official-final',issuer:key.issuer,releasedAt:null,retrievedAt:key.retrievedAt,
  url:key.url,asset:`/papers/${paperId}/official-final-key.pdf`,sha256:key.sha256,page:1,series:'A',session:'I',subject:'GAT',
  totalQuestions:150,dropped:0,scored:150,authentication:key.authentication,issuerArchiveUrl:restoration.keyReview.issuerArchiveUrl };
const raw = ['content/question-bank.json','content/reviewed-prelims-imports.json'].flatMap(path=>read(path).questions);
const existing = raw.filter(question=>question.exam==='NDA'&&question.year===2018&&question.paper==='I');
if (process.argv.includes('--establish')) {
  assert.ok(!existsSync(registerPath));
  assert.equal(sha256(readFileSync(original.path)),original.sha256);
  assert.equal(existing.length,22);
  write(registerPath,{paperId,identity:{exam:'NDA',year:2018,session:'I',paper:'GAT',paperCode:'SRCY-U-ADN',series:'A',language:'English',examDate:'2018-04-22',expected:150},
    original:{...original,url:restoration.sourcePdfUrl},pdfPageMapping:{pages:48,cover:48,english:'Printed pages 2–9',partB:'English questions on printed odd pages 11–43'},
    key:evidence,rawBefore:existing.map(value=>({id:value.id,sha256:sha256(value),value}))});
  console.log('Frozen 22 existing records.');
  process.exit(0);
}

const register = read(registerPath);
assert.equal(register.rawBefore.length,22);
for (const before of register.rawBefore) {
  assert.equal(sha256(before.value),before.sha256);
  assert.equal(sha256(raw.find(question=>question.id===before.id)),before.sha256);
}
if (process.argv.includes('--source-check')) assert.equal(sha256(readFileSync(original.path)),original.sha256);
assert.equal(sha256(readFileSync('public'+evidence.asset)),evidence.sha256);
const slots = Array.from({length:150},(_,index)=>index+1);
const cells = key.firstPassColumns.flatMap(column=>column.split(' '));
const rows = key.secondPassRows.map(row=>row.split(' '));
assert.deepEqual(cells,key.firstPassColumns.flatMap((_,column)=>rows.map(row=>row[column])));
assert.deepEqual(restoration.keyReview.archivedVisualRows,key.secondPassRows);
assert.equal(cells.length,slots.length);
assert.ok(cells.every(cell=>/^[ABCD]$/.test(cell)));
const signoff = read('content/audits/nda-2018-i-source-signoff.json');
assert.deepEqual([signoff.originalPdfSha256,signoff.keyPdfSha256,signoff.reviewedQuestionNumbers],[original.sha256,evidence.sha256,slots]);
for (const file of ['scripts/nda-2018-i-transcription.mjs','scripts/nda-2018-i-classification.mjs']) {
  assert.equal(sha256(readFileSync(file)),signoff.reviewedInputHashes[file]);
}
assert.deepEqual(transcripts.map(row=>row.number),slots);
const sourcePages = new Map(restoration.pageRanges.flatMap(([page,first,last])=>
  Array.from({length:last-first+1},(_,index)=>[first+index,page])));
assert.deepEqual([...sourcePages.keys()],slots,'Every printed slot needs a checked source page.');
const corrections = new Map(restoration.records.map(row=>[row.number,row]));
assert.equal(corrections.size,restoration.records.length);

const registry = read('content/taxonomy/upsc-prelims-v2-draft.json');
const nodes = new Map(registry.nodes.map(node=>[node.id,node]));
const paths = new Map(registry.nodes.filter(node=>node.kind==='subpart').map(node=>{
  const ancestry=[];
  for (let parent=node;parent;parent=nodes.get(parent.parentId)) ancestry.unshift(parent.label);
  return [ancestry.join('/'),node.id];
}));
const basePolicy = {...read('content/question-review-policy.json'),...read('content/prelims-import-review-policy.json'),...read('content/prelims-material-source-repair-policy.json')};
const baselines = {};
const policy = {};
const status = 'official-final';
const questions = transcripts.map(row=>{
  const number = row.number;
  const old = existing.find(question=>question.questionNumber===number);
  const id = old?.id??`nda-2018-i-${number}`;
  const classification = classifications[number];
  assert.ok(classification);
  const previousRevision = basePolicy[id]?.revision??0;
  const previousContentRevision = basePolicy[id]?.contentRevision??0;
  if (old) baselines[id]={sha256:sha256(old),answer:old.answer,reviewRevision:previousRevision,contentRevision:previousContentRevision};
  const oldDirection = directions.find(direction=>number>=direction.from&&number<=direction.to);
  const formerPrompt = [...(oldDirection?[oldDirection.text]:[]),...(reviewedPromptLines[number]??row.promptLines)];
  const formerUnderlined = reviewedUnderlined[number]??row.underlined??[];
  const correction = corrections.get(number);
  const printedPage = sourcePages.get(number);
  if (correction) {
    assert.equal(correction.questionId,id);
    assert.equal(correction.printedPage??printedPage,printedPage);
    assert.deepEqual(correction.before,{sourceTextHash:sha256(formerPrompt.join('\n')),optionsHash:sha256(row.options),
      underlineHash:sha256(formerUnderlined),contentRevision:previousContentRevision},`Stale before-state at Q${number}.`);
  }
  const contextId = correction?.sharedContextId;
  const context = contextId ? restoration.contexts[contextId] : undefined;
  assert.ok(!contextId||context,`Missing context at Q${number}.`);
  const promptLines = context ? [...context.promptLines,...correction.promptLines] : correction?.promptLines??formerPrompt;
  const sourceText = promptLines.join('\n');
  const underlined = correction?.underlined??formerUnderlined;
  const options = correction?.options??row.options;
  assert.deepEqual(Object.keys(options),['A','B','C','D']);
  assert.ok(Object.values(options).every(option=>typeof option==='string'&&option.trim()));
  assert.ok(underlined.every(span=>sourceText.includes(span)),`Missing original underlining at Q${number}.`);
  const [subject,head,chapter,subpart] = classification.path.split('/');
  if (classification.scope==='gs'||classification.scope==='science') assert.ok(paths.has(classification.path),classification.path);
  const accepted = [cells[number-1]];
  const material = correction?.material?1:0;
  policy[id]={status,revision:previousRevision+1+material,contentRevision:previousContentRevision+material,preparationScope:classification.scope};
  const sourceOriginalPages = [...new Set([printedPage,...(context?.sourcePages??[])])].sort((a,b)=>a-b);
  const additionalPaths = classification.additional.map(path=>{
    if (classification.scope==='gs'||classification.scope==='science') assert.ok(paths.has(path),path);
    const [subject,head,chapter,subtopic] = path.split('/');
    return {subject,head,chapter,subtopic,taxonomyId:paths.get(path)??null};
  });
  return {...old,id,origin:'pyq',sourceTextLocked:true,sourceText,sourceTextHash:sha256(sourceText),exam:'NDA',year:2018,paper:'I',questionNumber:number,
    subject,topic:chapter,subtopic:subpart,taxonomyHead:head,taxonomyChapter:chapter,taxonomySubtopic:subpart,taxonomyId:paths.get(classification.path)??null,
    taxonomyVersion:registry.version,difficulty:old?.difficulty??'Moderate',promptLines,options,answer:accepted[0],
    explanation:`Official UPSC final key, Series A Q${number}: ${accepted[0]} (${options[accepted[0]]}).`,
    requiresFigure:false,figureKey:null,figureAlt:null,additionalPaths,preparationScope:classification.scope,underlined,
    ...(context?{sharedContext:{id:contextId,label:context.label,promptLines:context.promptLines}}:{}),
    classificationTags:[number>=136?'Event-based':'Static'],
    source:{...old?.source,dataset:'Complete NDA I 2018 GAT, official final key',exam:'NDA',year:2018,paper:'I',questionNumber:number,
      originalPdf:original.path,originalPdfUrl:restoration.sourcePdfUrl,originalPdfSha256:original.sha256,originalPage:printedPage,
      originalPages:sourceOriginalPages,printedPage,bookletSeries:'A',answerStatus:status,answerSource:evidence.url,
      keySha256:evidence.sha256,keyPage:1,officialAcceptedOptions:accepted,displayedAcceptedOptions:accepted,optionsReordered:false,
      ...(correction&&!material&&correction.before.sourceTextHash!==sha256(sourceText)
        ?{restoredFromSourceTextHash:correction.before.sourceTextHash}:{}),
      classificationRationale:classification.rationale,secondPass:restoration.sourceReview.method,reviewedAt:restoration.sourceReview.reviewedAt},
  };
});
assert.deepEqual(Object.keys(restoration.previousRecordHashes),questions.map(question=>question.id));
const placements = questions.filter(question=>question.preparationScope!=='gs').flatMap(question=>['NDA','CDS'].map(target=>({
  questionId:question.id,target,status:'approved',
  subtopicId:`subtopic:${question.subject==='Science & Technology'?'science':slug(question.subject)}:${slug(question.taxonomyHead)}:${slug(question.topic)}:${slug(question.subtopic)}`,
  rationale:question.source.classificationRationale,secondPass:signoff.classificationMethod,
})));
const sectionTotals = questions.reduce((counts,question)=>(counts[question.preparationScope]++,counts),{english:0,science:0,gs:0});
const reconciliation = {expected:150,newSourceOccurrences:128,reusedSourceOccurrences:22,duplicateAliases:0,awaitingReviewCount:0,
  dispositionCounts:{'official-final':150,'official-provisional':0,'reasoned-verified':0,withdrawn:0,duplicate:0,quarantined:0},
  eligibleUniqueQuestionCount:150,sectionTotals,correctedExistingKeys:[],
  materialHistoricalRepairs:restoration.records.filter(row=>row.material).map(row=>row.questionId),
  formerShiftedWrongKeySlots:restoration.outdatedEnglishNumbers};
const questionSlots = questions.map(question=>({number:question.questionNumber,canonicalQuestionId:question.id,
  accountingAction:baselines[question.id]?'reused':'new',disposition:question.source.answerStatus,
  reproduction:{approved:true,sourceTextHash:question.sourceTextHash,optionsHash:sha256(question.options),
    sourcePages:question.source.originalPages,printedPage:question.source.printedPage},
  classification:{primary:classifications[question.questionNumber].path,additional:question.additionalPaths,
    rationale:question.source.classificationRationale,secondPass:signoff.classificationMethod},
  answerEvidence:{...evidence,officialAcceptedOptions:question.source.officialAcceptedOptions,
    optionTexts:question.source.officialAcceptedOptions.map(option=>question.options[option])},revision:policy[question.id],
}));
for (const [path,value] of [
  ['content/nda-2018-i-official-paper.json',{version:1,paperId,evidence,baselines,questions}],
  ['content/nda-2018-i-official-review-policy.json',policy],
  ['content/nda-2018-i-key-revisions.json',{}],
  ['content/nda-2018-i-preparation-placements.json',placements],
  ['content/audits/nda-2018-i-review.json',{paperId,register:registerPath,sourceRestoration:'content/audits/nda-2018-i-source-restoration.json',
    evidence,signoff,reconciliation,questionSlots}],
]) write(path,value);
console.log(JSON.stringify(reconciliation));
