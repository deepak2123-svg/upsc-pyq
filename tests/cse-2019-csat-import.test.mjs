import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {printPromptLines} from '../lib/print-shared-context.ts';

const read = path=>JSON.parse(readFileSync(path,'utf8'));
const paper = read('content/cse-2019-csat-official-paper.json');
const key = read('content/audits/cse-2019-csat-key-transcriptions.json');
const ids = paper.questions.map(q=>q.id);
const question = number=>paper.questions[number-1];
const worker = import('../dist/server/index.js');
const recipe = {version:5,paperKeys:['CSE:csat:2019'],count:'all',order:'newest',durationMinutes:120};

async function request(path,body){
  const {default:app} = await worker;
  const response = await app.fetch(new Request('http://localhost'+path,{
    method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body),
  }),{ASSETS:{fetch:async()=>new Response('',{status:404})}},{waitUntil(){},passThroughOnException(){}});
  assert.equal(response.status,path==='/api/practice-snapshots'?201:200);
  return response.json();
}

test('2019 CSAT keeps the Series A reading passages, shared reasoning sets and printed notation',()=>{
  assert.deepEqual(paper.questions.map(q=>q.questionNumber),Array.from({length:80},(_,i)=>i+1));
  assert.ok(paper.questions.every(q=>q.source.bookletSeries==='A'&&q.source.answerStatus==='official-final'));
  assert.deepEqual(paper.questions.map(q=>q.answer),key.options);
  assert.deepEqual(key.transcriptions[1].columns.map(column=>column.length),[15,15,15,15,15,5]);
  assert.deepEqual(paper.evidence.droppedQuestions,[]);
  assert.equal(createHash('sha256').update(readFileSync('public'+paper.evidence.asset)).digest('hex'),paper.evidence.sha256);
  assert.deepEqual(question(22).source.originalPages,[13,15]);
  assert.deepEqual(question(41).source.originalPages,[23,25]);
  assert.deepEqual(question(64).source.originalPages,[35,37]);
  assert.deepEqual(question(79).source.originalPages,[43]);
  assert.match(question(80).sharedContext.promptLines.at(-1),/^S2 : Twice the weight/);
  assert.match(question(12).promptLines[0],/5\\\(\^\{\\mathrm\{th\}\}\\\)/);
  assert.equal(question(54).promptLines[1],'c_accaa_aa_bc_b');
  assert.deepEqual(question(68).options,{A:'JuLY',B:'jULy',C:'jUly',D:'jUlY'});
  assert.match(question(74).promptLines[0],/10#5@1\$5/);
  const shared=paper.questions.filter(q=>q.sharedContext);
  assert.equal(shared.length,35);
  assert.equal(new Set(shared.map(q=>q.sharedContext.id)).size,26);
  for(const [left,right] of [[1,2],[22,23],[24,25],[41,42],[63,64],[76,78],[79,80]]){
    const a=question(left),b=question(right);
    assert.deepEqual(a.sharedContext,b.sharedContext);
    assert.deepEqual(printPromptLines([b],true).get(b.id),b.promptLines);
    assert.equal(printPromptLines([a,b],true).get(b.id)[0],a.sharedContext.label+': see Question '+left+'.');
  }
});

test('2019 CSAT has no answer fields in practice and matches all 320 keyed outcomes',async()=>{
  const snapshot=await request('/api/practice-snapshots',recipe);
  assert.deepEqual(snapshot.questions.map(q=>q.id),ids);
  assert.ok(snapshot.questions.every(q=>q.paper==='GS-II'&&q.year===2019&&q.exam==='CSE'
    && !('answer' in q) && !('acceptedAnswers' in q) && !('explanation' in q)));
  assert.equal((snapshot.sourceExclusions??[]).length,0);
  const shuffled=await request('/api/practice-snapshots',{...recipe,order:'shuffle'});
  assert.deepEqual(shuffled.questions.map(q=>q.id).sort(),[...ids].sort());
  assert.deepEqual(shuffled.questions.find(q=>q.questionNumber===80).sharedContext,question(80).sharedContext);
  for(const option of 'ABCD'){
    const result=await request('/api/practice/grade',{questionIds:ids,answers:Object.fromEntries(ids.map(id=>[id,option]))});
    assert.equal(result.scored,80);
    assert.equal(result.excluded,0);
    for(const q of paper.questions){
      assert.equal(result.feedback[q.id].correct,q.answer===option,q.id);
      assert.equal(result.feedback[q.id].correctAnswer,q.answer,q.id);
    }
  }
});
