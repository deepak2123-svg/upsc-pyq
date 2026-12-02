import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {formatPracticePrompt} from '../lib/practice-prompt.ts';
import {printPromptLines} from '../lib/print-shared-context.ts';

const read = path=>JSON.parse(readFileSync(path,'utf8'));
const paper = read('content/cse-2020-csat-official-paper.json');
const key = read('content/audits/cse-2020-csat-key-transcriptions.json');
const ids = paper.questions.map(q=>q.id);
const question = number=>paper.questions[number-1];
const worker = import('../dist/server/index.js');
const recipe = {version:5,paperKeys:['CSE:csat:2020'],count:'all',order:'newest',durationMinutes:120};

async function request(path,body){
  const {default:app} = await worker;
  const response = await app.fetch(new Request('http://localhost'+path,{
    method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body),
  }),{ASSETS:{fetch:async()=>new Response('',{status:404})}},{waitUntil(){},passThroughOnException(){}});
  assert.equal(response.status,path==='/api/practice-snapshots'?201:200);
  return response.json();
}

test('2020 CSAT keeps the cross-page Series A passages, numbered slots and table cells',()=>{
  assert.deepEqual(paper.questions.map(q=>q.questionNumber),Array.from({length:80},(_,i)=>i+1));
  assert.ok(paper.questions.every(q=>q.source.bookletSeries==='A'&&q.source.answerStatus==='official-final'));
  assert.deepEqual(paper.questions.map(q=>q.answer),key.options);
  assert.deepEqual(key.transcriptions[1].columns.map(column=>column.length),[30,30,20]);
  assert.deepEqual(paper.evidence.droppedQuestions,[]);
  assert.equal(createHash('sha256').update(readFileSync('public'+paper.evidence.asset)).digest('hex'),paper.evidence.sha256);
  const table=number=>formatPracticePrompt(question(number).promptLines).find(block=>block.kind==='data-table');
  assert.deepEqual(table(18).rows.at(-1),['Overall average marks','8·8','x']);
  assert.deepEqual(table(52).rows[5],['1961–1971','41·1','18·9']);
  assert.match(question(11).promptLines[1],/⊗/);
  assert.match(question(50).options.C,/\^\{-4\}/);
  assert.deepEqual(question(22).source.originalPages,[13,15]);
  assert.deepEqual(question(27).source.originalPages,[13,17,19]);
  assert.deepEqual(question(66).source.originalPages,[37,39,41]);
  assert.match(question(66).sharedContext.promptLines.at(-1),/religion alone\.$/);
  const shared=paper.questions.filter(q=>q.sharedContext);
  assert.equal(shared.length,25);
  assert.equal(new Set(shared.map(q=>q.sharedContext.id)).size,20);
  for(const [left,right] of [[5,6],[24,25],[26,27],[45,46],[62,63]]){
    const a=question(left),b=question(right);
    assert.deepEqual(a.sharedContext,b.sharedContext);
    assert.deepEqual(printPromptLines([b],true).get(b.id),b.promptLines);
    assert.equal(printPromptLines([a,b],true).get(b.id)[0],a.sharedContext.label+': see Question '+left+'.');
  }
});

test('2020 CSAT has no answer fields in practice and matches all 320 keyed outcomes',async()=>{
  const snapshot=await request('/api/practice-snapshots',recipe);
  assert.deepEqual(snapshot.questions.map(q=>q.id),ids);
  assert.ok(snapshot.questions.every(q=>q.paper==='GS-II'&&q.year===2020&&q.exam==='CSE'
    && !('answer' in q) && !('acceptedAnswers' in q) && !('explanation' in q)));
  assert.equal((snapshot.sourceExclusions??[]).length,0);
  const shuffled=await request('/api/practice-snapshots',{...recipe,order:'shuffle'});
  assert.deepEqual(shuffled.questions.map(q=>q.id).sort(),[...ids].sort());
  assert.deepEqual(shuffled.questions.find(q=>q.questionNumber===27).sharedContext,question(27).sharedContext);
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
