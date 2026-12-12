import type { PyqExam } from "./pyq-catalog";
import type { PreparationExam } from './preparation-exams';
import type { CsePaperExclusionStatus } from './cse-paper';

export type PracticeOrder = "newest" | "shuffle";
export type LegacyPracticeRecipe = {
  exam: PyqExam;
  yearFrom: number;
  yearTo: number;
  taxonomyIds: string[];
  count: number | "all";
  order: PracticeOrder;
};

export type PracticePathSelection = {
  subtopicId: string;
  exams: PyqExam[];
};

export type PracticeRecipeV2 = {
  version: 2;
  subjectIds: string[];
  paths: PracticePathSelection[];
  count: number | "all";
  order: PracticeOrder;
};

export type PracticeRecipeV3 = Omit<PracticeRecipeV2, "version"> & {
  version: 3;
  /** Absent/null keeps older recipes and retakes untimed. */
  durationMinutes?: number | null;
};

/** Answer-free explicit membership: a saved selection must not grow with a topic. */
export type PracticeFrozenScope = {
  id:string;
  subjectId:string;
  label:string;
  parentId?:string;
  order:number;
  questionIdsByExam:Record<PyqExam,string[]>;
};
export type PracticeRecipeV4 = Omit<PracticeRecipeV3, 'version'> & { version: 4; taxonomyVersion?:string; frozenScopes?:PracticeFrozenScope[]; preparationExam?: PreparationExam; sourceExam?: 'CAPF'; yearsByExam?: Partial<Record<PyqExam, number[]>> };
export const NDA_GAT_PAPER_SECTIONS = { english: "English", science: "Science", gs: "General Studies" } as const;
export type NdaGatPaperSection = keyof typeof NDA_GAT_PAPER_SECTIONS;
export type PracticeRecipeV5 = {
  version: 5;
  paperKeys: string[];
  count: 'all';
  order: PracticeOrder;
  durationMinutes?: number | null;
  /** An exact section of a registered original paper. */
  paperSection?: NdaGatPaperSection;
};
export type CustomPracticeQuota = { scopeId: string; count: number };
export type CustomPracticeAllocation = { scopeId: string; questionIds: string[] };
export type PracticeRecipeV6 = {
  version: 6;
  preparationExam: PreparationExam;
  viewId: string;
  taxonomyVersion: string;
  sources: PyqExam[];
  years?: number[];
  topicQuotas: CustomPracticeQuota[];
  /** Legacy recipes use the shared pool and retain that behavior when retaken. */
  topicOverlap?: "reserve-descendants";
  order: PracticeOrder;
  durationMinutes?: number | null;
};
export type PracticeRecipe = LegacyPracticeRecipe | PracticeRecipeV2 | PracticeRecipeV3 | PracticeRecipeV4 | PracticeRecipeV5 | PracticeRecipeV6;

export function isPracticeRecipeV2(recipe: PracticeRecipe): recipe is PracticeRecipeV2 {
  return "version" in recipe && recipe.version === 2;
}

export function isPracticeRecipeV3(recipe: PracticeRecipe): recipe is PracticeRecipeV3 | PracticeRecipeV4 | PracticeRecipeV5 | PracticeRecipeV6 {
  return "version" in recipe && (recipe.version === 3 || recipe.version === 4 || recipe.version === 5 || recipe.version === 6);
}

export function practiceDurationMinutes(recipe: PracticeRecipe): number | null {
  if (!isPracticeRecipeV3(recipe)) return null;
  const duration = recipe.durationMinutes;
  return typeof duration === "number" && Number.isInteger(duration) && duration >= 1 && duration <= 720 ? duration : null;
}

export type PracticeQuestionFigure = {src:string;alt:string;after?:string};

export type ReviewedQuestionClassification = {
  revision: string;
  scope: 'prelims' | 'defence-only' | 'original-paper-only';
  tag: 'Static' | 'Event-based';
  eventDate?: string;
  eventPeriod?: string;
};

export type PracticeQuestion = {
  id: string;
  exam: PyqExam;
  year: number;
  paper: string;
  questionNumber: number;
  subject: string;
  sourceSubject?: string;
  /** The source-paper section used by the question palette. */
  sourceSection?: (typeof NDA_GAT_PAPER_SECTIONS)[NdaGatPaperSection];
  sourcePaperName?: string;
  sourceMarking?: { positive: number; negative: number };
  section?: string;
  topic: string;
  subtopic: string;
  promptLines: string[];
  sharedContext?: {id:string;label:string;promptLines:string[]};
  /** Exact underlined expressions from the original English paper. */
  underlined?: string[];
  boldItalic?: string[];
  codeColumns?: string[];
  options: Record<string, string>;
  sourceTextHash: string;
  classification?: ReviewedQuestionClassification;
  /** Evidence label only; never exposes the accepted answer. */
  answerKeyStatus?: 'official-provisional' | 'reasoned-verified' | CsePaperExclusionStatus;
  contentRevision?: number;
  figure?: PracticeQuestionFigure;
  optionFigures?: Record<string, string>;
};

export type PracticeSourceExclusion = { exam: PyqExam; year: number; paper: string; questionNumber: number; reason: string };

export type PracticeSnapshot = {
  id: string;
  contentVersion: string;
  createdAt: string;
  recipe: PracticeRecipe;
  taxonomyVersion?: string;
  classificationRevision?: string;
  questions: PracticeQuestion[];
  matchingCount?: number;
  sourceExclusions?: PracticeSourceExclusion[];
  topicAllocations?: CustomPracticeAllocation[];
};

export type AnswerFeedback = {
  correct: boolean | null;
  correctAnswer: string | null;
  /** Complete official accepted set, supplied only after grading. */
  correctAnswers?: string[];
  disposition?: 'scored' | 'excluded';
  exclusionReason?: string;
  reviewRevision?: number;
  explanation: string | null;
  answerKeyRevision?: number;
};

export type LocalAttempt = {
  id: string;
  snapshot: PracticeSnapshot;
  status: "in_progress" | "completed";
  currentIndex: number;
  answers: Record<string, string>;
  feedback: Record<string, AnswerFeedback>;
  elapsedSeconds: number;
  /** Time spent in each visible paper section, keyed by its section label. */
  sectionElapsedSeconds?: Record<string, number>;
  startedAt: string;
  updatedAt: string;
  completedAt?: string;
  deadlineAt?: string;
  timingMode?: "wall_clock";
  completionReason?: "submitted" | "time_expired";
  returnPath?: PracticeReturnPath;
};
export type PracticeReturnPath = '/' | '/library' | '/papers' | '/design-test' | `/exams/${PyqExam}` | `/prepare/${PreparationExam}`;

export function safePracticeReturnPath(value: unknown): PracticeReturnPath {
  if (typeof value === "string" && value.trim() === value && /^\/exams\/(CSE|CAPF|CDS|NDA)$/.test(value)) return value as `/exams/${PyqExam}`;
  if (typeof value === 'string' && /^\/prepare\/(CSE|CDS|NDA)$/.test(value)) return value as PracticeReturnPath;
  if (value === '/library' || value === '/papers' || value === '/design-test') return value;
  return "/";
}

export type Bookmark = {
  questionId: string;
  exam: PyqExam;
  year: number;
  paper: string;
  questionNumber: number;
  subject: string;
  topic: string;
  prompt: string;
  savedAt: string;
};
