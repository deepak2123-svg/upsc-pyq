import fs from 'node:fs';import crypto from 'node:crypto';import assert from 'node:assert/strict';
import {questions as rows,directions,reviewedUnderlined} from './nda-2018-ii-transcription.mjs';import {classifications} from './nda-2018-ii-classification.mjs';
import { restorationPath, restoreNda2018IIGatSource } from './restore-nda-2018-ii-gat-source.mjs';
const read=p=>JSON.parse(fs.readFileSync(p,'utf8')),hash=v=>crypto.createHash('sha256').update(typeof v==='string'||Buffer.isBuffer(v)?v:JSON.stringify(v)).digest('hex');
const slug=s=>s.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,''),output=(p,v)=>{const b=JSON.stringify(v,null,2)+'\n';if(process.argv.includes('--check'))assert.equal(fs.readFileSync(p,'utf8'),b,p);else fs.writeFileSync(p,b);};
const original={path:'C:/Users/iamdj/Documents/Book PYP/.tmp/full_reaudit_reference/NDA/2018-2_series_a.pdf',sha256:'388d61af120f621257831f15c708378e0e1665e54a5c149db85c6b9ebf5c4cf7'};
const key=read('content/audits/nda-2018-ii-key-transcriptions.json');
const evidence={status:'official-final',issuer:key.issuer,releasedAt:null,retrievedAt:key.retrievedAt,url:key.url,asset:'/papers/nda-2018-ii-gat/official-final-key.pdf',sha256:key.sha256,page:1,series:'A',session:'II',subject:'GAT',totalQuestions:150,dropped:0,scored:150,authentication:key.authentication};
const raw=['content/question-bank.json','content/reviewed-prelims-imports.json'].flatMap(p=>read(p).questions),existing=raw.filter(q=>q.exam==='NDA'&&q.year===2018&&q.paper==='II'),registerPath='content/audits/nda-2018-ii-paper-register.json';
if(process.argv.includes('--establish')){assert.ok(!fs.existsSync(registerPath));assert.equal(hash(fs.readFileSync(original.path)),original.sha256);assert.equal(existing.length,21);output(registerPath,{paperId:'nda-2018-ii-gat',identity:{exam:'NDA',year:2018,session:'II',paper:'GAT',paperCode:'YPL-U-AVJ',series:'A',language:'English',examDate:'2018-09-09',expected:150},original,pdfPageMapping:{pages:48,cover:48,english:'PDF/printed pages 2–11',partB:'English questions on printed odd pages 13–43'},key:evidence,rawBefore:existing.map(value=>({id:value.id,sha256:hash(value),value}))});console.log('Frozen 21 existing records.');process.exit(0);}
const register=read(registerPath);assert.equal(register.rawBefore.length,21);for(const b of register.rawBefore){assert.equal(hash(b.value),b.sha256);assert.equal(hash(raw.find(q=>q.id===b.id)),b.sha256);}
if(process.argv.includes('--source-check'))assert.equal(hash(fs.readFileSync(original.path)),original.sha256);assert.equal(hash(fs.readFileSync('public'+evidence.asset)),evidence.sha256);
const cells=key.firstPassColumns.flatMap(c=>c.split(' ')),second=Array(150);key.secondPassRows.forEach((r,i)=>r.split(' ').forEach((v,j)=>second[j*15+i]=v));assert.deepEqual(cells,second);assert.deepEqual(cells.flatMap((v,i)=>v==='X'?[i+1]:[]),[]);
const signoff=read('content/audits/nda-2018-ii-source-signoff.json');assert.equal(signoff.originalPdfSha256,original.sha256);assert.equal(signoff.keyPdfSha256,evidence.sha256);assert.deepEqual(signoff.reviewedQuestionNumbers,Array.from({length:150},(_,i)=>i+1));for(const file of ['scripts/nda-2018-ii-transcription.mjs','scripts/nda-2018-ii-classification.mjs'])assert.equal(hash(fs.readFileSync(file)),signoff.reviewedInputHashes[file]);
const registry=read('content/taxonomy/upsc-prelims-v2-draft.json'),nodes=new Map(registry.nodes.map(n=>[n.id,n])),paths=new Map(registry.nodes.filter(n=>n.kind==='subpart').map(n=>{const a=[];for(let c=n;c;c=nodes.get(c.parentId))a.unshift(c.label);return[a.join('/'),n.id];}));
const basePolicy={...read('content/question-review-policy.json'),...read('content/prelims-import-review-policy.json'),...read('content/prelims-material-source-repair-policy.json')},baselines={},policy={};
assert.deepEqual(rows.map(r=>r.number),Array.from({length:150},(_,i)=>i+1));
const previousQuestions=rows.map(row=>{const n=row.number,c=classifications[n],old=existing.find(q=>q.questionNumber===n),id=old?.id??`nda-2018-ii-${n}`;assert.ok(c);if(old)baselines[id]={sha256:hash(old),answer:old.answer,reviewRevision:basePolicy[id]?.revision??0,contentRevision:basePolicy[id]?.contentRevision??0};
 const dir=directions.find(d=>n>=d.from&&n<=d.to),context=dir?[dir.text]:[],promptLines=[...context,...row.promptLines],sourceText=promptLines.join('\n'),[subject,head,chapter,subpart]=c.path.split('/');if(c.scope==='gs'||c.scope==='science')assert.ok(paths.has(c.path),c.path);const accepted=[cells[n-1]],status='official-final';policy[id]={status,revision:(basePolicy[id]?.revision??0)+1,contentRevision:basePolicy[id]?.contentRevision??0,preparationScope:c.scope};const figure=n===88?{asset:'/figures/nda-2018-ii-q88.png',alt:'Circuit of four equal resistors R connected between points A and B.',sha256:'e487b65497210d7d58182427b0de4ef19ab0a3533ee074b4bb4687a75d3391a6'}:n===93?{asset:'/figures/nda-2018-ii-q93.png',alt:'Current-voltage graph for three linear resistors labelled 1, 2 and 3.',sha256:'76fd93ebaf765d969d778125f08618e1f87bab1ea4f7a521f285aa2833ed54b2'}:null;
 return{...old,id,origin:'pyq',sourceTextLocked:true,sourceText,sourceTextHash:hash(sourceText),exam:'NDA',year:2018,paper:'II',questionNumber:n,subject,topic:chapter,subtopic:subpart,taxonomyHead:head,taxonomyChapter:chapter,taxonomySubtopic:subpart,taxonomyId:paths.get(c.path)??null,taxonomyVersion:registry.version,difficulty:old?.difficulty??'Moderate',promptLines,options:row.options,answer:accepted[0],explanation:`Official UPSC final key, Series A Q${n}: ${accepted[0]} (${row.options[accepted[0]]}).`,requiresFigure:Boolean(figure),figureKey:figure?.asset??null,figureAlt:figure?.alt??null,additionalPaths:c.additional.map(p=>{if(c.scope==='gs'||c.scope==='science')assert.ok(paths.has(p),p);const [subject,head,chapter,subtopic]=p.split('/');return{subject,head,chapter,subtopic,taxonomyId:paths.get(p)??null};}),preparationScope:c.scope,underlined:reviewedUnderlined[n]??row.underlined??[],...(dir?{sharedContext:{id:`nda-2018-ii-context-${dir.from}-${dir.to}`,label:'Instructions',promptLines:context}}:{}),classificationTags:[n>=136?'Event-based':'Static'],source:{...old?.source,dataset:'Complete NDA II 2018 GAT, official final key',exam:'NDA',year:2018,paper:'II',questionNumber:n,originalPdf:original.path,originalPdfSha256:original.sha256,originalPage:row.page,originalPages:[row.page],printedPage:row.page,bookletSeries:'A',answerStatus:status,answerSource:evidence.url,keySha256:evidence.sha256,keyPage:1,officialAcceptedOptions:accepted,displayedAcceptedOptions:accepted,optionsReordered:false,classificationRationale:c.rationale,secondPass:signoff.reviewerMethod,reviewedAt:'2026-10-30',...(figure?{figureAsset:figure.asset,figureSha256:figure.sha256}:{})}};});
const restoration = read(restorationPath);
const questions = restoreNda2018IIGatSource(previousQuestions, policy, evidence, original, key, restoration);
evidence.issuerArchiveUrl = restoration.keyReview.issuerArchiveUrl;
const placements=questions.filter(q=>q.preparationScope!=='gs').flatMap(q=>['NDA','CDS'].map(target=>({questionId:q.id,target,status:'approved',subtopicId:`subtopic:${q.subject==='Science & Technology'?'science':slug(q.subject)}:${slug(q.taxonomyHead)}:${slug(q.topic)}:${slug(q.subtopic)}`,rationale:q.source.classificationRationale,secondPass:signoff.classificationMethod})));
const sectionTotals=questions.reduce((a,q)=>(a[q.preparationScope]++,a),{english:0,science:0,gs:0});
const reconciliation={expected:150,newSourceOccurrences:129,reusedSourceOccurrences:21,duplicateAliases:0,awaitingReviewCount:0,dispositionCounts:{'official-final':150,'official-provisional':0,'reasoned-verified':0,withdrawn:0,duplicate:0,quarantined:0},eligibleUniqueQuestionCount:150,sectionTotals,correctedExistingKeys:[],materialHistoricalRepairs:restoration.records.filter(row=>row.material).map(row=>row.questionId)};
const questionSlots = questions.map(question => ({
  number: question.questionNumber,
  canonicalQuestionId: question.id,
  accountingAction: baselines[question.id] ? 'reused' : 'new',
  disposition: question.source.answerStatus,
  reproduction: {
    approved: true, sourceTextHash: question.sourceTextHash, optionsHash: hash(question.options),
    sourcePages: question.source.originalPages, printedPage: question.source.printedPage,
    ...(question.sharedContext ? { sharedContextHash: hash(question.sharedContext) } : {}),
    ...(question.figureKey ? { figureAsset: question.figureKey, figureSha256: question.source.figureSha256 } : {}),
  },
  classification: {
    primary: classifications[question.questionNumber].path, additional: question.additionalPaths,
    rationale: question.source.classificationRationale, secondPass: signoff.classificationMethod,
  },
  answerEvidence: { ...evidence, officialAcceptedOptions: question.source.officialAcceptedOptions,
    optionTexts: question.source.officialAcceptedOptions.map(option => question.options[option]) },
  revision: policy[question.id],
}));
for (const [file, value] of [
  ['content/nda-2018-ii-official-paper.json', { version: 1, paperId: register.paperId, evidence, baselines, questions }],
  ['content/nda-2018-ii-official-review-policy.json', policy],
  ['content/nda-2018-ii-key-revisions.json', {}],
  ['content/nda-2018-ii-preparation-placements.json', placements],
  ['content/audits/nda-2018-ii-review.json', { paperId: register.paperId, register: registerPath, sourceRestoration: restorationPath,
    evidence, signoff, reconciliation, questionSlots }],
]) output(file, value);
console.log(JSON.stringify(reconciliation));
