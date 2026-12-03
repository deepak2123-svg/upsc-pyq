import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { formatPracticePrompt } from '../lib/practice-prompt.ts';
import release from '../content/capf-2014-i-official-paper.json' with {type:'json'};
import key from '../content/audits/capf-2014-i/series-a-key.json' with {type:'json'};

const worker = import('../dist/server/index.js');
const fileHash = path => createHash('sha256').update(readFileSync('public' + path)).digest('hex');

async function post(path, body) {
  const { default: app } = await worker;
  const response = await app.fetch(
    new Request('http://localhost' + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }),
    { ASSETS: { fetch: async () => new Response(null, { status: 404 }) } },
    { waitUntil() {}, passThroughOnException() {} },
  );
  const result = await response.json();
  assert.ok(response.ok, JSON.stringify(result));
  return result;
}

test('CAPF 2014 preserves the complete Series A booklet and its original figures', async () => {
  assert.equal(fileHash(release.evidence.asset), key.keyPdfSha256);
  const snapshot = await post('/api/practice-snapshots', { version:5, paperKeys:['CAPF:paper:2014'], count:'all', order:'newest' });
  assert.equal(snapshot.matchingCount, 125);
  assert.equal(snapshot.questions.length, 125);
  for (const [index, question] of snapshot.questions.entries()) {
    const original = release.questions[index];
    assert.equal(question.questionNumber, index + 1);
    assert.equal(question.id, original.id);
    assert.deepEqual(question.options, original.options);
    assert.deepEqual(question.promptLines, original.promptLines);
    assert.equal(question.subtopic, original.taxonomySubtopic);
    assert.deepEqual(original.acceptedAnswers, key.cells[index + 1]);
    assert.equal(question.answerKeyStatus, undefined);
    for (const field of ['answer','acceptedAnswers','explanation']) assert.ok(!Object.hasOwn(question, field));
    if (original.figureKey) assert.equal(fileHash(question.figure.src), original.source.figureSha256);
    if (original.optionFigures) {
      assert.deepEqual(question.optionFigures, original.optionFigures);
      for (const [letter,path] of Object.entries(question.optionFigures)) assert.equal(fileHash(path), original.source.optionFigureSha256[letter]);
    }
  }
  for (const range of [[1,2,3,4,5,6,7],[94,95,96,97]]) {
    for (const number of range) {
      const question = snapshot.questions[number - 1];
      assert.deepEqual(question.sharedContext, release.questions[number - 1].sharedContext);
      assert.equal(question.sharedContext.id, snapshot.questions[range[0] - 1].sharedContext.id);
      const blocks = formatPracticePrompt(question.promptLines, { sharedContext:question.sharedContext });
      if (number >= 94) assert.ok(blocks.some(block => block.kind === 'data-table'));
      else assert.equal(question.options.C, 'Statement I is true but Statement II is false');
    }
  }
  for (const number of [62,74,87,103,113]) {
    const blocks = formatPracticePrompt(snapshot.questions[number - 1].promptLines);
    assert.equal(blocks.find(block => block.kind === 'match-table')?.left.items.length, 4, 'Q' + number);
    assert.equal(blocks.at(-1).text, 'Code:');
  }
});

test('CAPF 2014 grades all four choices and blanks, with all Series A slots scored', async () => {
  const questionIds = release.questions.map(question => question.id);
  for (const attempt of ['A','B','C','D',undefined]) {
    const answers = attempt ? Object.fromEntries(questionIds.map(id => [id,attempt])) : {};
    const grade = await post('/api/practice/grade', { questionIds, answers });
    assert.equal(grade.scored, 125);
    assert.equal(grade.excluded, 0);
    assert.equal(grade.unattempted, attempt ? 0 : 125);
    for (const [index,id] of questionIds.entries()) {
      const expected = key.cells[index + 1];
      assert.equal(grade.feedback[id].correct, expected.length ? expected.includes(attempt) : null, id);
      assert.equal(grade.feedback[id].disposition, expected.length ? 'scored' : 'excluded', id);
    }
  }
});
