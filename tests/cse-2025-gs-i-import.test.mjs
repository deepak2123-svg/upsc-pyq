import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { formatPracticePrompt } from '../lib/practice-prompt.ts';

const read = path => JSON.parse(readFileSync(path, 'utf8'));
const paper = read('content/cse-2025-gs-i-official-paper.json');
const ledger = read('content/audits/cse-2025-gs-i-review.json');
const {options:key} = read('content/audits/cse-2025-gs-i-key-transcriptions.json');
const thematicRelease=read('content/thematic-placement-releases.json').releases
  .find(release=>release.revision==='cse-2025-gs-i-thematic-v1');
const worker = import('../dist/server/index.js');
const repaired = 'cse-2025-gs-i-62';
const preserved = ['cds-2025-2025-54','cds-2025-2025-55','cds-2025-2025-56','cds-2025-2025-66'];
const displayRestored = [23,55,70].map(number=>paper.questions[number-1]);
const recipe = {version:5,paperKeys:['CSE:paper:2025'],count:'all',order:'newest',durationMinutes:120};

async function send(path, body) {
  const {default:app} = await worker;
  return app.fetch(new Request('http://localhost'+path, body ? {
    method:'POST', headers:{'content-type':'application/json'}, body:JSON.stringify(body),
  } : undefined), {ASSETS:{fetch:async()=>new Response('',{status:404})}}, {waitUntil(){},passThroughOnException(){}});
}

test('2025 GS Paper I preserves all 100 Series A numbers, tables and 52 historical IDs', () => {
  assert.deepEqual(ledger.questionSlots.map(item=>item.printedQuestionNumber),Array.from({length:100},(_,index)=>index+1));
  assert.equal(Object.keys(paper.baselines).length,52);
  assert.ok(preserved.every(id=>Object.hasOwn(paper.baselines,id)));
  assert.deepEqual(paper.questions.map(question=>question.answer),key);
  assert.deepEqual(ledger.duplicateAliases.map(alias=>alias.questionNumber),[21,52]);
  const guided = paper.questions[2];
  const approved = formatPracticePrompt(guided.promptLines);
  const table = approved.find(block=>block.kind==='data-table');
  assert.deepEqual(table.headings,['','Organization','Some of its functions','It works under']);
  assert.deepEqual(table.rows.map(row=>row[0]),['I.','II.','III.']);
  assert.match(approved.at(-1).text,/above rows/);
  for(const number of [17,39,52,55,57,79,80,84]){
    const formatted=formatPracticePrompt(paper.questions[number-1].promptLines);
    const pairs=formatted.find(block=>block.kind==='data-table');
    assert.equal(pairs.headings[0],'');
    assert.ok(pairs.rows.every(row=>row[0]&&row[2].startsWith(': ')));
  }
  const statements=formatPracticePrompt(paper.questions[6].promptLines);
  assert.deepEqual(statements.filter(block=>block.kind==='statement').map(block=>block.marker),['Statement I:','Statement II:','Statement III:']);
  assert.match(statements.at(-1).text,/^Which one of the following/);
  assert.equal(paper.baselines[repaired].beforeOptions.B,'India to Central Asia to China');
  assert.equal(paper.questions[61].options.B,'India to Central Asia via China');
});

test('the rechecked display preserves printed names and wording without changing scoring revisions', () => {
  const [lake,constitution,scheme]=displayRestored;
  assert.equal(lake.promptLines[2],'II. Lake Tonlé Sap');
  const pairs=formatPracticePrompt(constitution.promptLines).find(block=>block.kind==='data-table');
  assert.match(pairs.rows[0][2],/The Directive Principles of the State Policy/);
  assert.match(pairs.rows[1][1],/Valuing and preserving of the rich heritage/);
  assert.match(scheme.promptLines[3],/three lakhs skilled manpower/);

  const signedDraft=read('content/staging/cse-2025-gs-i-review-draft.json');
  const policy=read('content/cse-2025-gs-i-official-review-policy.json');
  for (const question of displayRestored) {
    assert.deepEqual(question.options,signedDraft.records[question.questionNumber-1].reproduction.options);
    assert.deepEqual(question.acceptedAnswers,[key[question.questionNumber-1]]);
  }
  // Q55 already had a historical content revision before this wording-only restoration.
  assert.deepEqual(displayRestored.map(question=>policy[question.id].contentRevision),[0,1,0]);
});

test('the released paper has answer-free practice, syllabus placements, final grading and historical safeguards', async () => {
  const response=await send('/api/practice-snapshots',recipe);
  assert.equal(response.status,201);
  const snapshot=await response.json();
  const ids=paper.questions.map(q=>q.id);
  assert.deepEqual(snapshot.questions.map(q=>q.id),ids);
  assert.ok(snapshot.questions.every(q=>q.paper==='GS-I'&&q.exam==='CSE'&&!('answer' in q)&&!('explanation' in q)));
  for (const question of displayRestored) {
    assert.deepEqual(snapshot.questions.find(item=>item.id===question.id).promptLines,question.promptLines);
  }
  assert.equal(snapshot.matchingCount,100);
  assert.equal(new Set(snapshot.questions.map(q=>q.questionNumber)).size,100);
  assert.deepEqual(snapshot.sourceExclusions??[],[]);
  const inventory=await (await send('/api/pyqs/inventory?preparationExam=CSE')).json();
  assert.equal(snapshot.taxonomyVersion,inventory.taxonomyVersion);
  assert.ok(snapshot.classificationRevision);
  const sourceClassifications=new Map(thematicRelease.sourceClassifications.map(({questionId,...classification})=>[questionId,classification]));
  for (const question of snapshot.questions) {
    assert.ok(sourceClassifications.has(question.id),question.id);
    assert.deepEqual(question.classification,{revision:thematicRelease.revision,...sourceClassifications.get(question.id)});
  }
  const leaves=inventory.nodes.filter(n=>n.kind==='subtopic'&&n.subjectId!=='subject:csat');
  const projected=new Set(leaves.flatMap(n=>n.questionIdsByExam.CSE));
  assert.deepEqual(ids.filter(id=>!projected.has(id)),[]);

  const contentRevisions=Object.fromEntries(snapshot.questions.filter(q=>q.contentRevision).map(q=>[q.id,q.contentRevision]));
  assert.ok(contentRevisions[repaired]>0);
  for(const option of 'ABCD'){
    const grade=await (await send('/api/practice/grade',{
      questionIds:ids,contentRevisions,answers:Object.fromEntries(ids.map(id=>[id,option])),
    })).json();
    assert.equal(grade.scored,100);
    for(const [i,id] of ids.entries()){
      assert.equal(grade.feedback[id].correct,key[i]===option,id);
      assert.equal(grade.feedback[id].correctAnswer,key[i],id);
    }
  }
  const aliasIds=ledger.duplicateAliases.map(alias=>alias.aliasId);
  const historic=await (await send('/api/practice/grade',{questionIds:[repaired,...aliasIds],answers:{[repaired]:'A'}})).json();
  assert.equal(historic.excluded,3);
  assert.match(historic.feedback[repaired].exclusionReason,/predates a material correction/);
  for(const alias of aliasIds)assert.match(historic.feedback[alias].exclusionReason,/Duplicate source question/);
});
