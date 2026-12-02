import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {formatPracticePrompt} from '../lib/practice-prompt.ts';

const read = path => JSON.parse(readFileSync(path,'utf8'));
const paper = read('content/cse-2017-gs-i-official-paper.json');
const ledger = read('content/audits/cse-2017-gs-i-review.json');
const {options:key} = read('content/audits/cse-2017-gs-i-key-transcriptions.json');
const worker = import('../dist/server/index.js');
const recipe = {version:5,paperKeys:['CSE:paper:2017'],count:'all',order:'newest',durationMinutes:120};

async function send(path,body){
  const {default:app}=await worker;
  const response=await app.fetch(new Request('http://localhost'+path,{
    method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body),
  }),{ASSETS:{fetch:async()=>new Response('',{status:404})}},{waitUntil(){},passThroughOnException(){}});
  assert.equal(response.status,path==='/api/practice-snapshots'?201:200);
  return response.json();
}

test('2017 GS preserves source identity and reproduces the three Series A matching sets',()=>{
  assert.deepEqual(paper.questions.map(q=>q.questionNumber),Array.from({length:100},(_,i)=>i+1));
  assert.deepEqual(paper.questions.map(q=>q.answer||'X'),key);
  assert.equal(Object.keys(paper.baselines).length,27);
  assert.equal(ledger.newSourceOccurrences,73);
  assert.deepEqual(ledger.withdrawn,[]);
  assert.equal(paper.questions[47].id,'cds-2017-2017-48');
  assert.equal(paper.questions[47].source.paper,'GS-I');
  const table=number=>formatPracticePrompt(paper.questions[number-1].promptLines).find(block=>block.kind==='data-table');
  assert.deepEqual([37,70,73].map(n=>table(n).rows.length),[3,3,3]);
  assert.deepEqual(table(70).headings,['','Traditions','Communities']);
  assert.deepEqual(table(73).rows[2],['3.','Chinese fast food','Monosodium glutamate']);
  assert.match(paper.questions[97].promptLines[0],/geographically closest/);
  assert.equal(paper.questions[97].sourceTextHash,paper.baselines['cse-2017-gs-i-98'].sourceTextHash);
  assert.equal(createHash('sha256').update(readFileSync('public'+paper.evidence.asset)).digest('hex'),paper.evidence.sha256);
});

test('2017 GS hides answers during practice and grades all 400 choices against the final key',async()=>{
  const snapshot = await send('/api/practice-snapshots',recipe);
  const eligible = paper.questions.filter(q=>q.answer);
  const ids = eligible.map(q=>q.id);
  const excluded = paper.questions.filter(q=>!q.answer).map(q=>q.id);
  const questionIds = [...ids,...excluded];
  assert.equal(snapshot.matchingCount,100);
  assert.deepEqual(snapshot.questions.map(q=>q.id),ids);
  assert.deepEqual((snapshot.sourceExclusions??[]).map(q=>q.questionNumber),[]);
  assert.ok(snapshot.questions.every(q=>q.exam==='CSE'&&q.year===2017&&q.paper==='GS-I'
    && !('answer' in q)&&!('acceptedAnswers' in q)&&!('explanation' in q)));
  const contentRevisions = Object.fromEntries(snapshot.questions.map(q=>[q.id,q.contentRevision]));
  for(const option of 'ABCD'){
    const result = await send('/api/practice/grade',{questionIds,contentRevisions,answers:Object.fromEntries(questionIds.map(id=>[id,option]))});
    assert.equal(result.scored,100);
    assert.equal(result.excluded,0);
    for(const q of eligible){
      assert.equal(result.feedback[q.id].correct,q.answer===option,q.id);
      assert.equal(result.feedback[q.id].correctAnswer,q.answer,q.id);
    }
    for(const id of excluded)assert.equal(result.feedback[id].correctAnswer,null,id);
  }
});
