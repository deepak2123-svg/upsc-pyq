import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import crypto from 'node:crypto';
import {combinedQuestions} from '../lib/combined-question-bank.ts';import {questionEligible,questionReview,questionExclusion} from '../lib/question-review.ts';
const read=p=>JSON.parse(fs.readFileSync(p,'utf8')),paper=read('content/nda-2018-i-official-paper.json'),audit=read('content/audits/nda-2018-i-review.json'),hash=b=>crypto.createHash('sha256').update(b).digest('hex');
async function send(path,body){const{default:w}=await import('../dist/server/index.js');return w.fetch(new Request('http://localhost'+path,body?{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)}:{}),{ASSETS:{fetch:async()=>new Response('',{status:404})}},{waitUntil(){},passThroughOnException(){}});}
test('NDA I 2018: complete Series A source, final key and stable reuse', () => {
  assert.equal(paper.questions.length, 150);
  assert.equal(audit.questionSlots.length, 150);
  assert.equal(Object.keys(paper.baselines).length, 22);
  assert.equal(audit.reconciliation.newSourceOccurrences, 128);
  assert.equal(hash(fs.readFileSync('public' + paper.evidence.asset)), paper.evidence.sha256);
  assert.equal(paper.evidence.series, 'A');
  assert.equal(paper.questions.find(q => q.questionNumber === 137).id, 'cds-2018-2018-1-137');
  for (const q of paper.questions) {
    assert.equal(combinedQuestions.filter(r => r.id === q.id).length, 1);
    assert.equal(questionEligible(q.id), true);
    const review = questionReview(q.id);
    assert.equal(review.status, 'official-final');
    assert.equal(questionExclusion(q.id, review.contentRevision), null);
    assert.equal(hash(q.sourceText), q.sourceTextHash);
  }
  assert.deepEqual(paper.questions.filter(q => q.requiresFigure), []);
});
test('NDA I 2018: all 600 answer choices follow the final key',async()=>{const ids=paper.questions.map(q=>q.id),contentRevisions=Object.fromEntries(ids.map(id=>[id,questionReview(id).contentRevision]));for(const a of ['A','B','C','D']){const r=await send('/api/practice/grade',{questionIds:ids,answers:Object.fromEntries(ids.map(id=>[id,a])),contentRevisions});assert.equal(r.status,200);const result=await r.json();assert.equal(result.scored,150);assert.equal(result.excluded,0);for(const q of paper.questions){assert.equal(result.feedback[q.id].correct,q.answer===a,`Q${q.questionNumber}/${a}`);assert.equal(result.feedback[q.id].correctAnswer,q.answer);}}});

test('NDA I 2018: regrading older snapshots excludes exactly the materially corrected prompts', async () => {
  const repairedSlots = [...Array.from({ length: 20 }, (_, index) => index + 1), 22, 32, 49, 70, 86];
  const repairedIds = new Set(paper.questions.filter(q => repairedSlots.includes(q.questionNumber)).map(q => q.id));
  assert.deepEqual(audit.reconciliation.materialHistoricalRepairs, [...repairedIds]);
  const questionIds = paper.questions.map(q => q.id);
  const answers = Object.fromEntries(paper.questions.map(q => [q.id, q.answer]));
  const contentRevisions = Object.fromEntries(questionIds.map(id => [id,
    questionReview(id).contentRevision - Number(repairedIds.has(id))]));
  const response = await send('/api/practice/grade', { questionIds, answers, contentRevisions });
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.deepEqual([result.scored, result.excluded], [125, 25]);
  for (const id of questionIds) {
    if (repairedIds.has(id)) {
      assert.equal(result.feedback[id].correct, null);
      assert.match(result.feedback[id].exclusionReason, /predates a material correction/);
    } else {
      assert.equal(result.feedback[id].correct, true);
    }
  }
});
function assertAnswerFree(questions) {
  for (const question of questions) {
    for (const field of ['answer', 'acceptedAnswers', 'explanation', 'source']) {
      assert.equal(field in question, false, `${question.id}/${field}`);
    }
  }
}

test('NDA I 2018: thematic practice offers exactly the reviewed memberships without answer leakage', async () => {
  const [nda, cse] = await Promise.all(['NDA', 'CSE'].map(async target =>
    (await send(`/api/pyqs/inventory?preparationExam=${target}`)).json()));
  const members = inventory => new Set(inventory.nodes.filter(node => node.kind === 'subtopic' && !node.legacyOnly)
    .flatMap(node => Object.values(node.questionIdsByExam).flat()));
  const ndaMembers = members(nda), cseMembers = members(cse);
  const release = read('content/thematic-placement-releases.json').releases
    .find(row => row.revision === 'nda-2018-i-gat-thematic-v1');
  assert.ok(release, 'The NDA I 2018 GAT placement ledger is required.');
  const expectedFor = target => new Set(release.placements.filter(row => row.target === target && row.primaryLeafId)
    .map(row => row.questionId));
  const expectedIds = expectedFor('NDA'), expectedCseIds = expectedFor('CSE');
  for (const q of paper.questions) {
    assert.equal(ndaMembers.has(q.id), expectedIds.has(q.id), q.id);
    assert.equal(cseMembers.has(q.id), expectedCseIds.has(q.id), q.id);
  }
  const leaves = nda.nodes.filter(node => node.kind === 'subtopic' && !node.legacyOnly &&
    node.questionIdsByExam.NDA.some(id => expectedIds.has(id)));
  const response = await send('/api/practice-snapshots', {
    version: 4,
    preparationExam: 'NDA',
    taxonomyVersion: nda.taxonomyVersion,
    subjectIds: [...new Set(leaves.map(node => node.subjectId))],
    paths: leaves.map(node => ({ subtopicId: node.id, exams: ['NDA'] })),
    frozenScopes: leaves.map(node => ({
      id: node.id,
      subjectId: node.subjectId,
      label: node.label,
      parentId: node.parentId,
      order: node.order,
      questionIdsByExam: { CSE: [], CAPF: [], CDS: [], NDA: node.questionIdsByExam.NDA.filter(id => expectedIds.has(id)) },
    })),
    count: 'all',
    order: 'newest',
  });
  assert.equal(response.status, 201);
  const snapshot = await response.json();
  assert.equal(snapshot.matchingCount, expectedIds.size);
  assert.equal(snapshot.questions.length, expectedIds.size);
  assert.deepEqual(new Set(snapshot.questions.map(q => q.id)), expectedIds);
  assertAnswerFree(snapshot.questions);

  const original = await send('/api/practice-snapshots', fullOriginalRecipe);
  assert.equal(original.status, 201);
  const biography = (await original.json()).questions.find(q => q.questionNumber === 133);
  assert.equal(biography.subtopic, 'Literary sources');
  assert.match(biography.topic + ' ' + biography.section, /Medieval India/i);
  assert.equal(biography.classification?.revision, release.revision);
});

const fullOriginalRecipe = { version: 5, paperKeys: ['NDA:I:GAT:2018'], count: 'all', order: 'newest', durationMinutes: 150 };
const sourceSections = { english: 'English', science: 'Science', gs: 'General Studies' };

test('NDA I 2018: the full original and each section offer exact ordered source slots with GAT marking', async () => {
  for (const [paperSection, count] of [[undefined, 150], ['english', 50], ['science', 44], ['gs', 56]]) {
    const recipe = { ...fullOriginalRecipe, ...(paperSection ? { paperSection } : {}) };
    const response = await send('/api/practice-snapshots', recipe);
    assert.equal(response.status, 201);
    const snapshot = await response.json();
    assert.deepEqual(snapshot.recipe, recipe);
    assert.equal(snapshot.matchingCount, count);
    const expected = paper.questions.filter(q => !paperSection || q.preparationScope === paperSection);
    assert.deepEqual(snapshot.questions.map(q => [q.id, q.questionNumber, q.sourceSection]),
      expected.map(q => [q.id, q.questionNumber, sourceSections[q.preparationScope]]));
    if (!paperSection || paperSection === 'gs') assert.ok(snapshot.questions.some(q => q.questionNumber === 95));
    for (const q of snapshot.questions) assert.deepEqual(q.sourceMarking, { positive: 4, negative: 4 / 3 });
    assertAnswerFree(snapshot.questions);
  }
});

test('NDA I 2018: original-paper sections do not apply to unsupported or mixed papers', async () => {
  for (const selection of [
    { paperSection: 'mathematics' },
    { paperSection: 'gs', paperKeys: ['NDA:I:Mathematics:2018'] },
    { paperSection: 'gs', paperKeys: ['NDA:I:GAT:2018', 'NDA:II:GAT:2018'] },
  ]) {
    const response = await send('/api/practice-snapshots', { ...fullOriginalRecipe, ...selection });
    assert.equal(response.status, 400);
  }
});

test('NDA I 2018: mixed official paper recipes retain questions and metadata for the other paper', async () => {
  const otherKey = 'NDA:II:GAT:2018';
  async function snapshot(paperKeys) {
    const response = await send('/api/practice-snapshots', { ...fullOriginalRecipe, paperKeys });
    assert.equal(response.status, 201);
    return response.json();
  }
  const other = await snapshot([otherKey]);
  const mixed = await snapshot([...fullOriginalRecipe.paperKeys, otherKey]);
  const sourceIds = new Set(paper.questions.map(q => q.id));
  assert.deepEqual(mixed.questions.filter(q => !sourceIds.has(q.id)), other.questions);
  assert.deepEqual(mixed.questions.filter(q => sourceIds.has(q.id)).map(q => q.id), [...sourceIds]);
  assertAnswerFree(mixed.questions);
});
