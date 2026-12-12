import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import crypto from 'node:crypto';
import {combinedQuestions} from '../lib/combined-question-bank.ts';import {questionEligible,questionReview,questionExclusion} from '../lib/question-review.ts';
const read=p=>JSON.parse(fs.readFileSync(p,'utf8')),paper=read('content/nda-2018-ii-official-paper.json'),audit=read('content/audits/nda-2018-ii-review.json'),hash=b=>crypto.createHash('sha256').update(b).digest('hex');
async function send(path,body){const{default:w}=await import('../dist/server/index.js');return w.fetch(new Request('http://localhost'+path,body?{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)}:{}),{ASSETS:{fetch:async()=>new Response('',{status:404})}},{waitUntil(){},passThroughOnException(){}});}
test('NDA II 2018: complete Series A source, final key and stable reuse', () => {
  assert.equal(paper.questions.length, 150);
  assert.equal(audit.questionSlots.length, 150);
  assert.equal(Object.keys(paper.baselines).length, 21);
  assert.equal(audit.reconciliation.newSourceOccurrences, 129);
  assert.equal(hash(fs.readFileSync('public' + paper.evidence.asset)), paper.evidence.sha256);
  assert.equal(paper.evidence.series, 'A');
  assert.equal(paper.questions[140].id, 'cds-2018-2018-2-141');
  assert.equal(paper.questions[148].id, 'cds-2018-2018-2-149');
  for (const q of paper.questions) {
    assert.equal(combinedQuestions.filter(r => r.id === q.id).length, 1);
    assert.equal(questionEligible(q.id), true);
    const review = questionReview(q.id);
    assert.equal(review.status, 'official-final');
    assert.equal(questionExclusion(q.id, review.contentRevision), null);
    assert.equal(hash(q.sourceText), q.sourceTextHash);
  }
  const figures = paper.questions.filter(q => q.requiresFigure);
  assert.deepEqual(figures.map(q => [q.questionNumber, q.figureKey, q.source.originalPage]), [
    [88, '/figures/nda-2018-ii-q88-restored.png', 21],
    [93, '/figures/nda-2018-ii-q93-restored.png', 23],
    [109, '/figures/nda-2018-ii-q109.png', 31],
    [111, '/figures/nda-2018-ii-q111.png', 31],
  ]);
  for (const q of figures) {
    assert.ok(q.promptLines.includes(q.figureAfter));
    assert.equal(hash(fs.readFileSync('public' + q.figureKey)), q.source.figureSha256);
  }
});
test('NDA II 2018: all 600 answer choices follow the final key',async()=>{const ids=paper.questions.map(q=>q.id),contentRevisions=Object.fromEntries(ids.map(id=>[id,questionReview(id).contentRevision]));for(const a of ['A','B','C','D']){const r=await send('/api/practice/grade',{questionIds:ids,answers:Object.fromEntries(ids.map(id=>[id,a])),contentRevisions});assert.equal(r.status,200);const result=await r.json();assert.equal(result.scored,150);assert.equal(result.excluded,0);for(const q of paper.questions){assert.equal(result.feedback[q.id].correct,q.answer===a,`Q${q.questionNumber}/${a}`);assert.equal(result.feedback[q.id].correctAnswer,q.answer);}}});
test('NDA II 2018: material source repairs protect older graded attempts', async () => {
  const restoration = read('content/audits/nda-2018-ii-source-restoration.json');
  const materialRepairs = new Set(restoration.records.filter(record => record.material).map(record => record.questionId));
  assert.deepEqual(audit.reconciliation.materialHistoricalRepairs, [...materialRepairs]);
  for (const number of [93, 109, 111]) assert.ok(materialRepairs.has(paper.questions[number - 1].id));
  const questionIds = paper.questions.map(q => q.id);
  const answers = Object.fromEntries(paper.questions.map(q => [q.id, q.answer]));
  const contentRevisions = Object.fromEntries(questionIds.map(id =>
    [id, questionReview(id).contentRevision - Number(materialRepairs.has(id))]));
  const response = await send('/api/practice/grade', { questionIds, answers, contentRevisions });
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.deepEqual([result.scored, result.excluded], [150 - materialRepairs.size, materialRepairs.size]);
  for (const id of questionIds) {
    if (materialRepairs.has(id)) {
      assert.equal(result.feedback[id].correct, null);
      assert.match(result.feedback[id].exclusionReason, /predates a material correction/);
    } else {
      assert.equal(result.feedback[id].correct, true);
    }
  }
});
test('NDA II 2018: original paper and sections use the verified roster without answer leakage', async () => {
  for (const [section, count] of [[undefined, 150], ['english', 50], ['science', 44], ['gs', 56]]) {
    const recipe = { version: 5, paperKeys: ['NDA:II:GAT:2018'], count: 'all', order: 'newest', durationMinutes: 150,
      ...(section ? { paperSection: section } : {}) };
    const response = await send('/api/practice-snapshots', recipe);
    assert.equal(response.status, 201);
    const snapshot = await response.json();
    assert.deepEqual(snapshot.recipe, recipe);
    assert.equal(snapshot.matchingCount, count);
    assert.deepEqual(snapshot.questions.map(q => [q.id, q.questionNumber]),
      paper.questions.filter(q => !section || q.preparationScope === section).map(q => [q.id, q.questionNumber]));
    for (const question of snapshot.questions) for (const field of ['answer', 'acceptedAnswers', 'explanation', 'source']) {
      assert.equal(field in question, false);
    }
  }
});

test('NDA II 2018: thematic views follow the reviewed cross-exam applicability', async () => {
  const release = read('content/thematic-placement-releases.json').releases.find(row => row.revision === 'nda-2018-ii-gat-thematic-v1');
  const ids = new Set(paper.questions.map(question => question.id));
  for (const exam of ['NDA', 'CDS', 'CSE']) {
    const response = await send(`/api/pyqs/inventory?preparationExam=${exam}`);
    assert.equal(response.status, 200);
    const inventory = await response.json();
    const actual = inventory.nodes.filter(node => node.kind === 'subtopic' && !node.legacyOnly)
      .flatMap(node => node.questionIdsByExam.NDA).filter(id => ids.has(id));
    const expected = release.placements.filter(row => row.target === exam && row.primaryLeafId).map(row => row.questionId);
    assert.deepEqual(new Set(actual), new Set(expected));
  }
});
