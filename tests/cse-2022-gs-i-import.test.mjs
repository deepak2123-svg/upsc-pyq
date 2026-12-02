import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {formatPracticePrompt} from '../lib/practice-prompt.ts';

const read = path => JSON.parse(readFileSync(path,'utf8'));
const paper = read('content/cse-2022-gs-i-official-paper.json');
const ledger = read('content/audits/cse-2022-gs-i-review.json');
const {options:key} = read('content/audits/cse-2022-gs-i-key-transcriptions.json');
const worker = import('../dist/server/index.js');
const recipe = {version:5,paperKeys:['CSE:paper:2022'],count:'all',order:'newest',durationMinutes:120};
const dropped = [61];

async function send(path, body) {
  const {default:app} = await worker;
  return app.fetch(new Request('http://localhost'+path, body ? {
    method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body),
  } : undefined),{ASSETS:{fetch:async()=>new Response('',{status:404})}},{waitUntil(){},passThroughOnException(){}});
}

test('2022 GS preserves the printed Series A slots, accepted choices and tables', () => {
  const question = number => paper.questions[number-1];
  assert.deepEqual(paper.questions.map(item=>item.questionNumber),Array.from({length:100},(_,i)=>i+1));
  assert.deepEqual(paper.questions.map(item=>item.answer||'X'),key);
  assert.deepEqual(ledger.withdrawn,dropped);
  assert.equal(Object.keys(paper.baselines).length,40);
  assert.equal(ledger.newSourceOccurrences,60);
  assert.deepEqual(ledger.duplicateAliases,[]);
  assert.equal(ledger.questionSlots[47].answerEvidence.cellAnnotation.rawCell,'A*');
  assert.deepEqual(question(48).acceptedAnswers,['A']);
  assert.equal(ledger.questionSlots[47].answerEvidence.displayedOptionText,'1, 3 and 4 only');
  assert.match(question(44).promptLines[1],/\\mathrm\{PM\}_\{2\\cdot 5\}.*\\mu\\mathrm\{g\/m\^3\}/);
  for (const number of [25,30,56,70,87,88,91,92]) {
    const table = formatPracticePrompt(question(number).promptLines).find(block=>block.kind==='data-table');
    assert.ok(table?.rows.length>=3,number);
    if (number===88) assert.deepEqual(table.headings,['','Region often mentioned in the news','Country']);
    if (number===70) assert.deepEqual(table.rows[1],['2.','Gandhi Sagar','Madhya Pradesh']);
  }
  assert.equal(createHash('sha256').update(readFileSync('public'+paper.evidence.asset)).digest('hex'),paper.evidence.sha256);
});

test('2022 GS grades all 396 choices and retains historical IDs without scoring Q61', async () => {
  const response=await send('/api/practice-snapshots',recipe);
  assert.equal(response.status,201);
  const snapshot=await response.json();
  const eligible=paper.questions.filter(q=>q.answer);
  assert.equal(snapshot.matchingCount,100);
  assert.deepEqual(snapshot.questions.map(q=>q.id),paper.questions.map(q=>q.id));
  assert.ok(snapshot.questions.every(q=>q.paper==='GS-I'&&q.year===2022&&!('answer' in q)&&!('acceptedAnswers' in q)&&!('explanation' in q)));
  assert.deepEqual(snapshot.questions.filter(q=>q.answerKeyStatus==='dropped').map(q=>q.questionNumber),dropped);
  assert.deepEqual(snapshot.sourceExclusions??[],[]);
  const questionIds=snapshot.questions.map(q=>q.id);
  const contentRevisions=Object.fromEntries(snapshot.questions.map(q=>[q.id,q.contentRevision]));
  for (const option of 'ABCD') {
    const grading=await send('/api/practice/grade',{questionIds,contentRevisions,answers:Object.fromEntries(questionIds.map(id=>[id,option]))});
    assert.equal(grading.status,200);
    const result=await grading.json();
    assert.equal(result.scored,99);
    assert.equal(result.excluded,1);
    for(const number of [61]) assert.equal(result.feedback[paper.questions[number-1].id].correct,null);
    for (const q of eligible) {
      assert.equal(result.feedback[q.id].correct,key[q.questionNumber-1]===option,q.id);
      assert.equal(result.feedback[q.id].correctAnswer,key[q.questionNumber-1],q.id);
    }
  }
  const withdrawn=paper.questions[60].id;
  const priorId='cse-2022-gs-i-100';
  const mixed=await (await send('/api/practice/grade',{questionIds:[withdrawn,priorId],answers:{[withdrawn]:'A',[priorId]:'B'}})).json();
  assert.equal(mixed.excluded,1);
  assert.equal(mixed.correct,1);
  assert.equal(mixed.feedback[withdrawn].correctAnswer,null);
});
