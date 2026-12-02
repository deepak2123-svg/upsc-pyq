import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {formatPracticePrompt} from '../lib/practice-prompt.ts';

const read = path => JSON.parse(readFileSync(path,'utf8'));
const paper = read('content/cse-2020-gs-i-official-paper.json');
const ledger = read('content/audits/cse-2020-gs-i-review.json');
const {options:key} = read('content/audits/cse-2020-gs-i-key-transcriptions.json');
const worker = import('../dist/server/index.js');
const recipe = {version:5,paperKeys:['CSE:paper:2020'],count:'all',order:'newest',durationMinutes:120};

async function send(path,body){
  const {default:app}=await worker;
  const response=await app.fetch(new Request('http://localhost'+path,{
    method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body),
  }),{ASSETS:{fetch:async()=>new Response('',{status:404})}},{waitUntil(){},passThroughOnException(){}});
  assert.equal(response.status,path==='/api/practice-snapshots'?201:200);
  return response.json();
}

test('2020 GS preserves source identity and reproduces the three Series A matching tables',()=>{
  assert.deepEqual(paper.questions.map(q=>q.questionNumber),Array.from({length:100},(_,i)=>i+1));
  assert.deepEqual(paper.questions.map(q=>q.answer||'X'),key);
  assert.equal(Object.keys(paper.baselines).length,30);
  assert.equal(ledger.newSourceOccurrences,70);
  assert.deepEqual(ledger.withdrawn,[27,52]);
  assert.equal(paper.questions[10].id,'cds-2020-2020-11');
  assert.equal(paper.questions[10].source.paper,'GS-I');
  const table=number=>formatPracticePrompt(paper.questions[number-1].promptLines).find(block=>block.kind==='data-table');
  assert.deepEqual(table(10).headings,['','International agreement/set-up','Subject']);
  assert.deepEqual(table(10).rows[2],['3.','Talanoa Dialogue','Global climate change']);
  assert.deepEqual(table(68).rows[2],['3.','Volga','Caspian Sea']);
  assert.deepEqual(table(97).rows[3],['4.','Sthanesvara','Uttar Pradesh']);
  assert.match(paper.questions[56].promptLines[0],/\\textbf\{\\textit\{not\}\}/);
  assert.match(paper.questions[92].sourceText,/26(?:°|\s*degrees?)C/i);
  assert.equal(createHash('sha256').update(readFileSync('public'+paper.evidence.asset)).digest('hex'),paper.evidence.sha256);
});

test('2020 GS hides answers during practice and grades all 392 choices against the final key',async()=>{
  const snapshot = await send('/api/practice-snapshots',recipe);
  const eligible = paper.questions.filter(q=>q.answer);
  const ids = eligible.map(q=>q.id);
  const excluded = paper.questions.filter(q=>!q.answer).map(q=>q.id);
  const questionIds = [...ids,...excluded];
  assert.equal(snapshot.matchingCount,100);
  assert.deepEqual(snapshot.questions.map(q=>q.id),paper.questions.map(q=>q.id));
  assert.deepEqual(snapshot.questions.filter(q=>q.answerKeyStatus==='dropped').map(q=>q.questionNumber),[27,52]);
  assert.deepEqual(snapshot.sourceExclusions??[],[]);
  assert.ok(snapshot.questions.every(q=>q.exam==='CSE'&&q.year===2020&&q.paper==='GS-I'
    && !('answer' in q)&&!('acceptedAnswers' in q)&&!('explanation' in q)));
  const contentRevisions = Object.fromEntries(snapshot.questions.map(q=>[q.id,q.contentRevision]));
  for(const option of 'ABCD'){
    const result = await send('/api/practice/grade',{questionIds,contentRevisions,answers:Object.fromEntries(questionIds.map(id=>[id,option]))});
    assert.equal(result.scored,98);
    assert.equal(result.excluded,2);
    for(const q of eligible){
      assert.equal(result.feedback[q.id].correct,q.answer===option,q.id);
      assert.equal(result.feedback[q.id].correctAnswer,q.answer,q.id);
    }
    for(const id of excluded)assert.equal(result.feedback[id].correctAnswer,null,id);
  }
});
