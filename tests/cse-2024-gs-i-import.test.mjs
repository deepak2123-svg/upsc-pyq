import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {formatPracticePrompt} from '../lib/practice-prompt.ts';

const read = path => JSON.parse(readFileSync(path,'utf8'));
const paper = read('content/cse-2024-gs-i-official-paper.json');
const ledger = read('content/audits/cse-2024-gs-i-review.json');
const {options:key} = read('content/audits/cse-2024-gs-i-key-transcriptions.json');
const worker = import('../dist/server/index.js');
const recipe = {version:5,paperKeys:['CSE:paper:2024'],count:'all',order:'newest',durationMinutes:120};
const dropped = [20,52,57];

async function send(path, body) {
  const {default:app} = await worker;
  return app.fetch(new Request('http://localhost'+path, body ? {
    method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body),
  } : undefined),{ASSETS:{fetch:async()=>new Response('',{status:404})}},{waitUntil(){},passThroughOnException(){}});
}

test('2024 GS preserves each Series A occurrence, genuine table and corrected legacy source number', () => {
  const question = n => paper.questions[n-1];
  assert.deepEqual(paper.questions.map(item=>item.questionNumber),Array.from({length:100},(_,i)=>i+1));
  assert.deepEqual(paper.questions.map(item=>item.answer||'X'),key);
  assert.deepEqual(ledger.withdrawn,dropped);
  assert.equal(Object.keys(paper.baselines).length,47);
  assert.equal(paper.baselines['cse-2024-gs-i-95'].beforePrintedNumber,95);
  assert.equal(ledger.questionSlots[95].reproduction.sourceNumberCorrection.printedNumber,96);
  assert.equal(question(96).id,'cse-2024-gs-i-95');
  assert.match(question(96).promptLines[1],/Net-Zero Industry Act/);
  assert.equal(question(95).id,'cse-2024-gs-i-series-a-95');
  assert.match(question(95).promptLines[1],/Prorogation/);
  assert.equal(question(30).options.C,'All three');
  assert.equal(paper.baselines['cse-2024-gs-i-45'].answer,'C');
  assert.equal(question(45).answer,'B');
  const table = n => formatPracticePrompt(question(n).promptLines).find(block=>block.kind==='data-table');
  assert.deepEqual(table(9).headings,['','Waterfall','Region','River']);
  assert.deepEqual(table(9).rows[2],['3.','Gersoppa','Western Ghats','Netravati']);
  assert.deepEqual(table(69).rows[0],['1.','Brigadier','Air Commodore','Commander']);
  for(const n of [9,10,23,45,47,55,69,73,87]) assert.ok(table(n)?.rows.length>=3,n);
});

test('2024 GS has 97 eligible questions, three visible dropped questions and correct grading for 388 choices', async () => {
  const response=await send('/api/practice-snapshots',recipe);
  assert.equal(response.status,201);
  const snapshot=await response.json();
  const eligible=paper.questions.filter(q=>q.answer);
  const ids=eligible.map(q=>q.id);
  assert.equal(snapshot.matchingCount,100);
  assert.deepEqual(snapshot.questions.map(q=>q.id),paper.questions.map(q=>q.id));
  assert.ok(snapshot.questions.every(q=>q.paper==='GS-I'&&q.year===2024&&!('answer' in q)&&!('acceptedAnswers' in q)&&!('explanation' in q)));
  assert.deepEqual(snapshot.questions.filter(q=>q.answerKeyStatus==='dropped').map(q=>q.questionNumber),dropped);
  assert.deepEqual(snapshot.sourceExclusions??[],[]);

  const inventory=await (await send('/api/pyqs/inventory?preparationExam=CSE')).json();
  const leaves=inventory.nodes.filter(node=>node.kind==='subtopic'&&node.subjectId!=='subject:csat');
  const projected=new Set(leaves.flatMap(node=>node.questionIdsByExam.CSE));
  assert.deepEqual(ids.filter(id=>!projected.has(id)),[]);
  assert.ok(dropped.every(number=>!projected.has(paper.questions[number-1].id)));
  const questionIds=snapshot.questions.map(q=>q.id);
  const contentRevisions=Object.fromEntries(snapshot.questions.map(q=>[q.id,q.contentRevision]));
  for(const option of 'ABCD') {
    const grading=await send('/api/practice/grade',{questionIds,contentRevisions,answers:Object.fromEntries(questionIds.map(id=>[id,option]))});
    assert.equal(grading.status,200);
    const result=await grading.json();
    assert.equal(result.scored,97);
    assert.equal(result.excluded,3);
    for(const number of dropped) assert.equal(result.feedback[paper.questions[number-1].id].correct,null);
    for(const item of eligible) {
      assert.equal(result.feedback[item.id].correct,key[item.questionNumber-1]===option,item.id);
      assert.equal(result.feedback[item.id].correctAnswer,key[item.questionNumber-1],item.id);
    }
  }
  const historicalIds=['cse-2024-gs-i-45','cse-2024-gs-i-95',...dropped.map(n=>paper.questions[n-1].id)];
  const historical=await (await send('/api/practice/grade',{questionIds:historicalIds,answers:{[historicalIds[0]]:'C',[historicalIds[1]]:'C'}})).json();
  assert.equal(historical.excluded,3);
  assert.equal(historical.feedback[historicalIds[0]].correct,false);
  assert.equal(historical.feedback[historicalIds[0]].correctAnswer,'B');
  assert.equal(historical.feedback[historicalIds[1]].correct,true);
});
