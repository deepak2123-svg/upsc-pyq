import assert from "node:assert/strict";
import test from "node:test";
import { allocateCustomPractice, customPracticeMix, customPracticePaperFacts, customPracticePool, customPracticeViews } from "../lib/custom-practice.ts";

const examCounts = { CSE: 0, CAPF: 0, CDS: 0, NDA: 0 };
const leaf = (id, fields) => ({
  id,
  kind: "subtopic",
  label: id,
  subjectId: "geography",
  examCounts,
  questionCount: 0,
  ...fields,
});
const quotas = (...scopeIds) => scopeIds.map(scopeId => ({ scopeId, count: 1 }));

test("custom practice includes the entire NDA GAT without adding Mathematics", () => {
  const views = [
    { id: "nda-maths", paper: "Mathematics", label: "Mathematics", subjectIds: ["mathematics"] },
    { id: "nda-english", paper: "GAT", label: "English", subjectIds: ["english"] },
    { id: "nda-gs", paper: "GAT", label: "GS", subjectIds: ["geography", "economy"] },
    { id: "nda-science", paper: "GAT", label: "Science", subjectIds: ["science", "geography"] },
  ];
  const [wholeGat, ...sections] = customPracticeViews("NDA", views);
  assert.equal(wholeGat.id, "nda-gat");
  assert.deepEqual(wholeGat.subjectIds, ["english", "geography", "economy", "science"]);
  assert.deepEqual(sections, views);
  assert.deepEqual(customPracticeViews("CSE", views), views);
});

test("custom practice candidates respect the selected paper, years, and compatible sources", () => {
  const geography = { id: "geography", kind: "subject", subjectId: "geography" };
  const rivers = leaf("rivers", { questionIdsByExam: { CSE: ["a", "b"], CDS: ["c"] } });
  const legacy = leaf("legacy", { legacyOnly: true, questionIdsByExam: { CSE: ["d"] } });
  const calculus = leaf("calculus", { subjectId: "maths", questionIdsByExam: { NDA: ["e"] } });
  const index = {
    nodesById: new Map([geography, rivers, legacy, calculus].map(node => [node.id, node])),
    leavesById: new Map([[geography.id, [rivers]], [rivers.id, [rivers]], [legacy.id, [legacy]], [calculus.id, [calculus]]]),
  };
  const view = { subjectIds: ["geography"] };
  const years = { a: 2024, b: 2025, c: 2025, d: 2025, e: 2025 };
  const pool = customPracticePool(index, years, view, ["CSE", "CDS", "NDA"], [2025]);
  assert.deepEqual(pool.eligibleScopeIds, ["geography", "rivers"]);
  assert.deepEqual(pool.candidateIds("geography"), ["b", "c"]);
  assert.deepEqual(pool.candidateIds("rivers"), ["b", "c"]);
  assert.deepEqual(pool.candidateIds("legacy"), []);
  assert.deepEqual(pool.candidateIds("calculus"), []);
  assert.deepEqual(customPracticePool(index, years, view, ["CSE"]).candidateIds("geography"), ["a", "b"]);
  assert.deepEqual(customPracticePool(index, years, view, []).candidateIds("geography"), []);
  assert.deepEqual(customPracticePaperFacts(index, years, view), {
    years: [2025, 2024],
    sources: ["CSE", "CDS"],
    sourceCounts: { CSE: 2, CAPF: 0, CDS: 1, NDA: 0 },
  });
});

test("the remaining pool reserves nested scopes even before the ancestor is added", () => {
  const geography = { id: "geography", kind: "subject", subjectId: "geography" };
  const india = { id: "india", kind: "head", parentId: geography.id, subjectId: "geography" };
  const rivers = leaf("rivers", { parentId: india.id, questionIdsByExam: { CSE: ["river", "coast"], NDA: ["nda-river"] } });
  const plateaus = leaf("plateaus", { parentId: india.id, questionIdsByExam: { CSE: ["plateau"] } });
  const world = leaf("world", { parentId: geography.id, questionIdsByExam: { CSE: ["coast", "mountains"] } });
  const index = {
    nodesById: new Map([geography, india, rivers, plateaus, world].map(node => [node.id, node])),
    leavesById: new Map([
      [geography.id, [rivers, plateaus, world]],
      [india.id, [rivers, plateaus]],
      [rivers.id, [rivers]], [plateaus.id, [plateaus]], [world.id, [world]],
    ]),
  };
  const years = { river: 2025, coast: 2025, plateau: 2025, mountains: 2024, "nda-river": 2025 };
  const pool = customPracticePool(index, years, { subjectIds: [geography.id] }, ["CSE"], [2025]);
  const mix = customPracticeMix(pool, index, [rivers.id]);
  assert.deepEqual(mix.candidateIds(geography.id), ["plateau"]);
  assert.deepEqual(mix.candidateIds(india.id), ["plateau"]);
  assert.deepEqual(mix.candidateIds(rivers.id), ["river", "coast"]);
  assert.deepEqual(mix.candidateIds(world.id), ["coast"]);
  assert.ok(mix.hasSelectedDescendant(geography.id));
  assert.ok(mix.hasSelectedDescendant(india.id));
  assert.equal(mix.hasSelectedDescendant(world.id), false);
  assert.deepEqual(customPracticeMix(pool, index, [india.id, rivers.id]).candidateIds(geography.id), []);
  assert.deepEqual(allocateCustomPractice(quotas(geography.id, rivers.id, world.id), mix.candidateIds).shortages, []);
});

test("custom practice reassigns questions across several overlapping topic quotas", () => {
  const memberships = { A: ["q1", "q2"], B: ["q2", "q3"], C: ["q1", "q1"] };
  const result = allocateCustomPractice(quotas("A", "B", "C"), id => memberships[id], ["q1", "q2", "q3"]);
  assert.equal(result.matchingCount, 3);
  assert.deepEqual(result.shortages, []);
  assert.deepEqual(result.allocations, [
    { scopeId: "A", questionIds: ["q2"] },
    { scopeId: "B", questionIds: ["q3"] },
    { scopeId: "C", questionIds: ["q1"] },
  ]);
});

test("custom practice identifies an impossible topic even when the overall union looks large enough", () => {
  const memberships = { A: ["shared"], B: ["shared"], C: ["x", "y"] };
  const result = allocateCustomPractice(quotas("A", "B", "C"), id => memberships[id]);
  assert.equal(result.matchingCount, 3);
  assert.deepEqual(result.shortages, [{ scopeId: "B", requested: 1, available: 1, assigned: 0 }]);
});

test("custom practice prefers ranked questions when a topic has more candidates than its quota", () => {
  const result = allocateCustomPractice([{ scopeId: "A", count: 2 }], () => ["old", "new", "middle"], ["new", "middle", "old"]);
  assert.equal(result.matchingCount, 3);
  assert.deepEqual(result.shortages, []);
  assert.deepEqual(result.allocations, [{ scopeId: "A", questionIds: ["new", "middle"] }]);
});
