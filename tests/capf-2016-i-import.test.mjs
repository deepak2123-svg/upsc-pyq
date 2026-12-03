import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { formatPracticePrompt } from '../lib/practice-prompt.ts';
import release from '../content/capf-2016-i-official-paper.json' with {type:'json'};
import key from '../content/audits/capf-2016-i/series-a-key.json' with {type:'json'};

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

test('CAPF 2016 preserves the complete Series A booklet and its original figures', async () => {
  assert.equal(fileHash(release.evidence.asset), key.keyPdfSha256);
  const snapshot = await post('/api/practice-snapshots', { version:5, paperKeys:['CAPF:paper:2016'], count:'all', order:'newest' });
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
    assert.equal(question.answerKeyStatus, [92,108].includes(index + 1) ? 'dropped' : undefined);
    for (const field of ['answer','acceptedAnswers','explanation']) assert.ok(!Object.hasOwn(question, field));
    if (original.figureKey) assert.equal(fileHash(question.figure.src), original.source.figureSha256);
    if (original.optionFigures) {
      assert.deepEqual(question.optionFigures, original.optionFigures);
      for (const [letter,path] of Object.entries(question.optionFigures)) assert.equal(fileHash(path), original.source.optionFigureSha256[letter]);
    }
  }
  const blocks = formatPracticePrompt(snapshot.questions[55].promptLines);
  const table = blocks.find(block => block.kind === 'data-table');
  assert.deepEqual(table.headings, ['', 'Batch I', 'Batch II', 'Batch III', 'Total']);
  assert.deepEqual(table.rows[0], ['Cricket players', '', '', '8', '14']);
  assert.deepEqual(table.rows[3], ['Total', '', '', '', '']);
  assert.equal(blocks.at(-1).text, 'Which one of the following is correct?');
  for (const number of [5,26,108]) {
    const matched = formatPracticePrompt(snapshot.questions[number - 1].promptLines);
    assert.equal(matched.find(block => block.kind === 'match-table')?.left.items.length, 4);
    assert.equal(matched.at(-1).text, 'Code:');
  }
  const boxes = formatPracticePrompt(snapshot.questions[56].promptLines);
  assert.equal(boxes.length, 1);
  assert.match(boxes[0].text, /randomly from Box I\. If P finds/);
});

test('CAPF 2016 grades all four choices and blanks, with Q92 and Q108 excluded', async () => {
  const questionIds = release.questions.map(question => question.id);
  for (const attempt of ['A','B','C','D',undefined]) {
    const answers = attempt ? Object.fromEntries(questionIds.map(id => [id,attempt])) : {};
    const grade = await post('/api/practice/grade', { questionIds, answers });
    assert.equal(grade.scored, 123);
    assert.equal(grade.excluded, 2);
    assert.equal(grade.unattempted, attempt ? 0 : 123);
    for (const [index,id] of questionIds.entries()) {
      const expected = key.cells[index + 1];
      assert.equal(grade.feedback[id].correct, expected.length ? expected.includes(attempt) : null, id);
      assert.equal(grade.feedback[id].disposition, expected.length ? 'scored' : 'excluded', id);
    }
  }
});
