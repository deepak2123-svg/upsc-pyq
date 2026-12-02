import { isPreparationExam, type PreparationExam } from "./preparation-exams";
import type { PracticeRecipeV6 } from "./practice-types";
import { PYQ_EXAMS, type PyqExam } from "./pyq-exams";

const draftPrefix = "upsc-design-test:v1:";
export const designTestLocationKey = draftPrefix + "location";
export type DesignPaper = { exam: PreparationExam; viewId: string };
export const designTestPapers = {
  CSE: [["cse-gs", "GS Paper I"], ["cse-csat", "GS Paper II / CSAT"]],
  CDS: [["cds-gk", "General Knowledge"], ["cds-english", "English"], ["cds-maths", "Elementary Mathematics"]],
  NDA: [["nda-gs", "GAT · General Studies"], ["nda-gat", "GAT · All sections"], ["nda-science", "GAT · Science"], ["nda-english", "GAT · English"], ["nda-maths", "Mathematics"]],
} as const;

export function getDesignPaper(exam: unknown, viewId: unknown): DesignPaper {
  const target = isPreparationExam(exam) ? exam : "CSE";
  const papers = designTestPapers[target];
  return { exam: target, viewId: papers.find(([id]) => id === viewId)?.[0] ?? papers[0][0] };
}

export type DesignDraft = {
  topics: { scopeId: string; count: string }[];
  sources: PyqExam[];
  yearMode: "all" | "range" | "individual";
  fromYear: number | null;
  toYear: number | null;
  chosenYears: number[];
  order: "newest" | "shuffle";
  minutes: string;
  includeAnswerKey: boolean;
};

export function emptyDesignDraft(): DesignDraft {
  return { topics: [], sources: [...PYQ_EXAMS], yearMode: "all", fromYear: null, toYear: null, chosenYears: [], order: "newest", minutes: "", includeAnswerKey: false };
}

export function designTestDraftKey({ exam, viewId }: DesignPaper) {
  return draftPrefix + exam + ":" + viewId;
}

export function readDesignDraft(paper: DesignPaper): DesignDraft {
  const empty = emptyDesignDraft();
  try {
    const saved = JSON.parse(sessionStorage.getItem(designTestDraftKey(paper)) || "null") as Partial<DesignDraft> | null;
    if (!saved || !Array.isArray(saved.topics)) return empty;
    const topics = saved.topics.filter(row => row && typeof row.scopeId === "string" && typeof row.count === "string");
    return {
      topics: [...new Map(topics.map(row => [row.scopeId, row])).values()],
      sources: Array.isArray(saved.sources) ? PYQ_EXAMS.filter(exam => saved.sources!.includes(exam)) : empty.sources,
      yearMode: saved.yearMode === "range" || saved.yearMode === "individual" ? saved.yearMode : "all",
      fromYear: Number.isInteger(saved.fromYear) ? saved.fromYear! : null,
      toYear: Number.isInteger(saved.toYear) ? saved.toYear! : null,
      chosenYears: Array.isArray(saved.chosenYears) ? saved.chosenYears.filter(Number.isInteger) : [],
      order: saved.order === "shuffle" ? "shuffle" : "newest",
      minutes: typeof saved.minutes === "string" ? saved.minutes : "",
      includeAnswerKey: saved.includeAnswerKey === true,
    };
  } catch {
    return empty;
  }
}

export function writeDesignDraft(paper: DesignPaper, draft: DesignDraft) {
  sessionStorage.setItem(designTestDraftKey(paper), JSON.stringify(draft));
}

export function designTestHref({ exam, viewId }: DesignPaper, step?: "topics" | "review") {
  const params = new URLSearchParams({ exam, view: viewId });
  if (step) params.set("step", step);
  return `/design-test?${params.toString()}`;
}

export function restoreDesignRecipe(recipe: PracticeRecipeV6) {
  writeDesignDraft({ exam: recipe.preparationExam, viewId: recipe.viewId }, {
    ...emptyDesignDraft(),
    topics: recipe.topicQuotas.map(quota => ({ scopeId: quota.scopeId, count: String(quota.count) })),
    sources: recipe.sources,
    yearMode: recipe.years ? "individual" : "all",
    chosenYears: recipe.years ?? [],
    order: recipe.order,
    minutes: recipe.durationMinutes?.toString() ?? "",
  });
}
