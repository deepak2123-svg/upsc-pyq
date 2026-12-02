import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { formatPracticePrompt } from '../lib/practice-prompt.ts';
import { printPromptLines } from '../lib/print-shared-context.ts';

const read = path => JSON.parse(readFileSync(path,'utf8'));
const paper = read('content/cse-2021-csat-official-paper.json');
const placements = read('content/cse-2021-csat-preparation-placements.json');
const { options:key } = read('content/audits/cse-2021-csat-key-transcriptions.json');
const ids = paper.questions.map(question=>question.id);
const question = number => paper.questions[number-1];
const worker = import('../dist/server/index.js');
const recipe = {version:5,paperKeys:['CSE:csat:2021'],count:'all',order:'newest',durationMinutes:120};

async function request(path,body) {
  const {default:app} = await worker;
  const response = await app.fetch(new Request('http://localhost'+path, body ? {
    method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body),
  } : undefined),{ASSETS:{fetch:async()=>new Response('',{status:404})}},{waitUntil(){},passThroughOnException(){}});
  assert.equal(response.status,path==='/api/practice-snapshots'?201:200);
  return response.json();
}

test('2021 CSAT preserves Series A notation, grid geometry and shared passage',()=>{
  assert.deepEqual(paper.questions.map(q=>q.questionNumber),Array.from({length:80},(_,i)=>i+1));
  assert.ok(paper.questions.every(q=>q.source.bookletSeries==='A'&&q.source.answerStatus==='official-final'));
  assert.deepEqual(paper.questions.map(q=>q.acceptedAnswers.join('')),key);
  assert.deepEqual(question(39).acceptedAnswers,['C','D']);
  assert.deepEqual(paper.evidence.droppedQuestions,[]);
  assert.equal(createHash('sha256').update(readFileSync('public'+paper.evidence.asset)).digest('hex'),paper.evidence.sha256);

  const grid = number => formatPracticePrompt(question(number).promptLines).find(block=>block.kind==='data-table');
  assert.deepEqual(grid(27),{kind:'data-table',headings:[],rows:[['7B','10A','3C'],['3C','9B','6A'],['10A','13C','?']]});
  assert.deepEqual(grid(28).rows,[
    ['Sequence-I:','8','4','6','15','52·5','236·25'],
    ['Sequence-II:','5','A','B','C','D','E'],
  ]);
  assert.equal(grid(45).headings.length,5);
  assert.deepEqual(grid(45).rows[1],['B','05','12','50','85']);
  assert.match(question(8).options.D,/\^\{n\/12\}/);
  const shared = paper.questions.filter(q=>q.sharedContext);
  assert.equal(shared.length,27);
  assert.equal(new Set(shared.map(q=>q.sharedContext.id)).size,26);
  const first = question(72), second = question(73);
  assert.deepEqual(first.sharedContext,second.sharedContext);
  assert.match(first.sharedContext.promptLines.at(-1),/semantic lies/);
  assert.deepEqual(printPromptLines([second],true).get(second.id),second.promptLines);
  assert.equal(printPromptLines([first,second],true).get(second.id)[0],'Passage – 2: see Question 72.');
  assert.deepEqual(question(3).source.originalPages,[3,5]);
});

test('2021 CSAT grades every option and publishes one current syllabus leaf per question',async()=>{
  const snapshot=await request('/api/practice-snapshots',recipe);
  assert.deepEqual(snapshot.questions.map(q=>q.id),ids);
  assert.ok(snapshot.questions.every(q=>q.paper==='GS-II'&&q.year===2021&&q.exam==='CSE'
    && !('answer' in q) && !('acceptedAnswers' in q) && !('explanation' in q)));
  assert.equal((snapshot.sourceExclusions??[]).length,0);
  const shuffled=await request('/api/practice-snapshots',{...recipe,order:'shuffle'});
  assert.deepEqual(shuffled.questions.map(q=>q.id).sort(),[...ids].sort());
  assert.deepEqual(shuffled.questions.find(q=>q.questionNumber===73).sharedContext,question(73).sharedContext);

  const inventory=await request('/api/pyqs/inventory?preparationExam=CSE');
  const leaves=inventory.nodes.filter(node=>node.kind==='subtopic'&&!node.legacyOnly);
  for(const row of placements){
    assert.deepEqual(leaves.filter(leaf=>leaf.questionIdsByExam.CSE.includes(row.questionId)).map(leaf=>leaf.id),[row.subtopicId]);
  }
  const leaf=number=>placements.find(row=>row.questionId===question(number).id).subtopicId.split(':').at(-1);
  assert.equal(leaf(27),'sequences-and-patterns');
  assert.equal(leaf(39),'data-sufficiency');
  assert.equal(leaf(45),'tables');
  assert.equal(leaf(74),'pie-charts');

  for(const option of 'ABCD'){
    const result=await request('/api/practice/grade',{questionIds:ids,answers:Object.fromEntries(ids.map(id=>[id,option]))});
    assert.equal(result.scored,80);
    assert.equal(result.excluded,0);
    for(const q of paper.questions){
      assert.equal(result.feedback[q.id].correct,q.acceptedAnswers.includes(option),q.id);
      const {correctAnswer,correctAnswers} = result.feedback[q.id];
      assert.deepEqual(correctAnswers??[correctAnswer],q.acceptedAnswers,q.id);
    }
  }
});
