import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { printPromptLines } from '../lib/print-shared-context.ts';

const read = path => JSON.parse(readFileSync(path, 'utf8'));
const paper = read('content/cse-2024-csat-official-paper.json');
const placements = read('content/cse-2024-csat-preparation-placements.json');
const {options:key} = read('content/audits/cse-2024-csat-key-transcriptions.json');
const worker = import('../dist/server/index.js');
const recipe = {version:5,paperKeys:['CSE:csat:2024'],count:'all',order:'newest',durationMinutes:120};

async function send(path, body) {
  const {default:app} = await worker;
  return app.fetch(new Request('http://localhost'+path, body ? {
    method:'POST', headers:{'content-type':'application/json'}, body:JSON.stringify(body),
  } : undefined), {ASSETS:{fetch:async()=>new Response('',{status:404})}}, {waitUntil(){},passThroughOnException(){}});
}

test('2024 CSAT preserves the Series A sequence and four cross-page passages', () => {
  assert.deepEqual(paper.questions.map(question=>question.questionNumber),Array.from({length:80},(_,i)=>i+1));
  assert.deepEqual(paper.questions.map(question=>question.answer),key);
  assert.equal(paper.evidence.archived,true);
  const question = number => paper.questions[number-1];
  const first = question(1), second = question(2);
  assert.deepEqual(first.sharedContext,second.sharedContext);
  assert.notEqual(first.sharedContext.id,question(3).sharedContext.id);
  assert.equal(new Set(paper.questions.flatMap(item=>item.sharedContext ? [item.sharedContext.id] : [])).size,18);
  for (const [number,pages,ending] of [
    [14,[9,11],/inflammatory the content may be/],
    [23,[13,15],/industrial revolution ended a golden age/],
    [44,[21,23],/usually go their own way in secret/],
    [63,[31,33],/in the midst of a sea of poverty/],
  ]) {
    const item = question(number);
    assert.deepEqual(item.source.originalPages,pages);
    assert.equal(item.source.originalPage,pages.at(-1));
    assert.match(item.sharedContext.promptLines.at(-1),ending);
    assert.deepEqual(printPromptLines([item],true).get(item.id),item.promptLines);
  }
  assert.equal(printPromptLines([second,first],true).get(first.id)[0],'Passage—1: see Question 2.');
  assert.match(question(9).promptLines[0],/25\^\{50\}/);
  assert.match(question(65).promptLines.join(' '),/4\/5.*2\/7/);
  assert.match(question(76).promptLines[0],/≯.*≮/);
  assert.match(question(79).promptLines[0],/place of \*.*84, \*, 258\?/);
});

test('2024 CSAT has a separate answer-free paper, unique placements and correct grading for all 320 choices', async () => {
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
  assert.deepEqual(shuffled.questions.find(item=>item.questionNumber===14).sharedContext,paper.questions[13].sharedContext);

  const inventory = await (await send('/api/pyqs/inventory?preparationExam=CSE')).json();
  const leaves = inventory.nodes.filter(node=>node.subjectId==='subject:csat'&&node.kind==='subtopic');
  const placements2024 = leaves.flatMap(node=>node.questionIdsByExam.CSE).filter(id=>id.startsWith('cse-2024-csat-'));
  assert.deepEqual(placements2024.sort(),[...ids].sort());
  for (const placement of placements) {
    assert.ok(leaves.find(node=>node.id===placement.subtopicId)?.questionIdsByExam.CSE.includes(placement.questionId));
  }
  const leafId = number => placements.find(placement=>placement.questionId===ids[number-1]).subtopicId.split(':').at(-1);
  assert.equal(leafId(5),'cubes-and-spatial-reasoning');
  assert.equal(leafId(30),'units-and-conversions');
  for (const number of [37,38,40]) assert.equal(leafId(number),'clocks-and-calendars');
  const gs = await (await send('/api/practice-snapshots',{...recipe,paperKeys:['CSE:paper:2024']})).json();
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
