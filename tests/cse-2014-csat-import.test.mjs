import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {formatPracticePrompt} from '../lib/practice-prompt.ts';
import {printPromptLines} from '../lib/print-shared-context.ts';

const read = path => JSON.parse(readFileSync(path,'utf8'));
const paper = read('content/cse-2014-csat-official-paper.json');
const {options:key} = read('content/audits/cse-2014-csat-key-transcriptions.json');
const {questions,evidence} = paper;
const worker = import('../dist/server/index.js');
const recipe = {version:5,paperKeys:['CSE:csat:2014'],count:'all',order:'newest',durationMinutes:120};
const question = number => questions[number-1];

async function post(path,body){
  const {default:app}=await worker;
  const response=await app.fetch(new Request('http://localhost'+path,{
    method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body),
  }),{ASSETS:{fetch:async()=>new Response('',{status:404})}},{waitUntil(){},passThroughOnException(){}});
  assert.equal(response.status,path==='/api/practice-snapshots'?201:200);
  return response.json();
}

test('2014 CSAT reproduces all 80 slots and preserves the language section and original data',()=>{
  assert.deepEqual(questions.map(q=>q.questionNumber),Array.from({length:80},(_,i)=>i+1));
  assert.deepEqual(questions.map(q=>q.acceptedAnswers.join('')),key);
  assert.deepEqual(evidence.droppedQuestions,[]);
  assert.deepEqual(evidence.scoringExclusion.questionNumbers,[70,71,72,73,74,75]);
  assert.equal(createHash('sha256').update(readFileSync('public'+evidence.asset)).digest('hex'),evidence.sha256);
  assert.deepEqual(question(5).source.originalPages,[2,4,6]);
  assert.deepEqual(question(37).source.originalPages,[22,24]);
  assert.equal(question(34).figureKey,question(37).figureKey);
  assert.deepEqual(question(34).sharedContext,question(37).sharedContext);
  assert.deepEqual(printPromptLines([question(37)],true).get(question(37).id),question(37).promptLines);
  assert.equal(printPromptLines([question(34),question(37)],true).get(question(37).id)[0],'Fruit-sellers’ average profit: see Question 34.');
  assert.match(question(75).sharedContext.promptLines.at(-1),/thunderous applause/);
  const table=n=>formatPracticePrompt(question(n).promptLines).find(block=>block.kind==='data-table');
  assert.deepEqual(table(38).rows[3],['Sanskrit','30','50','15','25']);
  assert.deepEqual(table(41).rows[1],['Income in crores (₹)','1010','1111','1225','1345']);
  assert.deepEqual(table(42).rows[1],['33','X','19']);
  for(const n of [39,40,43,45])assert.deepEqual(Object.keys(question(n).optionFigures),['A','B','C','D']);
});

test('2014 CSAT excludes only the unscored language section and accepts every official choice',async()=>{
  const {questionNumbers,reason}=evidence.scoringExclusion;
  const scored=questions.filter(q=>q.acceptedAnswers.length);
  const ids=scored.map(q=>q.id);
  const snapshot=await post('/api/practice-snapshots',recipe);
  assert.equal(snapshot.matchingCount,74);
  assert.deepEqual(snapshot.questions.map(q=>q.id),ids);
  assert.deepEqual(snapshot.sourceExclusions.map(({questionNumber})=>questionNumber),questionNumbers);
  assert.ok(snapshot.sourceExclusions.every(row=>row.reason===reason));
  const shuffled=await post('/api/practice-snapshots',{...recipe,order:'shuffle'});
  assert.deepEqual(shuffled.questions.map(q=>q.id).sort(),[...ids].sort());
  assert.ok(shuffled.questions.every(q=>!('answer' in q)&&!('acceptedAnswers' in q)&&!('explanation' in q)));
  assert.equal(shuffled.questions.find(q=>q.questionNumber===37).figure.src,question(37).figureKey);
  assert.deepEqual(question(6).acceptedAnswers,['B','C']);
  assert.deepEqual(question(42).acceptedAnswers,['B','D']);
  const questionIds=questions.map(q=>q.id);
  for(const option of 'ABCD'){
    const result=await post('/api/practice/grade',{questionIds,answers:Object.fromEntries(questionIds.map(id=>[id,option]))});
    assert.equal(result.scored,74);
    assert.equal(result.excluded,6);
    for(const n of questionNumbers){
      assert.equal(result.feedback[question(n).id].correctAnswer,null);
      assert.equal(result.feedback[question(n).id].exclusionReason,reason+'.');
    }
    for(const q of scored){
      const item=result.feedback[q.id];
      assert.equal(item.correct,q.acceptedAnswers.includes(option),q.id);
      assert.deepEqual(item.correctAnswers??[item.correctAnswer],q.acceptedAnswers,q.id);
    }
  }
});
