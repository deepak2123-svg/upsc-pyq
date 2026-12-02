import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { formatPracticePrompt } from '../lib/practice-prompt.ts';
import { printPromptLines } from '../lib/print-shared-context.ts';

const read = path => JSON.parse(readFileSync(path, 'utf8'));
const paper = read('content/cse-2015-csat-official-paper.json');
const placements = read('content/cse-2015-csat-preparation-placements.json');
const { options: key } = read('content/audits/cse-2015-csat-key-transcriptions.json');
const eligible = paper.questions.filter(question => question.answer);
const ids = eligible.map(question => question.id);
const worker = import('../dist/server/index.js');
const recipe = { version:5, paperKeys:['CSE:csat:2015'], count:'all', order:'newest', durationMinutes:120 };

async function send(path, body) {
  const { default:app } = await worker;
  const response = await app.fetch(new Request('http://localhost'+path, body ? {
    method:'POST', headers:{'content-type':'application/json'}, body:JSON.stringify(body),
  } : undefined), { ASSETS:{fetch:async()=>new Response('',{status:404})} }, {waitUntil(){},passThroughOnException(){}});
  assert.equal(response.status, path==='/api/practice-snapshots' ? 201 : 200);
  return response.json();
}

test('2015 CSAT preserves its source identity, passages, printed notation and final key', () => {
  const question = n => paper.questions[n-1];
  assert.deepEqual(paper.questions.map(q=>q.questionNumber), Array.from({length:80},(_,i)=>i+1));
  assert.deepEqual(paper.questions.map(q=>q.answer ?? '-'), key);
  assert.deepEqual(paper.evidence.droppedQuestions, [51]);
  assert.equal(question(51).source.answerStatus, 'withdrawn');
  assert.equal(createHash('sha256').update(readFileSync('public'+paper.evidence.asset)).digest('hex'),paper.evidence.sha256);
  const items = paper.questions.filter(q=>q.sharedContext);
  assert.equal(items.length,32);
  assert.equal(new Set(items.map(q=>q.sharedContext.id)).size,24);
  const first = question(6), second = question(8), crossPage = question(28);
  assert.deepEqual(first.sharedContext,second.sharedContext);
  assert.deepEqual(crossPage.source.originalPages,[12,16,18]);
  assert.match(crossPage.sharedContext.promptLines.at(-1),/non-income aspects of human development\.$/);
  assert.deepEqual(printPromptLines([second],true).get(second.id),second.promptLines);
  assert.equal(printPromptLines([second,first],true).get(first.id)[0],'Passage – 6: see Question 8.');
  const table = n => formatPracticePrompt(question(n).promptLines).find(block=>block.kind==='data-table');
  assert.deepEqual(table(10).rows[0],['Price (in ₹ per litre)','40','50','60','75']);
  assert.deepEqual(table(12).rows[1],['6','56','90','2','20','0']);
  for (const n of [11,14,52,58,59]) {
    assert.equal(question(n).requiresFigure,true);
    assert.ok(readFileSync('public'+question(n).figureKey).length>100);
  }
  for (const n of [11,14]) assert.deepEqual(Object.keys(question(n).optionFigures),['A','B','C','D']);
});

test('2015 CSAT practice preserves source coverage and grades all 316 scored choices', async () => {
  const snapshot = await send('/api/practice-snapshots',recipe);
  assert.equal(snapshot.matchingCount,80);
  assert.deepEqual(snapshot.questions.map(q=>q.id),paper.questions.map(q=>q.id));
  assert.ok(snapshot.questions.every(q=>q.paper==='GS-II'&&q.year===2015&&q.exam==='CSE'
    && !('answer' in q) && !('acceptedAnswers' in q) && !('explanation' in q)));
  assert.deepEqual(snapshot.questions.filter(q=>q.answerKeyStatus==='dropped').map(q=>q.questionNumber),[51]);
  assert.deepEqual(snapshot.sourceExclusions??[],[]);
  const shuffled = await send('/api/practice-snapshots',{...recipe,order:'shuffle'});
  assert.deepEqual(shuffled.questions.map(q=>q.id).sort(),paper.questions.map(q=>q.id).sort());
  assert.deepEqual(shuffled.questions.find(q=>q.questionNumber===28).sharedContext,paper.questions[27].sharedContext);

  const inventory = await send('/api/pyqs/inventory?preparationExam=CSE');
  const leaves = inventory.nodes.filter(node=>node.subjectId==='subject:csat'&&node.kind==='subtopic');
  const memberships = leaves.flatMap(node=>node.questionIdsByExam.CSE).filter(id=>id.startsWith('cse-2015-csat-'));
  assert.deepEqual(memberships.sort(),[...ids].sort());
  for (const placement of placements) {
    assert.ok(leaves.find(node=>node.id===placement.subtopicId)?.questionIdsByExam.CSE.includes(placement.questionId));
  }
  const leaf = number => placements.find(item=>item.questionId===paper.questions[number-1].id).subtopicId.split(':').at(-1);
  assert.equal(leaf(3),'inference-and-assumptions');
  assert.equal(leaf(11),'figure-series-and-pattern-recognition');
  assert.equal(leaf(55),'syllogisms');
  assert.equal(leaf(59),'bar-and-line-charts');
  assert.equal(leaf(72),'arrangements-and-puzzles');
  const gs = await send('/api/practice-snapshots',{...recipe,paperKeys:['CSE:paper:2015']});
  assert.equal(gs.questions.length,100);
  assert.ok(gs.questions.every(q=>q.paper==='GS-I'));

  const withdrawnId = paper.questions[50].id;
  const questionIds = [...ids,withdrawnId];
  for (const option of 'ABCD') {
    const result = await send('/api/practice/grade',{questionIds,answers:Object.fromEntries(questionIds.map(id=>[id,option]))});
    assert.equal(result.scored,79);
    assert.equal(result.excluded,1);
    assert.equal(result.feedback[withdrawnId].correctAnswer,null);
    for (const question of eligible) {
      const expected = key[question.questionNumber-1];
      assert.equal(result.feedback[question.id].correct,expected===option,question.id);
      assert.equal(result.feedback[question.id].correctAnswer,expected,question.id);
    }
  }
});
