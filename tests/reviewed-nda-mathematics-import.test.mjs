import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync,readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {formatPracticePrompt} from '../lib/practice-prompt.ts';

const worker=import('../dist/server/index.js');
const matcher=/^nda-(?:201[6-9]|202[0-2])-(?:i{1,2}|i-ii)-mathematics-reviewed\.json$/;
const releases=readdirSync('content/staging').filter(file=>matcher.test(file)).sort().map(file=>{
  const paperId=file.replace(/-reviewed\.json$/,'');
  return JSON.parse(readFileSync('content/'+paperId+'-official-paper.json','utf8'));
});
assert.ok(releases.length>0);

async function request(path, body) {
  const {default:app}=await worker;
  const request=new Request('http://localhost'+path,body?{
    method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body),
  }:undefined);
  const response=await app.fetch(request);
  assert.equal(response.status,path.endsWith('practice-snapshots')?201:200);
  return response.json();
}
const inventories=Promise.all(['NDA','CDS','CSE'].map(exam=>request('/api/pyqs/inventory?preparationExam='+exam)));
for(const release of releases){
  const {source,evidence,questions, paperId}=release;
  const label='NDA '+source.session+' '+source.year+' Mathematics';
  const paperKey='NDA:'+source.session+':Mathematics:'+source.year;
  const scoredQuestions=questions.filter(q=>q.acceptedAnswers.length);
  test(label+' preserves exact source slots, subcategories, shared contexts and assets',async()=>{
    assert.equal(createHash('sha256').update(readFileSync('public'+evidence.asset)).digest('hex'),evidence.sha256);
    const snapshot=await request('/api/practice-snapshots',{version:5,paperKeys:[paperKey],count:'all',order:'newest'});
    assert.equal(snapshot.matchingCount,120);
    assert.deepEqual(snapshot.questions.map(q=>q.questionNumber),Array.from({length:120},(_,i)=>i+1));
    assert.deepEqual(snapshot.questions.filter(q=>q.answerKeyStatus==='dropped').map(q=>q.questionNumber),evidence.droppedQuestions);
    for(const [index,q] of snapshot.questions.entries()){
      const published=questions[index];
      assert.equal(q.id,published.id);
      assert.equal(q.subject,'Mathematics');
      assert.equal(q.topic,published.taxonomyChapter);
      assert.equal(q.subtopic,published.taxonomySubtopic);
      assert.deepEqual(q.promptLines,published.promptLines);
      assert.deepEqual(q.sharedContext,published.sharedContext);
      assert.deepEqual(q.options,published.options);
      assert.ok(formatPracticePrompt(q.promptLines,{options:q.options,sharedContext:q.sharedContext}).length);
      for(const field of ['answer','correctAnswer','acceptedAnswers','explanation']) assert.ok(!Object.hasOwn(q,field));
      if(published.figureKey) {
        assert.equal(createHash('sha256').update(readFileSync('public'+published.figureKey)).digest('hex'),published.source.figureSha256);
        assert.deepEqual(q.figure, {src:published.figureKey,alt:published.figureAlt,...(published.figureAfter && {after:published.figureAfter})});
      }
      if(published.optionFigures){
        assert.deepEqual(q.optionFigures,published.optionFigures);
        for(const [label,path] of Object.entries(published.optionFigures)){
          assert.equal(createHash('sha256').update(readFileSync('public'+path)).digest('hex'),published.source.optionFigureSha256[label]);
        }
      }
    }
    const [nda,...others]=await inventories;
    const prefix=paperId.replace(/mathematics$/,'maths-');
    const actual=new Map();
    for(const leaf of nda.nodes.filter(node=>node.kind==='subtopic')){
      for(const id of (leaf.questionIdsByExam.NDA??[]).filter(id=>id.startsWith(prefix))){
        assert.ok(!actual.has(id),id);
        actual.set(id,leaf.id);
      }
    }
    assert.deepEqual(actual,new Map(scoredQuestions.map(q=>[q.id,q.taxonomyId])));
    for(const inventory of others) {
      const assignedIds=inventory.nodes.flatMap(node=>Object.values(node.questionIdsByExam??{}).flat());
      assert.ok(!assignedIds.some(id=>id.startsWith(prefix)));
    }
  });
  test(label+' grades every printed option with its official disposition',async()=>{
    const questionIds=questions.map(q=>q.id);
    for(const option of ['A','B','C','D']){
      const answers=Object.fromEntries(questionIds.map(id=>[id,option]));
      const result=await request('/api/practice/grade',{questionIds,answers});
      assert.equal(result.scored,evidence.scored);
      assert.equal(result.excluded,evidence.droppedQuestions.length);
      const correct=scoredQuestions.filter(q=>q.acceptedAnswers.includes(option)).length;
      assert.equal(result.correct,correct);
      assert.equal(result.incorrect,evidence.scored-correct);
      for(const q of questions) {
        const feedback=result.feedback[q.id];
        assert.equal(feedback.correct,q.acceptedAnswers.length?q.acceptedAnswers.includes(option):null,q.id+' '+option);
        if(q.acceptedAnswers.length>1) assert.deepEqual(feedback.correctAnswers,q.acceptedAnswers);
        if(q.source.editorialCaveat) assert.ok(feedback.explanation.includes(q.source.editorialCaveat));
      }
    }
  });
}
