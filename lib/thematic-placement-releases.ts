import { createHash } from 'node:crypto';
import released from '../content/thematic-placement-releases.json' with { type: 'json' };
import restoredNda2018IIPaper from '../content/nda-2018-ii-official-paper.json' with { type: 'json' };
import { acceptedAnswerOptions } from './answer-options';
import type { PreparationInventory } from './preparation-catalog';
import { isPreparationExam, type PreparationExam } from './preparation-exams';
import type { ReviewedQuestionClassification } from './practice-types';
import type { ExamCounts, PracticeInventoryNode, PracticeSubject, PyqQuestion } from './pyq-catalog';
import { PYQ_EXAMS, type PyqExam } from './pyq-exams';
import { questionEligible, questionReview } from './question-review';

type Placement = {
  primaryLeafId: string | null;
  additionalLeafIds: string[];
  previousLeafIds?: string[];
};

type QuestionEvidence = {
  expectedSourceTextHash: string;
  expectedOptionsHash: string;
  expectedAnswerHash: string;
};

type ReleasedPlacement = Placement & QuestionEvidence & {
  questionId: string;
  target: PreparationExam;
  viewId: string;
  legacy?: Placement;
};

type SourceClassification = Omit<ReviewedQuestionClassification, 'revision'> & { questionId: string };
type PublishedClassification = { classification: ReviewedQuestionClassification; evidence: ReleasedPlacement };

export type ThematicPlacementRelease = { revision: string; placements: ReleasedPlacement[]; sourceClassifications?: SourceClassification[] };
type LeafMembership = Record<PyqExam, string[]>;

export type ReviewedThematicLeaf = { viewId: string; leafId: string; role: 'primary' | 'additional' };
export type CapfSourceReview = { target: PreparationExam; primaryLeafId: string; additionalLeafIds: readonly string[] };

const releases = released.releases as ThematicPlacementRelease[];
if (released.version !== 1 || !Array.isArray(releases)) throw new Error('Invalid thematic placement release format.');
const classificationsByQuestion = new Map<string, PublishedClassification>();
validateReleases(releases, classificationsByQuestion);

function validateReleases(releases: readonly ThematicPlacementRelease[], classifications?: Map<string, PublishedClassification>) {
  const revisions = new Set<string>();
  for (const { revision, placements, sourceClassifications } of releases) {
    if (typeof revision !== 'string' || !/^[a-z0-9-]+$/.test(revision) || revisions.has(revision) ||
        !Array.isArray(placements) || !placements.length) {
      throw new Error('Invalid thematic placement release revision.');
    }
    revisions.add(revision);
    const seen = new Set<string>();
    for (const row of placements) {
      const key = JSON.stringify([row.target, row.viewId, row.questionId]);
      if (typeof row.questionId !== 'string' || !row.questionId || !isPreparationExam(row.target) ||
          typeof row.viewId !== 'string' || !row.viewId || typeof row.expectedSourceTextHash !== 'string' ||
          !/^[a-f0-9]{64}$/.test(row.expectedSourceTextHash) || !/^[a-f0-9]{64}$/.test(row.expectedOptionsHash) ||
          !/^[a-f0-9]{64}$/.test(row.expectedAnswerHash) || seen.has(key)) {
        throw new Error('Invalid or duplicate thematic release placement: ' + key);
      }
      seen.add(key);
    }
    if (sourceClassifications === undefined) continue;
    if (!Array.isArray(sourceClassifications)) throw new Error('Invalid thematic source classifications.');
    const placementsByQuestion = Map.groupBy(placements, row => row.questionId);
    const seenClassifications = new Set<string>();
    for (const { questionId, scope, tag, eventDate, eventPeriod } of sourceClassifications) {
      const rows = placementsByQuestion.get(questionId) ?? [];
      const placed = rows.filter(row => row.primaryLeafId !== null);
      const expectedScope = placed.some(row => row.target === 'CSE') ? 'prelims' : placed.length ? 'defence-only' : 'original-paper-only';
      const invalidTiming = (eventDate !== undefined && (typeof eventDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(eventDate))) ||
        (eventPeriod !== undefined && (typeof eventPeriod !== 'string' || !eventPeriod.trim())) ||
        (tag === 'Static' && (eventDate !== undefined || eventPeriod !== undefined));
      const evidence = rows[0];
      if (typeof questionId !== 'string' || !questionId || seenClassifications.has(questionId) || scope !== expectedScope ||
          (tag !== 'Static' && tag !== 'Event-based') || invalidTiming || rows.some(row =>
            row.expectedSourceTextHash !== evidence.expectedSourceTextHash ||
            row.expectedOptionsHash !== evidence.expectedOptionsHash || row.expectedAnswerHash !== evidence.expectedAnswerHash)) {
        throw new Error('Invalid thematic source classification: ' + questionId);
      }
      seenClassifications.add(questionId);
      if (!evidence) {
        // Original-only records with no before-state placement lack a runtime evidence row.
        classifications?.delete(questionId);
        continue;
      }
      classifications?.set(questionId, { evidence, classification: { revision, scope, tag,
        ...(eventDate ? { eventDate } : {}), ...(eventPeriod ? { eventPeriod } : {}),
      } });
    }
  }
}

export function matchesThematicQuestionEvidence(question: PyqQuestion, evidence: QuestionEvidence) {
  return question.sourceTextHash === evidence.expectedSourceTextHash &&
    createHash('sha256').update(JSON.stringify(question.options)).digest('hex') === evidence.expectedOptionsHash &&
    createHash('sha256').update(JSON.stringify(acceptedAnswerOptions(question).sort())).digest('hex') === evidence.expectedAnswerHash;
}

type RestoredOccurrence = Pick<PyqQuestion, 'id' | 'sourceTextHash' | 'options'> & {
  source: { officialAcceptedOptions: string[]; previousSourceEvidence?: { sourceTextHash: string; optionsHash: string; answerHash: string } };
};
const nda2018IIHistory = new Map((restoredNda2018IIPaper.questions as RestoredOccurrence[])
  .filter(question => question.source.previousSourceEvidence)
  .map(question => [question.id, question]));
const historicalNda2018IIRevisions = new Set([
  'reviewed-science-library-corrections-v1',
  'reviewed-all-exam-topic-corrections-v1',
  'reviewed-all-exam-science-corrections-v1',
]);

/** Replay the verified before-state while a fresh release validates the restored source. */
function matchesHistoricalNda2018IIEvidence(question: PyqQuestion, row: ReleasedPlacement, revision: string) {
  if (!historicalNda2018IIRevisions.has(revision)) return false;
  const restored = nda2018IIHistory.get(question.id);
  const previous = restored?.source.previousSourceEvidence;
  return restored && previous && previous.sourceTextHash === row.expectedSourceTextHash &&
    previous.optionsHash === row.expectedOptionsHash && previous.answerHash === row.expectedAnswerHash &&
    matchesThematicQuestionEvidence(question, {
      expectedSourceTextHash: restored.sourceTextHash,
      expectedOptionsHash: createHash('sha256').update(JSON.stringify(restored.options)).digest('hex'),
      expectedAnswerHash: createHash('sha256').update(JSON.stringify([...restored.source.officialAcceptedOptions].sort())).digest('hex'),
    });
}

const capfReviewsByQuestion = new Map<string, Map<string, ReleasedPlacement>>();
for (const { placements } of releases) for (const row of placements) {
  if (!row.questionId.startsWith('capf-')) continue;
  const rows = capfReviewsByQuestion.get(row.questionId) ?? new Map<string, ReleasedPlacement>();
  rows.set(row.target + ':' + row.viewId, row);
  capfReviewsByQuestion.set(row.questionId, rows);
}

/** Standalone CAPF uses only compatible homes from verified legacy layouts. */
export function getCapfSourceReviews(question: PyqQuestion): CapfSourceReview[] | undefined {
  if (question.exam !== 'CAPF') return undefined;
  const rows = capfReviewsByQuestion.get(question.id);
  if (!rows) return undefined;
  return [...rows.values()].flatMap(row => {
    const placement = row.legacy;
    if (!placement?.primaryLeafId) return [];
    if (!questionEligible(question.id) || !matchesThematicQuestionEvidence(question, row)) {
      throw new Error('Question evidence changed for CAPF source placement: ' + question.id);
    }
    return [{ target: row.target, primaryLeafId: placement.primaryLeafId, additionalLeafIds: placement.additionalLeafIds }];
  });
}

export function reviewedThematicClassification(question: PyqQuestion): ReviewedQuestionClassification | undefined {
  const reviewed = classificationsByQuestion.get(question.id);
  if (!reviewed) return undefined;
  if (!questionEligible(question.id) || !matchesThematicQuestionEvidence(question, reviewed.evidence)) {
    throw new Error('Question evidence changed or is ineligible for thematic classification: ' + question.id);
  }
  return reviewed.classification;
}

const targetsByQuestion = new Map<string, Set<PreparationExam>>();
for (const { placements } of releases) for (const row of placements) {
  const targets = targetsByQuestion.get(row.questionId) ?? new Set<PreparationExam>();
  targets.add(row.target);
  targetsByQuestion.set(row.questionId, targets);
}

export function thematicReleaseTargets(questionId: string): ReadonlySet<PreparationExam> | undefined {
  return targetsByQuestion.get(questionId);
}

const baselineByRelease = new WeakMap<PreparationInventory, PreparationInventory>();
const revisionByInventory = new WeakMap<PreparationInventory, string>();
const reviewedLeaves = new WeakMap<PreparationInventory, Map<string, Map<string, ReviewedThematicLeaf[]>>>();
const keysFor = (nodes: readonly string[]) => [...nodes].sort().join('\n');
const memberArrays = (): LeafMembership => ({ CSE: [], CAPF: [], CDS: [], NDA: [] });

export function reviewedThematicLeaves(inventory: PreparationInventory, questionId: string): ReviewedThematicLeaf[] {
  return [...(reviewedLeaves.get(inventory)?.get(questionId)?.values() ?? [])].flat();
}

export function beforeThematicPlacementReleases(inventory: PreparationInventory): PreparationInventory {
  return baselineByRelease.get(inventory) ?? inventory;
}

export function thematicClassificationRevision(inventory: PreparationInventory): string | undefined {
  return revisionByInventory.get(inventory);
}

function withCounts<T extends PracticeInventoryNode | PracticeSubject>(node: T, ids?: Map<string, PyqExam>): T {
  if (node.legacyOnly) return node;
  const examCounts: ExamCounts = { CSE: 0, CAPF: 0, CDS: 0, NDA: 0 };
  for (const exam of ids?.values() ?? []) examCounts[exam]++;
  return { ...node, examCounts, questionCount: ids?.size ?? 0 };
}

function mergeEquivalentPdfLeaves(nodes: Map<string, PracticeInventoryNode>, redirects: Record<string, string>) {
  const groups = new Map<string, PracticeInventoryNode[]>();
  for (const node of nodes.values()) {
    if (node.kind !== 'subtopic' || node.legacyOnly || !node.questionIdsByExam) continue;
    const key = JSON.stringify([node.parentId, node.label.normalize('NFKC').trim().toLowerCase()]);
    const group = groups.get(key) ?? [];
    group.push(node);
    groups.set(key, group);
  }
  for (const group of groups.values()) {
    if (group.length < 2) continue;
    const [current, ...aliases] = group.sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
    const membership = memberArrays();
    for (const exam of PYQ_EXAMS) {
      membership[exam] = [...new Set(group.flatMap(node => node.questionIdsByExam![exam]))];
    }
    nodes.set(current.id, { ...current, questionIdsByExam: membership });
    for (const alias of aliases) {
      const savedMembers = new Map(PYQ_EXAMS.flatMap(exam =>
        alias.questionIdsByExam![exam].map(id => [id, exam] as const)
      ));
      nodes.set(alias.id, { ...withCounts(alias, savedMembers), legacyOnly: true });
      redirects[alias.id] = current.id;
    }
  }
}

/** Apply only publisher-approved decisions to the final visible leaf IDs of this layout. */
export function applyThematicPlacementReleases(
  inventory: PreparationInventory,
  questions: ReadonlyMap<string, PyqQuestion>,
  pdfVersion?: string,
  releaseInput: readonly ThematicPlacementRelease[] = releases,
): PreparationInventory {
  if (releaseInput !== releases) validateReleases(releaseInput);
  const classificationRows: SourceClassification[] = [];
  const batches = releaseInput.flatMap(release => {
    const placements = release.placements.filter(row => row.target === inventory.preparationExam);
    if (!placements.length) return [];
    if (release.sourceClassifications?.length) {
      const questionIds = new Set(placements.map(row => row.questionId));
      classificationRows.push(...release.sourceClassifications.filter(row => questionIds.has(row.questionId)));
    }
    return [{ revision: release.revision, placements }];
  });
  if (!batches.length) return inventory;

  const nodesById = new Map(inventory.nodes.map(node => [node.id, node]));
  const views = new Map(inventory.preparationViews.map(view => [view.id, new Set(view.subjectIds)]));
  const currentLeaves = new Map<string, Set<string>>();
  const history = new Map<string, LeafMembership>();
  const published = new Map<string, Map<string, ReviewedThematicLeaf[]>>();
  const affected = new Set(batches.flatMap(batch => batch.placements.map(row => row.questionId)));
  for (const node of inventory.nodes) {
    if (node.legacyOnly || node.kind !== 'subtopic' || !node.questionIdsByExam) continue;
    for (const ids of Object.values(node.questionIdsByExam)) for (const id of ids) {
      if (!affected.has(id)) continue;
      const leaves = currentLeaves.get(id) ?? new Set<string>();
      leaves.add(node.id);
      currentLeaves.set(id, leaves);
    }
  }

  for (const { revision, placements } of batches) for (const row of placements) {
    const question = questions.get(row.questionId);
    if (!question || !questionReview(question.id) || !questionEligible(question.id) ||
        !(matchesThematicQuestionEvidence(question, row) || matchesHistoricalNda2018IIEvidence(question, row, revision)) ||
        inventory.questionYearsById[question.id] !== question.year) {
      throw new Error('Question evidence changed or is ineligible for thematic release: ' + row.questionId);
    }
    const { primaryLeafId, additionalLeafIds, previousLeafIds } = pdfVersion ? row : row.legacy ?? row;
    const view = views.get(row.viewId);
    if (!view || !Array.isArray(additionalLeafIds) || additionalLeafIds.length > 1) {
      throw new Error('Invalid thematic leaf selection: ' + row.questionId + ' in ' + row.viewId);
    }
    const newLeaves = primaryLeafId === null ? [] : [primaryLeafId, ...additionalLeafIds];
    const before = currentLeaves.get(row.questionId) ?? new Set<string>();
    const priorLeaves = [...before].filter(id => view.has(nodesById.get(id)!.subjectId));
    if ((primaryLeafId === null && (additionalLeafIds.length > 0 || !Array.isArray(previousLeafIds))) ||
        new Set(newLeaves).size !== newLeaves.length ||
        newLeaves.some(id => {
          const leaf = nodesById.get(id);
          return typeof id !== 'string' || leaf?.kind !== 'subtopic' || leaf.legacyOnly ||
            !leaf.questionIdsByExam || !view.has(leaf.subjectId);
        })) {
      throw new Error('Invalid thematic leaf selection: ' + row.questionId + ' in ' + row.viewId);
    }
    if (previousLeafIds !== undefined ? !Array.isArray(previousLeafIds) || keysFor(priorLeaves) !== keysFor(previousLeafIds)
      : priorLeaves.some(id => !newLeaves.includes(id))) {
      throw new Error('Previous thematic placements changed: ' + row.questionId + ' in ' + row.viewId);
    }

    for (const id of priorLeaves.filter(id => !newLeaves.includes(id))) {
      const leaf = nodesById.get(id)!;
      const members = leaf.questionIdsByExam!;
      if (!members[question.exam].includes(question.id)) {
        throw new Error('Previous thematic placement has a different examination source: ' + question.id);
      }
      nodesById.set(id, { ...leaf, questionIdsByExam: { ...members, [question.exam]: members[question.exam].filter(member => member !== question.id) } });
      const retained = history.get(id) ?? memberArrays();
      if (!retained[question.exam].includes(question.id)) retained[question.exam].push(question.id);
      history.set(id, retained);
      before.delete(id);
    }
    for (const id of newLeaves) {
      const leaf = nodesById.get(id)!;
      const members = leaf.questionIdsByExam!;
      if (PYQ_EXAMS.some(exam => exam !== question.exam && members[exam].includes(question.id))) {
        throw new Error('Thematic placement has a different examination source: ' + question.id);
      }
      if (!members[question.exam].includes(question.id)) {
        nodesById.set(id, { ...leaf, questionIdsByExam: { ...members, [question.exam]: [...members[question.exam], question.id] } });
      }
      before.add(id);
    }
    currentLeaves.set(row.questionId, before);
    const byView = published.get(row.questionId) ?? new Map<string, ReviewedThematicLeaf[]>();
    byView.set(row.viewId, newLeaves.map((leafId, index) => ({ viewId: row.viewId, leafId, role: index === 0 ? 'primary' : 'additional' })));
    published.set(row.questionId, byView);
  }

  // Retain removed memberships only for frozen drafts. Normal browsing and counts ignore these leaves.
  for (const [id, membership] of history) {
    const leaf = nodesById.get(id)!;
    const historyId = 'thematic-history:' + id;
    const examCounts = { CSE: membership.CSE.length, CAPF: membership.CAPF.length, CDS: membership.CDS.length, NDA: membership.NDA.length };
    nodesById.set(historyId, { ...leaf, id: historyId, questionIdsByExam: membership,
      examCounts, questionCount: Object.values(examCounts).reduce((sum, count) => sum + count, 0), legacyOnly: true });
  }

  // The publisher compares exact source leaf IDs. Only the visible PDF catalogue
  // combines equivalent sibling labels, retaining each alias's saved question set.
  const scopeRedirects = { ...inventory.scopeRedirects };
  if (pdfVersion && releaseInput === releases) {
    mergeEquivalentPdfLeaves(nodesById, scopeRedirects);
    for (const byView of published.values()) for (const [viewId, placements] of byView) {
      const currentLeaves = new Map<string, ReviewedThematicLeaf>();
      for (const placement of placements) {
        const leafId = scopeRedirects[placement.leafId] ?? placement.leafId;
        if (!currentLeaves.has(leafId)) currentLeaves.set(leafId, { ...placement, leafId });
      }
      byView.set(viewId, [...currentLeaves.values()]);
    }
  }

  const counts = new Map<string, Map<string, PyqExam>>();
  const activeIds = new Set<string>();
  for (const leaf of nodesById.values()) {
    if (leaf.kind !== 'subtopic' || leaf.legacyOnly || !leaf.questionIdsByExam) continue;
    for (const exam of PYQ_EXAMS) for (const id of leaf.questionIdsByExam[exam]) {
      activeIds.add(id);
      for (let scopeId: string | undefined = leaf.id; scopeId; scopeId = nodesById.get(scopeId)?.parentId) {
        const ids = counts.get(scopeId) ?? new Map<string, PyqExam>();
        ids.set(id, exam);
        counts.set(scopeId, ids);
      }
    }
  }
  const subjects = inventory.subjects.map(subject => withCounts(subject, counts.get(subject.id)));
  const nodes = [...nodesById.values()].map(node => withCounts(node, counts.get(node.id)));
  const revision = 'thematic-' + createHash('sha256').update(JSON.stringify(batches)).digest('hex').slice(0, 20);
  const version = inventory.taxonomyVersion!;
  const taxonomyVersion = pdfVersion
    ? version.slice(0, -(pdfVersion.length + 1)) + ':' + revision + ':' + pdfVersion
    : version + ':' + revision;
  const projected = { ...inventory, taxonomyVersion, subjects, nodes, scopeRedirects, totalCount: activeIds.size, mappedCount: activeIds.size,
    links: nodes.map(node => ({ source: node.parentId!, target: node.id, subjectId: node.subjectId,
      questionCount: node.questionCount, examCounts: node.examCounts })) };
  baselineByRelease.set(projected, inventory);
  const classificationRevision = classificationRows.length
    ? 'thematic-' + createHash('sha256').update(revision).update(JSON.stringify(classificationRows)).digest('hex').slice(0, 20)
    : revision;
  revisionByInventory.set(projected, classificationRevision);
  reviewedLeaves.set(projected, published);
  return projected;
}
