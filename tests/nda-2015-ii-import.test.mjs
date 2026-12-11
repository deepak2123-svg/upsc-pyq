import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import crypto from 'node:crypto';
import {combinedQuestions} from '../lib/combined-question-bank.ts';import {questionEligible,questionReview,questionExclusion} from '../lib/question-review.ts';
const read=p=>JSON.parse(fs.readFileSync(p,'utf8')),paper=read('content/nda-2015-ii-official-paper.json'),audit=read('content/audits/nda-2015-ii-review.json'),hash=b=>crypto.createHash('sha256').update(b).digest('hex');
async function send(path,body){const{default:w}=await import('../dist/server/index.js');return w.fetch(new Request('http://localhost'+path,body?{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)}:{}),{ASSETS:{fetch:async()=>new Response('',{status:404})}},{waitUntil(){},passThroughOnException(){}});}
test('NDA II 2015: complete Series A source, final key and stable reuse',()=>{assert.equal(paper.questions.length,150);assert.equal(audit.questionSlots.length,150);assert.equal(Object.keys(paper.baselines).length,25);assert.equal(audit.reconciliation.newSourceOccurrences,125);assert.equal(hash(fs.readFileSync('public'+paper.evidence.asset)),paper.evidence.sha256);assert.equal(paper.evidence.series,'A');assert.equal(paper.questions.find(q=>q.questionNumber===77).id,'nda-2015-ii-77');for(const q of paper.questions){assert.equal(combinedQuestions.filter(r=>r.id===q.id).length,1);assert.equal(questionEligible(q.id),true);assert.equal(questionReview(q.id).status,'official-final');assert.equal(hash(q.sourceText),q.sourceTextHash);}assert.equal(questionExclusion(paper.questions[0].id),null);assert.deepEqual(paper.questions.filter(q=>q.requiresFigure).map(q=>q.questionNumber),[75,99]);});
test('NDA II 2015: all 600 answer choices follow the final key',async()=>{const ids=paper.questions.map(q=>q.id),contentRevisions=Object.fromEntries(ids.map(id=>[id,questionReview(id).contentRevision]));for(const a of ['A','B','C','D']){const r=await send('/api/practice/grade',{questionIds:ids,answers:Object.fromEntries(ids.map(id=>[id,a])),contentRevisions});assert.equal(r.status,200);const result=await r.json();assert.equal(result.scored,150);assert.equal(result.excluded,0);for(const q of paper.questions){assert.equal(result.feedback[q.id].correct,q.answer===a,`Q${q.questionNumber}/${a}`);assert.equal(result.feedback[q.id].correctAnswer,q.answer);}}});
test('NDA II 2015 reaches all 150 eligible questions and exposes only the reviewed CSE memberships', async () => {
  const [inv, cse] = await Promise.all([
    '/api/pyqs/inventory?preparationExam=NDA',
    '/api/pyqs/inventory?preparationExam=CSE',
  ].map(async path => {
    const response = await send(path);
    assert.equal(response.status, 200, path);
    return response.json();
  }));
  const ids = new Set(paper.questions.map(question => question.id));
  const leavesFor = inventory => inventory.nodes.filter(node =>
    node.kind === 'subtopic' && !node.legacyOnly && node.questionIdsByExam.NDA.some(id => ids.has(id)));
  const membersOf = inventory => new Set(leavesFor(inventory).flatMap(node => node.questionIdsByExam.NDA.filter(id => ids.has(id))));
  const release = read('content/thematic-placement-releases.json').releases.find(row => row.revision === 'nda-2015-ii-gat-thematic-v1');
  assert.deepEqual(membersOf(inv), ids);
  const expectedCse = new Set(release.placements.filter(row => row.target === 'CSE' && row.primaryLeafId).map(row => row.questionId));
  assert.deepEqual(membersOf(cse), expectedCse);
  const leaves = leavesFor(inv);
  const response = await send('/api/practice-snapshots', {
    version: 4, preparationExam: 'NDA', taxonomyVersion: inv.taxonomyVersion,
    subjectIds: [...new Set(leaves.map(node => node.subjectId))],
    paths: leaves.map(node => ({ subtopicId: node.id, exams: ['NDA'] })),
    frozenScopes: leaves.map(node => ({
      id: node.id, subjectId: node.subjectId, label: node.label, parentId: node.parentId, order: node.order,
      questionIdsByExam: { CSE: [], CAPF: [], CDS: [], NDA: node.questionIdsByExam.NDA.filter(id => ids.has(id)) },
    })),
    count: 'all', order: 'newest',
  });
  assert.equal(response.status, 201);
  const snapshot = await response.json();
  assert.equal(snapshot.questions.length, ids.size);
  assert.deepEqual(new Set(snapshot.questions.map(question => question.id)), ids);
  for (const question of snapshot.questions) {
    for (const field of ['answer', 'acceptedAnswers', 'explanation', 'source']) assert.ok(!(field in question));
  }
});

test('NDA II 2015 pairs the restored printed prompts, directions and options with the original numbered slots', async () => {
  const recipe = {version:5,paperKeys:['NDA:II:GAT:2015'],count:'all',order:'newest',durationMinutes:150};
  const response = await send('/api/practice-snapshots', recipe);
  assert.equal(response.status,201);
  const snapshot = await response.json();
  assert.deepEqual(snapshot.recipe,recipe);
  assert.equal(snapshot.matchingCount,150);
  assert.match(snapshot.taxonomyVersion,/:NDA:/);
  assert.match(snapshot.classificationRevision,/^thematic-[a-f0-9]{20}$/);
  assert.deepEqual(snapshot.questions.map(q=>q.id),paper.questions.map(q=>q.id));
  for (const [index, question] of snapshot.questions.entries()) {
    const original = paper.questions[index];
    assert.equal(question.questionNumber,index+1);
    for (const field of ['promptLines','options','sharedContext','sourceTextHash']) assert.deepEqual(question[field],original[field],`Q${index+1} ${field}`);
    assert.ok(!('answer' in question) && !('acceptedAnswers' in question));
    if (original.figureKey) {
      assert.deepEqual(question.figure,{src:original.figureKey,after:original.figureAfter,alt:original.figureAlt});
      assert.equal(hash(fs.readFileSync('public'+question.figure.src)),original.source.figureSha256);
    }
  }
  assert.deepEqual(snapshot.questions[1].underlined,['Until you don’t finish']);
  const firstOrderingQuestion = snapshot.questions[10];
  assert.match(firstOrderingQuestion.promptLines[firstOrderingQuestion.sharedContext.promptLines.length],/^His uncle /);
  assert.equal(firstOrderingQuestion.sharedContext.promptLines[0],'ORDERING OF WORDS IN A SENTENCE');
  assert.equal(firstOrderingQuestion.options.B,'RQSP');
  assert.match(snapshot.questions[26].promptLines.join(' '),/of technology/);
  assert.equal(snapshot.questions[26].options.A,'command');
  assert.equal(snapshot.questions[56].options.C,'−273 °C');
  assert.equal(snapshot.questions[98].subtopic,'Newton’s laws');
  assert.ok(Object.values(snapshot.questions[104].options).every(option=>option.includes('\\frac')));
  assert.equal(snapshot.questions[136].subtopic,'Foreign accounts');
  assert.deepEqual(snapshot.questions[136].classification,{
    revision:'nda-2015-ii-gat-thematic-v1', scope:'prelims', tag:'Static',
  });
});

test('NDA II 2015 original-paper badges remain scoped to the GAT roster in a mixed V5 recipe', async () => {
  const paperKey = 'NDA:II:Mathematics:2015';
  const makeSnapshot = async paperKeys => {
    const response = await send('/api/practice-snapshots', {version:5,paperKeys,count:'all',order:'newest'});
    assert.equal(response.status,201);
    return response.json();
  };
  const other = await makeSnapshot([paperKey]);
  const mixed = await makeSnapshot([paperKey,'NDA:II:GAT:2015']);
  const gat = new Set(paper.questions.map(q=>q.id));
  assert.equal(mixed.matchingCount,other.matchingCount+gat.size);
  assert.deepEqual(mixed.questions.filter(q=>!gat.has(q.id)),other.questions);
  assert.deepEqual(mixed.questions.filter(q=>gat.has(q.id)).map(q=>q.id),paper.questions.map(q=>q.id));
  assert.equal(mixed.questions.find(q=>q.id==='nda-2015-ii-137').subtopic,'Foreign accounts');
  assert.equal(mixed.questions.find(q=>q.id==='nda-2015-ii-99').subtopic,'Newton’s laws');
  assert.equal(mixed.taxonomyVersion,undefined);
  assert.equal(mixed.classificationRevision,undefined);
});

test('NDA II 2015 preserves old choices while excluding materially different source snapshots from grading', async () => {
  const repaired = audit.reconciliation.materialHistoricalRepairs;
  assert.equal(repaired.length,40);
  const unaffected = paper.questions[136].id;
  assert.ok(!repaired.includes(unaffected));
  const questionIds = [...repaired,unaffected];
  const contentRevisions = Object.fromEntries(repaired.map(id=>[id,questionReview(id).contentRevision-1]));
  contentRevisions[unaffected]=questionReview(unaffected).contentRevision;
  const answers = Object.fromEntries(questionIds.map(id=>[id,'D']));
  const response = await send('/api/practice/grade',{questionIds,answers,contentRevisions});
  assert.equal(response.status,200);
  const grade = await response.json();
  assert.deepEqual([grade.scored,grade.excluded],[1,40]);
  for (const id of repaired) {
    assert.equal(grade.feedback[id].correct,null);
    assert.equal(grade.feedback[id].disposition,'excluded');
    assert.match(grade.feedback[id].exclusionReason,/predates a material correction/);
  }
  assert.equal(grade.feedback[unaffected].correct,true);
});
