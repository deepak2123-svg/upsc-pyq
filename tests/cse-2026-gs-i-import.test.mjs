import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {formatPracticePrompt} from '../lib/practice-prompt.ts';

const read = (path) => JSON.parse(readFileSync(path, 'utf8'));
const paper = read('content/cse-2026-gs-i-official-paper.json');
const ledger = read('content/audits/cse-2026-gs-i-review.json');
const original = new Map(read('content/question-bank.json').questions.map(question => [question.id, question]));
const key = read('content/audits/cse-2026-gs-i-key-transcriptions.json').options;
const worker = import('../dist/server/index.js');
async function send(path, body) {
  const {default: app} = await worker;
  return app.fetch(new Request('http://localhost'+path, body ? {
    method: 'POST', headers: {'content-type':'application/json'}, body: JSON.stringify(body),
  } : undefined), {ASSETS:{fetch:async()=>new Response('',{status:404})}}, {waitUntil(){},passThroughOnException(){}});
}

test('2026 GS accounts for the original 100 slots and keeps canonical records and exact choices', () => {
  assert.deepEqual(ledger.questionSlots.map(slot=>slot.printedQuestionNumber), Array.from({length:100},(_,i)=>i+1));
  assert.equal(new Set(paper.questions.map(question=>question.id)).size,100);
  assert.equal(Object.keys(paper.baselines).length,35);
  for (const question of paper.questions) {
    assert.deepEqual(question.acceptedAnswers, key[question.questionNumber-1] === 'X' ? [] : [key[question.questionNumber-1]]);
    const previous = original.get(question.id);
    if (previous) {
      assert.equal(question.sourceTextHash,previous.sourceTextHash);
      assert.equal(question.answer,previous.answer);
      assert.deepEqual(question.options,previous.options);
    }
  }
  for (const [number, rows] of [[63,3],[98,4]]) {
    const blocks = formatPracticePrompt(paper.questions[number-1].promptLines);
    const table = blocks.find(block=>block.kind==='data-table');
    assert.equal(table.headings.length,4);
    assert.equal(table.rows.length,rows);
    assert.match(blocks.at(-1).text, /above rows/);
  }
  for (const number of [67,71,72,76]) {
    const blocks = formatPracticePrompt(paper.questions[number-1].promptLines);
    const table = blocks.find(block=>block.kind==='match-table');
    assert.equal(table.left.items.length,4,'Q'+number);
    assert.equal(table.right.items.length,4,'Q'+number);
  }
});

test('2026 GS practice includes all 100 slots and gives Q64 no marks for any option', async () => {
  const expected = paper.questions.filter(question=>question.questionNumber!==64);
  const response = await send('/api/practice-snapshots', {
    version:5, paperKeys:['CSE:paper:2026'], count:'all', order:'newest', durationMinutes:120,
  });
  assert.equal(response.status,201);
  const snapshot = await response.json();
  assert.equal(snapshot.matchingCount,100);
  assert.deepEqual(snapshot.questions.map(question=>question.id),paper.questions.map(question=>question.id));
  assert.ok(snapshot.questions.every(question=>question.answer===undefined && question.explanation===undefined));
  assert.ok(snapshot.questions.every(question=>question.answerKeyStatus===(question.questionNumber===64 ? 'dropped' : 'official-provisional')));
  assert.deepEqual(snapshot.sourceExclusions??[],[]);

  const occupied = new Set();
  const inventory = await (await send('/api/pyqs/inventory?preparationExam=CSE')).json();
  const gs = inventory.preparationViews.find(view=>view.id==='cse-gs');
  const csat = inventory.preparationViews.find(view=>view.id==='cse-csat');
  for (const leaf of inventory.nodes.filter(node=>node.kind==='subtopic'&&gs.subjectIds.includes(node.subjectId))) {
    for (const id of leaf.questionIdsByExam.CSE) occupied.add(id);
  }
  assert.deepEqual(expected.filter(question=>!occupied.has(question.id)).map(q=>q.id),[]);
  const csatIds = inventory.nodes.filter(node=>csat.subjectIds.includes(node.subjectId)).flatMap(node=>node.questionIdsByExam?.CSE ?? []);
  assert.ok(csatIds.every(id=>!occupied.has(id)));

  const questionIds = snapshot.questions.map(question=>question.id);
  for (const option of 'ABCD') {
    const graded = await (await send('/api/practice/grade',{
      questionIds,answers:Object.fromEntries(questionIds.map(id=>[id,option])),
    })).json();
    assert.equal(graded.scored,99);
    assert.equal(graded.excluded,1);
    assert.equal(graded.feedback[paper.questions[63].id].correct,null);
    for (const question of expected) assert.equal(graded.feedback[question.id].correct,question.answer===option,question.id);
  }
  const withdrawn = 'cse-2026-gs-i-64';
  const held = await (await send('/api/practice/grade',{questionIds:[withdrawn],answers:{[withdrawn]:'A'}})).json();
  assert.equal(held.excluded,1);
  assert.equal(held.scored,0);
  assert.equal(held.feedback[withdrawn].correct,null);
});
