import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { printPromptLines } from '../lib/print-shared-context.ts';

const read = path => JSON.parse(readFileSync(path, 'utf8'));
const paper = read('content/cse-2023-csat-official-paper.json');
const placements = read('content/cse-2023-csat-preparation-placements.json');
const {options:key} = read('content/audits/cse-2023-csat-key-transcriptions.json');
const worker = import('../dist/server/index.js');
const recipe = {version:5,paperKeys:['CSE:csat:2023'],count:'all',order:'newest',durationMinutes:120};

async function send(path, body) {
  const {default:app} = await worker;
  return app.fetch(new Request('http://localhost'+path, body ? {
    method:'POST', headers:{'content-type':'application/json'}, body:JSON.stringify(body),
  } : undefined), {ASSETS:{fetch:async()=>new Response('',{status:404})}}, {waitUntil(){},passThroughOnException(){}});
}

test('2023 CSAT preserves all source slots, shared passages and printed mathematical notation', () => {
  assert.deepEqual(paper.questions.map(q=>q.questionNumber),Array.from({length:80},(_,i)=>i+1));
  assert.deepEqual(paper.questions.map(q=>q.answer),key);
  assert.equal(paper.evidence.archived,true);
  const question = n => paper.questions[n-1];
  const items = paper.questions.filter(q=>q.sharedContext);
  assert.equal(items.length,27);
  assert.equal(new Set(items.map(q=>q.sharedContext.id)).size,25);
  const first=question(33), second=question(34);
  assert.deepEqual(first.sharedContext,second.sharedContext);
  assert.deepEqual(first.source.originalPages,[17,19]);
  assert.equal(first.source.originalPage,19);
  assert.match(first.sharedContext.promptLines.at(-1),/not well-researched or regulated issues/);
  assert.deepEqual(printPromptLines([second],true).get(second.id),second.promptLines);
  assert.equal(printPromptLines([second,first],true).get(first.id)[0],'Passage—2: see Question 34.');
  assert.match(question(8).promptLines[0],/\(57242\)\^\{9\\times 7/);
  assert.match(question(15).promptLines[1],/\\frac\{p\+c\}\{p-c\}/);
  assert.match(question(70).promptLines.join(' '),/P × Q, P − T, T ÷ R, R ± S/);
  for(const number of [57,58,59,60]) assert.deepEqual(question(number).options,question(56).options);
});


test('2023 CSAT has a separate answer-free paper, unique placements and correct grading for all 320 choices', async () => {
  const response = await send('/api/practice-snapshots',recipe);
  assert.equal(response.status,201);
  const snapshot = await response.json();
  const ids = paper.questions.map(question=>question.id);
  assert.deepEqual(snapshot.questions.map(question=>question.id),ids);
  assert.ok(snapshot.questions.every(question=>question.paper==='GS-II'&&question.exam==='CSE'));
  assert.ok(snapshot.questions.every(question=>!('answer' in question)&&!('acceptedAnswers' in question)&&!('explanation' in question)));
  assert.deepEqual(snapshot.sourceExclusions ?? [],[]);
  const shuffled = await (await send('/api/practice-snapshots',{...recipe,order:'shuffle'})).json();
  assert.deepEqual(shuffled.questions.map(item=>item.id).sort(),[...ids].sort());
  assert.deepEqual(shuffled.questions.find(item=>item.questionNumber===34).sharedContext,paper.questions[33].sharedContext);

  const inventory = await (await send('/api/pyqs/inventory?preparationExam=CSE')).json();
  const leaves = inventory.nodes.filter(node=>node.subjectId==='subject:csat'&&node.kind==='subtopic');
  const placements2023 = leaves.flatMap(node=>node.questionIdsByExam.CSE).filter(id=>id.startsWith('cse-2023-csat-'));
  assert.deepEqual(placements2023.sort(),[...ids].sort());
  for (const placement of placements) {
    assert.ok(leaves.find(node=>node.id===placement.subtopicId)?.questionIdsByExam.CSE.includes(placement.questionId));
  }
  const leafId = number => placements.find(placement=>placement.questionId===ids[number-1]).subtopicId.split(':').at(-1);
  assert.equal(leafId(19),'counting-and-arrangements');
  assert.equal(leafId(67),'area-and-tiling');
  assert.equal(leafId(79),'cubes-and-spatial-reasoning');
  for (const number of [38,39,56,57,58,59,60]) assert.equal(leafId(number),'data-sufficiency');
  const gs = await (await send('/api/practice-snapshots',{...recipe,paperKeys:['CSE:paper:2023']})).json();
  assert.equal(gs.questions.length,100);
  assert.ok(gs.questions.every(question=>!ids.includes(question.id)));

  for (const option of 'ABCD') {
    const grading = await send('/api/practice/grade',{questionIds:ids,answers:Object.fromEntries(ids.map(id=>[id,option]))});
    assert.equal(grading.status,200);
    const result = await grading.json();
    assert.equal(result.scored,80);
    for (const [i,id] of ids.entries()) {
      assert.equal(result.feedback[id].correct,key[i]===option,id);
      assert.equal(result.feedback[id].correctAnswer,key[i],id);
    }
  }
});
