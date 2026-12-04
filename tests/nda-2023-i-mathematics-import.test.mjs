import test from 'node:test';
import assert from 'node:assert/strict';
import release from '../content/nda-2023-i-mathematics-official-paper.json' with {type:'json'};
import {formatPracticePrompt} from '../lib/practice-prompt.ts';

const worker = import('../dist/server/index.js');
async function post(url, data, status) {
  const {default:app}=await worker;
  const response=await app.fetch(new Request('http://localhost'+url,{
    method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(data),
  }));
  assert.equal(response.status,status);
  return response.json();
}

test('NDA I 2023 preserves original numbers, Mathematics topics and complete shared contexts',async()=>{
  const snapshot=await post('/api/practice-snapshots',{
    version:5,paperKeys:['NDA:I:Mathematics:2023'],count:'all',order:'newest',
  },201);
  assert.equal(snapshot.matchingCount,120);
  assert.deepEqual(snapshot.questions.map(q=>q.questionNumber),Array.from({length:120},(_,i)=>i+1));
  assert.deepEqual(snapshot.questions.filter(q=>q.answerKeyStatus==='dropped').map(q=>q.questionNumber),[3,13,81,117]);
  for (const [index, q] of snapshot.questions.entries()) {
    assert.equal(q.subject,'Mathematics');
    assert.equal(q.subtopic,release.questions[index].taxonomySubtopic);
    for (const key of ['answer','acceptedAnswers','correctAnswer','explanation']) assert.ok(!Object.hasOwn(q,key));
  }
  assert.equal(new Set(snapshot.questions.flatMap(q=>q.sharedContext ? [q.sharedContext.id] : [])).size,28);
  assert.deepEqual(release.questions[31].source.originalPages,[11,13]);
  assert.deepEqual(release.questions[65].source.originalPages,[23,25]);
  for (const [index,q] of snapshot.questions.entries()) {
    const peer=q.sharedContext&&release.questions.find(other=>other.id!==q.id&&other.sharedContext?.id===q.sharedContext.id);
    if (peer) assert.deepEqual(q.sharedContext,peer.sharedContext);
    assert.deepEqual(q.sharedContext,release.questions[index].sharedContext);
  }
  const tableQuestion=snapshot.questions[110];
  const blocks=formatPracticePrompt(tableQuestion.promptLines,{options:tableQuestion.options,sharedContext:tableQuestion.sharedContext});
  const table=blocks.find(block=>block.kind==='data-table');
  assert.deepEqual(table.headings,[String.raw`\(x\)`,'1','2','3','5']);
  assert.deepEqual(table.rows,[[String.raw`\(f\)`,'4','6','9','7']]);
  assert.ok(blocks.some(block=>block.kind==='text'&&block.text.includes('median of the distribution')));
});

test('NDA I 2023 grades all 480 option choices using the final key and excludes four drops',async()=>{
  const questionIds=release.questions.map(q=>q.id);
  for (const option of ['A','B','C','D']) {
    const answers=Object.fromEntries(questionIds.map(id=>[id,option]));
    const scored=await post('/api/practice/grade',{questionIds,answers},200);
    assert.equal(scored.scored,116);
    assert.equal(scored.excluded,4);
    assert.equal(scored.correct,release.questions.filter(q=>q.acceptedAnswers.includes(option)).length);
    assert.equal(scored.incorrect,116-scored.correct);
    for (const q of release.questions) {
      assert.equal(scored.feedback[q.id].correct,q.acceptedAnswers.length?q.acceptedAnswers.includes(option):null,q.id+' '+option);
    }
  }
});
