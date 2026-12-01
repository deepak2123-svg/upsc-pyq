import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { formatPracticePrompt } from '../lib/practice-prompt.ts';
import { printPromptLines } from '../lib/print-shared-context.ts';

const read = path => JSON.parse(readFileSync(path, 'utf8'));
const paper = read('content/cse-2026-csat-official-paper.json');
const placements = read('content/cse-2026-csat-preparation-placements.json');
const ledger = read('content/audits/cse-2026-csat-review.json');
const {options:key} = read('content/audits/cse-2026-csat-key-transcriptions.json');
const worker = import('../dist/server/index.js');

async function send(path, body) {
  const {default:app} = await worker;
  return app.fetch(new Request('http://localhost'+path, body ? {
    method:'POST', headers:{'content-type':'application/json'}, body:JSON.stringify(body),
  } : undefined), {ASSETS:{fetch:async()=>new Response('',{status:404})}}, {waitUntil(){},passThroughOnException(){}});
}
const recipe = {version:5,paperKeys:['CSE:csat:2026'],count:'all',order:'newest',durationMinutes:120};

test('2026 CSAT preserves every Series A slot, context block, table and exact key choice', () => {
  assert.deepEqual(ledger.questionSlots.map(slot=>slot.printedQuestionNumber),Array.from({length:80},(_,i)=>i+1));
  assert.deepEqual(paper.questions.map(question=>question.answer),key);
  assert.ok(paper.questions.every(question=>question.options[question.answer]));
  const firstFive = paper.questions.slice(0,5);
  assert.ok(firstFive.every(question=>question.sharedContext.id===firstFive[0].sharedContext.id));
  assert.ok(firstFive.every(question=>JSON.stringify(question.options)===JSON.stringify(firstFive[0].options)));
  const [six,seven] = paper.questions.slice(5,7);
  assert.deepEqual(six.sharedContext,seven.sharedContext);
  assert.deepEqual(six.source.originalPages,[3,5]);
  assert.match(six.sharedContext.promptLines.at(-1),/Kalagram.+treasure troves.+creations to behold\./);
  const blocks = formatPracticePrompt(seven.promptLines,{sharedContext:seven.sharedContext,options:seven.options});
  assert.equal(blocks[2].text,'Passage');
  assert.match(blocks.at(-1).text,/correct\?/);
  assert.deepEqual(printPromptLines([seven],true).get(seven.id),seven.promptLines);
  assert.equal(printPromptLines([seven,six],true).get(six.id)[0],'Passage: see Question 7.');
  const table = formatPracticePrompt(paper.questions[69].promptLines).find(block=>block.kind==='data-table');
  assert.deepEqual(table.headings,['Candidate','Score in component 1','Score in component 2','Score in component 3']);
  assert.deepEqual(table.rows,[['1','5','4','6'],['2','4','6','5'],['3','3','2','8'],['4','9','4','3'],['5','8','8','2']]);
  for (const number of [72,73,75]) {
    const question = paper.questions[number-1];
    const list = formatPracticePrompt(question.promptLines).find(block=>block.kind==='match-table');
    assert.equal(list?.left.items.length,4);
    assert.equal(list?.right.items.length,4);
    assert.ok(Object.values(question.options).every(text=>text.includes('\\begin{matrix}')));
  }
});

test('paper snapshots expose no answers, retain context, and distinguish CSAT from GS', async () => {
  const response = await send('/api/practice-snapshots',recipe);
  assert.equal(response.status,201);
  const snapshot = await response.json();
  const ids = paper.questions.map(question=>question.id);
  assert.deepEqual(snapshot.questions.map(question=>question.id),ids);
  assert.ok(snapshot.questions.every(question=>question.paper==='GS-II'&&question.exam==='CSE'));
  assert.ok(snapshot.questions.every(question=>!('answer' in question) && !('acceptedAnswers' in question) && !('explanation' in question)));
  assert.deepEqual(snapshot.sourceExclusions ?? [],[]);
  const shuffled = await (await send('/api/practice-snapshots',{...recipe,order:'shuffle'})).json();
  assert.deepEqual(shuffled.questions.map(item=>item.id).sort(),[...ids].sort());
  assert.deepEqual(shuffled.questions.find(item=>item.questionNumber===7).sharedContext,paper.questions[6].sharedContext);

  const inventory = await (await send('/api/pyqs/inventory?preparationExam=CSE')).json();
  const csat = inventory.nodes.filter(node=>node.subjectId==='subject:csat' && node.kind==='subtopic');
  assert.deepEqual(csat.flatMap(node=>node.questionIdsByExam.CSE).filter(id=>id.startsWith('cse-2026-csat-')).sort(),[...ids].sort());
  for (const placement of placements) {
    assert.ok(csat.find(node=>node.id===placement.subtopicId)?.questionIdsByExam.CSE.includes(placement.questionId));
  }
  const options = placements.find(placement=>placement.questionId==='cse-2026-csat-7');
  const scopedResponse = await send('/api/practice-snapshots',{version:4,preparationExam:'CSE',
    subjectIds:['subject:csat'],paths:[{subtopicId:options.subtopicId,exams:['CSE']}],
    yearsByExam:{CSE:[2026]},count:1,order:'newest'});
  assert.equal(scopedResponse.status,201);
  const singleton = await scopedResponse.json();
  assert.equal(singleton.questions.length,1);
  assert.equal(singleton.questions[0].id,'cse-2026-csat-7');
  assert.deepEqual(singleton.questions[0].sharedContext,paper.questions[6].sharedContext);

  for (const option of 'ABCD') {
    const result = await (await send('/api/practice/grade',{
      questionIds:ids,answers:Object.fromEntries(ids.map(id=>[id,option])),
    })).json();
    assert.equal(result.scored,80);
    for (const [i,id] of ids.entries()) {
      assert.equal(result.feedback[id].correct,key[i]===option,id);
      assert.equal(result.feedback[id].correctAnswer,key[i],id);
    }
  }
});
