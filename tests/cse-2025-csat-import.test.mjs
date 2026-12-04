import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { printPromptLines } from '../lib/print-shared-context.ts';

const read = path => JSON.parse(readFileSync(path, 'utf8'));
const paper = read('content/cse-2025-csat-official-paper.json');
const release = read('content/thematic-placement-releases.json').releases.find(row => row.revision === 'cse-2025-csat-thematic-v1');
const {options:key} = read('content/audits/cse-2025-csat-key-transcriptions.json');
const worker = import('../dist/server/index.js');
const recipe = {version:5,paperKeys:['CSE:csat:2025'],count:'all',order:'newest',durationMinutes:120};

async function send(path, body) {
  const {default:app} = await worker;
  return app.fetch(new Request('http://localhost'+path, body ? {
    method:'POST', headers:{'content-type':'application/json'}, body:JSON.stringify(body),
  } : undefined), {ASSETS:{fetch:async()=>new Response('',{status:404})}}, {waitUntil(){},passThroughOnException(){}});
}

test('2025 CSAT preserves the Series A slot sequence, equations, passages and variable choice wording', () => {
  assert.deepEqual(paper.questions.map(question=>question.questionNumber),Array.from({length:80},(_,i)=>i+1));
  assert.deepEqual(paper.questions.map(question=>question.answer),key);
  const question = number => paper.questions[number-1];
  const first = question(1), second = question(2), nextPassage = question(3);
  assert.deepEqual(first.sharedContext,second.sharedContext);
  assert.notEqual(first.sharedContext.id,nextPassage.sharedContext.id);
  assert.equal(new Set(paper.questions.flatMap(q=>q.sharedContext ? [q.sharedContext.id] : [])).size,16);
  assert.deepEqual(question(12).source.originalPages,[7,9]);
  assert.equal(question(12).source.originalPage,9);
  assert.match(question(12).sharedContext.promptLines.at(-1),/Each State in India faces/);
  assert.deepEqual(printPromptLines([second],true).get(second.id),second.promptLines);
  assert.equal(printPromptLines([second,first],true).get(first.id)[0],'Passage – 1: see Question 2.');
  assert.match(question(10).options.A,/\(10\^4-k\^2\)\^2=q\\times 10\^8/);
  for (const number of [68,69,74]) assert.match(question(number).options.D,/can be answered even without/);
  for (const number of [70,73]) assert.match(question(number).options.D,/cannot be answered even using/);
});

test('2025 CSAT has a separate answer-free paper, unique placements and correct grading for all 320 choices', async () => {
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
  assert.deepEqual(shuffled.questions.find(item=>item.questionNumber===12).sharedContext,paper.questions[11].sharedContext);

  const inventory = await (await send('/api/pyqs/inventory?preparationExam=CSE')).json();
  const leaves = inventory.nodes.filter(node=>node.subjectId==='subject:csat'&&node.kind==='subtopic'&&!node.legacyOnly);
  const byId = new Map(snapshot.questions.map(question => [question.id, question]));
  const placements = release.placements.filter(row => row.viewId === 'cse-csat');
  assert.deepEqual(placements.map(row => row.questionId).sort(), [...ids].sort());
  for (const placement of placements) {
    const expected = [placement.primaryLeafId, ...placement.additionalLeafIds].sort();
    const actual = leaves.filter(leaf => leaf.questionIdsByExam.CSE.includes(placement.questionId)).map(leaf => leaf.id).sort();
    assert.deepEqual(actual, expected);
    assert.equal(byId.get(placement.questionId).subtopic, leaves.find(leaf => leaf.id === placement.primaryLeafId).label);
  }
  assert.equal(placements.find(placement=>placement.questionId===ids[14]).primaryLeafId.split(':').at(-1),'cubes-and-spatial-reasoning');
  const gs = await (await send('/api/practice-snapshots',{...recipe,paperKeys:['CSE:paper:2025']})).json();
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
