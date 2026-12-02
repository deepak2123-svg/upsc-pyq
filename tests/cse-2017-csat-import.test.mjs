import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {printPromptLines} from '../lib/print-shared-context.ts';

const read = path => JSON.parse(readFileSync(path, 'utf8'));
const paper = read('content/cse-2017-csat-official-paper.json');
const key = read('content/audits/cse-2017-csat-key-transcriptions.json');
const {questions} = paper;
const question = number => questions[number - 1];
const questionIds = questions.map(({id}) => id);
const worker = import('../dist/server/index.js');

async function post(path, body, status = 200) {
  const {default: app} = await worker;
  const response = await app.fetch(new Request('http://localhost' + path, {
    method: 'POST',
    headers: {'content-type': 'application/json'},
    body: JSON.stringify(body),
  }), {ASSETS: {fetch: async () => new Response('', {status: 404})}}, {waitUntil(){}, passThroughOnException(){}});
  assert.equal(response.status, status);
  return response.json();
}

test('2017 CSAT keeps official choices and the necessary context when separated', () => {
  assert.deepEqual(questions.map(q => q.questionNumber), Array.from({length: 80}, (_, i) => i + 1));
  assert.deepEqual(questions.map(q => q.answer), key.options);
  assert.deepEqual(paper.evidence.droppedQuestions, []);
  assert.equal(question(76).options.C, 'D');
  assert.deepEqual(question(48).source.originalPages, [23, 27, 29]);
  assert.deepEqual(question(78).source.originalPages, [43, 45]);
  assert.equal(new Set(questions.flatMap(q => q.sharedContext?.id ?? [])).size, 32);
  for (const [first, last] of [[9, 10], [47, 48], [69, 71], [76, 78]]) {
    const a = question(first);
    const b = question(last);
    assert.deepEqual(b.sharedContext, a.sharedContext);
    assert.deepEqual(printPromptLines([b], true).get(b.id), b.promptLines);
    assert.equal(printPromptLines([a,b], true).get(b.id)[0], a.sharedContext.label + ': see Question ' + first + '.');
  }
});

test('2017 CSAT grades all 320 options and keeps shared directions in shuffled answer-free practice', async () => {
  const recipe = {version: 5, paperKeys: ['CSE:csat:2017'], count: 'all', order: 'shuffle', durationMinutes: 120};
  const snapshot = await post('/api/practice-snapshots', recipe, 201);
  assert.deepEqual(snapshot.questions.map(q => q.id).sort(), [...questionIds].sort());
  for (const q of snapshot.questions) {
    assert.equal(q.year, 2017);
    assert.equal(q.paper, 'GS-II');
    assert.deepEqual(q.sharedContext, question(q.questionNumber).sharedContext);
    for (const key of ['answer', 'acceptedAnswers', 'explanation']) assert.ok(!(key in q));
  }
  for (const option of 'ABCD') {
    const answers = Object.fromEntries(questionIds.map(id => [id, option]));
    const result = await post('/api/practice/grade', {questionIds, answers});
    assert.equal(result.scored, 80);
    assert.equal(result.excluded, 0);
    for (const {id, answer} of questions) {
      assert.equal(result.feedback[id].correct, answer === option, id);
      assert.equal(result.feedback[id].correctAnswer, answer, id);
    }
  }
});
