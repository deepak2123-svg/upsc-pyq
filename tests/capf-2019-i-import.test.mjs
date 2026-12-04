import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import release from '../content/capf-2019-i-official-paper.json' with {type:'json'};
import key from '../content/audits/capf-2019-i/series-a-key.json' with {type:'json'};

const worker = import('../dist/server/index.js');
async function request(path, init) {
  const { default: app } = await worker;
  const response = await app.fetch(
    new Request('http://localhost' + path, init),
    { ASSETS: { fetch: async () => new Response(null, { status: 404 }) } },
    { waitUntil() {}, passThroughOnException() {} },
  );
  const result = await response.json();
  assert.ok(response.ok, JSON.stringify(result));
  return result;
}

function post(path, body) {
  return request(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
}

test('CAPF 2019 matches the archived Series A key and preserves all printed numbers', async () => {
  assert.equal(createHash('sha256').update(readFileSync('public' + release.evidence.asset)).digest('hex'), key.keyPdfSha256);
  assert.equal(Object.keys(release.baselines).length, 22);
  const snapshot = await post('/api/practice-snapshots', { version: 5, paperKeys: ['CAPF:paper:2019'], count: 'all', order: 'newest' });
  assert.equal(snapshot.matchingCount, 125);
  assert.equal(snapshot.questions.length, 125);
  assert.ok(!Object.hasOwn(snapshot, 'classificationRevision'));
  for (const [i, question] of snapshot.questions.entries()) {
    const original = release.questions[i];
    assert.equal(question.questionNumber, i + 1);
    assert.deepEqual(question.options, original.options);
    assert.deepEqual(question.promptLines, original.promptLines);
    assert.equal(question.subtopic, original.taxonomySubtopic);
    assert.deepEqual(original.acceptedAnswers, key.cells[i + 1]);
    assert.equal(question.answerKeyStatus, i === 13 ? 'dropped' : undefined);
    for (const field of ['answer', 'acceptedAnswers', 'explanation', 'classification']) assert.ok(!Object.hasOwn(question, field));
  }
  assert.equal(snapshot.questions[95].subtopic, 'ITCZ');
  assert.equal(snapshot.questions[96].subtopic, 'Fluvial Landforms');
  for (const [index, name, anchor] of [[112, 'map', 6], [115, 'number-wheel', 0], [119, 'map', 6]]) {
    const question = snapshot.questions[index];
    assert.equal(question.figure.src, `/question-figures/capf-2019-i-q${index + 1}-${name}.png`);
    assert.equal(question.figure.after, question.promptLines[anchor]);
    assert.equal(createHash('sha256').update(readFileSync('public' + question.figure.src)).digest('hex'), release.questions[index].source.figureSha256);
  }
});

test('CAPF 2019 thematic snapshots bind reviewed tags to the selected taxonomy', async () => {
  const revision = 'capf-2019-i-thematic-v1';
  const capf = number => `capf-2019-i-${number}`;
  const cse = await request('/api/pyqs/inventory?preparationExam=CSE');
  const crops = cse.nodes.find(node => node.questionIdsByExam?.CAPF.includes(capf(29)) && node.label === 'Commercial crops');
  assert.ok(crops);
  const { id, subjectId, label, parentId, order } = crops;
  const leaf = { id, subjectId, label, parentId, order, questionIdsByExam: { CSE: [], CAPF: [capf(29)], CDS: [], NDA: [] } };
  const recipe = {
    version: 4, preparationExam: 'CSE', taxonomyVersion: cse.taxonomyVersion, frozenScopes: [leaf],
    subjectIds: [subjectId], paths: [{ subtopicId: id, exams: ['CAPF'] }], count: 'all', order: 'newest',
  };
  const current = await post('/api/practice-snapshots', recipe);
  assert.equal(current.taxonomyVersion, cse.taxonomyVersion);
  assert.match(current.classificationRevision, /^thematic-[a-f0-9]{20}$/);
  assert.deepEqual(current.questions.map(question => [question.id, question.exam, question.classification]), [
    [capf(29), 'CAPF', { revision, scope: 'prelims', tag: 'Static' }],
  ]);

  const earlierTaxonomy = 'prepared-before-capf-2019-thematic-review';
  const frozen = await post('/api/practice-snapshots', { ...recipe, taxonomyVersion: earlierTaxonomy });
  assert.equal(frozen.recipe.taxonomyVersion, earlierTaxonomy);
  assert.equal(frozen.taxonomyVersion, earlierTaxonomy);
  assert.ok(!Object.hasOwn(frozen, 'classificationRevision'));
  assert.deepEqual(frozen.questions.map(question => question.id), [capf(29)]);
  assert.ok(!Object.hasOwn(frozen.questions[0], 'classification'));

  const nda = await request('/api/pyqs/inventory?preparationExam=NDA');
  const leafFor = number => nda.nodes.find(node => node.questionIdsByExam?.CAPF.includes(capf(number)) && !node.legacyOnly);
  const custom = await post('/api/practice-snapshots', {
    version: 6, preparationExam: 'NDA', viewId: 'nda-gs', taxonomyVersion: nda.taxonomyVersion,
    sources: ['CAPF'], years: [2019], topicQuotas: [121, 124].map(number => {
      const node = leafFor(number);
      assert.ok(node);
      return { scopeId: node.id, count: node.questionIdsByExam.CAPF.filter(questionId => nda.questionYearsById[questionId] === 2019).length };
    }), order: 'newest',
  });
  assert.equal(custom.taxonomyVersion, nda.taxonomyVersion);
  assert.match(custom.classificationRevision, /^thematic-[a-f0-9]{20}$/);
  assert.deepEqual(custom.questions.find(question => question.id === capf(121))?.classification, {
    revision, scope: 'prelims', tag: 'Event-based', eventDate: '2019-01-27', eventPeriod: 'Train 18 official naming',
  });
  assert.deepEqual(custom.questions.find(question => question.id === capf(124))?.classification, { revision, scope: 'defence-only', tag: 'Static' });
  assert.ok(custom.questions.every(question => question.exam === 'CAPF' && question.year === 2019 && !('answer' in question)));
});

test('CAPF 2019 scores every choice against the archived key', async () => {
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
