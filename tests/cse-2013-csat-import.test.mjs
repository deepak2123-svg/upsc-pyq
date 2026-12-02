import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {formatPracticePrompt} from '../lib/practice-prompt.ts';
import {printPromptLines} from '../lib/print-shared-context.ts';

const read = path => JSON.parse(readFileSync(path,'utf8'));
const {questions,evidence} = read('content/cse-2013-csat-official-paper.json');
const {options:key} = read('content/audits/cse-2013-csat-key-transcriptions.json');
const worker = import('../dist/server/index.js');
const recipe = {version:5,paperKeys:['CSE:csat:2013'],count:'all',order:'newest',durationMinutes:120};
const question = number => questions[number-1];

async function post(path,body){
  const {default:app}=await worker;
  const response=await app.fetch(new Request('http://localhost'+path,{
    method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body),
  }),{ASSETS:{fetch:async()=>new Response('',{status:404})}},{waitUntil(){},passThroughOnException(){}});
  assert.equal(response.status,path==='/api/practice-snapshots'?201:200);
  return response.json();
}

test('2013 CSAT reproduces all 80 slots, shared material and the original marking instructions',()=>{
  const register=read('content/audits/cse-2013-csat-paper-register.json');
  assert.deepEqual(questions.map(q=>q.questionNumber),Array.from({length:80},(_,i)=>i+1));
  assert.deepEqual(questions.map(q=>q.acceptedAnswers.join('')),key);
  assert.deepEqual(evidence.droppedQuestions,[]);
  assert.equal(evidence.scoringExclusion,undefined);
  assert.equal(register.scoring.officialMaximum,200);
  assert.deepEqual(register.scoring.wrong.exception,{questionNumbers:[75,76,77,78,79,80],marks:0});
  assert.equal(createHash('sha256').update(readFileSync('public'+evidence.asset)).digest('hex'),evidence.sha256);
  assert.deepEqual(question(8).source.originalPages,[2,6,8]);
  assert.deepEqual(question(41).source.originalPages,[20,22,24]);
  assert.deepEqual(question(56).source.originalPages,[30,32]);
  assert.equal(question(52).figureKey,question(56).figureKey);
  assert.deepEqual(question(52).sharedContext,question(56).sharedContext);
  assert.deepEqual(printPromptLines([question(56)],true).get(question(56).id),question(56).promptLines);
  assert.equal(printPromptLines([question(52),question(56)],true).get(question(56).id)[0],'University professor charts: see Question 52.');
  assert.match(question(80).sharedContext.promptLines.at(-1),/no penalty for wrong answers/);
  const table=n=>formatPracticePrompt(question(n).promptLines).find(block=>block.kind==='data-table');
  assert.deepEqual(table(48).rows[1],['2','224','6']);
  assert.deepEqual(table(49).rows[3],['D','11','22','1812']);
  for(const n of [44,45,46,57])assert.deepEqual(Object.keys(question(n).optionFigures),['A','B','C','D']);
});

test('2013 CSAT grades all options against the final key and preserves context in shuffled practice',async()=>{
  const ids=questions.map(q=>q.id);
  const snapshot=await post('/api/practice-snapshots',recipe);
  assert.equal(snapshot.matchingCount,80);
  assert.deepEqual(snapshot.questions.map(q=>q.id),ids);
  assert.deepEqual(snapshot.sourceExclusions??[],[]);
  const shuffled=await post('/api/practice-snapshots',{...recipe,order:'shuffle'});
  assert.deepEqual(shuffled.questions.map(q=>q.id).sort(),[...ids].sort());
  assert.ok(shuffled.questions.every(q=>!('answer' in q)&&!('acceptedAnswers' in q)&&!('explanation' in q)));
  assert.equal(shuffled.questions.find(q=>q.questionNumber===56).figure.src,question(56).figureKey);
  assert.deepEqual(shuffled.questions.find(q=>q.questionNumber===80).sharedContext,question(80).sharedContext);
  assert.deepEqual(questions.slice(-6).map(q=>q.acceptedAnswers),[['A','C'],['A','C'],['C','D'],['B','C'],['A','C'],['B','C']]);
  for(const option of 'ABCD'){
    const result=await post('/api/practice/grade',{questionIds:ids,answers:Object.fromEntries(ids.map(id=>[id,option]))});
    assert.equal(result.scored,80);
    assert.equal(result.excluded,0);
    for(const q of questions){
      const feedback=result.feedback[q.id];
      assert.equal(feedback.correct,q.acceptedAnswers.includes(option),q.id);
      assert.deepEqual(feedback.correctAnswers??[feedback.correctAnswer],q.acceptedAnswers,q.id);
    }
  }
});
