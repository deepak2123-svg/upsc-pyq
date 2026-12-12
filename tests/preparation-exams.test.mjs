import assert from 'node:assert/strict';
import test from 'node:test';
import { customPracticeViews } from '../lib/custom-practice.ts';
import { compactExplorerPage, unpackExplorerInventory } from '../lib/preparation-explorer-inventory.ts';
import thematicLedger from '../content/thematic-placement-releases.json' with { type: 'json' };

const workerModule = import(new URL('../dist/server/index.js', import.meta.url).href);
async function fetchApp(path, body) {
  const { default: worker } = await workerModule;
  return worker.fetch(new Request(`http://localhost${path}`, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {}),
    { ASSETS: { fetch: async () => new Response('', { status: 404 }) } }, { waitUntil() {}, passThroughOnException() {} });
}
async function inventory(target) { return (await fetchApp(`/api/pyqs/inventory?preparationExam=${target}`)).json(); }
const sources = ['CSE', 'CAPF', 'CDS', 'NDA'];

test('lean explorer omits graph edges without changing the public inventory contract',async()=>{
 const full=await inventory('NDA');
 assert.equal(full.links.length,full.nodes.length);
 const response=await fetchApp('/prepare/NDA.rsc');
 assert.equal(response.status,200);
 const text=await response.text();
 assert.ok(text.includes('"links":[]'));
 assert.ok(text.includes('"questionIdsByYear":'));
 assert.ok(Buffer.byteLength(text)<900000,'explorer payload must stay below its old 1.06 MB size after the 24-chapter Mathematics expansion');
 const compact=await fetchApp('/api/pyqs/inventory?preparationExam=NDA&format=compact');
 const packed=await compact.json();
 assert.ok(packed.questionYearsById);
 assert.ok(!Object.hasOwn(packed,'questionIdsByYear'));
 const explorer=unpackExplorerInventory(packed);
 assert.deepEqual(unpackExplorerInventory(compactExplorerPage(packed)),explorer);
 const memberIds=new Set(explorer.nodes.flatMap(node=>Object.values(node.questionIdsByExam??{}).flat()));
 assert.equal(Object.keys(explorer.questionYearsById).length,memberIds.size);
 for(const id of memberIds) assert.equal(explorer.questionYearsById[id],full.questionYearsById[id],id);
 const repeat=await inventory('NDA');
 assert.deepEqual(repeat,full,'rendering must not mutate cached eligibility or membership');
});

test('paper-scoped inventories preserve memberships, years and empty topics for the chosen paper', async () => {
  for (const [target, viewIds] of [['CSE', ['cse-gs', 'cse-csat']], ['NDA', ['nda-gat', 'nda-maths']]]) {
    const full = await inventory(target);
    const explorer = unpackExplorerInventory(await (await fetchApp(`/api/pyqs/inventory?preparationExam=${target}&format=compact`)).json());
    for (const viewId of viewIds) {
      const response = await fetchApp(`/api/pyqs/inventory?preparationExam=${target}&format=compact&viewId=${viewId}`);
      assert.equal(response.status, 200);
      const packed = await response.json();
      const scoped = unpackExplorerInventory(packed);
      const view = customPracticeViews(target, full.preparationViews).find(view => view.id === viewId);
      assert.equal(scoped.taxonomyVersion, full.taxonomyVersion);
      assert.deepEqual(scoped.preparationViews, full.preparationViews);
      assert.deepEqual(scoped.subjects, full.subjects.filter(subject => view.subjectIds.includes(subject.id)));
      const expectedNodes = explorer.nodes.filter(node => view.subjectIds.includes(node.subjectId));
      assert.deepEqual(scoped.nodes, expectedNodes);
      assert.deepEqual(scoped.links, []);
      const memberIds = nodes => new Set(nodes.flatMap(node => sources.flatMap(source => node.questionIdsByExam?.[source] ?? [])));
      const ids = memberIds(expectedNodes);
      const activeIds = memberIds(expectedNodes.filter(node => !node.id.startsWith('thematic-history:')));
      assert.equal(scoped.totalCount, activeIds.size);
      if (['cse-gs', 'nda-gat'].includes(viewId)) {
        assert.ok(ids.has('capf-2023-i-44'), 'old Geography selections retain Q44');
        assert.ok(!activeIds.has('capf-2023-i-44'), 'the geometry question is absent from active GS');
      }
      assert.deepEqual(scoped.questionYearsById, Object.fromEntries([...ids].map(id => [id, full.questionYearsById[id]])));
      if (viewId === 'cse-csat') {
        assert.ok(JSON.stringify(packed).length < JSON.stringify(full).length / 4);
        const leaf = scoped.nodes.find(node => node.questionIdsByExam?.CSE.length);
        const launch = await fetchApp('/api/practice-snapshots', {
          version: 6, preparationExam: target, viewId, taxonomyVersion: scoped.taxonomyVersion,
          sources: ['CSE'], topicQuotas: [{ scopeId: leaf.id, count: 1 }], order: 'newest',
        });
        assert.equal(launch.status, 201);
        assert.ok(leaf.questionIdsByExam.CSE.includes((await launch.json()).questions[0].id));
      }
    }
  }
  const invalid = await fetchApp('/api/pyqs/inventory?preparationExam=CSE&format=compact&viewId=nda-gat');
  assert.equal(invalid.status, 400);
  assert.equal(invalid.headers.get('Cache-Control'), 'no-store');
});

test('NDA Science has detailed section-local chapters with immutable concept membership',async()=>{
 const nda=await inventory('NDA');
 for(const [label,count] of [['Physics',18],['Chemistry',12],['Biology',19]]){
  const head=nda.nodes.find(n=>n.kind==='head'&&n.subjectId==='subject:science'&&n.label===label);
  const chapters=nda.nodes.filter(n=>n.parentId===head.id).sort((a,b)=>a.order-b.order);
  assert.equal(chapters.length,count);
  assert.deepEqual(chapters.map(n=>n.order),Array.from({length:count},(_,i)=>i+1));
  for(const chapter of chapters){const parts=nda.nodes.filter(n=>n.parentId===chapter.id&&!n.legacyOnly).sort((a,b)=>a.order-b.order);assert.ok(parts.length);assert.deepEqual(parts.map(n=>n.order),Array.from({length:parts.length},(_,i)=>i+1));}
 }
 const ecology=nda.nodes.find(n=>n.id==='subtopic:science:biology:ecology:food-chains-and-webs');
 assert.equal(ecology.parentId,'topic:science:biology:ecology');
 assert.deepEqual(ecology.questionIdsByExam.NDA,['nda-2018-i-91']);
 const optics=nda.nodes.find(n=>n.id==='subtopic:science:physics:light-and-electricity:optics');
 const chapter=nda.nodes.find(n=>n.id===optics.parentId);
 assert.equal(chapter.label,'Light and Optics');assert.equal(chapter.order,12);
 assert.ok(optics.questionIdsByExam.NDA.includes('nda-2026-ii-54'));
 const result=await fetchApp('/api/practice-snapshots',recipe(nda,[optics],'NDA'));
 assert.equal(result.status,201);const snapshot=await result.json();
 assert.ok(snapshot.questions.every(q=>q.topic==='Light and Optics'));
 assert.ok(snapshot.questions.some(q=>q.id==='nda-2026-ii-54'));
 const cse=await inventory('CSE');assert.ok(cse.nodes.some(n=>n.label==='Light and Electricity'));
});
function recipe(data, leaves, exam) {
  return { version: 4, preparationExam: data.preparationExam, taxonomyVersion: data.taxonomyVersion,
    subjectIds: [...new Set(leaves.map(n => n.subjectId))], paths: leaves.map(n => ({ subtopicId: n.id, exams: [exam] })), count: 'all', order: 'newest' };
}

test('NDA Science chapter counts are the unique union of their leaf questions', async () => {
  const nda = await inventory('NDA');
  const view = nda.preparationViews.find(view => view.id === 'nda-science');
  const chapters = nda.nodes.filter(node => node.kind === 'topic' && view.subjectIds.includes(node.subjectId) && !node.legacyOnly);
  assert.ok(chapters.length > 0);
  const links = new Map(nda.links.map(link => [link.target, link]));
  for (const chapter of chapters) {
    const leaves = nda.nodes.filter(node => node.kind === 'subtopic' && node.parentId === chapter.id && !node.legacyOnly);
    const questionIds = new Set();
    const examCounts = {};
    for (const exam of sources) {
      const sourceIds = new Set(leaves.flatMap(node => node.questionIdsByExam[exam]));
      examCounts[exam] = sourceIds.size;
      for (const id of sourceIds) questionIds.add(id);
    }
    assert.deepEqual(chapter.examCounts, examCounts, chapter.id);
    assert.equal(chapter.questionCount, questionIds.size, chapter.id);
    assert.deepEqual(links.get(chapter.id).examCounts, examCounts, chapter.id);
  }
});

test('three target syllabuses expose the agreed paper structure and bounded empty subjects', async () => {
  const nda = await inventory('NDA'), cds = await inventory('CDS'), cse = await inventory('CSE');
  assert.deepEqual(nda.preparationViews.filter(v => v.paper === 'GAT').map(v => v.label), ['English', 'GS', 'Science']);
  assert.deepEqual([...new Set(nda.preparationViews.map(v => v.paper))], ['Mathematics', 'GAT']);
  assert.deepEqual(cds.preparationViews.map(v => v.paper), ['English', 'General Knowledge', 'Elementary Mathematics']);
  assert.deepEqual(cse.preparationViews.map(v => v.paper), ['GS Paper I', 'GS Paper II / CSAT']);
  for (const data of [nda, cds, cse]) {
    const ids = new Set([...data.subjects, ...data.nodes].map(n => n.id));
    assert.equal(ids.size, data.subjects.length + data.nodes.length);
    assert.ok(data.nodes.every(n => ids.has(n.parentId)));
    const activeLeaves = data.nodes.filter(n => n.kind === 'subtopic' && !n.legacyOnly);
    const all = new Set(activeLeaves.flatMap(n => sources.flatMap(e => n.questionIdsByExam[e])));
    assert.equal(all.size, data.totalCount);
    for (const subject of data.subjects) {
      const leaves = activeLeaves.filter(n => n.subjectId === subject.id);
      for (const exam of sources) assert.equal(subject.examCounts[exam], new Set(leaves.flatMap(n => n.questionIdsByExam[exam])).size);
    }
    const physicalLeaves = activeLeaves.filter(n => n.subjectId === 'subject:geography' && n.id.includes(':physical-geography:'));
    const hazards = 'subtopic:geography:physical-geography:natural-hazard-classification:hazards-by-physical-process';
    assert.equal(physicalLeaves.length, 97);
    assert.ok(physicalLeaves.some(n => n.id.endsWith(':cyclone-name-origins') && n.questionIdsByExam.CAPF.includes('capf-2021-i-116')));
    assert.ok(physicalLeaves.some(n => n.id.endsWith(':fluvial-sediment-transport') && n.questionIdsByExam.CAPF.includes('capf-2021-i-103')));
    assert.ok(physicalLeaves.some(n => n.id === hazards));
    assert.ok(physicalLeaves.some(n => n.id === 'subtopic:geography:physical-geography:rocks-and-minerals:rock-porosity-and-permeability'));
    assert.ok(physicalLeaves.some(n =>
      n.label === 'Arid Basin Landforms' && n.parentId === 'topic:geography:physical-geography:geomorphic-processes-and-landforms'));
  }
  assert.ok(nda.nodes.some(n => n.label === 'Synonyms'));
  assert.ok(nda.nodes.some(n => n.label === 'Functions, Limits, Continuity and Differentiability'));
  assert.ok(!cds.nodes.some(n => n.label === 'Differential Calculus'));
  assert.ok(cse.nodes.some(n => n.label === 'Data Interpretation'));
  for (const data of [nda, cds]) {
    const english = data.subjects.find(node => node.id === 'subject:english');
    const viewId = data.preparationExam.toLowerCase() + '-english';
    const reviewed = new Map(thematicLedger.releases.flatMap(release => release.placements)
      .filter(row => row.viewId === viewId && row.questionId.startsWith('capf-')).map(row => [row.questionId, row]));
    const approvedCapf = [...reviewed.values()].filter(row => (row.legacy ?? row).primaryLeafId).map(row => row.questionId);
    const capfIds = new Set(data.nodes.filter(node => node.kind === 'subtopic' && node.subjectId === english.id && !node.legacyOnly)
      .flatMap(node => node.questionIdsByExam.CAPF));
    assert.deepEqual(capfIds, new Set(approvedCapf));
    assert.ok(data.nodes.find(node => node.id === 'subtopic:english:vocabulary:word-meanings:antonyms')
      .questionIdsByExam.CAPF.includes('capf-2019-i-81'));
    assert.deepEqual(english.examCounts, { NDA: 1250, CSE: 29, CDS: 0, CAPF: approvedCapf.length });
    assert.equal(english.questionCount, 1279 + approvedCapf.length);
  }
});

test('CSE science admits only reviewed cross-source questions and NDA retains its own science', async () => {
  const cse = await inventory('CSE'), nda = await inventory('NDA');
  const cseIds = new Set(cse.nodes.filter(n => n.kind === 'subtopic').flatMap(n => sources.flatMap(e => n.questionIdsByExam[e])));
  assert.ok(!cseIds.has('nda-2026-i-51'));
  const crossSourceScience = cse.nodes.filter(n => n.subjectId === 'subject:science' && n.kind === 'subtopic' && !n.legacyOnly)
    .flatMap(n => ['NDA', 'CDS', 'CAPF'].flatMap(exam => n.questionIdsByExam[exam]));
  const latest = new Map(thematicLedger.releases.flatMap(release => release.placements)
    .filter(row => row.viewId === 'cse-gs' && !row.questionId.startsWith('cse-')).map(row => [row.questionId, row]));
  const reviewed = [...latest.values()]
    .flatMap(row => [row.legacy.primaryLeafId, ...row.legacy.additionalLeafIds]
      .filter(leaf => leaf?.startsWith('subtopic:science:')).map(() => row.questionId));
  assert.deepEqual(crossSourceScience.sort(), ['nda-2018-ii-122', ...reviewed].sort());
  const magnetism = cse.nodes.find(n => n.id === 'subtopic:science:physics:light-and-electricity:magnetism');
  const expectedMagnetism = ['nda-2018-ii-122', 'nda-2015-ii-52', 'nda-2015-ii-100', 'nda-2018-i-55', 'nda-2018-i-104'].sort();
  assert.deepEqual([...magnetism.questionIdsByExam.NDA].sort(), expectedMagnetism);
  const cseResponse = await fetchApp('/api/practice-snapshots', recipe(cse, [magnetism], 'NDA'));
  assert.equal(cseResponse.status, 201);
  const cseSnapshot = await cseResponse.json();
  assert.equal(cseSnapshot.matchingCount, expectedMagnetism.length);
  assert.deepEqual(cseSnapshot.questions.map(q => [q.id, q.exam, q.subtopic]).sort(),
    expectedMagnetism.map(id => [id, 'NDA', 'Magnetism']));
  assert.ok(cseSnapshot.questions.every(q => !('answer' in q)));
  const leaves = nda.nodes.filter(n => n.kind === 'subtopic' && n.questionIdsByExam.NDA.includes('nda-2026-i-51'));
  const response = await fetchApp('/api/practice-snapshots', recipe(nda, leaves, 'NDA'));
  assert.equal(response.status, 201);
  const snapshot = await response.json();
  assert.equal(snapshot.recipe.preparationExam, 'NDA');
  assert.ok(snapshot.questions.some(q => q.id === 'nda-2026-i-51'));
  assert.ok(snapshot.questions.every(q => !('answer' in q)));
  const scope = cse.nodes.find(n => n.subjectId === 'subject:science' && n.kind === 'subtopic');
  const tampered = recipe(cse, [scope], 'NDA');
  tampered.frozenScopes = [{ ...scope, questionIdsByExam: { CSE: [], CAPF: [], CDS: [], NDA: ['nda-2026-i-51'] } }];
  assert.equal((await fetchApp('/api/practice-snapshots', tampered)).status, 409);
});

test('cross-source GS remains optional and deduplicates shared concepts', async () => {
  const data = await inventory('NDA');
  const leaf = data.nodes.find(n => n.kind === 'subtopic' && n.subjectId === 'subject:geography' && n.examCounts.CSE > 0 && n.examCounts.NDA > 0);
  assert.ok(leaf);
  const own = await (await fetchApp('/api/practice-snapshots', recipe(data, [leaf], 'NDA'))).json();
  assert.ok(own.questions.every(q => q.exam === 'NDA'));
  const mixed = recipe(data, [leaf], 'NDA'); mixed.paths[0].exams.push('CSE');
  const response = await fetchApp('/api/practice-snapshots', mixed);
  assert.equal(response.status, 201);
  const body = await response.json();
  assert.ok(body.questions.some(q => q.exam === 'CSE'));
  assert.equal(new Set(body.questions.map(q => q.id)).size, body.questions.length);
});

test('GS cannot be smuggled into an empty English topic; invalid targets fail closed', async () => {
  const data = await inventory('NDA');
  const leaf = data.nodes.find(n => n.kind === 'subtopic' && n.subjectId === 'subject:english' && n.questionCount === 0);
  const other = data.nodes.find(n => n.kind === 'subtopic' && n.examCounts.NDA > 0);
  const body = recipe(data, [leaf], 'NDA');
  body.frozenScopes = [{ ...leaf, questionIdsByExam: { CSE: [], CAPF: [], CDS: [], NDA: [other.questionIdsByExam.NDA[0]] } }];
  assert.equal((await fetchApp('/api/practice-snapshots', body)).status, 400);
  assert.equal((await fetchApp('/api/pyqs/inventory?preparationExam=CAPF')).status, 400);
  assert.equal((await fetchApp('/api/practice-snapshots', { ...body, preparationExam: 'CAPF' })).status, 400);
});
