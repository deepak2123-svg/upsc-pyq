import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import release from '../content/capf-2022-i-official-paper.json' with {type:'json'};
import { questionCorrectionNotice } from '../lib/question-review.ts';
import key from '../content/audits/capf-2022-i/series-a-key.json' with {type:'json'};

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

test('CAPF 2022 matches the archived Series A key and preserves all printed numbers', async () => {
  assert.equal(createHash('sha256').update(readFileSync('public' + release.evidence.asset)).digest('hex'), key.keyPdfSha256);
  assert.equal(Object.keys(release.baselines).length, 23);
  const snapshot = await post('/api/practice-snapshots', { version: 5, paperKeys: ['CAPF:paper:2022'], count: 'all', order: 'newest' });
  assert.equal(snapshot.matchingCount, 125);
  assert.equal(snapshot.questions.length, 125);
  for (const [i, question] of snapshot.questions.entries()) {
    const original = release.questions[i];
    assert.equal(question.questionNumber, i + 1);
    assert.deepEqual(question.options, original.options);
    assert.deepEqual(question.promptLines, original.promptLines);
    assert.equal(question.subtopic, original.taxonomySubtopic);
    assert.deepEqual(original.acceptedAnswers, key.cells[i + 1]);
    assert.equal(question.answerKeyStatus, i + 1 === 40 ? 'dropped' : undefined);
    for (const field of ['answer', 'acceptedAnswers', 'explanation']) assert.ok(!Object.hasOwn(question, field));
  }
  assert.equal(snapshot.questions[60].subtopic, 'Map projections');
  assert.equal(snapshot.questions[118].subtopic, 'Mass Movements');
  for (const [historical, actual] of [[21, 96], [62, 112], [66, 116]]) {
    assert.equal(snapshot.questions[actual - 1].id, 'capf-2022-i-' + historical);
    assert.equal(snapshot.questions[historical - 1].id, 'capf-2022-i-original-' + historical);
  }
});

test('CAPF 2022 scores every choice and omits the dropped slot from marks', async () => {
  const questionIds = release.questions.map(question => question.id);
  for (const attempt of ['A', 'B', 'C', 'D', undefined]) {
    const answers = attempt ? Object.fromEntries(questionIds.map(id => [id, attempt])) : {};
    const grade = await post('/api/practice/grade', { questionIds, answers });
    assert.equal(grade.scored, 124);
    assert.equal(grade.excluded, 1);
    assert.equal(grade.unattempted, attempt ? 0 : 124);
    for (const [i, id] of questionIds.entries()) {
      const expected = key.cells[i + 1];
      const feedback = grade.feedback[id];
      assert.equal(feedback.correct, expected.length === 0 ? null : expected.includes(attempt), id);
      assert.equal(feedback.disposition, expected.length === 0 ? 'excluded' : 'scored', id);
    }
  }
});

test('CAPF 2022 corrects legacy source numbers without invalidating historical choices', async () => {
  for (const [legacyNumber, questionNumber, correct] of [[21, 96, 'C'], [62, 112, 'C'], [66, 116, 'B']]) {
    const id = 'capf-2022-i-' + legacyNumber;
    const grade = await post('/api/practice/grade', { questionIds: [id], answers: { [id]: correct } });
    assert.equal(grade.correct, 1);
    assert.equal(grade.feedback[id].correctAnswer, correct);
    assert.equal(questionCorrectionNotice({ id, exam: 'CAPF', year: 2022, paper: 'I', questionNumber: legacyNumber }), 'Source corrected to CAPF 2022 · I · Q' + questionNumber + '. Your saved question is unchanged.');
  }
});
