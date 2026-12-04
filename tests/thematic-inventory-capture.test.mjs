import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import test from 'node:test';
import { captureThematicInventory, compareThematicInventories, verifyThematicInventoryDelta } from '../scripts/capture-thematic-inventory.mjs';

const viewIds = {
  NDA: ['nda-maths', 'nda-english', 'nda-gs', 'nda-science'],
  CDS: ['cds-english', 'cds-gk', 'cds-maths'],
  CSE: ['cse-gs', 'cse-csat'],
};
const evidence = {
  papers: [{
    paperId: 'capf-paper', exam: 'CAPF', year: 2025, questionSlots: [
      { questionId: 'approved', number: 1 },
      { questionId: 'withdrawn', number: 2, disposition: 'withdrawn' },
    ],
  }],
  questions: [{ questionId: 'approved', paperId: 'capf-paper', number: 1 }],
};
const count = capf => ({ CSE: 0, CAPF: capf, CDS: 0, NDA: 0 });
const members = capf => ({ CSE: [], CAPF: capf, CDS: [], NDA: [] });

function fixture() {
  const rows = Object.entries(viewIds).map(([preparationExam, ids]) => {
    const preparationViews = ids.map(id => ({ id, subjectIds: ['subject-' + id] }));
    const subjects = [];
    const nodes = [];
    const compact = {};
    const taxonomyVersion = 'theme-4';
    for (const { id, subjectIds: [subjectId] } of preparationViews) {
      const questions = id === 'nda-maths' ? ['approved', 'another'] : [];
      const span = questions.length;
      const subject = { id: subjectId, label: 'Subject ' + id, questionCount: span, examCounts: count(span) };
      const scopeIds = [subjectId, 'first-' + id, 'second-' + id];
      subjects.push(subject);
      nodes.push(...scopeIds.slice(1).map((leafId, index) => ({
        id: leafId, subjectId, parentId: subjectId, kind: 'subtopic',
        label: index ? 'Second' : 'First', questionCount: span ? 1 : 0,
        examCounts: count(span ? 1 : 0), questionIdsByExam: members(span ? [questions[index]] : []),
      })));
      compact[id] = {
        preparationExam, preparationViews, taxonomyVersion,
        subjects: [structuredClone(subject)], scopeIds,
        totalCount: span, mappedCount: span,
        questionYearsById: Object.fromEntries(questions.map(question => [question, 2025])),
        packedNodes: [
          ['First', 2, 0, 0, 0, [0, span ? 1 : 0, 0, 0], [[], span ? [questions[0]] : [], [], []], false],
          ['Second', 2, 0, 0, 0, [0, span ? 1 : 0, 0, 0], [[], span ? [questions[1]] : [], [], []], false],
        ],
      };
    }
    const full = {
      preparationExam, preparationViews, taxonomyVersion, subjects, nodes,
      questionYearsById: preparationExam === 'NDA' ? { approved: 2025, another: 2025 } : {},
    };
    return [preparationExam, { compact, full }];
  });
  return Object.fromEntries(rows);
}

test('captures only registered question IDs from matching full and packed representations', () => {
  const result = compareThematicInventories(fixture(), evidence, { allCounts: true });
  assert.equal(result.leaves.length, 18);
  assert.deepEqual(result.taxonomyVersions, { NDA: 'theme-4', CDS: 'theme-4', CSE: 'theme-4' });
  assert.deepEqual(result.runtime, [
    { questionId: 'approved', exam: 'CAPF', year: 2025, viewId: 'nda-maths', leafId: 'first-nda-maths' },
  ]);
});

test('can capture IDs absent from the source register for whole-corpus comparison', () => {
  const result = compareThematicInventories(fixture(), evidence, { allMemberships: true });
  assert.deepEqual(result.runtime.map(row => row.questionId), ['approved', 'another']);
});

test('verifies a release delta and rejects an unrelated membership change or a leaked withdrawal', () => {
  const before = compareThematicInventories(fixture(), evidence, { allMemberships: true });
  const after = structuredClone(before);
  after.runtime[0].leafId = 'second-nda-maths';
  const placements = [{ questionId: 'approved', target: 'NDA', viewId: 'nda-maths', previousLeafIds: ['first-nda-maths'],
    primaryLeafId: 'second-nda-maths', additionalLeafIds: [] }];
  assert.deepEqual(verifyThematicInventoryDelta(before, after, placements, evidence), {
    before: 2, after: 2, additions: 1, removals: 1, addedLeaves: [], removedLeaves: [],
  });
  assert.throws(() => verifyThematicInventoryDelta(before, after, [{ ...placements[0], previousLeafIds: [] }], evidence),
    /Recorded before-state/);
  const unrelatedChange = structuredClone(after);
  unrelatedChange.runtime[1].leafId = 'first-nda-maths';
  assert.throws(() => verifyThematicInventoryDelta(before, unrelatedChange, placements, evidence), /Published membership/);
  after.runtime.push({ ...after.runtime[0], questionId: 'withdrawn' });
  assert.throws(() => verifyThematicInventoryDelta(before, after, placements, evidence), /Ineligible source slot withdrawn/);
});

test('rejects swapped memberships with unchanged source and union counts', () => {
  const inventories = fixture();
  const { packedNodes } = inventories.NDA.compact['nda-maths'];
  packedNodes[0][6][1] = ['another'];
  packedNodes[1][6][1] = ['approved'];
  assert.throws(() => compareThematicInventories(inventories, evidence), /compact scope first-nda-maths is missing approved/);
});

test('rejects the same wrong source year in both payloads', () => {
  const inventories = fixture();
  inventories.NDA.full.questionYearsById.approved = 2024;
  inventories.NDA.compact['nda-maths'].questionYearsById.approved = 2024;
  assert.throws(() => compareThematicInventories(inventories, evidence), /Wrong source or year for question approved/);
});

test('rejects a visible parent total that does not match its unique descendants', () => {
  const inventories = fixture();
  inventories.NDA.full.subjects[0].questionCount = 0;
  assert.throws(() => compareThematicInventories(inventories, evidence), /Wrong total for subject-nda-maths/);
});

test('includes leaked withdrawn IDs so the evidence verifier can reject them', () => {
  const inventories = fixture();
  inventories.NDA.full.nodes[1].questionIdsByExam.CAPF = ['withdrawn'];
  inventories.NDA.full.questionYearsById.withdrawn = 2025;
  const compact = inventories.NDA.compact['nda-maths'];
  compact.packedNodes[1][6][1] = ['withdrawn'];
  compact.questionYearsById.withdrawn = 2025;
  const result = compareThematicInventories(inventories, evidence);
  assert.deepEqual(result.runtime.map(row => row.questionId), ['approved', 'withdrawn']);
});

test('rejects a compact response from a different taxonomy revision', () => {
  const inventories = fixture();
  inventories.CSE.compact['cse-csat'].taxonomyVersion = 'theme-3';
  assert.throws(() => compareThematicInventories(inventories, evidence), /inconsistent taxonomy revision for cse-csat/);
});

test('binds all full and compact responses to the requested deployment commit', async t => {
  const inventories = fixture();
  const commit = 'a'.repeat(40);
  let csatCommit = commit;
  const server = createServer((request, response) => {
    const params = new URL(request.url, 'http://localhost').searchParams;
    const viewId = params.get('viewId');
    const inventory = inventories[params.get('preparationExam')];
    const header = viewId === 'cse-csat' ? csatCommit : commit;
    if (header) response.setHeader('X-Catalogue-Commit', header);
    response.end(JSON.stringify(viewId ? inventory.compact[viewId] : inventory.full));
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const origin = 'http://127.0.0.1:' + server.address().port;

  const result = await captureThematicInventory(origin, evidence, { commit: commit.toUpperCase() });
  assert.equal(result.catalogueCommit, commit);
  csatCommit = 'b'.repeat(40);
  await assert.rejects(captureThematicInventory(origin, evidence, { commit }), /Wrong deployment commit for cse-csat/);
  csatCommit = null;
  await assert.rejects(captureThematicInventory(origin, evidence, { commit }), /no X-Catalogue-Commit header/);
  await assert.rejects(captureThematicInventory(origin, evidence, { commit: 'aaaa' }), /full Git commit hash/);
});
