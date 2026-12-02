import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {formatPracticePrompt} from '../lib/practice-prompt.ts';

const read = path => JSON.parse(readFileSync(path,'utf8'));
const paper = read('content/cse-2019-gs-i-official-paper.json');
const ledger = read('content/audits/cse-2019-gs-i-review.json');
const {options:key} = read('content/audits/cse-2019-gs-i-key-transcriptions.json');
const worker = import('../dist/server/index.js');
const recipe = {version:5,paperKeys:['CSE:paper:2019'],count:'all',order:'newest',durationMinutes:120};

async function send(path,body){
  const {default:app}=await worker;
  const response=await app.fetch(new Request('http://localhost'+path,{
    method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body),
  }),{ASSETS:{fetch:async()=>new Response('',{status:404})}},{waitUntil(){},passThroughOnException(){}});
  assert.equal(response.status,path==='/api/practice-snapshots'?201:200);
  return response.json();
}

test('2019 GS preserves source identity and reproduces the six Series A matching tables',()=>{
  assert.deepEqual(paper.questions.map(q=>q.questionNumber),Array.from({length:100},(_,i)=>i+1));
  assert.deepEqual(paper.questions.map(q=>q.answer||'X'),key);
  assert.equal(Object.keys(paper.baselines).length,25);
  assert.equal(ledger.newSourceOccurrences,75);
  assert.deepEqual(ledger.withdrawn,[]);
  assert.equal(paper.questions[2].id,'cds-2019-2019-3');
  assert.equal(paper.questions[2].source.paper,'GS-I');
  const table=number=>formatPracticePrompt(paper.questions[number-1].promptLines).find(block=>block.kind==='data-table');
  assert.deepEqual([6,15,23,29,36,38].map(n=>table(n).rows.length),[3,3,3,3,5,5]);
  assert.deepEqual(table(6).headings,['','Movement/Organization','Leader']);
  assert.deepEqual(table(38).rows[3],['4.','Siachen','Nubra']);
  assert.equal(paper.baselines['cse-2019-gs-i-36'].beforeOptions.A,'1, 2 and 4');
  assert.equal(paper.questions[35].options.A,'1, 2 and 4 only');
  assert.equal(createHash('sha256').update(readFileSync('public'+paper.evidence.asset)).digest('hex'),paper.evidence.sha256);
});

test('2019 GS hides answers during practice and grades all 400 choices against the final key',async()=>{
  const snapshot = await send('/api/practice-snapshots',recipe);
  const eligible = paper.questions.filter(q=>q.answer);
  const ids = eligible.map(q=>q.id);
  const excluded = paper.questions.filter(q=>!q.answer).map(q=>q.id);
  const questionIds = [...ids,...excluded];
  assert.equal(snapshot.matchingCount,100);
  assert.deepEqual(snapshot.questions.map(q=>q.id),ids);
  assert.deepEqual((snapshot.sourceExclusions??[]).map(q=>q.questionNumber),[]);
  assert.ok(snapshot.questions.every(q=>q.exam==='CSE'&&q.year===2019&&q.paper==='GS-I'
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
