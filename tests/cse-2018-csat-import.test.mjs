import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {formatPracticePrompt} from '../lib/practice-prompt.ts';
import {printPromptLines} from '../lib/print-shared-context.ts';

const read = path=>JSON.parse(readFileSync(path,'utf8'));
const paper = read('content/cse-2018-csat-official-paper.json');
const key = read('content/audits/cse-2018-csat-key-transcriptions.json');
const register = read('content/audits/cse-2018-csat-paper-register.json');
const ids = paper.questions.map(q=>q.id);
const question = n=>paper.questions[n-1];
const worker = import('../dist/server/index.js');
const hash = path=>createHash('sha256').update(readFileSync(path)).digest('hex');
const recipe={version:5,paperKeys:['CSE:csat:2018'],count:'all',order:'newest',durationMinutes:120};

async function request(path,body){
  const {default:app}=await worker;
  const response=await app.fetch(new Request('http://localhost'+path,{
    method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body),
  }),{ASSETS:{fetch:async()=>new Response('',{status:404})}},{waitUntil(){},passThroughOnException(){}});
  assert.equal(response.status,path==='/api/practice-snapshots'?201:200);
  return response.json();
}

test('2018 CSAT retains the Series A contexts, table cells and source figure hashes',()=>{
  assert.deepEqual(paper.questions.map(q=>q.questionNumber),Array.from({length:80},(_,i)=>i+1));
  assert.ok(paper.questions.every(q=>q.source.bookletSeries==='A'&&q.source.answerStatus==='official-final'));
  assert.deepEqual(paper.questions.map(q=>q.answer),key.options);
  assert.deepEqual(paper.evidence.droppedQuestions,[]);
  assert.equal(hash('public'+paper.evidence.asset),paper.evidence.sha256);
  assert.equal(register.originalFigureAssets.length,23);
  for(const figure of register.originalFigureAssets)assert.equal(hash('public'+figure.asset),figure.sha256);
  assert.equal(new Set(paper.questions.flatMap(q=>q.sharedContext?.id??[])).size,25);
  assert.deepEqual(question(9).source.originalPages,[5,7]);
  assert.deepEqual(question(75).source.originalPages,[39,41]);
  for(const [first,last] of [[11,13],[14,16],[17,20],[25,26],[27,29],[30,31],[43,48],[63,64],[74,75],[79,80]]){
    const a=question(first),b=question(last);
    assert.deepEqual(b.sharedContext,a.sharedContext);
    assert.deepEqual(printPromptLines([b],true).get(b.id),b.promptLines);
    assert.equal(printPromptLines([a,b],true).get(b.id)[0],a.sharedContext.label+': see Question '+first+'.');
  }
  const table=formatPracticePrompt(question(75).promptLines,{sharedContext:question(75).sharedContext}).find(block=>block.kind==='data-table');
  assert.deepEqual(table.headings,['States','Per capita income ($)','GDP growth rate (%)','Tele-density']);
  assert.equal(table.rows.length,18);
  assert.deepEqual(table.rows.at(-1),['State 18','599','7·49','47·84']);
  for(const n of [66,70])assert.deepEqual(Object.keys(question(n).optionFigures),['A','B','C','D']);
});

test('2018 CSAT practice returns answer-free figures, original membership and every keyed outcome',async()=>{
  const snap=await request('/api/practice-snapshots',recipe);
  assert.deepEqual(snap.questions.map(q=>q.id),ids);
  assert.ok(snap.questions.every(q=>q.paper==='GS-II'&&q.year===2018&&q.exam==='CSE'
    && !('answer' in q)&&!('acceptedAnswers' in q)&&!('explanation' in q)));
  assert.equal((snap.sourceExclusions??[]).length,0);
  const shuffled=await request('/api/practice-snapshots',{...recipe,order:'shuffle'});
  assert.deepEqual(shuffled.questions.map(q=>q.id).sort(),[...ids].sort());
  for(const q of shuffled.questions){
    const original=question(q.questionNumber);
    assert.deepEqual(q.sharedContext,original.sharedContext);
    assert.deepEqual(q.optionFigures,original.optionFigures);
    assert.equal(q.figure?.src,original.figureKey??undefined);
  }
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
