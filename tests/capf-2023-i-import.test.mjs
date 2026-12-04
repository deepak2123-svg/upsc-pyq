import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import release from '../content/capf-2023-i-official-paper.json' with {type:'json'};
import key from '../content/audits/capf-2023-i/series-a-key.json' with {type:'json'};
import { formatPracticePrompt } from '../lib/practice-prompt.ts';

const worker = import('../dist/server/index.js');
async function request(path, body) {
  const { default: app } = await worker;
  const response = await app.fetch(
    new Request('http://localhost' + path, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : undefined),
    { ASSETS: { fetch: async () => new Response(null, { status: 404 }) } },
    { waitUntil() {}, passThroughOnException() {} },
  );
  const result = await response.json();
  assert.ok(response.ok, JSON.stringify(result));
  return result;
}

test('CAPF 2023 preserves source membership, approved placements and the three dropped slots', async () => {
  assert.equal(createHash('sha256').update(readFileSync('public' + release.evidence.asset)).digest('hex'), key.keyPdfSha256);
  assert.equal(Object.keys(release.baselines).length, 27);
  const snapshot = await request('/api/practice-snapshots', { version: 5, paperKeys: ['CAPF:paper:2023'], count: 'all', order: 'newest' });
  assert.equal(snapshot.matchingCount, 125);
  assert.equal(snapshot.questions.length, 125);
  for (const [i, question] of snapshot.questions.entries()) {
    const original = release.questions[i];
    assert.equal(question.questionNumber, i + 1);
    assert.deepEqual(question.options, original.options);
    assert.deepEqual(question.promptLines, original.promptLines);
    assert.equal(question.subtopic, original.taxonomySubtopic);
    assert.deepEqual(original.acceptedAnswers, key.cells[i + 1]);
    assert.equal(question.answerKeyStatus, original.answer ? undefined : 'dropped');
    for (const field of ['answer', 'acceptedAnswers', 'explanation']) assert.ok(!Object.hasOwn(question, field));
  }
  for (const number of [78, 79, 80]) {
    const question = snapshot.questions[number - 1];
    assert.equal(question.sharedContext.id, 'capf-2023-i-78-80-vowel-table');
    const table = formatPracticePrompt(question.promptLines, question).find(block => block.kind === 'data-table');
    assert.deepEqual(table?.headings, ['Vowel', 'A', 'E', 'I', 'O', 'U']);
    assert.deepEqual(table?.rows, [['Percentage', '20', '45', '15', '8', '12']]);
  }
  assert.equal(snapshot.questions[94].contentRevision, 1);
});

test('CAPF 2023 grades every choice and retains historical answers for the corrected table', async () => {
  const questionIds = release.questions.map(question => question.id);
  for (const attempt of ['A', 'B', 'C', 'D', undefined]) {
    const answers = attempt ? Object.fromEntries(questionIds.map(id => [id, attempt])) : {};
    const grade = await request('/api/practice/grade', { questionIds, answers, contentRevisions: { 'capf-2023-i-95': 1 } });
    assert.equal(grade.scored, 122);
    assert.equal(grade.excluded, 3);
    assert.equal(grade.unattempted, attempt ? 0 : 122);
    for (const [i, id] of questionIds.entries()) {
      const expected = key.cells[i + 1];
      const feedback = grade.feedback[id];
      assert.equal(feedback.correct, expected.length === 0 ? null : expected.includes(attempt), id);
      assert.equal(feedback.disposition, expected.length === 0 ? 'excluded' : 'scored', id);
    }
  }
  const historical = await request('/api/practice/grade', {
    questionIds: ['capf-2023-i-95'], answers: { 'capf-2023-i-95': 'D' },
  });
  assert.equal(historical.excluded, 1);
  assert.match(historical.feedback['capf-2023-i-95'].exclusionReason, /predates a material correction/);
});

test('CAPF 2023 vowel questions retain their shared table in a custom CSAT test', async () => {
  const inventory = await request('/api/pyqs/inventory?preparationExam=CSE');
  const scopeId = 'subtopic:csat:data-interpretation:interpreting-data:tables';
  const sharedQuestions = release.questions.slice(77, 80);
  const probabilityId = 'subtopic:csat:basic-numeracy:applied-arithmetic:probability';
  const leaf = inventory.nodes.find(node => node.id === scopeId);
  const expected = sharedQuestions.map(question => question.id).sort();
  assert.deepEqual(leaf.questionIdsByExam.CAPF.filter(id => inventory.questionYearsById[id] === 2023).sort(), expected.slice(1));
  const snapshot = await request('/api/practice-snapshots', {
    version: 6, preparationExam: 'CSE', viewId: 'cse-csat', taxonomyVersion: inventory.taxonomyVersion,
    sources: ['CAPF'], years: [2023], topicQuotas: [{ scopeId, count: 2 }, { scopeId: probabilityId, count: 1 }], order: 'newest',
  });
  assert.deepEqual(snapshot.questions.map(question => question.id).sort(), expected);
  for (const question of snapshot.questions) {
    const original = sharedQuestions.find(item => item.id === question.id);
    assert.deepEqual([question.exam, question.year, question.questionNumber, question.subtopic],
      ['CAPF', 2023, original.questionNumber, original.questionNumber === 78 ? 'Probability' : 'Tables']);
    assert.deepEqual(question.sharedContext, original.sharedContext);
    assert.deepEqual(question.options, original.options);
    assert.ok(!('answer' in question) && !('acceptedAnswers' in question));
  }
});
