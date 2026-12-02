import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {formatPracticePrompt} from '../lib/practice-prompt.ts';

const read = path => JSON.parse(readFileSync(path,'utf8'));
const paper = read('content/cse-2015-gs-i-official-paper.json');
const ledger = read('content/audits/cse-2015-gs-i-review.json');
const {options:key} = read('content/audits/cse-2015-gs-i-key-transcriptions.json');
const worker = import('../dist/server/index.js');
const recipe = {version:5,paperKeys:['CSE:paper:2015'],count:'all',order:'newest',durationMinutes:120};

async function send(path,body){
  const {default:app}=await worker;
  const response=await app.fetch(new Request('http://localhost'+path,{
    method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body),
  }),{ASSETS:{fetch:async()=>new Response('',{status:404})}},{waitUntil(){},passThroughOnException(){}});
  assert.equal(response.status,path==='/api/practice-snapshots'?201:200);
  return response.json();
}

test('2015 GS preserves source identity and reproduces both Series A matching tables',()=>{
  assert.deepEqual(paper.questions.map(q=>q.questionNumber),Array.from({length:100},(_,i)=>i+1));
  assert.deepEqual(paper.questions.map(q=>q.answer||'X'),key);
  assert.equal(Object.keys(paper.baselines).length,100);
  assert.equal(ledger.newSourceOccurrences,0);
  assert.deepEqual(ledger.withdrawn,[]);
  assert.equal(paper.questions[90].id,'cds-2015-2015-91');
  assert.equal(paper.questions[90].source.paper,'GS-I');
  const table=number=>formatPracticePrompt(paper.questions[number-1].promptLines).find(block=>block.kind==='data-table');
  assert.deepEqual([15,35].map(n=>table(n).rows.length),[3,3]);
  assert.deepEqual(table(15).headings,['','Place of Pilgrimage','Location']);
  assert.deepEqual(table(35).rows[2],['3.','Kuluta','Malabar']);
  assert.deepEqual(ledger.duplicateAliases.map(row=>row.aliasId),['cds-2015-2015-40','cds-2015-2015-43','cds-2015-2015-49','cds-2015-2015-52']);
  assert.equal(paper.questions[22].promptLines.at(-1),'Select the correct answer using the code given below.');
  assert.match(paper.questions[63].promptLines[0],/\\textbf/);
  assert.equal(createHash('sha256').update(readFileSync('public'+paper.evidence.asset)).digest('hex'),paper.evidence.sha256);
});

test('2015 GS hides answers during practice and grades all 400 choices against the final key',async()=>{
  const snapshot = await send('/api/practice-snapshots',recipe);
  const eligible = paper.questions.filter(q=>q.answer);
  const ids = eligible.map(q=>q.id);
  const excluded = paper.questions.filter(q=>!q.answer).map(q=>q.id);
  const aliases = ledger.duplicateAliases.map(row=>row.aliasId);
  const questionIds = [...ids,...excluded,...aliases];
  assert.equal(snapshot.matchingCount,100);
  assert.deepEqual(snapshot.questions.map(q=>q.id),ids);
  assert.deepEqual((snapshot.sourceExclusions??[]).map(q=>q.questionNumber),[]);
  assert.ok(snapshot.questions.every(q=>q.exam==='CSE'&&q.year===2015&&q.paper==='GS-I'
    && !('answer' in q)&&!('acceptedAnswers' in q)&&!('explanation' in q)));
  const contentRevisions = Object.fromEntries(snapshot.questions.map(q=>[q.id,q.contentRevision]));
  for(const option of 'ABCD'){
    const result = await send('/api/practice/grade',{questionIds,contentRevisions,answers:Object.fromEntries(questionIds.map(id=>[id,option]))});
    assert.equal(result.scored,100);
    assert.equal(result.excluded,4);
    for(const alias of aliases)assert.equal(result.feedback[alias].correctAnswer,null);
    for(const q of eligible){
      assert.equal(result.feedback[q.id].correct,q.answer===option,q.id);
      assert.equal(result.feedback[q.id].correctAnswer,q.answer,q.id);
    }
    for(const id of excluded)assert.equal(result.feedback[id].correctAnswer,null,id);
  }
});
