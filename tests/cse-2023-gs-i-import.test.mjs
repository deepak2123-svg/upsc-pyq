import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {formatPracticePrompt} from '../lib/practice-prompt.ts';

const read = path => JSON.parse(readFileSync(path,'utf8'));
const paper = read('content/cse-2023-gs-i-official-paper.json');
const ledger = read('content/audits/cse-2023-gs-i-review.json');
const {options:key} = read('content/audits/cse-2023-gs-i-key-transcriptions.json');
const worker = import('../dist/server/index.js');
const recipe = {version:5,paperKeys:['CSE:paper:2023'],count:'all',order:'newest',durationMinutes:120};
const dropped = [34];

async function send(path, body) {
  const {default:app} = await worker;
  return app.fetch(new Request('http://localhost'+path, body ? {
    method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body),
  } : undefined),{ASSETS:{fetch:async()=>new Response('',{status:404})}},{waitUntil(){},passThroughOnException(){}});
}

test('2023 GS preserves every Series A source slot, corrected Series B identities and headerless tables', () => {
  const question = n => paper.questions[n-1];
  assert.deepEqual(paper.questions.map(item=>item.questionNumber),Array.from({length:100},(_,i)=>i+1));
  assert.deepEqual(paper.questions.map(item=>item.answer||'X'),key);
  assert.deepEqual(ledger.withdrawn,dropped);
  assert.equal(Object.keys(paper.baselines).length,46);
  assert.equal(ledger.duplicateAliases[0].aliasId,'cds-2023-2023-24');
  assert.equal(question(14).id,'cse-2023-gs-i-24');
  assert.equal(question(34).id,'cds-2023-2023-14');
  assert.equal(paper.baselines[question(34).id].beforePrintedNumber,14);
  assert.equal(ledger.questionSlots[33].reproduction.sourceNumberCorrection.printedNumber,34);
  for(const n of [2,46,56,82,92,93,95,97]) {
    const table = formatPracticePrompt(question(n).promptLines).find(block=>block.kind==='data-table');
    assert.ok(table?.rows.length>=3,n);
    if(n===95) {
      assert.deepEqual(table.headings,[]);
      assert.deepEqual(table.rows.map(row=>row[1]),['Major Dhyan Chand Khel Ratna Award','Arjuna Award','Dronacharya Award','Rashtriya Khel Protsahan Puraskar']);
    }
  }
});

test('2023 GS excludes one printed slot and grades all 396 choices from the final key', async () => {
  const response=await send('/api/practice-snapshots',recipe);
  assert.equal(response.status,201);
  const snapshot=await response.json();
  const eligible=paper.questions.filter(q=>q.answer);
  assert.equal(snapshot.matchingCount,100);
  assert.deepEqual(snapshot.questions.map(q=>q.id),paper.questions.map(q=>q.id));
  assert.ok(snapshot.questions.every(q=>q.paper==='GS-I'&&q.year===2023&&!('answer' in q)&&!('acceptedAnswers' in q)&&!('explanation' in q)));
  assert.deepEqual(snapshot.questions.filter(q=>q.answerKeyStatus==='dropped').map(q=>q.questionNumber),dropped);
  assert.deepEqual(snapshot.sourceExclusions??[],[]);
  const questionIds=snapshot.questions.map(q=>q.id);
  const contentRevisions=Object.fromEntries(snapshot.questions.map(q=>[q.id,q.contentRevision]));
  for(const option of 'ABCD') {
    const grading=await send('/api/practice/grade',{questionIds,contentRevisions,answers:Object.fromEntries(questionIds.map(id=>[id,option]))});
    assert.equal(grading.status,200);
    const result=await grading.json();
    assert.equal(result.scored,99);
    assert.equal(result.excluded,1);
    for(const number of [34]) assert.equal(result.feedback[paper.questions[number-1].id].correct,null);
    for(const q of eligible) {
      assert.equal(result.feedback[q.id].correct,key[q.questionNumber-1]===option,q.id);
      assert.equal(result.feedback[q.id].correctAnswer,key[q.questionNumber-1],q.id);
    }
  }
  const withdrawn=paper.questions[33].id;
  const historical=await (await send('/api/practice/grade',{questionIds:[withdrawn],answers:{[withdrawn]:'A'}})).json();
  assert.equal(historical.excluded,1);
});
