import { getSubjectPracticeInventory, getQuestionPath, historicalPyqQuestions, type PyqQuestion, type SubjectPracticeInventory, type PracticeInventoryNode, type ExamCounts, type PyqExam } from './pyq-catalog';
import { questionEligible, questionReview } from './question-review';
import { PREPARATION_VERSION, type PreparationExam, type PreparationView } from './preparation-exams';
import { thematicSyllabusAdditions } from './preparation-thematic-refinements';
import { englishSyllabus, elementaryMaths, ndaMaths, csatSyllabus, defenceWorldHistory, type SyllabusSection } from './preparation-syllabus';
import cse2022CsatPlacements from '../content/cse-2022-csat-preparation-placements.json' with {type:'json'};
import cse2021CsatPlacements from '../content/cse-2021-csat-preparation-placements.json' with {type:'json'};
import cse2020CsatPlacements from '../content/cse-2020-csat-preparation-placements.json' with {type:'json'};
import cse2019CsatPlacements from '../content/cse-2019-csat-preparation-placements.json' with {type:'json'};
import cse2018CsatPlacements from '../content/cse-2018-csat-preparation-placements.json' with {type:'json'};
import cse2017CsatPlacements from '../content/cse-2017-csat-preparation-placements.json' with {type:'json'};
import cse2016CsatPlacements from '../content/cse-2016-csat-preparation-placements.json' with {type:'json'};
import cse2015CsatPlacements from '../content/cse-2015-csat-preparation-placements.json' with {type:'json'};
import cse2014CsatPlacements from '../content/cse-2014-csat-preparation-placements.json' with {type:'json'};
import cse2013CsatPlacements from '../content/cse-2013-csat-preparation-placements.json' with {type:'json'};
import cse2023CsatPlacements from '../content/cse-2023-csat-preparation-placements.json' with {type:'json'};
import cse2024CsatPlacements from '../content/cse-2024-csat-preparation-placements.json' with {type:'json'};
import cse2025CsatPlacements from '../content/cse-2025-csat-preparation-placements.json' with {type:'json'};
import cse2026CsatPlacements from '../content/cse-2026-csat-preparation-placements.json' with {type:'json'};
import applicability from '../content/preparation-applicability.json' with { type: 'json' };
import officialNdaPlacements from '../content/nda-2026-i-preparation-placements.json' with {type:'json'};
import officialNdaIIPlacements from '../content/nda-2026-ii-preparation-placements.json' with {type:'json'};
import officialNdaIIMathematicsPlacements from '../content/nda-2026-ii-mathematics-preparation-placements.json' with {type:'json'};
import officialNdaIMathematicsPlacements from '../content/nda-2026-i-mathematics-preparation-placements.json' with {type:'json'};
import officialNda2025IMathematicsPlacements from '../content/nda-2025-i-mathematics-preparation-placements.json' with {type:'json'};
import officialNda2025IIMathematicsPlacements from '../content/nda-2025-ii-mathematics-preparation-placements.json' with {type:'json'};
import officialNda2024IMathematicsPlacements from '../content/nda-2024-i-mathematics-preparation-placements.json' with {type:'json'};
import officialNda2024IIMathematicsPlacements from '../content/nda-2024-ii-mathematics-preparation-placements.json' with {type:'json'};
import officialNda2022IIMathematicsPlacements from '../content/nda-2022-ii-mathematics-preparation-placements.json' with {type:'json'};
import officialNda2022IMathematicsPlacements from '../content/nda-2022-i-mathematics-preparation-placements.json' with {type:'json'};
import officialNda2021IIMathematicsPlacements from '../content/nda-2021-ii-mathematics-preparation-placements.json' with {type:'json'};
import officialNda2021IMathematicsPlacements from '../content/nda-2021-i-mathematics-preparation-placements.json' with {type:'json'};
import officialNda2020IAndIIMathematicsPlacements from '../content/nda-2020-i-ii-mathematics-preparation-placements.json' with {type:'json'};
import officialNda2019IIMathematicsPlacements from '../content/nda-2019-ii-mathematics-preparation-placements.json' with {type:'json'};
import officialNda2019IMathematicsPlacements from '../content/nda-2019-i-mathematics-preparation-placements.json' with {type:'json'};
import officialNda2018IIMathematicsPlacements from '../content/nda-2018-ii-mathematics-preparation-placements.json' with {type:'json'};
import officialNda2018IMathematicsPlacements from '../content/nda-2018-i-mathematics-preparation-placements.json' with {type:'json'};
import officialNda2017IIMathematicsPlacements from '../content/nda-2017-ii-mathematics-preparation-placements.json' with {type:'json'};
import officialNda2017IMathematicsPlacements from '../content/nda-2017-i-mathematics-preparation-placements.json' with {type:'json'};
import officialNda2016IIMathematicsPlacements from '../content/nda-2016-ii-mathematics-preparation-placements.json' with {type:'json'};
import officialNda2016IMathematicsPlacements from '../content/nda-2016-i-mathematics-preparation-placements.json' with {type:'json'};
import officialNda2015IIMathematicsPlacements from '../content/nda-2015-ii-mathematics-preparation-placements.json' with {type:'json'};
import officialNda2015IMathematicsPlacements from '../content/nda-2015-i-mathematics-preparation-placements.json' with {type:'json'};
import officialNda2014IIMathematicsPlacements from '../content/nda-2014-ii-mathematics-preparation-placements.json' with {type:'json'};
import officialNda2014IMathematicsPlacements from '../content/nda-2014-i-mathematics-preparation-placements.json' with {type:'json'};
import officialNda2023IMathematicsPlacements from '../content/nda-2023-i-mathematics-preparation-placements.json' with {type:'json'};
import officialNda2023IIMathematicsPlacements from '../content/nda-2023-ii-mathematics-preparation-placements.json' with {type:'json'};
import officialNda2017IPlacements from '../content/nda-2017-i-preparation-placements.json' with {type:'json'};
import officialNda2016IPlacements from '../content/nda-2016-i-preparation-placements.json' with {type:'json'};
import officialNda2016IIPlacements from '../content/nda-2016-ii-preparation-placements.json' with {type:'json'};
import officialNda2015IIPlacements from '../content/nda-2015-ii-preparation-placements.json' with {type:'json'};
import officialNda2015IPlacements from '../content/nda-2015-i-preparation-placements.json' with {type:'json'};
import officialNda2014IIPlacements from '../content/nda-2014-ii-preparation-placements.json' with {type:'json'};
import officialNda2014IPlacements from '../content/nda-2014-i-preparation-placements.json' with {type:'json'};
import officialNda2025IIPlacements from '../content/nda-2025-ii-preparation-placements.json' with {type:'json'};
import officialNda2025IPlacements from '../content/nda-2025-i-preparation-placements.json' with {type:'json'};
import reviewedNda2024IIPlacements from '../content/nda-2024-ii-preparation-placements.json' with {type:'json'};
import officialNda2024IPlacements from '../content/nda-2024-i-preparation-placements.json' with {type:'json'};
import officialNda2023IIPlacements from '../content/nda-2023-ii-preparation-placements.json' with {type:'json'};
import officialNda2023IPlacements from '../content/nda-2023-i-preparation-placements.json' with {type:'json'};
import officialNda2022IIPlacements from '../content/nda-2022-ii-preparation-placements.json' with {type:'json'};
import officialNda2022IPlacements from '../content/nda-2022-i-preparation-placements.json' with {type:'json'};
import officialNda2021IIPlacements from '../content/nda-2021-ii-preparation-placements.json' with {type:'json'};
import officialNda2021IPlacements from '../content/nda-2021-i-preparation-placements.json' with {type:'json'};
import officialNda2020CombinedPlacements from '../content/nda-2020-i-ii-preparation-placements.json' with {type:'json'};
import officialNda2019IIPlacements from '../content/nda-2019-ii-preparation-placements.json' with {type:'json'};
import officialNda2019IPlacements from '../content/nda-2019-i-preparation-placements.json' with {type:'json'};
import officialNda2018IIPlacements from '../content/nda-2018-ii-preparation-placements.json' with {type:'json'};
import officialNda2018IPlacements from '../content/nda-2018-i-preparation-placements.json' with {type:'json'};
import officialNda2017IIPlacements from '../content/nda-2017-ii-preparation-placements.json' with {type:'json'};
import {organiseNdaScience} from './nda-science-syllabus';
import {migrateNdaMathematicsSubtopicId} from './nda-mathematics-taxonomy.ts';
import { geomorphicDefenceTransfers, geomorphicReviewPlacements } from './geomorphic-review-placements.ts';
import {compactExplorerPage, packExplorerInventory, type CompactExplorerInventory} from './preparation-explorer-inventory.ts';
import {customPracticeViews} from './custom-practice';
import {PDF_GS_VERSION, pdfGsSubjectIds, projectPdfGs, reviewedPdfPrimaryLeaf} from './prelims-pdf-projection.ts';
import {applyThematicPlacementReleases, beforeThematicPlacementReleases, reviewedThematicLeaves} from './thematic-placement-releases';

export type PreparationInventory = SubjectPracticeInventory & { preparationExam: PreparationExam; preparationViews: PreparationView[] };
const exams: PyqExam[] = ['CSE', 'CAPF', 'CDS', 'NDA'];
const zero = (): ExamCounts => ({ CSE: 0, CAPF: 0, CDS: 0, NDA: 0 });
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
type Transfer = { questionId: string; target: PreparationExam; status: string; rationale: string };
type ReviewedPlacement = Transfer & { subtopicId: string };
const approved = new Set((applicability.approvedScienceTransfers as Transfer[])
  .filter(row => row.status === 'approved' && row.rationale.trim()).map(row => `${row.target}:${row.questionId}`));
for (const placement of geomorphicReviewPlacements.values()) {
  if (placement.scope === 'prelims' && placement.primaryId?.startsWith('syllabus:science-technology/')) {
    approved.add(`CSE:${placement.questionId}`);
  }
}

/** Question membership, counts and server eligibility all come from this same projection.
 * Source-exam facts and answer/content revisions are never rewritten by a target view.
 */
// Only static, reviewed build inputs enter this bounded cache: no request/user data.
// A new deployment/module instance naturally invalidates all three entries.
const baselineInventoryCache = new Map<PreparationExam, PreparationInventory>();
const legacyInventoryCache = new Map<PreparationExam, PreparationInventory>();
const inventoryCache = new Map<PreparationExam, PreparationInventory>();
const questionsById = new Map(historicalPyqQuestions.map(question => [question.id, question]));
let pdfSourceIds: Map<PreparationExam, Set<string>>|undefined;
function freezeInventory<T>(value:T):T {
  if(value && typeof value==='object' && !Object.isFrozen(value)) {
    for(const child of Object.values(value))freezeInventory(child);
    Object.freeze(value);
  }
  return value;
}
function getPreparationBaseline(target: PreparationExam): PreparationInventory {
  const cached = baselineInventoryCache.get(target);
  if (cached) return cached;
  const inventory = freezeInventory(buildPreparationInventory(target));
  baselineInventoryCache.set(target, inventory);
  return inventory;
}

export function getLegacyPreparationInventory(target: PreparationExam): PreparationInventory {
  const cached = legacyInventoryCache.get(target);
  if (cached) return cached;
  const inventory = freezeInventory(applyThematicPlacementReleases(getPreparationBaseline(target), questionsById));
  legacyInventoryCache.set(target, inventory);
  return inventory;
}

export function getPreparationInventory(target: PreparationExam): PreparationInventory {
  const override = process.env.UPSC_PDF_GS_PREVIEW;
  const pdfEnabled = override === '1' || (override !== '0' && process.env.VERCEL_ENV === 'production');
  if (!pdfEnabled) return getLegacyPreparationInventory(target);
  const cached = inventoryCache.get(target);
  if (cached) return cached;
  pdfSourceIds ??= new Map((['CSE','CDS','NDA'] as const).map(source=>{
    const inventory = getPreparationBaseline(source);
    const subjects = pdfGsSubjectIds(inventory);
    const ids = inventory.nodes.filter(node=>node.kind==='subtopic' && subjects.has(node.subjectId))
      .flatMap(node=>node.questionIdsByExam?.[source] ?? []);
    return [source,new Set(ids)];
  }));
  const projected = projectPdfGs(getPreparationBaseline(target), pdfSourceIds, approved, questionsById);
  const inventory = freezeInventory(applyThematicPlacementReleases(projected, questionsById, PDF_GS_VERSION));
  inventoryCache.set(target,inventory);
  return inventory;
}

/** Explorer does not consume graph edges. Preserve the full API contract separately. */
export function getPreparationCompactInventory(target:PreparationExam) {
  const inventory = getPreparationInventory(target);
  return packExplorerInventory({
    ...inventory, links: [],
    questionYearsById: explorerQuestionYears(preparationQuestionIds(inventory), inventory.questionYearsById),
  });
}

export function getPreparationExplorerInventory(target: PreparationExam) {
  return compactExplorerPage(getPreparationCompactInventory(target));
}

const paperExplorerInventories = new WeakMap<PreparationInventory, Map<string, CompactExplorerInventory | PreparationInventory>>();

function explorerQuestionYears(ids: Iterable<string>, years: SubjectPracticeInventory['questionYearsById']) {
  return Object.fromEntries([...ids].map(id => [id, years[id]] as const)
    .filter(([, year]) => Number.isInteger(year)));
}

/** The workbench needs exact membership and years for the selected paper only. */
export function getPreparationPaperExplorerInventory(target: PreparationExam, viewId: string) {
  const inventory = getPreparationInventory(target);
  const cached = paperExplorerInventories.get(inventory);
  const previous = cached?.get(viewId);
  if (previous) return previous;

  const view = customPracticeViews(target, inventory.preparationViews).find(item => item.id === viewId);
  if (!view) return undefined;

  const subjectIds = new Set(view.subjectIds);
  const subjects = inventory.subjects.filter(subject => subjectIds.has(subject.id));
  const nodes = inventory.nodes.filter(node => subjectIds.has(node.subjectId));
  const questionIds = preparationQuestionIds({ ...inventory, nodes });
  const questionYearsById = explorerQuestionYears(questionIds, inventory.questionYearsById);
  const currentNodes = nodes.filter(node => !node.id.startsWith('thematic-history:'));
  const totalCount = currentNodes.length === nodes.length ? questionIds.size
    : preparationQuestionIds({ ...inventory, nodes: currentNodes }).size;
  const scoped = {
    ...inventory, subjects, nodes, links: [], questionYearsById, totalCount, mappedCount: totalCount,
  };
  const compact = scoped.taxonomyVersion?.endsWith(':'+PDF_GS_VERSION) ? packExplorerInventory(scoped) : scoped;
  if (cached) cached.set(viewId, compact);
  else paperExplorerInventories.set(inventory, new Map([[viewId, compact]]));
  return compact;
}

function buildPreparationInventory(target: PreparationExam): PreparationInventory {
  const base = getSubjectPracticeInventory();
  const scienceIds = new Set(base.nodes.filter(n => n.subjectId === 'subject:science' && n.kind === 'subtopic')
    .flatMap(n => exams.flatMap(exam => n.questionIdsByExam?.[exam] || [])));
  // Work on fresh arrays: never mutate the legacy catalogue or another target's view.
  let nodes: PracticeInventoryNode[] = base.nodes.filter(n => !n.legacyOnly).map(n => ({ ...n, examCounts: zero(), questionCount: 0,
    ...(n.kind === 'subtopic' ? { questionIdsByExam: Object.fromEntries(exams.map(exam => [exam,
      (n.questionIdsByExam?.[exam] || []).filter(id => !scienceIds.has(id) || exam === target || approved.has(`${target}:${id}`))
    ])) as Record<PyqExam, string[]> } : {}) }));
  const subjects = base.subjects.filter(s => !s.legacyOnly).map(s => ({ ...s, examCounts: zero(), questionCount: 0 }));
  function seed(label: string, key: string, sections: readonly SyllabusSection[]) {
    const subjectId = `subject:${key}`;
    if(!subjects.some(subject=>subject.id===subjectId))subjects.push({ id: subjectId, label, questionCount: 0, examCounts: zero() });
    sections.forEach(([section, chapters], i) => {
      const headId = `head:${key}:${slug(section)}`;
      nodes.push({ id: headId, label: section, kind: 'head', subjectId, parentId: subjectId, order: i + 1, questionCount: 0, examCounts: zero() });
      chapters.forEach(([chapter, subparts], j) => {
        const topicId = `topic:${key}:${slug(section)}:${slug(chapter)}`;
        nodes.push({ id: topicId, label: chapter, kind: 'topic', subjectId, parentId: headId, order: j + 1, questionCount: 0, examCounts: zero() });
        subparts.forEach((subpart, k) => nodes.push({ id: `${topicId.replace(/^topic:/, 'subtopic:')}:${slug(subpart)}`, label: subpart,
          kind: 'subtopic', subjectId, parentId: topicId, order: k + 1, questionCount: 0, examCounts: zero(), questionIdsByExam: { CSE: [], CAPF: [], CDS: [], NDA: [] } }));
      });
    });
    return subjectId;
  }
  const gsIds = subjects.map(s => s.id);
  let views: PreparationView[];
  if (target === 'NDA') {
    seed('History','history',defenceWorldHistory);
    const maths = seed('Mathematics', 'nda-mathematics', ndaMaths);
    const english = seed('English', 'english', englishSyllabus);
    views = [
      { id: 'nda-maths', paper: 'Mathematics', label: 'Mathematics', subjectIds: [maths] },
      { id: 'nda-english', paper: 'GAT', label: 'English', subjectIds: [english] },
      { id: 'nda-gs', paper: 'GAT', label: 'GS', subjectIds: gsIds.filter(id => id !== 'subject:science') },
      { id: 'nda-science', paper: 'GAT', label: 'Science', subjectIds: ['subject:science'] },
    ];
  } else if (target === 'CDS') {
    seed('History','history',defenceWorldHistory);
    const english = seed('English', 'english', englishSyllabus);
    const maths = seed('Elementary Mathematics', 'cds-mathematics', elementaryMaths);
    views = [
      { id: 'cds-english', paper: 'English', label: 'English', subjectIds: [english] },
      { id: 'cds-gk', paper: 'General Knowledge', label: 'General Knowledge', subjectIds: gsIds },
      { id: 'cds-maths', paper: 'Elementary Mathematics', label: 'Elementary Mathematics', subjectIds: [maths] },
    ];
  } else {
    const csat = seed('CSAT', 'csat', csatSyllabus);
    views = [
      { id: 'cse-gs', paper: 'GS Paper I', label: 'GS Paper I', subjectIds: gsIds },
      { id: 'cse-csat', paper: 'GS Paper II / CSAT', label: 'GS Paper II / CSAT', subjectIds: [csat] },
    ];
  }
  // English, maths and CSAT use explicitly reviewed concept placements.
  // A historic global "outside GS" decision is not silently removed or promoted.
for (const row of [...cse2026CsatPlacements,...cse2025CsatPlacements,...cse2024CsatPlacements,...cse2023CsatPlacements,...cse2022CsatPlacements,...cse2013CsatPlacements,...cse2014CsatPlacements,...cse2015CsatPlacements,...cse2016CsatPlacements,...cse2017CsatPlacements,...cse2018CsatPlacements,...cse2019CsatPlacements,...cse2020CsatPlacements,...cse2021CsatPlacements,...officialNda2022IIMathematicsPlacements,...officialNda2022IMathematicsPlacements,...officialNda2021IIMathematicsPlacements,...officialNda2021IMathematicsPlacements,...officialNda2020IAndIIMathematicsPlacements,...officialNda2019IIMathematicsPlacements,...officialNda2019IMathematicsPlacements,...officialNda2018IIMathematicsPlacements,...officialNda2018IMathematicsPlacements,...officialNda2017IIMathematicsPlacements,...officialNda2017IMathematicsPlacements,...officialNda2016IIMathematicsPlacements,...officialNda2016IMathematicsPlacements,...officialNda2015IIMathematicsPlacements,...officialNda2015IMathematicsPlacements,...officialNda2014IIMathematicsPlacements,...officialNda2014IMathematicsPlacements,...officialNda2023IMathematicsPlacements,...officialNda2023IIMathematicsPlacements,...officialNda2024IMathematicsPlacements,...officialNda2024IIMathematicsPlacements,...officialNda2025IIMathematicsPlacements,...officialNda2025IMathematicsPlacements,...applicability.approvedPlacements,...officialNdaPlacements,...officialNdaIIPlacements,...officialNdaIMathematicsPlacements,...officialNdaIIMathematicsPlacements,...officialNda2025IIPlacements,...officialNda2025IPlacements,...reviewedNda2024IIPlacements,...officialNda2024IPlacements,...officialNda2023IIPlacements,...officialNda2023IPlacements,...officialNda2022IIPlacements,...officialNda2022IPlacements,...officialNda2021IIPlacements,...officialNda2021IPlacements,...officialNda2020CombinedPlacements,...officialNda2019IIPlacements,...officialNda2019IPlacements,...officialNda2018IIPlacements,...officialNda2018IPlacements,...officialNda2017IIPlacements,...officialNda2017IPlacements,...officialNda2016IPlacements,...officialNda2016IIPlacements,...officialNda2015IIPlacements,...officialNda2015IPlacements,...officialNda2014IPlacements,...officialNda2014IIPlacements] as ReviewedPlacement[]) {
    if (row.target !== target || row.status !== 'approved' || !row.rationale.trim()) continue;
    const question = questionsById.get(row.questionId);
    const placementId=row.questionId.includes('-maths-')?migrateNdaMathematicsSubtopicId(row.subtopicId,question):row.subtopicId;
    const leaf = nodes.find(n => n.kind === 'subtopic' && n.id === placementId);
    if (!question || !leaf || !questionReview(question.id) || !questionEligible(question.id)) throw new Error(`Invalid approved preparation placement: ${row.questionId}`);
    const members = leaf.questionIdsByExam![question.exam];
    if (!members.includes(question.id)) members.push(question.id);
  }
  if (target === 'NDA' || target === 'CDS') {
    for (const row of geomorphicDefenceTransfers) {
      const question = questionsById.get(row.questionId);
      const leaf = nodes.find((node) => node.kind === 'subtopic' && node.id === row.subtopicId);
      if (!question || !leaf?.questionIdsByExam || !questionEligible(question.id)) {
        throw new Error('Invalid geomorphology defence placement: ' + row.questionId);
      }
      const members = leaf.questionIdsByExam[question.exam];
      if (!members.includes(question.id)) members.push(question.id);
    }
  }
  if (target === 'CSE') {
    nodes = nodes.filter(node => node.id !== 'subtopic:polity:governance:public-policy-and-administration:national-academic-and-public-service-institutions');
  }
  if (target !== 'CDS') {
    const chapter = 'topic:current-affairs:defence-security:military-literature';
    nodes = nodes.filter(node => node.id !== chapter && node.parentId !== chapter);
  }
  if(target==='NDA')nodes=organiseNdaScience(nodes);
  nodes.push(...thematicSyllabusAdditions(target, 'legacy', subjects, nodes));
  const byId = new Map<string, { parentId?: string; examCounts: ExamCounts; questionCount: number }>([...subjects, ...nodes].map(n => [n.id, n]));
  const sets = new Map<string, Record<PyqExam, Set<string>>>();
  for (const leaf of nodes.filter(n => n.kind === 'subtopic')) {
    let id: string | undefined = leaf.id;
    while (id) {
      const set = sets.get(id) || { CSE: new Set<string>(), CAPF: new Set<string>(), CDS: new Set<string>(), NDA: new Set<string>() };
      for (const exam of exams) for (const q of leaf.questionIdsByExam?.[exam] || []) set[exam].add(q);
      sets.set(id, set); id = byId.get(id)?.parentId;
    }
  }
  for (const [id, node] of byId) {
    for (const exam of exams) node.examCounts[exam] = sets.get(id)?.[exam].size || 0;
    node.questionCount = exams.reduce((sum, exam) => sum + node.examCounts[exam], 0);
  }
  const all = new Set(nodes.filter(n => n.kind === 'subtopic').flatMap(n => exams.flatMap(e => n.questionIdsByExam?.[e] || [])));
  const taxonomyVersion = `${base.taxonomyVersion}:${PREPARATION_VERSION}:${target}` + (target === 'CSE' ? ':placement-review-2026-12' : '');
  return { version: 4, taxonomyVersion, preparationExam: target, preparationViews: views,
    totalCount: all.size, mappedCount: all.size, unmappedCount: 0, subjects, nodes: nodes as PracticeInventoryNode[],
    links: nodes.map(n => ({ source: n.parentId!, target: n.id, subjectId: n.subjectId, questionCount: n.questionCount, examCounts: n.examCounts })),
    legacyAliases: {}, legacyQuestionSets: {}, questionYearsById: base.questionYearsById };
}

export function preparationQuestionIds(inventory: SubjectPracticeInventory) {
  return new Set(inventory.nodes.filter(n => n.kind === 'subtopic').flatMap(n => exams.flatMap(exam => n.questionIdsByExam?.[exam] || [])));
}

type PreparationPathScope = { viewId?: string; scopeIds?: readonly string[] };
type PreparationPathResolver = (question: PyqQuestion, scope?: PreparationPathScope) => ReturnType<typeof getQuestionPath>;
const preparationPathResolvers = new WeakMap<PreparationInventory, PreparationPathResolver>();

/** New snapshots use the selected preparation syllabus while saved attempts
 * retain their frozen labels. Each immutable inventory shares its path index.
 */
export function preparationPathResolver(inventory?: PreparationInventory): PreparationPathResolver {
  if (!inventory) return getQuestionPath;
  const cached = preparationPathResolvers.get(inventory);
  if (cached) return cached;
  const nodes = new Map(inventory.nodes.map(node=>[node.id,node]));
  const subjects = new Map(inventory.subjects.map(subject=>[subject.id,subject]));
  const paperByView = new Map(inventory.preparationViews.map(view => [view.id, view.paper]));
  const pdfLeaves = new Map<string,PracticeInventoryNode[]>();
  for (const node of beforeThematicPlacementReleases(inventory).nodes) {
    if (!node.id.startsWith('pdf-gs:') || !node.questionIdsByExam) continue;
    for (const id of Object.values(node.questionIdsByExam).flat()) {
      const list = pdfLeaves.get(id) ?? [];
      list.push(node);
      pdfLeaves.set(id,list);
    }
  }
  function ancestryFor(leaf: PracticeInventoryNode) {
    const ancestry = [leaf];
    for (let parent = nodes.get(leaf.parentId ?? ''); parent; parent = nodes.get(parent.parentId ?? '')) ancestry.unshift(parent);
    return ancestry;
  }

  function leafPath(leaf: PracticeInventoryNode, taxonomyId?: string) {
    const ancestry = ancestryFor(leaf);
    const officialTopic = leaf.id.startsWith('pdf-gs:')
      ? ancestry.find(node => /^pdf-gs:[^/]+\/[^/]+\/\d{2}$/.test(node.id))
      : undefined;
    const topic = officialTopic ?? ancestry.find(node => node.kind === 'topic') ?? ancestry[0];
    const group = ancestry[0];
    return {
      taxonomyId,
      headOrder: group.order,
      topicOrder: topic.order,
      subtopicOrder: leaf.order,
      subject: subjects.get(leaf.subjectId)!.label,
      subjectId: leaf.subjectId,
      head: group.id === topic.id ? '' : group.label,
      headId: group.id,
      topic: topic.label,
      topicId: topic.id,
      subtopic: leaf.label,
      subtopicId: leaf.id,
    };
  }

  const resolvePath: PreparationPathResolver = (question, scope) => {
    const path = getQuestionPath(question);
    if (scope?.viewId || scope?.scopeIds?.length) {
      const approved = reviewedThematicLeaves(inventory, question.id).find(row => {
        if (scope.viewId && row.viewId !== scope.viewId) return false;
        const leaf = nodes.get(row.leafId)!;
        return !scope.scopeIds?.length || scope.scopeIds.includes(leaf.subjectId)
          || ancestryFor(leaf).some(node => scope.scopeIds!.includes(node.id));
      });
      if (approved) return leafPath(nodes.get(approved.leafId)!);
    } else if (question.exam === inventory.preparationExam) {
      // A native question has one default home when its published primary identifies a single view.
      const [primary, otherPrimary] = reviewedThematicLeaves(inventory, question.id).filter(row =>
        row.role === 'primary' && (!question.sourcePaperName || paperByView.get(row.viewId) === question.sourcePaperName),
      );
      if (primary && !otherPrimary) return leafPath(nodes.get(primary.leafId)!);
    }
    const placements = pdfLeaves.get(question.id);
    const reviewedPrimary = inventory.preparationExam === 'CSE' ? reviewedPdfPrimaryLeaf(question.id) : undefined;
    const pdfLeaf = placements?.find(node => node.id === reviewedPrimary)
      ?? placements?.find(node => node.id.endsWith('/' + path?.subtopicId)) ?? placements?.[0];
    if (pdfLeaf) {
      const redirect = inventory.scopeRedirects?.[pdfLeaf.id];
      const canonical = redirect ? nodes.get(redirect) : undefined;
      return leafPath(canonical?.kind === 'subtopic' && !canonical.legacyOnly ? canonical : pdfLeaf, path?.taxonomyId);
    }
    if (inventory.preparationExam!=='NDA' || path?.subjectId!=='subject:science') return path;
    const leaf = nodes.get(path.subtopicId), chapter = leaf ? nodes.get(leaf.parentId ?? '') : undefined;
    const head = chapter ? nodes.get(chapter.parentId ?? '') : undefined;
    return leaf && chapter && head ? {...path,head:head.label,topic:chapter.label,subtopic:leaf.label,headId:head.id,topicId:chapter.id} : path;
  };
  preparationPathResolvers.set(inventory,resolvePath);
  return resolvePath;
}

export function getReviewedThematicLinks(inventory: PreparationInventory, question: PyqQuestion) {
  const leaves = reviewedThematicLeaves(inventory, question.id);
  if (!leaves.length) return [];
  const resolve = preparationPathResolver(inventory);
  return leaves.map(({ viewId, leafId, role }) => ({
    viewId, role, path: resolve(question, { viewId, scopeIds: [leafId] })!,
  }));
}

export function getPreparationQuestions(inventory: SubjectPracticeInventory) {
  const ids = preparationQuestionIds(inventory);
  return historicalPyqQuestions.filter(question => ids.has(question.id) && questionEligible(question.id));
}
