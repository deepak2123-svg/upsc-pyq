import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import test from 'node:test';

process.env.UPSC_PDF_GS_PREVIEW = '1';
const worker = import('../dist/server/index.js');
const read = path => JSON.parse(readFileSync(path,'utf8'));
const decisions = read('content/taxonomy/prelims-pdf-decisions.json').records;
const reviewed = new Map(decisions.map(row=>[row.questionId,row]));
const gsCorrections = read('content/taxonomy/cse-gs-placement-corrections.json').records;
const csatCorrections = read('content/taxonomy/cse-csat-placement-corrections.json').records;
const thematicReleases = read('content/thematic-placement-releases.json').releases;
const reviewed2025 = new Map([
  ['cse-2025-csat-thematic-v1','cse-csat'],
  ['cse-2025-gs-i-thematic-v1','cse-gs'],
].flatMap(([revision,viewId])=>thematicReleases.find(row=>row.revision===revision).placements
  .filter(row=>row.viewId===viewId).map(row=>[row.questionId,row])));
const slug = label => label.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
const years = [2026,2025,2024,2023,2022,2021,2020,2019,2018,2017];

async function get(path,body){
  const {default:app} = await worker;
  const response = await app.fetch(new Request('http://localhost'+path,body ? {
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),
  } : undefined),{
    ASSETS:{fetch:async()=>new Response('',{status:404})},
  },{waitUntil(){},passThroughOnException(){}});
  assert.ok(response.ok,path+' returned '+response.status);
  return response;
}

test('reviewed CSE corrections use the same placement in topic practice and new paper snapshots', async()=>{
  const inventory = await (await get('/api/pyqs/inventory?preparationExam=CSE')).json();
  const nodes = new Map(inventory.nodes.map(node=>[node.id,node]));
  for (const year of [...years,2016,2015,2014,2013]) {
    for (const [suffix,bank] of [['gs-i',gsCorrections],['csat',csatCorrections]]) {
      const source = read('content/cse-'+year+'-'+suffix+'-official-paper.json');
      const snapshot = await (await get('/api/practice-snapshots',{
        version:5,paperKeys:['CSE:'+(suffix==='csat'?'csat':'paper')+':'+year],count:'all',order:'newest',
      })).json();
      assert.deepEqual(snapshot.questions.map(question=>question.id),source.questions.map(question=>question.id));
      for (const question of source.questions) {
        const correction = bank[question.id];
        const fresh = reviewed2025.get(question.id);
        const evidence = fresh ?? correction;
        if (!evidence) continue;
        assert.equal(question.sourceTextHash,evidence.expectedSourceTextHash);
        assert.equal(createHash('sha256').update(JSON.stringify(question.options)).digest('hex'),evidence.expectedOptionsHash);
        const leafId = fresh?.primaryLeafId ?? (suffix==='csat'
          ? 'subtopic:csat:'+correction.destination.map(slug).join(':')
          : correction.leafId ?? 'pdf-gs:'+correction.topicId+'/reviewed/'+slug(correction.fineLabel));
        const leaf = nodes.get(inventory.scopeRedirects?.[leafId] ?? leafId);
        assert.ok(leaf?.questionIdsByExam.CSE.includes(question.id),question.id+' misses '+leafId);
        if (correction?.previousLeafId && !correction.retainPrevious &&
            !fresh?.additionalLeafIds.includes(correction.previousLeafId) && leafId!==correction.previousLeafId) {
          assert.ok(!nodes.get(correction.previousLeafId)?.questionIdsByExam.CSE.includes(question.id),question.id+' still in prior placement');
        }
        const practice = snapshot.questions[question.questionNumber-1];
        assert.equal(practice.subtopic,leaf.label,question.id);
        assert.equal(practice.sourceTextHash,question.sourceTextHash);
        assert.deepEqual(practice.options,question.options);
        assert.ok(!('answer' in practice) && !('acceptedAnswers' in practice) && !('explanation' in practice));
      }
    }
  }
});

test('a frozen CSE topic selection still launches after its question moves to another subject', async()=>{
  const id = 'cse-2026-gs-i-83';
  const inventory = await (await get('/api/pyqs/inventory?preparationExam=CSE')).json();
  const previousLeaf = inventory.nodes.find(node=>node.id===gsCorrections[id].previousLeafId);
  assert.equal(previousLeaf.subjectId,'subject:pdf-gs:science');
  assert.ok(!inventory.nodes.some(node=>node.subjectId===previousLeaf.subjectId && node.questionIdsByExam?.CSE.includes(id)));
  const saved = {id:previousLeaf.id,subjectId:previousLeaf.subjectId,parentId:previousLeaf.parentId,
    label:previousLeaf.label,order:previousLeaf.order,questionIdsByExam:{CSE:[id],CDS:[],NDA:[],CAPF:[]}};
  const response = await (await get('/api/practice-snapshots',{
    version:4,preparationExam:'CSE',subjectIds:[saved.subjectId],
    paths:[{subtopicId:saved.id,exams:['CSE']}],frozenScopes:[saved],count:'all',order:'newest',
  })).json();
  assert.deepEqual(response.questions.map(question=>[question.id,question.subtopic]),[[id,'Industrial location']]);
});

test('production CSE syllabus exposes every scored slot in the correct paper group', async()=>{
  const inventory = await (await get('/api/pyqs/inventory?preparationExam=CSE')).json();
  const members = new Map(inventory.preparationViews.map(view=>[view.id,new Map()]));
  const leaves = inventory.nodes.filter(node=>node.kind==='subtopic'&&!node.legacyOnly);
  for (const view of inventory.preparationViews) {
    for (const leaf of leaves.filter(leaf=>view.subjectIds.includes(leaf.subjectId))) {
      const group = members.get(view.id);
      for (const id of leaf.questionIdsByExam.CSE) group.set(id,[...(group.get(id)??[]),leaf.id]);
    }
  }
  const gs = members.get('cse-gs');
  const csat = members.get('cse-csat');
  for (const year of [...years, 2016, 2015, 2014, 2013]) {
    for (const [suffix,view,other] of [['gs-i',gs,csat],['csat',csat,gs]]) {
      const paperId = 'cse-'+year+'-'+suffix;
      const {questionSlots:slots} = read('content/audits/'+paperId+'-review.json');
      for (const slot of slots) {
        const id = slot.canonicalQuestionId;
        const placements = view.get(id);
        assert.ok(!other.has(id),id+' crosses paper groups');
        if (slot.disposition==='withdrawn') {
          assert.equal(placements,undefined,id+' is withdrawn');
          continue;
        }
        assert.ok(placements?.length,id+' is missing from the published syllabus');
        const fresh=reviewed2025.get(id);
        if (fresh || view===csat) {
          const exact = fresh ? [fresh.primaryLeafId,...fresh.additionalLeafIds] : [slot.classification.primaryId];
          assert.deepEqual([...placements].sort(),exact.map(leafId=>inventory.scopeRedirects?.[leafId]??leafId).sort(),id);
          continue;
        }
        const primary = reviewed.get(id)?.placements.filter(placement=>placement.primary) ?? [];
        if (primary.length && !gsCorrections[id]) {
          assert.equal(primary.length,1,id+' has multiple primary placements');
          const {topicId,fineLabel} = primary[0];
          const leafId = 'pdf-gs:'+topicId+'/reviewed/'+slug(fineLabel);
          assert.ok(placements.includes(inventory.scopeRedirects?.[leafId] ?? leafId),id);
        }
      }
    }
  }
  for (const id of ['cse-2024-gs-i-5','cse-2024-gs-i-24','cse-2024-gs-i-92']) {
    assert.ok(gs.get(id).length>=2,id+' lost a reviewed related placement');
  }
});

test('CSE Trends year columns count each scored question once for each paper', async()=>{
  for (const [view,expected,coverage] of [
    ['cse-gs',[99,100,97,99,99,99,98,100,100,100],['99 / 100','100 / 100','97 / 100','99 / 100','99 / 100','99 / 100','98 / 100','100 / 100','100 / 100','100 / 100']],
    ['cse-csat',[80,80,80,80,79,80,80,80,80,80],['80 / 80','80 / 80','80 / 80','80 / 80','79 / 80','80 / 80','80 / 80','80 / 80','80 / 80','80 / 80']],
  ]) {
    const html = (await (await get('/trends?exam=CSE&view='+view)).text()).replace(/<!--.*?-->/g,'');
    const table = html.match(/<table class="trends-table">(.*?)<\/table>/s)?.[1];
    assert.ok(table,view);
    const header = table.match(/<thead>(.*?)<\/thead>/s)[1];
    const yearCells = [...header.matchAll(/<a href="\/papers\/cse-(20\d\d)-(?:gs-i|csat)">(\d+)<\/a>/g)];
    assert.deepEqual(yearCells.slice(0,expected.length).map(match=>Number(match[2])),years.slice(0,expected.length));
    const coverageCells = [...header.matchAll(/<th>(\d+ \/ \d+)<\/th>/g)];
    assert.deepEqual(coverageCells.slice(0,expected.length).map(match=>match[1]),coverage);
    const totals = expected.map(()=>0);
    for (const row of table.matchAll(/<tr class="trend-component-row">(.*?)<\/tr>/gs)) {
      const cells = [...row[1].matchAll(/<td(?: [^>]*)?>(\d+|—)<\/td>/g)];
      for (let index=0;index<totals.length;index++) totals[index]+=Number(cells[index][1])||0;
    }
    assert.deepEqual(totals,expected,view);
  }
});

test('CSE exposes reviewed legacy finance placements and the GS certification primary', async()=>{
  const inventory = await (await get('/api/pyqs/inventory?preparationExam=CSE')).json();
  const nodes = new Map(inventory.nodes.map(node=>[node.id,node]));
  const finance = [
    ['development/topics/04','exchange-rates-and-foreign-exchange-reserves',['cse-2013-gs-i-83','cse-2015-gs-i-94','cse-2016-gs-i-18']],
    ['development/topics/06','capital-market',['cse-2014-gs-i-28']],
    ['development/topics/03','current-account',['cse-2014-gs-i-30']],
    ['development/topics/04','currency-convertibility',['cse-2015-gs-i-34']],
    ['development/topics/06','bonds-and-yields',['cse-2016-gs-i-8']],
    ['development/topics/06','international-financial-institutions',['cse-2016-gs-i-14','cse-2016-gs-i-15']],
  ];
  for (const [topic,leaf,ids] of finance){
    const node = nodes.get('pdf-gs:'+topic+'/reviewed/'+leaf);
    for (const id of ids) assert.ok(node?.questionIdsByExam.CSE.includes(id),id);
  }
  const certification = 'cse-2026-gs-i-29';
  const primary = nodes.get('pdf-gs:environment/topics/15/reviewed/environmental-claims');
  const related = nodes.get('pdf-gs:development/topics/11/reviewed/textile-industry-certification');
  assert.ok(primary?.questionIdsByExam.CSE.includes(certification));
  assert.ok(related?.questionIdsByExam.CSE.includes(certification));
  assert.equal(reviewed.get(certification).placements.filter(placement=>placement.primary)[0].topicId,'environment/topics/15');
});
