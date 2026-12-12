import assert from 'node:assert/strict';
import test from 'node:test';
import syllabus from '../content/taxonomy/prelims-pdf-v1.json' with {type:'json'};
import crosswalk from '../content/taxonomy/prelims-pdf-crosswalk.json' with {type:'json'};
import geographyCorrections from '../content/taxonomy/prelims-geography-placement-corrections.json' with {type:'json'};
import legacy from '../content/taxonomy/upsc-prelims-v2-draft.json' with {type:'json'};
import capf2022 from '../content/capf-2022-i-official-paper.json' with {type:'json'};
import capf2024 from '../content/capf-2024-i-official-paper.json' with {type:'json'};
import csat2025 from '../content/cse-2025-csat-official-paper.json' with {type:'json'};
import thematicLedger from '../content/thematic-placement-releases.json' with {type:'json'};
import { buildSelectionIndex, scopeDisplayNumber } from '../lib/practice-selection.ts';

delete process.env.UPSC_PDF_GS_PREVIEW;
process.env.VERCEL_ENV = 'production';
const {default:worker} = await import('../dist/server/index.js');
const runtime = {ASSETS:{fetch: async()=>new Response('',{status:404})}};
const ctx = {waitUntil(){},passThroughOnException(){}};
const views = {NDA:'nda-gs',CDS:'cds-gk',CSE:'cse-gs'};
const inventory = new Map();
const url = '/api/practice-snapshots';

async function request(path, data) {
  return worker.fetch(new Request('http://localhost'+path,data ? {
    method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(data),
  } : {}),runtime,ctx);
}
for (const exam of Object.keys(views)) {
  const response = await request('/api/pyqs/inventory?preparationExam='+exam);
  assert.equal(response.status,200);
  inventory.set(exam,await response.json());
}
const sources = ['NDA','CDS','CSE','CAPF'];
const subj = exam => inventory.get(exam).preparationViews.find(view=>view.id===views[exam]).subjectIds;
const leaves = (exam, topic) => inventory.get(exam).nodes.filter(node=>node.kind==='subtopic'&&node.id.startsWith(topic+'/'));

function recipe(exam, selected, source) {
  return {
    version:4,preparationExam:exam,taxonomyVersion:inventory.get(exam).taxonomyVersion,
    subjectIds:[...new Set(selected.map(node=>node.subjectId))],
    paths:selected.map(node=>({subtopicId:node.id,exams:[source]})),
    count:'all',order:'newest',
  };
}

test('Geography and History lead the seven PDF headings and all 183 checklist topics remain ordered within each subject',()=>{
  const headingOrder = ['geography','history','current-events','polity','development','environment','science'];
  const headings = headingOrder.map(id=>syllabus.headings.find(heading=>heading.id===id));
  const topics = headings.flatMap(heading=>heading.groups.flatMap(group=>group.topics));
  assert.equal(topics.length,183);
  const ids = new Set(topics.map(topic=>topic.id));
  const reviewedAdditions = new Map([
    ['history/modern-india/chronology-of-indian-social-movements', 'pdf-gs:history/modern-india'],
  ]);
  const oldIds = new Set(legacy.nodes.map(node=>node.id));
  for (const [source,target] of Object.entries(crosswalk)) {
    assert.ok(oldIds.has(source),source);
    assert.ok(ids.has(target) || reviewedAdditions.has(target),target);
  }
  for (const [exam,data] of inventory) {
    const actual = data.subjects.filter(subject=>subj(exam).includes(subject.id));
    assert.deepEqual(actual.slice(0,7).map(subject=>subject.label),headings.map(heading=>heading.label));
    assert.deepEqual(data.nodes.filter(node=>ids.has(node.id.replace(/^pdf-gs:/,''))).map(node=>node.id),topics.map(topic=>'pdf-gs:'+topic.id));
    for (const [id, parentId] of reviewedAdditions) {
      const topic = data.nodes.find(node=>node.id==='pdf-gs:'+id);
      assert.equal(topic?.kind, 'topic', id);
      assert.equal(topic.parentId, parentId);
    }
    assert.equal(actual.some(subject=>subject.label===exam+'-specific topics'),exam!=='CSE');
    const ancestors = new Set([...data.subjects,...data.nodes].map(node=>node.id));
    assert.equal(ancestors.size,data.subjects.length+data.nodes.length);
    assert.ok(data.nodes.every(node=>ancestors.has(node.parentId)));
    for (const root of actual) {
      const rootLeaves = data.nodes.filter(node=>!node.legacyOnly && node.kind==='subtopic' && node.subjectId===root.id);
      for (const source of sources) assert.equal(root.examCounts[source],new Set(rootLeaves.flatMap(node=>node.questionIdsByExam[source])).size);
    }
    const physicalKeys = new Set(data.nodes.filter(node=>node.id.startsWith('pdf-gs:') && node.id.includes('/subtopic:geography:physical-geography:'))
      .map(node=>node.id.slice(node.id.indexOf('/subtopic:')+1)));
    assert.equal(physicalKeys.size,93,'retain the original 92 Physical Geography filters and the reviewed arid-basin addition');
  }
});

test('every preparation view has unique sibling labels and consecutive visible syllabus numbers', () => {
  for (const [exam, data] of inventory) {
    const index = buildSelectionIndex(data);
    for (const { id: viewId, subjectIds } of data.preparationViews) {
      const subjects = data.subjects.filter(subject => subjectIds.includes(subject.id) && !subject.legacyOnly);
      assert.deepEqual(subjects.map(subject => scopeDisplayNumber(subject.id, index, subjectIds)),
        subjects.map((_, position) => `${position + 1}.`));
      for (const [parentId, children] of index.childrenById) {
        const parent = index.nodesById.get(parentId);
        if (parent.legacyOnly || !subjectIds.includes(parent.subjectId)) continue;
        const visible = children.filter(node => !node.legacyOnly);
        const labels = visible.map(node => node.label.normalize('NFKC').trim().toLowerCase());
        assert.equal(new Set(labels).size, labels.length, `${exam} ${viewId} ${parentId}`);
        visible.forEach((node, position) => {
          const number = scopeDisplayNumber(node.id, index, subjectIds);
          assert.equal(Number(number?.replace(/\.$/, '').split('.').at(-1)), position + 1, node.id);
        });
      }
    }
    for (const id of Object.values(data.scopeRedirects)) assert.ok(index.nodesById.has(id), id);
  }
});

test('equivalent GS subparts have one browseable scope and preserve retired question selections', async () => {
  const exam = 'CSE';
  const data = inventory.get(exam);
  const topic = 'pdf-gs:development/topics/10';
  const oldId = topic+'/subtopic:economy:current-affairs:sectoral-developments:agricultural-initiatives';
  const currentId = data.scopeRedirects[oldId];
  const retired = data.nodes.find(node => node.id === oldId);
  const current = data.nodes.find(node => node.id === currentId);
  assert.ok(retired.legacyOnly && current && !current.legacyOnly);
  assert.equal(current.parentId, topic);
  for (const source of sources) {
    assert.ok(retired.questionIdsByExam[source].every(id => current.questionIdsByExam[source].includes(id)));
  }
  const source = sources.find(exam => retired.questionIdsByExam[exam].length);
  const frozen = {
    id: retired.id, label: retired.label, subjectId: retired.subjectId, parentId: retired.parentId,
    order: retired.order, questionIdsByExam: retired.questionIdsByExam,
  };
  const response = await request(url, { ...recipe(exam, [retired], source), frozenScopes: [frozen] });
  assert.equal(response.status, 201);
  assert.deepEqual((await response.json()).questions.map(({ id }) => id).sort(), [...retired.questionIdsByExam[source]].sort());
});

test('Geography uses the reviewed homes and retains existing leaf and folder links across GS views', async () => {
  const physical = 'pdf-gs:geography/physical-geography';
  const motionsId = physical + '/20';
  const motionLeaves = Object.keys(geographyCorrections.earthMotionLeaves);
  const oldMotionFolder = physical + '/08/latitudes-longitudes-time-and-motions-of-the-earth';
  for (const [exam, data] of inventory) {
    const byId = new Map(data.nodes.map(node => [node.id, node]));
    assert.equal(byId.get(physical + '/20').label, 'Earth’s motions and seasons');
    assert.equal(data.scopeRedirects[oldMotionFolder], motionsId);
    assert.equal(data.scopeRedirects[physical + '/10/atmospheric-pressure-winds-and-circulation'], physical + '/10');
    assert.equal(byId.has(oldMotionFolder), false);
    assert.deepEqual(data.nodes.filter(node => node.parentId === motionsId && !node.legacyOnly).map(node => node.id).sort(), [...motionLeaves].sort());
    const distinct = new Set(motionLeaves.flatMap(id => Object.values(byId.get(id).questionIdsByExam).flat()));
    assert.equal(byId.get(motionsId).questionCount, distinct.size);
    assert.equal(distinct.size, 18);
    const latest = new Map(thematicLedger.releases.flatMap(release => release.placements)
      .filter(row => row.viewId === views[exam]).map(row => [row.questionId, row]));
    for (const [id, {from, to}] of Object.entries(geographyCorrections.moves)) {
      const replacement = latest.get(id);
      if (replacement?.previousLeafIds?.includes(to)) {
        const actual = data.nodes.filter(node => node.kind === 'subtopic' && !node.legacyOnly && node.questionIdsByExam.NDA.includes(id))
          .map(node => node.id).sort();
        const expected = [replacement.primaryLeafId, ...replacement.additionalLeafIds].filter(Boolean).sort();
        assert.deepEqual(actual, expected, `${exam} ${id}`);
      } else {
        assert.ok(byId.get(to)?.questionIdsByExam.NDA.includes(id), `${exam} ${id}`);
        assert.ok(!byId.get(from)?.questionIdsByExam.NDA.includes(id), `${exam} ${id}`);
      }
    }
    const sun = byId.get(motionLeaves.find(id => id.endsWith(':the-sun')));
    const response = await request(url, recipe(exam, [sun], 'CDS'));
    assert.equal(response.status, 201);
    const snapshot = await response.json();
    assert.deepEqual(snapshot.questions.map(question => question.id).sort(), ['cds-2015-1-6', 'cds-2016-1-29']);
    assert.ok(snapshot.questions.every(question =>
      question.topic === 'Earth’s motions and seasons' && !Object.hasOwn(question, 'answer')
    ));
  }
});

test('a frozen Science selection still opens the equinox question at its original saved location', async () => {
  const exam = 'CSE';
  const data = inventory.get(exam);
  const id = 'nda-2016-i-91';
  const source = data.nodes.find(node => node.id === geographyCorrections.moves[id].from);
  const saved = {
    id: source.id, label: source.label, subjectId: source.subjectId, parentId: source.parentId, order: source.order,
    questionIdsByExam: {CSE: [], CAPF: [], CDS: [], NDA: [id]},
  };
  const response = await request(url, {
    ...recipe(exam, [source], 'NDA'),
    taxonomyVersion: data.taxonomyVersion.replace(':topic-review-2026-12', ':geography-review-2026-12'),
    frozenScopes: [saved],
  });
  assert.equal(response.status, 201);
  assert.deepEqual((await response.json()).questions.map(question => question.id), [id]);
});

test('shared GS includes reviewed CAPF sources in the exact PDF leaf in every supported view', async () => {
  const id = 'capf-2024-i-85';
  const leafId = 'pdf-gs:current-events/topics/07/subtopic:current-affairs:environment-geography:climate-and-conservation-developments:climate-negotiations';
  const original = capf2024.questions.find(question => question.id === id);
  assert.equal(original.preparationScope, 'gs');

  for (const [exam, data] of inventory) {
    const sharedLeaves = data.nodes.filter(node => node.kind === 'subtopic'
      && !node.legacyOnly && subj(exam).includes(node.subjectId));
    const eligible = new Set(sharedLeaves.flatMap(node => node.questionIdsByExam.CAPF));
    assert.ok(eligible.size > 0, exam);
    assert.equal(eligible.has('capf-2024-i-10'), exam !== 'NDA', 'induction is approved for CDS and CSE GS, and NDA Science');
    const leaf = sharedLeaves.find(node => node.id === leafId);
    assert.ok(leaf?.questionIdsByExam.CAPF.includes(id));
    const result = await request(url, { ...recipe(exam, [leaf], 'CAPF'), yearsByExam: { CAPF: [2024] } });
    assert.equal(result.status, 201);
    const snapshot = await result.json();
    const expected = leaf.questionIdsByExam.CAPF.filter(questionId => data.questionYearsById[questionId] === 2024);
    assert.deepEqual(snapshot.questions.map(question => question.id).sort(), expected.sort());
    const question = snapshot.questions.find(question => question.id === id);
    assert.deepEqual([question.exam, question.year, question.paper, question.questionNumber], ['CAPF', 2024, 'I', 85]);
    assert.deepEqual(question.options, original.options);
    assert.ok(!('answer' in question));
    for (const view of data.preparationViews.filter(view => view.id !== views[exam])) {
      assert.ok(data.nodes.filter(node => !node.legacyOnly && view.subjectIds.includes(node.subjectId))
        .every(node => !node.questionIdsByExam?.CAPF.includes(id)));
    }
  }

  const search = await request('/?q=COP-29&exam=CAPF');
  assert.equal(search.status, 200);
  assert.ok((await search.text()).includes(encodeURIComponent(leafId)));
});

test('CAPF 2024 Q63 launches from CDS sets with the exact CAPF source and year', async () => {
  const data = inventory.get('CDS');
  const leaf = data.nodes.find(node => node.id === 'subtopic:cds-mathematics:algebra:sets:sets-and-venn-diagrams');
  const id = 'capf-2024-i-63';
  assert.ok(leaf?.questionIdsByExam.CAPF.includes(id));
  const result = await request(url, { ...recipe('CDS', [leaf], 'CAPF'), yearsByExam: { CAPF: [2024] } });
  assert.equal(result.status, 201);
  const snapshot = await result.json();
  assert.deepEqual(snapshot.questions.map(question => question.id), [id]);
  const [question] = snapshot.questions;
  const original = capf2024.questions.find(question => question.id === id);
  assert.deepEqual([question.exam, question.year, question.paper, question.questionNumber, question.subtopic],
    ['CAPF', 2024, 'I', 63, 'Sets and Venn diagrams']);
  assert.deepEqual(question.options, original.options);
  assert.ok(!('answer' in question) && !('acceptedAnswers' in question));
});

test('CAPF 2023 flags enter exact shared topics while rock permeability stays out of landforms', async () => {
  const expected = [
    [36, 'pdf-gs:geography/physical-geography/06/reviewed/rock-porosity-and-permeability'],
    [40, 'pdf-gs:geography/world-geography/01/reviewed/transport-routes'],
    [77, 'pdf-gs:geography/indian-geography/09/subtopic:geography:indian-geography:agriculture-and-irrigation:food-crops'],
    [94, 'pdf-gs:development/topics/12/subtopic:economy:industry-services-infrastructure:services-and-infrastructure:energy'],
  ];
  for (const [exam, data] of inventory) {
    for (const [number, leafId] of expected) {
      const leaf = data.nodes.find(node => node.id === leafId);
      const id = 'capf-2023-i-' + number;
      assert.ok(leaf?.questionIdsByExam.CAPF.includes(id), `${exam} Q${number}`);
      const result = await request(url, { ...recipe(exam, [leaf], 'CAPF'), yearsByExam: { CAPF: [2023] } });
      assert.equal(result.status, 201);
      const snapshot = await result.json();
      assert.ok(snapshot.questions.some(question => question.id === id && question.questionNumber === number
        && question.exam === 'CAPF' && question.year === 2023 && !Object.hasOwn(question, 'answer')));
    }
    const landforms = data.nodes.filter(node => !node.legacyOnly && node.kind === 'subtopic' && node.id.includes(':geomorphic-processes-and-landforms:'));
    assert.ok(landforms.some(leaf => leaf.questionIdsByExam.CAPF.includes('capf-2023-i-93')));
    assert.ok(landforms.every(leaf => !leaf.questionIdsByExam.CAPF.includes('capf-2023-i-36')));
  }
});

test('reviewed probability and comprehension transfer with original source identity and scoring', async () => {
  const coin = 'capf-2022-i-43';
  const reading = ['cse-2025-csat-1', 'cse-2025-csat-3'];
  const mathLeaf = 'subtopic:nda-mathematics:nda-mathematics:probability-and-probability-distribution:sample-spaces-and-events';
  const englishLeaf = 'subtopic:english:comprehension:reading-passages:main-idea-and-purpose';
  const cases = [
    ['NDA', 'CAPF', 2022, mathLeaf, [coin]],
    ['CSE', 'CAPF', 2022, 'subtopic:csat:basic-numeracy:applied-arithmetic:probability', [coin]],
    ['NDA', 'CSE', 2025, englishLeaf, reading],
    ['CDS', 'CSE', 2025, englishLeaf, reading],
  ];
  const originals = new Map([...capf2022.questions, ...csat2025.questions].map(question => [question.id, question]));
  for (const [exam, source, year, leafId, ids] of cases) {
    const data = inventory.get(exam);
    const leaf = data.nodes.find(node => node.id === leafId);
    const response = await request(url, { ...recipe(exam, [leaf], source), yearsByExam: { [source]: [year] } });
    assert.equal(response.status, 201);
    const snapshot = await response.json();
    const expected = leaf.questionIdsByExam[source].filter(id => data.questionYearsById[id] === year);
    assert.deepEqual(snapshot.questions.map(question => question.id).sort(), [...expected].sort());
    for (const id of ids) {
      const question = snapshot.questions.find(question => question.id === id);
      const original = originals.get(id);
      assert.deepEqual([question.exam, question.year, question.paper, question.questionNumber], [source, year, original.paper, original.questionNumber]);
      assert.deepEqual(question.options, original.options);
      assert.deepEqual(question.sharedContext, original.sharedContext);
      assert.equal(question.subtopic, leaf.label);
      assert.ok(!('answer' in question) && !('acceptedAnswers' in question));
    }
  }
  const questionIds = [coin, ...reading];
  const answers = Object.fromEntries(questionIds.map(id => [id, originals.get(id).answer]));
  const grade = await request('/api/practice/grade', { questionIds, answers });
  assert.equal(grade.status, 200);
  const result = await grade.json();
  assert.equal(result.correct, 3);
  for (const id of questionIds) {
    assert.equal(result.feedback[id].disposition, 'scored');
    assert.equal(result.feedback[id].correctAnswer, answers[id]);
  }
});

test('Science placement corrections launch exact original source and score all options', async () => {
  const examples = [
    ['capf-2024-i-10', 'CAPF', 2024, 10, 'subtopic:science:physics:magnetism-and-induction:electromagnetic-induction', 'D'],
    ['nda-2019-ii-54', 'NDA', 2019, 54, 'subtopic:science:physics:current-electricity:ohm-s-law-and-resistivity', 'D'],
    ['nda-2015-ii-103', 'NDA', 2015, 103, 'subtopic:science:biology:circulation-and-excretion:blood-heart-and-vessels', 'C'],
    ['nda-2018-ii-105', 'NDA', 2018, 105, 'subtopic:science:chemistry:everyday-and-industrial-chemistry:fertilisers', 'B'],
  ];
  const data = inventory.get('NDA');
  for (const [id, exam, year, questionNumber, leafId] of examples) {
    const leaf = data.nodes.find(node => node.id === leafId);
    assert.ok(leaf.questionIdsByExam[exam].includes(id));
    const response = await request(url, { ...recipe('NDA', [leaf], exam), yearsByExam: { [exam]: [year] } });
    assert.equal(response.status, 201);
    const snapshot = await response.json();
    assert.deepEqual(snapshot.questions.map(question => question.id).sort(),
      leaf.questionIdsByExam[exam].filter(id => data.questionYearsById[id] === year).sort());
    const question = snapshot.questions.find(question => question.id === id);
    assert.deepEqual([question.exam, question.year, question.questionNumber, question.subtopic], [exam, year, questionNumber, leaf.label]);
    assert.ok(!('answer' in question) && !('acceptedAnswers' in question));
  }
  for (const option of ['A', 'B', 'C', 'D']) {
    const response = await request('/api/practice/grade', {
      questionIds: examples.map(([id]) => id),
      answers: Object.fromEntries(examples.map(([id]) => [id, option])),
    });
    assert.equal(response.status, 200);
    const { feedback } = await response.json();
    for (const [id, , , , , answer] of examples) {
      assert.equal(feedback[id].correctAnswer, answer);
      assert.equal(feedback[id].correct, option === answer);
    }
  }
});

test('2025 CSAT Maths launches from reviewed NDA and CDS leaves with CSE attribution', async () => {
  const cases = [
    ['NDA', 'subtopic:nda-mathematics:nda-mathematics:set-relation-function-and-number-system:logarithms-and-number-systems', [28]],
    ['CDS', 'subtopic:cds-mathematics:arithmetic:number-system:place-value-and-digit-constraints', [29, 48, 58, 69]],
  ];
  for (const [exam, leafId, numbers] of cases) {
    const data = inventory.get(exam);
    const leaf = data.nodes.find(node => node.id === leafId);
    assert.ok(leaf, leafId);
    const response = await request(url, { ...recipe(exam, [leaf], 'CSE'), yearsByExam: { CSE: [2025] } });
    assert.equal(response.status, 201);
    const { questions } = await response.json();
    assert.deepEqual(questions.map(question => question.id).sort(),
      leaf.questionIdsByExam.CSE.filter(id => data.questionYearsById[id] === 2025).sort());
    if (exam === 'CDS') assert.equal(questions.length, numbers.length);
    for (const number of numbers) {
      const id = 'cse-2025-csat-' + number;
      const question = questions.find(question => question.id === id);
      const original = csat2025.questions.find(question => question.id === id);
      assert.deepEqual([question.exam, question.year, question.paper, question.questionNumber, question.subtopic],
        ['CSE', 2025, original.paper, number, leaf.label]);
      assert.deepEqual(question.options, original.options);
      assert.ok(!('answer' in question) && !('acceptedAnswers' in question));
    }
  }
});

test('two PDF placements build one answer-free question with source and year filters',async()=>{
  const id = 'cse-2013-gs-i-54';
  const nodes = ['12','13'].map(n=>leaves('CSE','pdf-gs:geography/physical-geography/'+n)
    .find(node=>node.questionIdsByExam.CSE.includes(id)&&node.id.includes('/reviewed/')));
  assert.ok(nodes.every(Boolean));
  const selection = {...recipe('CSE',nodes,'CSE'),yearsByExam:{CSE:[2013]}};
  const response = await request(url,selection);
  assert.equal(response.status,201);
  const snapshot = await response.json();
  assert.equal(snapshot.matchingCount,1);
  assert.deepEqual(snapshot.questions.map(q=>[q.id,q.exam,q.year,q.questionNumber]),[[id,'CSE',2013,54]]);
  assert.ok(snapshot.questions.every(question=>!('answer' in question)&&!('explanation' in question)));
  const filtered = await request(url,{...selection,yearsByExam:{CSE:[]}});
  assert.equal(filtered.status,409);
});

test('NDA GAT GS excludes unapproved science and retains its own World History',async()=>{
  const science = leaves('NDA','pdf-gs:science/topics/01');
  assert.ok(science.every(leaf=>!leaf.questionIdsByExam.NDA.includes('nda-2026-i-51')));
  const world = leaves('NDA','pdf-gs:exam-specific/world-history');
  assert.ok(world.some(leaf=>leaf.questionIdsByExam.NDA.includes('nda-2024-ii-99')));
  assert.ok(world.every(leaf=>leaf.questionIdsByExam.CSE.length===0&&leaf.questionIdsByExam.CDS.length===0));
  assert.ok(!subj('NDA').includes('subject:science'));
});

test('historical preparation leaves remain selectable with exactly their former membership',async()=>{
  const nda = inventory.get('NDA');
  const leaf = nda.nodes.find(node=>node.id==='subtopic:economy:development:development-policy:five-year-plans');
  assert.ok(leaf.legacyOnly);
  const before = leaf.questionIdsByExam.NDA;
  const selection = {...recipe('NDA',[leaf],'NDA'),frozenScopes:[leaf]};
  const response = await request(url,selection);
  assert.equal(response.status,201);
  const result = await response.json();
  assert.deepEqual(result.questions.map(q=>q.id).sort(),[...before].sort());
});


test('the legacy catalogue remains available for a scoped rollback',async()=>{
  process.env.UPSC_PDF_GS_PREVIEW = '0';
  try {
    const response = await request('/api/pyqs/inventory?preparationExam=CSE');
    assert.equal(response.status,200);
    const legacyInventory = await response.json();
    assert.ok(!legacyInventory.taxonomyVersion.endsWith(':prelims-pdf-v1'));
    assert.ok(legacyInventory.subjects.some(subject=>subject.label==='Geography'&&!subject.legacyOnly));
  } finally {
    delete process.env.UPSC_PDF_GS_PREVIEW;
  }
});


test('the production NDA explorer stays below the existing 900 KB data budget', async()=>{
  const response = await request('/prepare/NDA.rsc');
  assert.equal(response.status,200);
  const payload = await response.text();
  assert.match(payload,/"packedNodes":/);
  assert.ok(Buffer.byteLength(payload)<900000, 'the preparation explorer should retain its mobile payload budget');
});
