import { createHash } from 'node:crypto';
import sourceCorrections from '../content/taxonomy/capf-source-placement-corrections.json' with { type: 'json' };
import { getLegacyPreparationInventory } from './preparation-catalog';
import type { PreparationExam } from './preparation-exams';
import {
  getExamQuestions, getQuestionPaths, getSubjectPracticeInventory,
  type PracticeInventoryNode, type PracticeSubject, type PyqQuestion, type SubjectPracticeInventory,
} from './pyq-catalog';
import { getCapfSourceReviews, matchesThematicQuestionEvidence } from './thematic-placement-releases';

type TopicPath = ReturnType<typeof getQuestionPaths>[number];
type LeafLocation = { subject: PracticeSubject; head: PracticeInventoryNode; chapter: PracticeInventoryNode; leaf: PracticeInventoryNode };
type SyllabusNodes = Map<string, PracticeSubject | PracticeInventoryNode>;

function locationFor(nodes: SyllabusNodes, id: string): LeafLocation | undefined {
  const leaf = nodes.get(id);
  if (!leaf || !('kind' in leaf) || leaf.kind !== 'subtopic' || leaf.legacyOnly) return undefined;
  const chapter = nodes.get(leaf.parentId ?? '');
  if (!chapter || !('kind' in chapter) || chapter.kind !== 'topic' || chapter.legacyOnly) return undefined;
  const head = nodes.get(chapter.parentId ?? '');
  if (!head || !('kind' in head) || head.kind !== 'head' || head.legacyOnly) return undefined;
  const subject = nodes.get(head.parentId ?? '');
  if (!subject || 'kind' in subject || subject.legacyOnly || subject.id !== leaf.subjectId) return undefined;
  return { subject, head, chapter, leaf };
}

function sourcePath({ subject, head, chapter, leaf }: LeafLocation): TopicPath {
  return {
    subject: subject.label, head: head.label, topic: chapter.label, subtopic: leaf.label,
    subjectId: subject.id, headId: head.id, topicId: chapter.id, subtopicId: leaf.id,
    headOrder: head.order, topicOrder: chapter.order, subtopicOrder: leaf.order, taxonomyId: undefined,
  };
}

const emptyCounts = () => ({ CSE: 0, CAPF: 0, CDS: 0, NDA: 0 });
const capfCounts = (count: number) => ({ ...emptyCounts(), CAPF: count });
const locationKey = ({ subject, head, chapter, leaf }: LeafLocation) =>
  JSON.stringify([subject, head, chapter, leaf].map(node => [node.id, node.label]));
const podsolizationReview = {
  questionId: 'capf-2024-i-34',
  sourceTextHash: '3da3dbcd788caa094f52a24b7cfe783d0c3304c8b8744ba38debdbe075e0c021',
  sourceLeafId: 'subtopic:geography:world-geography:world-physical-features:soil-forming-regimes',
  targetLeafId: 'subtopic:geography:indian-geography:soils:soil-formation-processes',
};

function buildCapfSourceCatalogue() {
  const baseline = getSubjectPracticeInventory(true, 'CAPF');
  const subjects = new Map(baseline.subjects.map(subject => [subject.id, subject]));
  const nodes = new Map(baseline.nodes.map(node => [node.id, node]));
  const syllabus: SyllabusNodes = new Map([...subjects, ...nodes]);
  const targetNodes = new Map<PreparationExam, SyllabusNodes>();
  const resolved = new Map<string, TopicPath[]>();
  const audit = { reviewed: 0, primaryCorrections: 0, updated: 0, conflictingHomes: 0, insufficientAgreement: 0,
    sourceSpecificHome: 0, missingSharedLocation: 0, explicitCorrections: 0 };

  function targetSyllabus(target: PreparationExam) {
    const existing = targetNodes.get(target);
    if (existing) return existing;
    const inventory = getLegacyPreparationInventory(target);
    const lookup: SyllabusNodes = new Map([...inventory.subjects, ...inventory.nodes].map(node => [node.id, node]));
    targetNodes.set(target, lookup);
    return lookup;
  }

  function commonLocation(id: string, targets: ReadonlySet<PreparationExam>) {
    const own = locationFor(syllabus, id);
    if (own) return own;
    let shared: LeafLocation | undefined;
    for (const target of targets) {
      const location = locationFor(targetSyllabus(target), id);
      if (!location || (shared && locationKey(shared) !== locationKey(location))) return undefined;
      if ([location.subject, location.head, location.chapter, location.leaf]
        .some(node => syllabus.get(node.id)?.legacyOnly)) return undefined;
      shared ??= location;
    }
    return shared;
  }

  function registerLocation({ subject, head, chapter, leaf }: LeafLocation) {
    if (!subjects.has(subject.id)) {
      const entry = { ...subject, questionCount: 0, examCounts: emptyCounts() };
      subjects.set(subject.id, entry);
      syllabus.set(subject.id, entry);
    }
    for (const node of [head, chapter, leaf]) {
      if (nodes.has(node.id)) continue;
      const entry = { ...node, questionCount: 0, examCounts: emptyCounts(),
        ...(node.kind === 'subtopic' ? { questionIdsByExam: { CSE: [], CAPF: [], CDS: [], NDA: [] } } : {}) };
      nodes.set(entry.id, entry);
      syllabus.set(entry.id, entry);
    }
  }

  const membership = new Map(baseline.nodes.filter(node => node.kind === 'subtopic' && !node.legacyOnly)
    .map(node => [node.id, new Set(node.questionIdsByExam?.CAPF ?? [])]));
  const reachableBefore = new Set([...membership.values()].flatMap(ids => [...ids]));
  const questions = new Map(getExamQuestions('CAPF').map(question => [question.id, question]));

  function applyPlacement(question: PyqQuestion, current: TopicPath[], primary: LeafLocation, additional: LeafLocation[] = []) {
    const destinations = new Map<string, TopicPath>();
    for (const location of [primary, ...additional]) {
      registerLocation(location);
      destinations.set(location.leaf.id, sourcePath(location));
    }
    for (const path of current.slice(1)) {
      if (!destinations.has(path.subtopicId)) destinations.set(path.subtopicId, path);
    }
    if (current.map(path => path.subtopicId).join('\n') === [...destinations.keys()].join('\n')) return;

    const paths = [...destinations.values()];
    if (current[0]?.subtopicId !== primary.leaf.id) audit.primaryCorrections++;
    audit.updated++;
    resolved.set(question.id, paths);
    for (const old of current) membership.get(old.subtopicId)?.delete(question.id);
    for (const path of paths) {
      const members = membership.get(path.subtopicId) ?? new Set<string>();
      members.add(question.id);
      membership.set(path.subtopicId, members);
    }
  }

  if (sourceCorrections.version !== 1) throw new Error('Invalid CAPF source correction format.');
  for (const row of sourceCorrections.records) {
    const question = questions.get(row.questionId);
    if (!question || resolved.has(row.questionId) || !row.rationale.trim() ||
      row.previousLeafId === row.destinationLeafId || !membership.get(row.previousLeafId)?.has(row.questionId) ||
      !matchesThematicQuestionEvidence(question, row)) {
      throw new Error('Invalid CAPF source correction baseline: ' + row.questionId);
    }
    const current = getQuestionPaths(question);
    const reviewedLeafId = row.reviewedLeafId ?? row.destinationLeafId;
    const supportingReviews = getCapfSourceReviews(question)?.filter(review => review.primaryLeafId === reviewedLeafId);
    // CAPF and CSAT or Maths can use different IDs for the same concept. In
    // those cases the reviewed destination must already exist in native CAPF.
    const primary = supportingReviews?.length && (row.reviewedLeafId
      ? locationFor(syllabus, row.destinationLeafId)
      : commonLocation(row.destinationLeafId, new Set(supportingReviews.map(review => review.target))));
    if (!primary || current[0]?.subtopicId !== row.previousLeafId) {
      throw new Error('Invalid CAPF source correction destination: ' + row.questionId);
    }
    applyPlacement(question, current, primary);
    audit.reviewed++;
    audit.explicitCorrections++;
  }

  for (const question of questions.values()) {
    if (!reachableBefore.has(question.id) || resolved.has(question.id)) continue;
    const rows = getCapfSourceReviews(question);
    if (!rows) continue;
    audit.reviewed++;
    const primaries = new Set(rows.map(row => row.primaryLeafId));
    if (primaries.size > 1) {
      audit.conflictingHomes++;
      continue;
    }
    const targets = new Set(rows.map(row => row.target));
    if (targets.size < 2) {
      audit.insufficientAgreement++;
      continue;
    }
    // The stem asks about high middle latitudes worldwide. The source's World Geography home
    // remains appropriate even though the shared preparation syllabus nests soils under India.
    if (question.id === podsolizationReview.questionId &&
      question.sourceTextHash === podsolizationReview.sourceTextHash &&
      rows[0].primaryLeafId === podsolizationReview.targetLeafId &&
      membership.get(podsolizationReview.sourceLeafId)?.has(question.id)) {
      audit.sourceSpecificHome++;
      continue;
    }
    const primary = commonLocation(rows[0].primaryLeafId, targets);
    if (!primary) {
      audit.missingSharedLocation++;
      continue;
    }
    const current = getQuestionPaths(question);
    const reviewedAdditional = rows[0].additionalLeafIds
      .filter(id => rows.every(row => row.additionalLeafIds.includes(id)))
      .map(id => commonLocation(id, targets))
      .filter((location): location is LeafLocation => Boolean(location));
    applyPlacement(question, current, primary, reviewedAdditional);
  }

  const questionIdsByScope = new Map<string, Set<string>>();
  for (const [leaf, questionIds] of membership) {
    for (let id: string | undefined = leaf; id; id = nodes.get(id)?.parentId) {
      const set = questionIdsByScope.get(id) ?? new Set<string>();
      for (const questionId of questionIds) set.add(questionId);
      questionIdsByScope.set(id, set);
    }
  }
  const count = (id: string) => questionIdsByScope.get(id)?.size ?? 0;
  const shapedNodes = [...nodes.values()].map(node => {
    if (node.legacyOnly) return node;
    return { ...node, questionCount: count(node.id), examCounts: capfCounts(count(node.id)),
      ...(node.kind === 'subtopic' ? { questionIdsByExam: { CSE: [], CAPF: [...(membership.get(node.id) ?? [])], CDS: [], NDA: [] } } : {}) };
  });
  const reachableAfter = new Set(shapedNodes.filter(node => !node.legacyOnly && node.kind === 'subtopic')
    .flatMap(node => node.questionIdsByExam?.CAPF ?? []));
  if (reachableBefore.size !== reachableAfter.size || [...reachableBefore].some(id => !reachableAfter.has(id))) {
    throw new Error('Reviewed CAPF source placement changed which questions can be practised.');
  }
  const version = createHash('sha256').update(JSON.stringify([...resolved]
    .map(([id, paths]) => [id, paths.map(path => path.subtopicId)]))).digest('hex').slice(0, 20);
  const inventory: SubjectPracticeInventory = {
    ...baseline, taxonomyVersion: baseline.taxonomyVersion + ':capf-reviewed-' + version,
    subjects: [...subjects.values()].map(subject => subject.legacyOnly ? subject : {
      ...subject, questionCount: count(subject.id), examCounts: capfCounts(count(subject.id)),
    }),
    nodes: shapedNodes,
    links: shapedNodes.map(node => ({ source: node.parentId!, target: node.id, subjectId: node.subjectId, questionCount: node.questionCount, examCounts: node.examCounts })),
  };
  return { inventory, resolved, audit, questions };
}

let catalogue: ReturnType<typeof buildCapfSourceCatalogue> | undefined;
const getCatalogue = () => catalogue ??= buildCapfSourceCatalogue();

export function getCapfSourceInventory() {
  return getCatalogue().inventory;
}

export function getCapfSourceAudit() {
  return getCatalogue().audit;
}

export function getCapfSourceQuestionPath(selected: PyqQuestion | string, scopeIds?: readonly string[]) {
  const catalogue = getCatalogue();
  const question = typeof selected === 'string' ? catalogue.questions.get(selected) : selected;
  if (question?.exam !== 'CAPF') return null;
  const current = getQuestionPaths(question);
  const paths = catalogue.resolved.get(question.id) ?? current;
  return paths.find(path => scopeIds?.includes(path.subtopicId))
    ?? current.find(path => scopeIds?.includes(path.subtopicId) || scopeIds?.includes('draft:' + path.subtopicId))
    ?? paths[0]
    ?? null;
}
