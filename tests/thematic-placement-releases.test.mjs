import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { acceptedAnswerOptions } from '../lib/answer-options.ts';
import released from '../content/thematic-placement-releases.json' with { type: 'json' };
import { getPreparationInventory, getReviewedThematicLinks, preparationPathResolver } from '../lib/preparation-catalog.ts';
import { restoreFrozenSelection } from '../lib/practice-draft-membership.ts';
import { historicalPyqQuestions } from '../lib/pyq-catalog.ts';
import { searchPyqs } from '../lib/pyq-search.ts';
import { applyThematicPlacementReleases, beforeThematicPlacementReleases, reviewedThematicClassification, thematicClassificationRevision } from '../lib/thematic-placement-releases.ts';
import { assertReviewedCorrectionSourcePages, buildReviewedLibraryCorrections } from '../scripts/build-reviewed-library-corrections.mjs';

const nda = historicalPyqQuestions.find(question => question.id === 'nda-2019-ii-54');
const capf = historicalPyqQuestions.find(question => question.id === 'capf-2024-i-10');
const questions = new Map([nda, capf].map(question => [question.id, question]));
const science = 'subject:science';
const csat = 'subject:csat';
const oldLeaf = 'subtopic:fixture:science:old';
const scienceLeaf = 'subtopic:fixture:science:science';
const secondaryLeaf = 'subtopic:fixture:science:secondary';
const csatLeaf = 'subtopic:fixture:csat:csat';
const pdfId = id => 'pdf-gs:science/topics/01/' + id;
const emptyCounts = () => ({ CSE: 0, CAPF: 0, CDS: 0, NDA: 0 });
const memberships = () => ({ CSE: [], CAPF: [], CDS: [], NDA: [] });

function fixture(pdfVersion) {
  const format = pdfVersion ? pdfId : id => id;
  const subject = (id, label) => ({ id, label, questionCount: 0, examCounts: emptyCounts() });
  const leaf = (id, subjectId, label) => ({
    ...subject(format(id), label), kind: 'subtopic', subjectId, parentId: subjectId, order: 1, questionIdsByExam: memberships(),
  });
  const old = leaf(oldLeaf, science, 'Old electrical concept');
  old.questionIdsByExam.NDA.push(nda.id);
  old.questionCount = 1;
  old.examCounts.NDA = 1;
  return {
    version: 4, taxonomyVersion: 'fixture' + (pdfVersion ? ':' + pdfVersion : ''), preparationExam: 'CSE',
    preparationViews: [
      { id: 'cse-gs', paper: 'GS Paper I', label: 'GS Paper I', subjectIds: [science] },
      { id: 'cse-csat', paper: 'GS Paper II / CSAT', label: 'CSAT', subjectIds: [csat] },
    ],
    totalCount: 1, mappedCount: 1, unmappedCount: 0, subjects: [subject(science, 'Science'), subject(csat, 'CSAT')],
    nodes: [old, leaf(scienceLeaf, science, 'Electrical concept'), leaf(secondaryLeaf, science, 'Secondary concept'), leaf(csatLeaf, csat, 'CSAT concept')],
    links: [], legacyAliases: {}, legacyQuestionSets: {}, questionYearsById: Object.fromEntries([...questions.values()].map(q => [q.id, q.year])),
  };
}

function placement(question, to, from) {
  const fields = (format) => ({
    primaryLeafId: to === null ? null : format(to),
    additionalLeafIds: question === capf ? [format(secondaryLeaf)] : [],
    ...(from ? { previousLeafIds: [format(from)] } : {}),
  });
  return {
    questionId: question.id, target: 'CSE', viewId: 'cse-gs', expectedSourceTextHash: question.sourceTextHash,
    expectedOptionsHash: createHash('sha256').update(JSON.stringify(question.options)).digest('hex'),
    expectedAnswerHash: createHash('sha256').update(JSON.stringify(acceptedAnswerOptions(question).sort())).digest('hex'),
    ...fields(pdfId), legacy: fields(id => id),
  };
}

const release = (...placements) => [{ revision: 'test-fixture', placements }];

for (const pdfVersion of [undefined, 'prelims-pdf-v1']) {
  test('approved placements, counts, scope links and saved history in ' + (pdfVersion ?? 'legacy'), () => {
    const before = fixture(pdfVersion);
    const scopeBefore = before.nodes[0];
    const format = pdfVersion ? pdfId : id => id;
    const result = applyThematicPlacementReleases(before, questions, pdfVersion,
      release(placement(nda, scienceLeaf, oldLeaf), placement(capf, scienceLeaf)));
    const after = id => result.nodes.find(node => node.id === id);

    assert.equal(result.totalCount, 2);
    assert.equal(result.subjects[0].questionCount, 2);
    assert.equal(result.subjects[0].examCounts.CAPF, 1);
    assert.match(result.taxonomyVersion, /:thematic-[0-9a-f]{20}/);
    if (pdfVersion) assert.ok(result.taxonomyVersion.endsWith(':' + pdfVersion));
    assert.deepEqual(after(format(scienceLeaf)).questionIdsByExam.CAPF, [capf.id]);
    assert.deepEqual(after(format(scienceLeaf)).questionIdsByExam.NDA, [nda.id]);
    assert.deepEqual(after(format(secondaryLeaf)).questionIdsByExam.CAPF, [capf.id]);
    assert.deepEqual(after(format(oldLeaf)).questionIdsByExam.NDA, []);
    assert.deepEqual(scopeBefore.questionIdsByExam.NDA, [nda.id]);
    const retired = after('thematic-history:' + format(oldLeaf));
    assert.equal(retired.legacyOnly, true);
    assert.deepEqual(retired.questionIdsByExam.NDA, [nda.id]);
    const restored = restoreFrozenSelection(result, { [scopeBefore.id]: ['NDA'] }, [scopeBefore]);
    assert.equal(restored.removedCount, 0);
    assert.deepEqual(restored.inventory.nodes.find(node => node.id === 'draft:' + scopeBefore.id).questionIdsByExam.NDA, [nda.id]);

    const links = getReviewedThematicLinks(result, capf);
    assert.deepEqual(links.map(item => [item.role, item.path.subtopicId]), [
      ['primary', format(scienceLeaf)], ['additional', format(secondaryLeaf)],
    ]);
    const resolve = preparationPathResolver(result);
    assert.equal(resolve(capf, { viewId: 'cse-gs', scopeIds: [format(secondaryLeaf)] }).subtopicId, format(secondaryLeaf));
    assert.ok(![format(scienceLeaf), format(secondaryLeaf)].includes(resolve(capf).subtopicId));
  });
}

test('empty approved releases preserve the original inventory', () => {
  const before = fixture();
  assert.equal(applyThematicPlacementReleases(before, questions, undefined, []), before);
});

test('fallback links follow retired PDF leaves to their visible topic', () => {
  const version = 'prelims-pdf-v1';
  const result = applyThematicPlacementReleases(fixture(version), questions, version, release(placement(capf, scienceLeaf)));
  const retiredId = pdfId(oldLeaf);
  const canonicalId = pdfId(scienceLeaf);
  result.scopeRedirects = { [retiredId]: canonicalId };
  result.nodes = result.nodes.map(node => {
    if (node.id === retiredId) return { ...node, legacyOnly: true };
    if (node.id === canonicalId) return {
      ...node, questionIdsByExam: { ...node.questionIdsByExam, NDA: [nda.id] },
    };
    return node;
  });

  assert.equal(preparationPathResolver(result)(nda).subtopicId, canonicalId);
});

test('invalid thematic releases fail before changing the baseline', () => {
  const before = fixture();
  const row = placement(capf, scienceLeaf);
  const run = (...rows) => applyThematicPlacementReleases(before, questions, undefined, release(...rows));
  assert.throws(() => run({ ...row, expectedSourceTextHash: '0'.repeat(64) }), /evidence changed/);
  assert.throws(() => run({ ...row, expectedOptionsHash: '0'.repeat(64) }), /evidence changed/);
  assert.throws(() => run({ ...row, expectedAnswerHash: '0'.repeat(64) }), /evidence changed/);
  assert.throws(() => run(row, row), /duplicate thematic release placement/);
  assert.throws(() => run(placement(capf, csatLeaf)), /Invalid thematic leaf selection/);
  assert.throws(() => run(placement(capf, 'absent-leaf')), /Invalid thematic leaf selection/);
  assert.throws(() => run(placement(nda, scienceLeaf)), /Previous thematic placements changed/);
  assert.throws(() => run(placement(nda, scienceLeaf, secondaryLeaf)), /Previous thematic placements changed/);
  const sourceClassifications = [{ questionId: capf.id, tag: 'Static', scope: 'defence-only' }];
  assert.throws(() => applyThematicPlacementReleases(before, questions, undefined, [{
    ...release(row)[0], sourceClassifications,
  }]), /Invalid thematic source classification/);
  assert.deepEqual(before.nodes[0].questionIdsByExam.NDA, [nda.id]);
});

test('CAPF 2019 search reports the signed source tag with the reviewed syllabus links', () => {
  const revision = 'capf-2019-i-thematic-v1';
  const fixtures = [
    { number: 29, query: 'Kandhamal Haldi', scope: 'prelims', subtopic: 'Commercial crops' },
    { number: 124, query: 'Apache Guardian helicopter', scope: 'defence-only', subtopic: 'Military aircraft recognition' },
  ];
  for (const { number, query, scope, subtopic } of fixtures) {
    const id = `capf-2019-i-${number}`;
    const result = searchPyqs(query, { exam: 'CAPF' }).results.find(question => question.id === id);
    assert.deepEqual(result?.classification, { revision, scope, tag: 'Static' });
    assert.equal(result.exam, 'CAPF');
    assert.equal(result.syllabus.subtopic, subtopic);
    if (scope === 'defence-only') assert.ok([result.syllabus, ...result.additionalSyllabuses].every(link => link.target !== 'CSE'));
  }
  const original = historicalPyqQuestions.find(question => question.id === 'capf-2019-i-29');
  assert.throws(() => reviewedThematicClassification({ ...original, sourceTextHash: '0'.repeat(64) }), /evidence changed/);
});

test('event metadata changes the classification revision without changing the selection taxonomy', () => {
  const before = fixture();
  const [published] = release(placement(capf, scienceLeaf));
  const apply = eventDate => applyThematicPlacementReleases(before, questions, undefined, [{ ...published,
    sourceClassifications: [{ questionId: capf.id, scope: 'prelims', tag: 'Event-based', eventDate }],
  }]);
  const initial = apply('2024-01-01');
  const corrected = apply('2024-02-01');
  assert.equal(corrected.taxonomyVersion, initial.taxonomyVersion);
  assert.notEqual(thematicClassificationRevision(corrected), thematicClassificationRevision(initial));
});

test('an explicit reviewed no-fit decision removes only the current membership', () => {
  const before = fixture();
  const result = applyThematicPlacementReleases(before, questions, undefined, release(placement(nda, null, oldLeaf)));
  assert.equal(result.totalCount, 0);
  assert.deepEqual(result.nodes.find(node => node.id === oldLeaf).questionIdsByExam.NDA, []);
  assert.deepEqual(result.nodes.find(node => node.id === 'thematic-history:' + oldLeaf).questionIdsByExam.NDA, [nda.id]);
  assert.deepEqual(getReviewedThematicLinks(result, nda), []);
});

test('native CSAT questions default to their published primary in both layouts', () => {
  const correction = released.releases.find(row => row.revision === 'cse-2025-csat-thematic-v1');
  const cases = new Set([6, 9, 16, 19, 35, 38, 48].map(number => 'cse-2025-csat-' + number));
  const rows = correction.placements.filter(row => row.target === 'CSE' && cases.has(row.questionId));
  assert.equal(rows.length, cases.size);
  const catalogue = new Map(historicalPyqQuestions.map(question => [question.id, question]));
  const previous = process.env.UPSC_PDF_GS_PREVIEW;
  try {
    for (const preview of ['0', '1']) {
      process.env.UPSC_PDF_GS_PREVIEW = preview;
      const inventory = getPreparationInventory('CSE');
      const resolve = preparationPathResolver(inventory);
      for (const row of rows) {
        const q = catalogue.get(row.questionId);
        const { primaryLeafId, additionalLeafIds } = preview === '1' ? row : row.legacy ?? row;
        assert.equal(resolve(q).subtopicId, primaryLeafId, row.questionId);
        assert.ok(inventory.nodes.some(node =>
          node.id === primaryLeafId && !node.legacyOnly && node.questionIdsByExam.CSE.includes(q.id)));
        for (const leaf of additionalLeafIds) {
          assert.equal(resolve(q, { viewId: row.viewId, scopeIds: [leaf] }).subtopicId, leaf);
        }
      }
    }
  } finally {
    if (previous === undefined) delete process.env.UPSC_PDF_GS_PREVIEW;
    else process.env.UPSC_PDF_GS_PREVIEW = previous;
  }
});

test('projected custom chapters retain their own labels in native placements', () => {
  const previous = process.env.UPSC_PDF_GS_PREVIEW;
  process.env.UPSC_PDF_GS_PREVIEW = '1';
  try {
    const inventory = getPreparationInventory('CDS');
    const question = historicalPyqQuestions.find(row => row.id === 'cds-2025-ii-gk-010');
    const path = preparationPathResolver(inventory)(question);
    assert.equal(path.head, 'Modern India');
    assert.equal(path.topicId, 'pdf-gs:history/modern-india/chronology-of-indian-social-movements');
    assert.equal(path.topic, 'Chronology of Indian social movements');
    assert.equal(path.subtopic, 'Comparative chronology');
  } finally {
    if (previous === undefined) delete process.env.UPSC_PDF_GS_PREVIEW;
    else process.env.UPSC_PDF_GS_PREVIEW = previous;
  }
});

test('the reviewed library corrections add exactly six memberships and keep source syllabus links in both layouts', () => {
  const generated = buildReviewedLibraryCorrections();
  assert.deepEqual(released.releases.find(row => row.revision === generated.revision), generated);
  const expectedAdds = {
    NDA: [
      ['capf-2022-i-43', 'CAPF', 'subtopic:nda-mathematics:nda-mathematics:probability-and-probability-distribution:sample-spaces-and-events'],
      ['cse-2025-csat-1', 'CSE', 'subtopic:english:comprehension:reading-passages:main-idea-and-purpose'],
      ['cse-2025-csat-3', 'CSE', 'subtopic:english:comprehension:reading-passages:main-idea-and-purpose'],
    ],
    CDS: [
      ['cse-2025-csat-1', 'CSE', 'subtopic:english:comprehension:reading-passages:main-idea-and-purpose'],
      ['cse-2025-csat-3', 'CSE', 'subtopic:english:comprehension:reading-passages:main-idea-and-purpose'],
    ],
    CSE: [['capf-2022-i-43', 'CAPF', 'subtopic:csat:basic-numeracy:applied-arithmetic:probability']],
  };
  const searchCases = [
    ['A coin is tossed 3 times', 'CAPF', 'capf-2022-i-43', ['cse-csat', 'nda-maths']],
    ['Maintaining an ecosystem just to conserve biodiversity', 'CSE', 'cse-2025-csat-1', ['cds-english', 'cse-csat', 'nda-english']],
    ['A late, more chaotic transition is costlier', 'CSE', 'cse-2025-csat-3', ['cds-english', 'cse-csat', 'nda-english']],
  ];
  const membershipKeys = inventory => new Set(inventory.nodes.filter(node => !node.legacyOnly && node.questionIdsByExam)
    .flatMap(node => Object.entries(node.questionIdsByExam).flatMap(([exam, ids]) => ids.map(id => JSON.stringify([id, exam, node.id])))));
  const catalogue = new Map(historicalPyqQuestions.map(question => [question.id, question]));
  const previous = process.env.UPSC_PDF_GS_PREVIEW;
  try {
    for (const preview of ['0', '1']) {
      process.env.UPSC_PDF_GS_PREVIEW = preview;
      for (const [target, additions] of Object.entries(expectedAdds)) {
        const baseline = beforeThematicPlacementReleases(getPreparationInventory(target));
        const result = applyThematicPlacementReleases(baseline, catalogue, preview === '1' ? 'prelims-pdf-v1' : undefined, [generated]);
        const before = membershipKeys(baseline);
        const after = membershipKeys(result);
        assert.deepEqual([...before].filter(key => !after.has(key)), []);
        assert.deepEqual([...after].filter(key => !before.has(key)).sort(), additions.map(row => JSON.stringify(row)).sort());
      }
      for (const [query, exam, id, expectedViews] of searchCases) {
        const result = searchPyqs(query, { exam }).results.find(question => question.id === id);
        assert.equal(result?.exam, exam);
        const links = [result.syllabus, ...result.additionalSyllabuses];
        assert.deepEqual(links.filter(link => link.target !== 'CAPF').map(link => link.view).sort(), expectedViews);
        if (exam === 'CAPF') {
          const source = links.find(link => link.target === 'CAPF');
          assert.equal(source?.scopeId, 'subtopic:general-mental-ability:arithmetic:arithmetic:probability');
        }
        if (exam === 'CSE') assert.equal(result.syllabus.view, 'cse-csat');
      }
    }
  } finally {
    if (previous === undefined) delete process.env.UPSC_PDF_GS_PREVIEW;
    else process.env.UPSC_PDF_GS_PREVIEW = previous;
  }
});

test('the Science corrections affect only four verified questions in the intended views', () => {
  const revision = 'reviewed-science-library-corrections-v1';
  const release = buildReviewedLibraryCorrections('science');
  assert.deepEqual(released.releases.find(row => row.revision === revision), release);
  const paper = [
    ['capf-2024-i-10', 'CAPF', 'Electromagnetic induction', 'Magnetism'],
    ['nda-2019-ii-54', 'NDA', 'Ohm’s law and resistivity', 'Current electricity'],
    ['nda-2015-ii-103', 'NDA', 'Blood, heart and vessels', 'Circulation'],
    ['nda-2018-ii-105', 'NDA', 'Fertilisers', 'Fertiliser chemistry'],
  ];
  const index = released.releases.findIndex(row => row.revision === revision);
  const prior = released.releases.slice(0, index);
  const catalogue = new Map(historicalPyqQuestions.map(question => [question.id, question]));
  const beforePreview = process.env.UPSC_PDF_GS_PREVIEW;
  try {
    for (const preview of ['0', '1']) {
      process.env.UPSC_PDF_GS_PREVIEW = preview;
      const pdf = preview === '1' ? 'prelims-pdf-v1' : undefined;
      for (const [target, viewId] of [['NDA', 'nda-science'], ['CDS', 'cds-gk'], ['CSE', 'cse-gs']]) {
        const initial = beforeThematicPlacementReleases(getPreparationInventory(target));
        const baseline = applyThematicPlacementReleases(initial, catalogue, pdf, prior);
        const inventory = applyThematicPlacementReleases(initial, catalogue, pdf, released.releases.slice(0, index + 1));
        const memberships = data => new Map(data.nodes.filter(node => node.questionIdsByExam && !node.legacyOnly)
          .flatMap(node => Object.entries(node.questionIdsByExam).flatMap(([exam, ids]) => ids.map(id =>
            [JSON.stringify([exam, id, node.id]), id]))));
        const old = memberships(baseline);
        const current = memberships(inventory);
        const expectedAdds = new Set();
        const expectedRemovals = new Set();
        for (const row of release.placements.filter(row => row.target === target)) {
          const place = pdf ? row : row.legacy;
          const question = catalogue.get(row.questionId);
          const key = leafId => JSON.stringify([question.exam, question.id, leafId]);
          if (place.primaryLeafId && !place.previousLeafIds.includes(place.primaryLeafId)) expectedAdds.add(key(place.primaryLeafId));
          place.previousLeafIds.filter(leaf => leaf !== place.primaryLeafId).forEach(leaf => expectedRemovals.add(key(leaf)));
        }
        assert.deepEqual(new Set([...current.keys()].filter(key => !old.has(key))), expectedAdds);
        assert.deepEqual(new Set([...old.keys()].filter(key => !current.has(key))), expectedRemovals);
        const resolve = preparationPathResolver(inventory);
        for (const [id, source, ndaLabel, sharedLabel] of paper) {
          const question = catalogue.get(id);
          assert.equal(question.exam, source);
          const row = release.placements.find(candidate => candidate.viewId === viewId && candidate.questionId === id);
          const leaf = (pdf ? row : row.legacy).primaryLeafId;
          assert.equal(resolve(question, { viewId, scopeIds: [leaf] }).subtopic, target === 'NDA' ? ndaLabel : sharedLabel);
        }
      }
    }
  } finally {
    if (beforePreview === undefined) delete process.env.UPSC_PDF_GS_PREVIEW;
    else process.env.UPSC_PDF_GS_PREVIEW = beforePreview;
  }
});

test('NDA I 2018 source-page restoration accepts only paired archive and verified scan coordinates', () => {
  for (const [number, archivedPage, restoredPage] of [[69, 12, 15], [89, 16, 23], [96, 17, 25], [114, 20, 31]]) {
    const questionId = 'nda-2018-i-' + number;
    const { source } = historicalPyqQuestions.find(question => question.id === questionId);
    const row = { paperId: 'nda-2018-i', questionId, number, pages: [archivedPage] };

    assert.equal(source.originalPage, restoredPage);
    assertReviewedCorrectionSourcePages(row, source);
    assert.throws(() => assertReviewedCorrectionSourcePages({ ...row, pages: [archivedPage + 1] }, source),
      /Archived source page changed/);
    assert.throws(() => assertReviewedCorrectionSourcePages(row, { ...source, originalPages: [archivedPage] }),
      /Restored source page changed/);
    assert.throws(() => assertReviewedCorrectionSourcePages(row, { ...source, bookletSeries: 'B' }),
      /Source identity changed/);
    assert.throws(() => assertReviewedCorrectionSourcePages({ ...row, paperId: 'nda-2018-ii' }, source),
      /Source pages changed/);
  }
});

test('cross-exam topic corrections preserve each layout’s eligible memberships', () => {
  const corrections = ['all-exam-topics', 'all-exam-science'].map(batch => {
    const release = buildReviewedLibraryCorrections(batch);
    const index = released.releases.findIndex(row => row.revision === release.revision);
    assert.deepEqual(released.releases[index], release);
    return { release, index };
  });
  const canonical = new Map(historicalPyqQuestions.map(question => [question.id, question]));
  const ids = inventory => new Set(inventory.nodes.filter(node => !node.legacyOnly && node.questionIdsByExam)
    .flatMap(node => Object.values(node.questionIdsByExam).flat()));
  const previous = process.env.UPSC_PDF_GS_PREVIEW;
  try {
    for (const preview of ['0', '1']) {
      process.env.UPSC_PDF_GS_PREVIEW = preview;
      const pdf = preview === '1' ? 'prelims-pdf-v1' : undefined;
      for (const target of ['CSE', 'CDS', 'NDA']) {
        const live = getPreparationInventory(target);
        const initial = beforeThematicPlacementReleases(live);
        for (const { release, index } of corrections) {
          const before = applyThematicPlacementReleases(initial, canonical, pdf, released.releases.slice(0, index));
          const after = applyThematicPlacementReleases(initial, canonical, pdf, released.releases.slice(0, index + 1));
          const resolve = preparationPathResolver(after);
          assert.deepEqual(ids(after), ids(before), target);
          const nodes = new Map(after.nodes.map(node => [node.id, node]));
          for (const row of release.placements.filter(row => row.target === target)) {
            const place = pdf ? row : row.legacy;
            const question = canonical.get(row.questionId);
            for (const retiredId of place.previousLeafIds.filter(id => id !== place.primaryLeafId)) {
              assert.ok(!nodes.get(retiredId).questionIdsByExam[question.exam].includes(question.id), question.id);
            }
            if (place.primaryLeafId) {
              assert.ok(nodes.get(place.primaryLeafId).questionIdsByExam[question.exam].includes(question.id), question.id);
              assert.equal(resolve(question, { viewId: row.viewId }).subtopicId, place.primaryLeafId);
            }
          }
        }
      }
    }
  } finally {
    if (previous === undefined) delete process.env.UPSC_PDF_GS_PREVIEW;
    else process.env.UPSC_PDF_GS_PREVIEW = previous;
  }
});
