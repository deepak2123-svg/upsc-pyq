import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import release2021 from '../content/capf-2021-i-official-paper.json' with {type:'json'};
import release2023 from '../content/capf-2023-i-official-paper.json' with {type:'json'};
import release from '../content/capf-2024-i-official-paper.json' with {type:'json'};
import key from '../content/audits/capf-2024-i/series-a-key.json' with {type:'json'};
import sourceCorrections from '../content/taxonomy/capf-source-placement-corrections.json' with {type:'json'};

const worker = import('../dist/server/index.js');
async function request(path, init) {
  const { default: app } = await worker;
  return app.fetch(
    new Request('http://localhost' + path, init),
    { ASSETS: { fetch: async () => new Response(null, { status: 404 }) } },
    { waitUntil() {}, passThroughOnException() {} },
  );
}

async function post(path, body) {
  const response = await request(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const result = await response.json();
  assert.ok(response.ok, JSON.stringify(result));
  return result;
}

test('CAPF source browsing and topics use shared verified homes and preserve exact saved selections', async () => {
  const response = await request('/api/pyqs/inventory?sourceExam=CAPF');
  assert.equal(response.status, 200);
  const inventory = await response.json();
  const leaves = inventory.nodes.filter(node => node.kind === 'subtopic' && !node.legacyOnly);
  assert.equal(new Set(leaves.flatMap(node => node.questionIdsByExam.CAPF)).size, inventory.mappedCount);
  const id = 'capf-2024-i-101';
  const old = 'subtopic:economy:money-banking:money-and-central-banking:monetary-policy';
  const corrected = 'subtopic:economy:money-banking:money-and-central-banking:liquidity-instruments';
  assert.deepEqual(leaves.filter(node => node.questionIdsByExam.CAPF.includes(id)).map(node => node.id), [corrected]);
  assert.ok(leaves.some(node => node.id === 'subtopic:general-mental-ability:arithmetic:arithmetic:probability'
    && node.questionIdsByExam.CAPF.includes('capf-2022-i-43')));
  assert.ok(leaves.some(node => node.id === 'subtopic:geography:world-geography:world-physical-features:soil-forming-regimes'
    && node.questionIdsByExam.CAPF.includes('capf-2024-i-34')));

  const recipe = {
    version: 4, sourceExam: 'CAPF', subjectIds: ['subject:economy'],
    yearsByExam: { CAPF: [2024] }, count: 'all', order: 'newest',
  };
  const current = await post('/api/practice-snapshots', {
    ...recipe, taxonomyVersion: inventory.taxonomyVersion,
    paths: [{ subtopicId: corrected, exams: ['CAPF'] }],
  });
  const question = current.questions.find(item => item.id === id);
  assert.equal(question.subtopic, 'Liquidity instruments');
  assert.equal(question.questionNumber, 101);
  assert.deepEqual(question.options, release.questions[100].options);
  assert.ok(!Object.hasOwn(question, 'answer'));

  const oldNode = leaves.find(node => node.id === old);
  assert.ok(oldNode);
  const saved = await post('/api/practice-snapshots', {
    ...recipe, taxonomyVersion: 'upsc-prelims-v2-draft',
    paths: [{ subtopicId: old, exams: ['CAPF'] }],
    frozenScopes: [{ id: old, subjectId: oldNode.subjectId, parentId: oldNode.parentId,
      label: oldNode.label, order: oldNode.order, questionIdsByExam: { CSE: [], CAPF: [id], CDS: [], NDA: [] } }],
  });
  assert.deepEqual(saved.questions.map(item => [item.id, item.subtopic]), [[id, 'Monetary policy']]);

  const search = await request('/?q=instruments+of+Monetary+Policy&exam=CAPF');
  assert.equal(search.status, 200);
  const html = await search.text();
  assert.ok(html.includes('/exams/CAPF?scope=' + encodeURIComponent(corrected)));
});

test('CAPF source applies independently reviewed primary placements and native topic equivalents', async () => {
  const response = await request('/api/pyqs/inventory?sourceExam=CAPF');
  assert.equal(response.status, 200);
  const inventory = await response.json();
  const leaves = new Map(inventory.nodes.filter(node => node.kind === 'subtopic' && !node.legacyOnly).map(node => [node.id, node]));
  const cases = Object.fromEntries(sourceCorrections.records.map(row => [row.questionId, row]));
  assert.deepEqual(Object.keys(cases).sort(), [
    'capf-2016-i-38', 'capf-2016-i-53', 'capf-2019-i-34', 'capf-2019-i-56',
    'capf-2020-i-23', 'capf-2020-i-29', 'capf-2021-i-11', 'capf-2021-i-19', 'capf-2021-i-8',
    'capf-2022-i-16', 'capf-2023-i-53', 'capf-2023-i-64', 'capf-2023-i-78',
    'capf-2024-i-11', 'capf-2024-i-20', 'capf-2024-i-35', 'capf-2024-i-51',
  ]);
  const subjectIds = new Set();
  const paths = sourceCorrections.records.map(({ questionId, previousLeafId, destinationLeafId }) => {
    const leaf = leaves.get(destinationLeafId);
    assert.ok(leaf?.questionIdsByExam.CAPF.includes(questionId), questionId);
    assert.ok(!leaves.get(previousLeafId)?.questionIdsByExam.CAPF.includes(questionId), questionId);
    subjectIds.add(leaf.subjectId);
    return { subtopicId: destinationLeafId, exams: ['CAPF'] };
  });
  const snapshot = await post('/api/practice-snapshots', {
    version: 4, sourceExam: 'CAPF', taxonomyVersion: inventory.taxonomyVersion, subjectIds: [...subjectIds],
    paths, yearsByExam: { CAPF: [2016, 2019, 2020, 2021, 2022, 2023, 2024] }, count: 'all', order: 'newest',
  });
  const questions = new Map(snapshot.questions.map(question => [question.id, question]));
  for (const { questionId, destinationLeafId, expectedSourceTextHash, expectedOptionsHash } of sourceCorrections.records) {
    const question = questions.get(questionId);
    assert.ok(question, questionId);
    assert.equal(question.subtopic, leaves.get(destinationLeafId).label);
    assert.equal(question.sourceTextHash, expectedSourceTextHash);
    assert.equal(createHash('sha256').update(JSON.stringify(question.options)).digest('hex'), expectedOptionsHash);
    assert.ok(!Object.hasOwn(question, 'answer') && !Object.hasOwn(question, 'acceptedAnswers'));
  }
  const mirror = questions.get('capf-2021-i-19');
  assert.equal(mirror.figure.alt, release2021.questions[18].figureAlt);
  assert.equal(mirror.figure.after, mirror.promptLines[0]);
  assert.deepEqual(questions.get('capf-2023-i-78').sharedContext, release2023.questions[77].sharedContext);
});

test('CAPF 2024 matches the archived Series A key and preserves all printed numbers', async () => {
  assert.equal(createHash('sha256').update(readFileSync('public' + release.evidence.asset)).digest('hex'), key.keyPdfSha256);
  assert.equal(Object.keys(release.baselines).length, 25);
  const snapshot = await post('/api/practice-snapshots', { version: 5, paperKeys: ['CAPF:paper:2024'], count: 'all', order: 'newest' });
  assert.equal(snapshot.matchingCount, 125);
  assert.equal(snapshot.questions.length, 125);
  for (const [i, question] of snapshot.questions.entries()) {
    const original = release.questions[i];
    assert.equal(question.questionNumber, i + 1);
    assert.deepEqual(question.options, original.options);
    assert.deepEqual(question.promptLines, original.promptLines);
    assert.equal(question.subtopic, original.taxonomySubtopic);
    assert.deepEqual(original.acceptedAnswers, key.cells[i + 1]);
    assert.equal(question.answerKeyStatus, i + 1 === 82 ? 'dropped' : undefined);
    for (const field of ['answer', 'acceptedAnswers', 'explanation']) assert.ok(!Object.hasOwn(question, field));
  }
  assert.equal(snapshot.questions[32].subtopic, 'Forces Affecting Wind');
  assert.equal(snapshot.questions[40].subtopic, 'The Rock Cycle');
  assert.deepEqual(release.questions.filter(q=>q.acceptedAnswers.length>1).map(q=>q.questionNumber), [97,105]);
});

test('CAPF 2024 scores every choice and omits the dropped slot from marks', async () => {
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
