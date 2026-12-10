import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import release from '../content/capf-2018-i-official-paper.json' with {type:'json'};
import policy from '../content/capf-2018-i-official-review-policy.json' with {type:'json'};
import key from '../content/audits/capf-2018-i/series-a-key.json' with {type:'json'};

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

test('CAPF 2018 matches the archived Series A key and preserves all printed numbers', async () => {
  assert.equal(createHash('sha256').update(readFileSync('public' + release.evidence.asset)).digest('hex'), key.keyPdfSha256);
  assert.equal(Object.keys(release.baselines).length, 33);
  const snapshot = await post('/api/practice-snapshots', { version: 5, paperKeys: ['CAPF:paper:2018'], count: 'all', order: 'newest' });
  assert.equal(snapshot.matchingCount, 125);
  assert.equal(snapshot.questions.length, 125);
  for (const [i, question] of snapshot.questions.entries()) {
    const original = release.questions[i];
    assert.equal(question.questionNumber, i + 1);
    assert.deepEqual(question.options, original.options);
    assert.deepEqual(question.promptLines, original.promptLines);
    assert.equal(question.subtopic, original.taxonomySubtopic);
    assert.deepEqual(original.acceptedAnswers, key.cells[i + 1]);
    assert.equal(question.answerKeyStatus, [41, 92, 108, 124].includes(i + 1) ? 'dropped' : undefined);
    for (const field of ['answer', 'acceptedAnswers', 'explanation']) assert.ok(!Object.hasOwn(question, field));
  }
  assert.equal(snapshot.questions[15].subtopic, 'Groundwater and Karst Landforms');
  assert.equal(snapshot.questions[36].subtopic, 'Coral Reefs and Atolls');
  assert.equal(snapshot.questions[73].id, 'cds-2018-2018-74');
  assert.equal(snapshot.questions[115].id, 'capf-2018-i-116');
  for (const question of snapshot.questions.slice(58, 66)) {
    assert.match(question.promptLines[1], /eight \(8\) items/);
    assert.equal(question.options.A, snapshot.questions[58].options.A);
  }
  for (const [index, name, anchor] of [[16, 'segment', 0], [18, 'number-diagrams', 0], [54, 'triangle', 0]]) {
    const question = snapshot.questions[index];
    assert.equal(question.figure.src, `/question-figures/capf-2018-i-q${index + 1}-${name}.png`);
    assert.equal(question.figure.after, question.promptLines[anchor]);
    assert.equal(createHash('sha256').update(readFileSync('public' + question.figure.src)).digest('hex'), release.questions[index].source.figureSha256);
  }
});

test('CAPF 2018 scores every choice against the archived key', async () => {
  const questionIds = release.questions.map(question => question.id);
  const contentRevisions = Object.fromEntries(questionIds.map(id => [id, policy[id].contentRevision]));
  for (const attempt of ['A', 'B', 'C', 'D', undefined]) {
    const answers = attempt ? Object.fromEntries(questionIds.map(id => [id, attempt])) : {};
    const grade = await post('/api/practice/grade', { questionIds, answers, contentRevisions });
    assert.equal(grade.scored, 121);
    assert.equal(grade.excluded, 4);
    assert.equal(grade.unattempted, attempt ? 0 : 121);
    for (const [i, id] of questionIds.entries()) {
      const expected = key.cells[i + 1];
      const feedback = grade.feedback[id];
      assert.equal(feedback.correct, expected.length === 0 ? null : expected.includes(attempt), id);
      assert.equal(feedback.disposition, expected.length === 0 ? 'excluded' : 'scored', id);
    }
  }
});

test('CAPF 2018 preserves historical revisions and the duplicate alias', async () => {
  const revised = 'cds-2018-2018-82';
  const alias = 'cds-2018-2018-116';
  const result = await post('/api/practice/grade', {
    questionIds: [revised, alias],
    answers: { [revised]: 'A', [alias]: 'B' },
  });
  assert.match(result.feedback[revised].exclusionReason, /predates a material correction/);
  assert.match(result.feedback[alias].exclusionReason, /Duplicate source question/);
});

test('CAPF 2018 keeps corrected source identities in the thematic catalogue and custom practice', async () => {
  const revision = 'capf-2018-i-thematic-v1';
  const archivedId = 'cds-2018-2018-74';
  const duplicate = 'cds-2018-2018-116';
  const droppedIds = [41, 92, 108, 124].map(number => `capf-2018-i-${number}`);
  const cse = await request('/api/pyqs/inventory?preparationExam=CSE');
  const leaves = cse.nodes.filter(node => node.kind === 'subtopic' && !node.legacyOnly);
  const leaf = leaves.find(node => node.questionIdsByExam?.CAPF.includes(archivedId));
  assert.ok(leaf, 'Article 371 has a reviewed CSE GS location under the CAPF source.');
  for (const node of leaves) {
    assert.ok(!node.questionIdsByExam?.CDS.includes(archivedId), node.id);
    for (const ids of Object.values(node.questionIdsByExam ?? {})) {
      assert.ok(!ids.includes(duplicate) && droppedIds.every(id => !ids.includes(id)), node.id);
    }
  }

  const selected = leaf.questionIdsByExam.CAPF.filter(id => cse.questionYearsById[id] === 2018);
  const snapshot = await post('/api/practice-snapshots', {
    version: 6, preparationExam: 'CSE', viewId: 'cse-gs', taxonomyVersion: cse.taxonomyVersion,
    sources: ['CAPF'], years: [2018], topicQuotas: [{ scopeId: leaf.id, count: selected.length }], order: 'newest',
  });
  assert.deepEqual(new Set(snapshot.questions.map(question => question.id)), new Set(selected));
  assert.equal(snapshot.taxonomyVersion, cse.taxonomyVersion);
  assert.match(snapshot.classificationRevision, /^thematic-[a-f0-9]{20}$/);
  assert.ok(snapshot.questions.every(question => question.exam === 'CAPF' && question.year === 2018 && !Object.hasOwn(question, 'answer')));
  assert.deepEqual(snapshot.questions.find(question => question.id === archivedId)?.classification, { revision, scope: 'prelims', tag: 'Static' });
});

test('CAPF 2018 Russian Marxist movements is available in both defence libraries', async t => {
  const original = process.env.UPSC_PDF_GS_PREVIEW;
  t.after(() => {
    if (original === undefined) delete process.env.UPSC_PDF_GS_PREVIEW;
    else process.env.UPSC_PDF_GS_PREVIEW = original;
  });
  const occurrence = 'capf-2018-i-91';
  const layouts = [
    { enabled: '0', parent: 'topic:history:world-history:russian-revolution',
      leafId: 'subtopic:history:world-history:russian-revolution:russian-marxist-movements' },
    { enabled: '1', parent: 'pdf-gs:exam-specific/world-history',
      leafId: 'pdf-gs:exam-specific/world-history/reviewed/russian-marxist-movements' },
  ];
  for (const { enabled, parent, leafId } of layouts) {
    process.env.UPSC_PDF_GS_PREVIEW = enabled;
    const [nda, cds, cse] = await Promise.all(['NDA', 'CDS', 'CSE'].map(exam =>
      request('/api/pyqs/inventory?preparationExam=' + exam)));
    for (const inventory of [nda, cds]) {
      const leaf = inventory.nodes.find(node => node.id === leafId && !node.legacyOnly);
      assert.equal(leaf?.parentId, parent);
      assert.ok(leaf.questionIdsByExam.CAPF.includes(occurrence));
    }
    assert.ok(!cse.nodes.some(node => Object.values(node.questionIdsByExam ?? {}).some(ids => ids.includes(occurrence))));
  }
});
