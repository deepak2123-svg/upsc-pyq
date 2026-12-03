import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import release from '../content/capf-2020-i-official-paper.json' with {type:'json'};
import key from '../content/audits/capf-2020-i/series-a-key.json' with {type:'json'};

const worker = import('../dist/server/index.js');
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

test('CAPF 2020 matches the archived Series A key and preserves all printed numbers', async () => {
  assert.equal(createHash('sha256').update(readFileSync('public' + release.evidence.asset)).digest('hex'), key.keyPdfSha256);
  assert.equal(Object.keys(release.baselines).length, 22);
  const snapshot = await post('/api/practice-snapshots', { version: 5, paperKeys: ['CAPF:paper:2020'], count: 'all', order: 'newest' });
  assert.equal(snapshot.matchingCount, 125);
  assert.equal(snapshot.questions.length, 125);
  for (const [i, question] of snapshot.questions.entries()) {
    const original = release.questions[i];
    assert.equal(question.questionNumber, i + 1);
    assert.deepEqual(question.options, original.options);
    assert.deepEqual(question.promptLines, original.promptLines);
    assert.equal(question.subtopic, original.taxonomySubtopic);
    assert.deepEqual(original.acceptedAnswers, key.cells[i + 1]);
    assert.equal(question.answerKeyStatus, undefined);
    for (const field of ['answer', 'acceptedAnswers', 'explanation']) assert.ok(!Object.hasOwn(question, field));
  }
  assert.equal(snapshot.questions[41].subtopic, 'Coastal Landforms');
  assert.equal(snapshot.questions[95].subtopic, 'Biome classification and distribution');
  const figure = snapshot.questions[122].figure;
  assert.equal(figure.src, '/question-figures/capf-2020-i-q123-number-wheel.png');
  assert.equal(figure.after, snapshot.questions[122].promptLines[0]);
  assert.equal(createHash('sha256').update(readFileSync('public' + figure.src)).digest('hex'), release.questions[122].source.figureSha256);
});

test('CAPF 2020 scores every choice against the archived key', async () => {
  const questionIds = release.questions.map(question => question.id);
  for (const attempt of ['A', 'B', 'C', 'D', undefined]) {
    const answers = attempt ? Object.fromEntries(questionIds.map(id => [id, attempt])) : {};
    const grade = await post('/api/practice/grade', { questionIds, answers });
    assert.equal(grade.scored, 125);
    assert.equal(grade.excluded, 0);
    assert.equal(grade.unattempted, attempt ? 0 : 125);
    for (const [i, id] of questionIds.entries()) {
      const expected = key.cells[i + 1];
      const feedback = grade.feedback[id];
      assert.equal(feedback.correct, expected.length === 0 ? null : expected.includes(attempt), id);
      assert.equal(feedback.disposition, expected.length === 0 ? 'excluded' : 'scored', id);
    }
  }
});
