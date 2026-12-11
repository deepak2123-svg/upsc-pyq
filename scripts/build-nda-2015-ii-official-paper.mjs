import fs from 'node:fs';import crypto from 'node:crypto';import assert from 'node:assert/strict';
import {questions as rows,directions,reviewedUnderlined} from './nda-2015-ii-transcription.mjs';import {classifications} from './nda-2015-ii-classification.mjs';
const read=p=>JSON.parse(fs.readFileSync(p,'utf8')),hash=v=>crypto.createHash('sha256').update(typeof v==='string'||Buffer.isBuffer(v)?v:JSON.stringify(v)).digest('hex');
const slug=s=>s.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,''),output=(p,v)=>{const b=JSON.stringify(v,null,2)+'\n';if(process.argv.includes('--check'))assert.equal(fs.readFileSync(p,'utf8'),b,p);else fs.writeFileSync(p,b);};
const original={path:'C:/Users/iamdj/Documents/Book PYP/.tmp/full_reaudit_reference/NDA/2015-2_series_a.pdf',sha256:'80a9dea947218c693dbb82d7381af4f9f3d971cccf2ca340a5f2b81c89309583'};
const key=read('content/audits/nda-2015-ii-key-transcriptions.json');
const evidence={status:'official-final',issuer:key.issuer,releasedAt:null,retrievedAt:key.retrievedAt,url:key.url,asset:'/papers/nda-2015-ii-gat/official-final-key.pdf',sha256:key.sha256,page:1,series:'A',session:'II',subject:'GAT',totalQuestions:150,dropped:0,scored:150,authentication:key.authentication};
const raw=['content/question-bank.json','content/reviewed-prelims-imports.json'].flatMap(p=>read(p).questions),existing=raw.filter(q=>q.exam==='NDA'&&q.year===2015&&q.paper==='II'),registerPath='content/audits/nda-2015-ii-paper-register.json';
if(process.argv.includes('--establish')){assert.ok(!fs.existsSync(registerPath));assert.equal(hash(fs.readFileSync(original.path)),original.sha256);assert.equal(existing.length,25);output(registerPath,{paperId:'nda-2015-ii-gat',identity:{exam:'NDA',year:2015,session:'II',paper:'GAT',paperCode:'B-QGC-O-JBU',series:'A',language:'English',examDate:'2015-09-27',expected:150},original,pdfPageMapping:{pages:32,cover:32,english:'PDF/printed pages 1–5',partB:'PDF pages 6–28 (alternating English/Hindi leaves)'},key:evidence,rawBefore:existing.map(value=>({id:value.id,sha256:hash(value),value}))});console.log('Frozen 25 existing records.');process.exit(0);}
const register=read(registerPath);assert.equal(register.rawBefore.length,25);for(const b of register.rawBefore){assert.equal(hash(b.value),b.sha256);assert.equal(hash(raw.find(q=>q.id===b.id)),b.sha256);}
if(process.argv.includes('--source-check'))assert.equal(hash(fs.readFileSync(original.path)),original.sha256);assert.equal(hash(fs.readFileSync('public'+evidence.asset)),evidence.sha256);
const cells=key.firstPassColumns.flatMap(c=>c.split(' ')),second=Array(150);key.secondPassRows.forEach((r,i)=>r.split(' ').forEach((v,j)=>second[j*15+i]=v));assert.deepEqual(cells,second);assert.deepEqual(cells.flatMap((v,i)=>v==='X'?[i+1]:[]),[]);
const signoff=read('content/audits/nda-2015-ii-source-signoff.json');assert.equal(signoff.originalPdfSha256,original.sha256);assert.equal(signoff.keyPdfSha256,evidence.sha256);assert.deepEqual(signoff.reviewedQuestionNumbers,Array.from({length:150},(_,i)=>i+1));for(const file of ['scripts/nda-2015-ii-transcription.mjs','scripts/nda-2015-ii-classification.mjs'])assert.equal(hash(fs.readFileSync(file)),signoff.reviewedInputHashes[file]);
const registry=read('content/taxonomy/upsc-prelims-v2-draft.json'),nodes=new Map(registry.nodes.map(n=>[n.id,n])),paths=new Map(registry.nodes.filter(n=>n.kind==='subpart').map(n=>{const a=[];for(let c=n;c;c=nodes.get(c.parentId))a.unshift(c.label);return[a.join('/'),n.id];}));
const basePolicy={...read('content/question-review-policy.json'),...read('content/prelims-import-review-policy.json'),...read('content/prelims-material-source-repair-policy.json')},baselines={},policy={};
assert.deepEqual(rows.map(r=>r.number),Array.from({length:150},(_,i)=>i+1));
const restoration=read('content/audits/nda-2015-ii-source-restoration.json');
assert.deepEqual([restoration.paperId, restoration.sourcePdfSha256, restoration.keyPdfSha256], [register.paperId, original.sha256, evidence.sha256]);
assert.ok(restoration.sourceReview.first && restoration.sourceReview.second && restoration.sourceReview.first !== restoration.sourceReview.second);
const restoredByNumber = new Map(restoration.records.map(record => [record.number, record]));
assert.equal(restoredByNumber.size, restoration.records.length, 'Duplicate source restoration.');
const sourcePages=new Map(restoration.pageRanges.flatMap(([page,first,last])=>
 Array.from({length:last-first+1},(_,index)=>[first+index,page])));
assert.deepEqual([...sourcePages.keys()], rows.map(row=>row.number), 'Corrected page map must cover the complete printed paper.');

const questions=rows.map(row=>{
 const n=row.number, old=existing.find(q=>q.questionNumber===n), id=old?.id??`nda-2015-ii-${n}`;
 const correction=restoredByNumber.get(n), c=classifications[correction?.classificationFrom??n];
 assert.ok(c);
 if(old)baselines[id]={sha256:hash(old),answer:old.answer,reviewRevision:basePolicy[id]?.revision??0,contentRevision:basePolicy[id]?.contentRevision??0};
 const dir=directions.find(d=>n>=d.from&&n<=d.to);
 const previousContext=dir ? {id:`nda-2015-ii-context-${dir.from}-${dir.to}`,label:'Instructions',promptLines:[dir.text]} : undefined;
 const beforePrompt=[...(previousContext?.promptLines??[]),...row.promptLines];
 const beforeUnderlined=reviewedUnderlined[n]??row.underlined??[];
 const previousContentRevision=basePolicy[id]?.contentRevision??0;
 const page=sourcePages.get(n);
 if(correction){
  assert.deepEqual([correction.questionId,correction.printedPage],[id,page]);
  assert.deepEqual(correction.before,{sourceTextHash:hash(beforePrompt.join('\n')),optionsHash:hash(row.options),underlineHash:hash(beforeUnderlined),contentRevision:previousContentRevision},`Old source material changed at Q${n}.`);
 }
 const contextId=correction?.sharedContextId;
 if(contextId) assert.ok(restoration.contexts[contextId]);
 const sharedContext=contextId ? {id:contextId,...restoration.contexts[contextId]} : previousContext;
 const promptLines=contextId ? [...sharedContext.promptLines, ...correction.promptLines] : correction?.promptLines??beforePrompt;
 const sourceText=promptLines.join('\n'), options=correction?.options??row.options;
 const underlined=correction?.underlined??beforeUnderlined;
 assert.deepEqual(Object.keys(options),['A','B','C','D']);
 assert.ok(Object.values(options).every(value=>typeof value==='string'&&value.trim()),`Missing printed alternative at Q${n}.`);
 assert.ok(underlined.every(value=>sourceText.includes(value)),`Transcribed underlining changed at Q${n}.`);
 const [subject,head,chapter,subpart]=c.path.split('/');
 if(c.scope==='gs'||c.scope==='science')assert.ok(paths.has(c.path),c.path);
 const accepted=[cells[n-1]], status='official-final', material=correction?.material?1:0;
 policy[id]={...basePolicy[id],status,revision:(basePolicy[id]?.revision??0)+1+material,contentRevision:previousContentRevision+material,preparationScope:c.scope};
 const figure=correction?.figure;
 if(figure){
  assert.ok(figure.after && promptLines.includes(figure.after),`Missing printed figure anchor at Q${n}.`);
  assert.equal(hash(fs.readFileSync('public'+figure.asset)),figure.sha256,`Wrong original diagram at Q${n}.`);
 }
 const additional=[...new Set([...c.additional,...(old&&c.scope==='gs'&&old.taxonomyHead&&old.taxonomyChapter&&old.taxonomySubtopic?[[old.subject,old.taxonomyHead,old.taxonomyChapter,old.taxonomySubtopic].join('/')]:[])])];
 const additionalPaths=additional.map(p=>{
  if(c.scope==='gs'||c.scope==='science')assert.ok(paths.has(p),p);
  const [subject,head,chapter,subtopic]=p.split('/');
  return {subject,head,chapter,subtopic,taxonomyId:paths.get(p)??null};
 });
 return {...old,id,origin:'pyq',sourceTextLocked:true,sourceText,sourceTextHash:hash(sourceText),exam:'NDA',year:2015,paper:'II',questionNumber:n,
  subject,topic:chapter,subtopic:subpart,taxonomyHead:head,taxonomyChapter:chapter,taxonomySubtopic:subpart,taxonomyId:paths.get(c.path)??null,
  taxonomyVersion:registry.version,difficulty:old?.difficulty??'Moderate',promptLines,options,answer:accepted[0],
  explanation:`Official UPSC final key, Series A Q${n}: ${accepted[0]} (${options[accepted[0]]}).`,
  requiresFigure:Boolean(figure),figureKey:figure?.asset??null,figureAlt:figure?.alt??null,
  ...(figure?{figureAfter:figure.after}:{}),additionalPaths,preparationScope:c.scope,underlined,
  ...(correction?.boldItalic?{boldItalic:correction.boldItalic}:{}),...(sharedContext?{sharedContext}:{}),
  classificationTags:[n>=136?'Event-based':'Static'],
  source:{...old?.source,dataset:'Complete NDA II 2015 GAT, official final key',exam:'NDA',year:2015,paper:'II',questionNumber:n,
   originalPdf:original.path,originalPdfSha256:original.sha256,originalPage:page,originalPages:[page],printedPage:page,bookletSeries:'A',
   answerStatus:status,answerSource:evidence.url,keySha256:evidence.sha256,keyPage:1,officialAcceptedOptions:accepted,
   displayedAcceptedOptions:accepted,optionsReordered:false,classificationRationale:c.rationale,
   secondPass:correction?restoration.sourceReview.method:signoff.reviewerMethod,
   reviewedAt:correction?restoration.sourceReview.reviewedAt:'2026-11-03',
   ...(figure?{figureAsset:figure.asset,figureSha256:figure.sha256}:{}),
  },
 };
});
const placements=questions.filter(q=>q.preparationScope!=='gs').flatMap(q=>['NDA','CDS'].map(target=>{const preparationChapter=q.subject==='English'&&q.topic==='Sentence ordering'?'Sentence organisation':q.topic;return{questionId:q.id,target,status:'approved',subtopicId:`subtopic:${q.subject==='Science & Technology'?'science':slug(q.subject)}:${slug(q.taxonomyHead)}:${slug(preparationChapter)}:${slug(q.subtopic)}`,rationale:q.source.classificationRationale,secondPass:signoff.classificationMethod};}));
const sectionTotals=questions.reduce((a,q)=>(a[q.preparationScope]++,a),{english:0,science:0,gs:0});
const reconciliation={expected:150,newSourceOccurrences:125,reusedSourceOccurrences:25,duplicateAliases:0,awaitingReviewCount:0,dispositionCounts:{'official-final':150,'official-provisional':0,'reasoned-verified':0,withdrawn:0,duplicate:0,quarantined:0},eligibleUniqueQuestionCount:150,sectionTotals,correctedExistingKeys:[],materialHistoricalRepairs:restoration.records.filter(record=>record.material).map(record=>record.questionId)};
for(const [file,value] of [['content/nda-2015-ii-official-paper.json',{version:1,paperId:register.paperId,evidence,baselines,questions}],['content/nda-2015-ii-official-review-policy.json',policy],['content/nda-2015-ii-key-revisions.json',{}],['content/nda-2015-ii-preparation-placements.json',placements],['content/audits/nda-2015-ii-review.json',{paperId:register.paperId,register:registerPath,evidence,signoff,reconciliation,questionSlots:questions.map(q=>({number:q.questionNumber,canonicalQuestionId:q.id,accountingAction:baselines[q.id]?'reused':'new',disposition:q.source.answerStatus,reproduction:{approved:true,sourceTextHash:q.sourceTextHash,optionsHash:hash(q.options),sourcePages:q.source.originalPages,printedPage:q.source.printedPage},classification:{primary:classifications[restoredByNumber.get(q.questionNumber)?.classificationFrom??q.questionNumber].path,additional:q.additionalPaths,rationale:q.source.classificationRationale,secondPass:signoff.classificationMethod},answerEvidence:{...evidence,officialAcceptedOptions:q.source.officialAcceptedOptions,optionTexts:q.source.officialAcceptedOptions.map(a=>q.options[a])},revision:policy[q.id]}))}]])output(file,value);console.log(JSON.stringify(reconciliation));
