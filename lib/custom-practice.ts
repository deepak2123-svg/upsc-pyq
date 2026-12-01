import type { PreparationExam, PreparationView } from "./preparation-exams";
import type { SelectionIndex } from "./practice-selection";
import type { CustomPracticeAllocation, CustomPracticeQuota } from "./practice-types";
import { PYQ_EXAMS, type PyqExam } from "./pyq-exams.ts";

export const CUSTOM_PRACTICE_MAX_QUESTIONS = 5000;

/** GAT can draw from all three sections or an individual preparation view. */
export function customPracticeViews(exam: PreparationExam, views: readonly PreparationView[]): PreparationView[] {
  if (exam !== "NDA") return [...views];
  const sections = views.filter(view => view.paper === "GAT");
  if (!sections.length) return [...views];
  const wholePaper: PreparationView = {
    id: "nda-gat",
    paper: "GAT",
    label: "GAT · All sections",
    subjectIds: [...new Set(sections.flatMap(view => view.subjectIds))],
  };
  return [wholePaper, ...views];
}

export function customPracticePool(
  index: SelectionIndex,
  questionYearsById: Readonly<Record<string, number>>,
  view: PreparationView,
  sources: readonly PyqExam[],
  years?: readonly number[],
) {
  const viewSubjects = new Set(view.subjectIds);
  const allowedYears = years === undefined ? undefined : new Set(years);
  const eligibleScopeIds = [...index.nodesById.values()]
    .filter(node => viewSubjects.has(node.subjectId) && !node.legacyOnly)
    .map(node => node.id);
  const eligibleScopes = new Set(eligibleScopeIds);
  const cache = new Map<string, string[]>();

  function candidateIds(scopeId: string): string[] {
    if (!eligibleScopes.has(scopeId)) return [];
    const previous = cache.get(scopeId);
    if (previous) return previous;
    const ids = new Set<string>();
    for (const leaf of index.leavesById.get(scopeId) ?? []) {
      for (const exam of sources) {
        for (const id of leaf.questionIdsByExam?.[exam] ?? []) {
          if (!allowedYears || allowedYears.has(questionYearsById[id])) ids.add(id);
        }
      }
    }
    const candidates = [...ids];
    cache.set(scopeId, candidates);
    return candidates;
  }

  return { eligibleScopeIds, candidateIds };
}

/** The workbench and snapshot API share the same paper, source and year memberships. */
export function customPracticePaperFacts(
  index: SelectionIndex,
  questionYearsById: Readonly<Record<string, number>>,
  view: PreparationView,
) {
  const years = new Set<number>();
  const sourceCounts = { CSE: 0, CAPF: 0, CDS: 0, NDA: 0 };
  for (const source of PYQ_EXAMS) {
    const pool = customPracticePool(index, questionYearsById, view, [source]);
    const ids = new Set(view.subjectIds.flatMap(scopeId => pool.candidateIds(scopeId)));
    sourceCounts[source] = ids.size;
    for (const id of ids) {
      const year = questionYearsById[id];
      if (Number.isInteger(year)) years.add(year);
    }
  }
  return {
    years: [...years].sort((a, b) => b - a),
    sources: PYQ_EXAMS.filter(source => sourceCounts[source] > 0),
    sourceCounts,
  };
}

/** Reserve the complete matching pool of each selected descendant for its own
 * quota. An ancestor always draws from the remaining question IDs, even when a
 * reviewed question appears in both a reserved leaf and a different branch.
 */
export function customPracticeMix(
  pool: ReturnType<typeof customPracticePool>,
  index: SelectionIndex,
  selectedScopeIds: readonly string[],
) {
  const eligible = new Set(pool.eligibleScopeIds);
  const descendantsByAncestor = new Map<string, Set<string>>();
  const cache = new Map<string, string[]>();
  for (const scopeId of selectedScopeIds) {
    if (!eligible.has(scopeId)) continue;
    for (let parentId = index.nodesById.get(scopeId)?.parentId; parentId; parentId = index.nodesById.get(parentId)?.parentId) {
      const descendants = descendantsByAncestor.get(parentId) ?? new Set<string>();
      descendants.add(scopeId);
      descendantsByAncestor.set(parentId, descendants);
    }
  }

  function candidateIds(scopeId: string): string[] {
    const descendants = descendantsByAncestor.get(scopeId);
    if (!descendants || !eligible.has(scopeId)) return pool.candidateIds(scopeId);
    const previous = cache.get(scopeId);
    if (previous) return previous;
    const reserved = new Set<string>();
    for (const id of descendants) for (const questionId of pool.candidateIds(id)) reserved.add(questionId);
    const ids = pool.candidateIds(scopeId).filter(id => !reserved.has(id));
    cache.set(scopeId, ids);
    return ids;
  }

  return { candidateIds, hasSelectedDescendant: (scopeId: string) => descendantsByAncestor.has(scopeId) };
}

type Shortage = { scopeId: string; requested: number; available: number; assigned: number };
type Edge = { to: number; reverse: number; capacity: number };

/** Exact quotas are a flow network. Question capacity of one prevents overlap
 * from double-counting. Reverse edges let a constrained topic claim a question
 * that an earlier, broader topic can replace with another one.
 */
export function allocateCustomPractice(
  quotas: readonly CustomPracticeQuota[],
  candidateIds: (scopeId: string) => readonly string[],
  orderedQuestionIds?: readonly string[],
): { matchingCount: number; allocations: CustomPracticeAllocation[]; shortages: Shortage[] } {
  const ranks = orderedQuestionIds && new Map(orderedQuestionIds.map((id, position) => [id, position]));
  const rows = quotas.map(quota => {
    const candidates = [...new Set(candidateIds(quota.scopeId))];
    if (ranks) candidates.sort((a, b) =>
      (ranks.get(a) ?? Number.MAX_SAFE_INTEGER) - (ranks.get(b) ?? Number.MAX_SAFE_INTEGER));
    return { ...quota, candidates };
  });
  const questionIds = [...new Set(rows.flatMap(row => row.candidates))];
  const questionStart = rows.length + 1;
  const sink = questionStart + questionIds.length;
  const questionNodes = new Map(questionIds.map((id, index) => [id, questionStart + index]));
  const graph = Array.from({ length: sink + 1 }, (): Edge[] => []);

  function connect(from: number, to: number, capacity: number) {
    graph[from].push({ to, reverse: graph[to].length, capacity });
    graph[to].push({ to: from, reverse: graph[from].length - 1, capacity: 0 });
  }

  rows.forEach((row, index) => {
    const node = index + 1;
    connect(0, node, row.count);
    for (const id of row.candidates) connect(node, questionNodes.get(id)!, 1);
  });
  for (const node of questionNodes.values()) connect(node, sink, 1);

  // Dinic's phases share a cursor per node, which avoids rescanning every
  // candidate for each slot when one topic requests thousands of questions.
  const level = new Int32Array(graph.length);
  const edgeIndex = new Int32Array(graph.length);

  function makeLevels() {
    level.fill(-1);
    level[0] = 0;
    const queue = [0];
    for (let next = 0; next < queue.length; next++) {
      const node = queue[next];
      for (const edge of graph[node]) {
        if (edge.capacity > 0 && level[edge.to] === -1) {
          level[edge.to] = level[node] + 1;
          queue.push(edge.to);
        }
      }
    }
    return level[sink] >= 0;
  }

  function augment(node: number, limit: number): number {
    if (node === sink) return limit;
    for (; edgeIndex[node] < graph[node].length; edgeIndex[node]++) {
      const edge = graph[node][edgeIndex[node]];
      if (edge.capacity <= 0 || level[edge.to] !== level[node] + 1) continue;
      const flow = augment(edge.to, Math.min(limit, edge.capacity));
      if (flow > 0) {
        edge.capacity -= flow;
        graph[edge.to][edge.reverse].capacity += flow;
        return flow;
      }
    }
    return 0;
  }

  let remaining = rows.reduce((sum, row) => sum + row.count, 0);
  while (remaining > 0 && makeLevels()) {
    edgeIndex.fill(0);
    for (let flow = augment(0, remaining); flow > 0; flow = augment(0, remaining)) remaining -= flow;
  }

  const allocations = rows.map((row, index) => ({
    scopeId: row.scopeId,
    questionIds: graph[index + 1]
      .filter(edge => edge.to >= questionStart && edge.capacity === 0)
      .map(edge => questionIds[edge.to - questionStart]),
  }));
  const shortages = rows.flatMap((row, index) => {
    const assigned = allocations[index].questionIds.length;
    return assigned < row.count
      ? [{ scopeId: row.scopeId, requested: row.count, available: row.candidates.length, assigned }]
      : [];
  });
  return { matchingCount: questionIds.length, allocations, shortages };
}
