import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import release from '../content/capf-2026-i-official-paper.json' with { type: 'json' };

const server = import('../dist/server/index.js');
async function post(path, request) {
  const { default: worker } = await server;
  const response = await worker.fetch(
    new Request('http://localhost' + path, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(request),
    }),
    { ASSETS: { fetch: async () => new Response(null, { status: 404 }) } },
    { waitUntil() {}, passThroughOnException() {} },
  );
  const result = await response.json();
  assert.ok(response.ok, JSON.stringify(result));
  return result;
}

test('CAPF 2026 Paper I preserves original order, approved topics and its unscored slot', async () => {
  const snapshot = await post('/api/practice-snapshots', {
    version: 5, paperKeys: ['CAPF:paper:2026'], count: 'all', order: 'newest', durationMinutes: 120,
  });
  assert.equal(snapshot.matchingCount, 125);
  assert.equal(Object.keys(release.baselines).length, 25);
  assert.deepEqual(snapshot.questions.map(q => q.questionNumber), Array.from({ length: 125 }, (_, i) => i + 1));
  for (const [index, q] of snapshot.questions.entries()) {
    const reviewed = release.questions[index];
    assert.equal(q.id, reviewed.id);
    assert.deepEqual(q.promptLines, reviewed.promptLines);
    assert.deepEqual(q.options, reviewed.options);
    assert.equal(q.answerKeyStatus, q.questionNumber === 41 ? 'dropped' : 'official-provisional');
    assert.equal(q.subtopic, reviewed.taxonomySubtopic);
    for (const key of ['answer', 'acceptedAnswers', 'explanation']) assert.ok(!Object.hasOwn(q, key), q.id);
  }
  const figure = snapshot.questions[67].figure;
  assert.ok(figure?.src);
  assert.equal(createHash('sha256').update(readFileSync('public' + figure.src)).digest('hex'), release.questions[67].source.figureSha256);
  assert.equal(createHash('sha256').update(readFileSync('public' + release.evidence.asset)).digest('hex'), release.evidence.sha256);
  assert.equal(snapshot.questions[69].promptLines.filter(line => line.startsWith('|')).length, 6);
});

test('CAPF source practice reaches reviewed topic leaves outside the shared GS roster', async () => {
  const snapshot = await post('/api/practice-snapshots', {
    version: 4, sourceExam: 'CAPF', subjectIds: ['subject:general-mental-ability'],
    paths: [{ subtopicId: 'subtopic:general-mental-ability:logical-reasoning:logical-reasoning:counting-and-arrangements', exams: ['CAPF'] }],
    yearsByExam: { CAPF: [2026] }, count: 'all', order: 'newest',
  });
  assert.equal(snapshot.recipe.sourceExam, 'CAPF');
  assert.deepEqual(snapshot.questions.map(question => question.questionNumber), [63, 67, 68]);
});

test('CAPF 2026 grades every option against the reviewed key and zeroes dropped Q41', async () => {
  const questions = release.questions;
  const questionIds = questions.map(q => q.id);
  for (const letter of ['A', 'B', 'C', 'D', undefined]) {
    const grade = await post('/api/practice/grade', {
      questionIds, contentRevisions: { 'capf-2026-i-76': 1 },
      answers: letter ? Object.fromEntries(questionIds.map(id => [id, letter])) : {},
    });
    const correct = letter ? questions.filter(q => q.answer === letter).length : 0;
    assert.equal(grade.total, 125);
    assert.equal(grade.scored, 124);
    assert.equal(grade.excluded, 1);
    assert.equal(grade.correct, correct);
    assert.equal(grade.incorrect, letter ? 124 - correct : 0);
    assert.equal(grade.unattempted, letter ? 0 : 124);
    for (const q of questions) {
      const feedback = grade.feedback[q.id];
      assert.equal(feedback.correctAnswer, q.answer || null, q.id);
      assert.equal(feedback.disposition, q.answer ? 'scored' : 'excluded', q.id);
      assert.equal(feedback.correct, q.answer ? q.answer === letter : null, q.id);
    }
  }
  const historical = await post('/api/practice/grade', { questionIds: ['capf-2026-i-76'], answers: { 'capf-2026-i-76': 'A' } });
  assert.equal(historical.excluded, 1);
  assert.match(historical.feedback['capf-2026-i-76'].exclusionReason, /predates a material correction/);
});
