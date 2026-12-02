import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {formatPracticePrompt} from '../lib/practice-prompt.ts';

const read = path => JSON.parse(readFileSync(path,'utf8'));
const paper = read('content/cse-2014-gs-i-official-paper.json');
const ledger = read('content/audits/cse-2014-gs-i-review.json');
const {options:key} = read('content/audits/cse-2014-gs-i-key-transcriptions.json');
const worker = import('../dist/server/index.js');
const recipe = {version:5,paperKeys:['CSE:paper:2014'],count:'all',order:'newest',durationMinutes:120};

async function send(path,body){
  const {default:app}=await worker;
  const response=await app.fetch(new Request('http://localhost'+path,{
    method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body),
  }),{ASSETS:{fetch:async()=>new Response('',{status:404})}},{waitUntil(){},passThroughOnException(){}});
  assert.equal(response.status,path==='/api/practice-snapshots'?201:200);
  return response.json();
}

test('2014 GS preserves source identity and reproduces the twelve Series A matching tables',()=>{
  assert.deepEqual(paper.questions.map(q=>q.questionNumber),Array.from({length:100},(_,i)=>i+1));
  assert.deepEqual(paper.questions.map(q=>q.answer||'X'),key);
  assert.equal(Object.keys(paper.baselines).length,100);
  assert.equal(ledger.newSourceOccurrences,0);
  assert.deepEqual(ledger.withdrawn,[]);
  assert.equal(paper.questions[70].id,'cds-2014-2014-71');
  assert.equal(paper.questions[70].source.paper,'GS-I');
  const table=number=>formatPracticePrompt(paper.questions[number-1].promptLines).find(block=>block.kind==='data-table');
  assert.deepEqual([4,9,36,46,48,68,69,77,85,88,89,97].map(n=>table(n).rows.length),[3,3,3,3,4,3,3,3,3,3,3,3]);
  assert.deepEqual(table(4).headings,['','Programme/Project','Ministry']);
  assert.deepEqual(table(89).rows[2],['3.','Alchi temple complex','Ladakh']);
  assert.deepEqual(ledger.duplicateAliases,[]);
  const repairs=read('content/prelims-material-source-repairs.json');
  const policy=read('content/cse-2014-gs-i-official-review-policy.json');
  for(const n of [13,19]){
    const q=paper.questions[n-1];
    assert.equal(q.sourceTextHash,repairs[q.id].sourceTextHash);
    assert.deepEqual(q.promptLines,repairs[q.id].promptLines);
    assert.equal(policy[q.id].contentRevision,repairs[q.id].contentRevision);
  }
  assert.equal(paper.questions[18].options.C,'1, 2 and 4 only');
  assert.equal(createHash('sha256').update(readFileSync('public'+paper.evidence.asset)).digest('hex'),paper.evidence.sha256);
});

test('2014 GS hides answers during practice and grades all 400 choices against the final key',async()=>{
  const snapshot = await send('/api/practice-snapshots',recipe);
  const eligible = paper.questions.filter(q=>q.answer);
  const ids = eligible.map(q=>q.id);
  const excluded = paper.questions.filter(q=>!q.answer).map(q=>q.id);
  const aliases = ledger.duplicateAliases.map(row=>row.aliasId);
  const questionIds = [...ids,...excluded,...aliases];
  assert.equal(snapshot.matchingCount,100);
  assert.deepEqual(snapshot.questions.map(q=>q.id),ids);
  assert.deepEqual((snapshot.sourceExclusions??[]).map(q=>q.questionNumber),[]);
  assert.ok(snapshot.questions.every(q=>q.exam==='CSE'&&q.year===2014&&q.paper==='GS-I'
    && !('answer' in q)&&!('acceptedAnswers' in q)&&!('explanation' in q)));
  const contentRevisions = Object.fromEntries(snapshot.questions.map(q=>[q.id,q.contentRevision]));
  for(const option of 'ABCD'){
    const result = await send('/api/practice/grade',{questionIds,contentRevisions,answers:Object.fromEntries(questionIds.map(id=>[id,option]))});
    assert.equal(result.scored,100);
    assert.equal(result.excluded,0);
    for(const alias of aliases)assert.equal(result.feedback[alias].correctAnswer,null);
    for(const q of eligible){
      assert.equal(result.feedback[q.id].correct,q.answer===option,q.id);
      assert.equal(result.feedback[q.id].correctAnswer,q.answer,q.id);
    }
    for(const id of excluded)assert.equal(result.feedback[id].correctAnswer,null,id);
  }
});
