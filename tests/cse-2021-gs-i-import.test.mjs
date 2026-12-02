import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {formatPracticePrompt} from '../lib/practice-prompt.ts';
const read = path => JSON.parse(readFileSync(path,'utf8'));
const paper=read('content/cse-2021-gs-i-official-paper.json');
const ledger=read('content/audits/cse-2021-gs-i-review.json');
const {options:key}=read('content/audits/cse-2021-gs-i-key-transcriptions.json');
const worker=import('../dist/server/index.js');
const recipe={version:5,paperKeys:['CSE:paper:2021'],count:'all',order:'newest',durationMinutes:120};

async function send(path,body){
  const {default:app}=await worker;
  const response=await app.fetch(new Request('http://localhost'+path,body?{
    method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body),
  }:undefined),{ASSETS:{fetch:async()=>new Response('',{status:404})}},{waitUntil(){},passThroughOnException(){}});
  assert.equal(response.status,path==='/api/practice-snapshots'?201:200);
  return response.json();
}

test('2021 GS preserves the Series A roster, archived final key and historical identities',()=>{
  assert.deepEqual(paper.questions.map(q=>q.questionNumber),Array.from({length:100},(_,i)=>i+1));
  assert.deepEqual(paper.questions.map(q=>q.answer||'X'),key);
  assert.equal(Object.keys(paper.baselines).length,32);
  assert.equal(ledger.newSourceOccurrences,68);
  assert.deepEqual(ledger.withdrawn,[80]);
  assert.equal(ledger.duplicateAliases[0].canonicalId,'cse-2021-gs-i-97');
  assert.equal(ledger.duplicateAliases[0].aliasId,'cds-2021-2021-97');
  assert.equal(paper.questions[46].id,'cds-2021-2021-47');
  assert.equal(paper.questions[88].id,'cds-2021-2021-89');
  assert.equal(paper.questions[3].promptLines[0],'Consider the following statements:');
  const table=formatPracticePrompt(paper.questions[36].promptLines).find(block=>block.kind==='data-table');
  assert.deepEqual(table.headings,['','(Historical place)','(Well-known for)']);
  assert.deepEqual(table.rows[1],['2.','Chandraketugarh','Terracotta art']);
  assert.match(paper.questions[95].promptLines.at(-1),/\\textbf\{\\textit\{not\}\}/);
  assert.equal(createHash('sha256').update(readFileSync('public'+paper.evidence.asset)).digest('hex'),paper.evidence.sha256);
});

test('2021 GS is answer-free during practice and all 396 choices grade against the final key',async()=>{
  const snapshot=await send('/api/practice-snapshots',recipe);
  const eligible=paper.questions.filter(q=>q.answer);
  assert.equal(snapshot.matchingCount,100);
  assert.deepEqual(snapshot.questions.map(q=>q.id),paper.questions.map(q=>q.id));
  assert.deepEqual(snapshot.questions.filter(q=>q.answerKeyStatus==='dropped').map(q=>q.questionNumber),[80]);
  assert.deepEqual(snapshot.sourceExclusions??[],[]);
  assert.ok(snapshot.questions.every(q=>q.exam==='CSE'&&q.year===2021&&q.paper==='GS-I'
    && !('answer' in q)&&!('acceptedAnswers' in q)&&!('explanation' in q)));
  const questionIds=snapshot.questions.map(q=>q.id);
  const contentRevisions=Object.fromEntries(snapshot.questions.map(q=>[q.id,q.contentRevision]));
  for (const option of 'ABCD'){
    const result=await send('/api/practice/grade',{questionIds,contentRevisions,answers:Object.fromEntries(questionIds.map(id=>[id,option]))});
    assert.equal(result.scored,99);
    assert.equal(result.excluded,1);
    for(const number of [80]) assert.equal(result.feedback[paper.questions[number-1].id].correct,null);
    for (const q of eligible){
      assert.equal(result.feedback[q.id].correct,q.answer===option,q.id);
      assert.equal(result.feedback[q.id].correctAnswer,q.answer,q.id);
    }
  }
  const withdrawn=paper.questions[79].id;
  const alias=ledger.duplicateAliases[0].aliasId;
  const grade=await send('/api/practice/grade',{questionIds:[withdrawn,alias],answers:{[withdrawn]:'A',[alias]:'D'}});
  assert.equal(grade.excluded,2);
  assert.equal(grade.feedback[withdrawn].correctAnswer,null);
  assert.equal(grade.feedback[alias].correctAnswer,null);
});
