import { NextResponse } from "next/server";
import {readFrozenScopes} from '../../../lib/practice-draft-membership';
import {legacySnapshotQuestionIds} from '../../../lib/legacy-placement-bridge';
import { questionContentRevision,questionReview } from '../../../lib/question-review';
import { geomorphicReviewPlacements } from '../../../lib/geomorphic-review-placements';
import { getPreparationInventory, preparationQuestionIds, getPreparationQuestions, preparationPathResolver } from '../../../lib/preparation-catalog';
import { getCapfSourceInventory, getCapfSourceQuestionPath } from '../../../lib/capf-source-catalog';
import { isPreparationExam } from '../../../lib/preparation-exams';
import { wasCseGsPlacementSubject, wasPdfGeographyPlacementSubject } from '../../../lib/prelims-pdf-projection';
import { isCseCsat } from '../../../lib/cse-paper';
import { allocateCustomPractice, CUSTOM_PRACTICE_MAX_QUESTIONS, customPracticeMix, customPracticePool, customPracticeViews } from "../../../lib/custom-practice";
import { buildSelectionIndex } from "../../../lib/practice-selection";
import { PYQ_EXAMS, getExamQuestions, getLegacyQuestionPath, getSubjectPracticeInventory, isPyqExam, pyqQuestions, type PracticeInventoryNode, type PyqExam, type PyqQuestion } from "../../../lib/pyq-catalog";
import { NDA_2018_I_GAT_PAPER_KEY, isPaperPracticeKey, nda2018IGatSection, paperExclusionStatus, resolvePaperKeys } from '../../../lib/paper-practice-catalog';
import { practiceQuestionMedia } from '../../../lib/practice-question-media';
import { reviewedThematicClassification, reviewedThematicLeaves, thematicClassificationRevision } from '../../../lib/thematic-placement-releases';
import { NDA_GAT_PAPER_SECTIONS, type CustomPracticeAllocation, type CustomPracticeQuota, type NdaGatPaperSection, type PracticeFrozenScope, type PracticePathSelection, type PracticeQuestion, type PracticeRecipe, type PracticeRecipeV2, type PracticeRecipeV5, type PracticeRecipeV6, type PracticeSnapshot } from "../../../lib/practice-types";

const reviewedNdaGatPaperKeys = new Set(['NDA:II:GAT:2015', NDA_2018_I_GAT_PAPER_KEY]);

function seededShuffle<T>(items: T[], seed: string) {
  let state = [...seed].reduce((value, character) => Math.imul(value ^ character.charCodeAt(0), 2654435761), 2166136261) >>> 0;
  const result = [...items];
  for (let index = result.length - 1; index > 0; index -= 1) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    const swap = state % (index + 1);
    [result[index], result[swap]] = [result[swap], result[index]];
  }
  return result;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isExactExam(value: unknown): value is PyqExam {
  return typeof value === "string" && PYQ_EXAMS.includes(value as PyqExam);
}

function compareNewest(a: PyqQuestion, b: PyqQuestion) {
  return b.year - a.year || a.paper.localeCompare(b.paper) || a.questionNumber - b.questionNumber;
}

function customPracticeSelection(input: Record<string, unknown>, order: PracticeRecipeV6["order"], id: string) {
  if (!isPreparationExam(input.preparationExam) || typeof input.viewId !== "string" || typeof input.taxonomyVersion !== "string") {
    return NextResponse.json({ error: "Confirm a valid exam and paper before starting your test." }, { status: 400 });
  }
  if (!Array.isArray(input.sources) || !input.sources.length || !input.sources.every(isExactExam)) {
    return NextResponse.json({ error: "Choose at least one valid exam source." }, { status: 400 });
  }
  const sources = PYQ_EXAMS.filter(exam => (input.sources as PyqExam[]).includes(exam));
  const topicOverlap = input.topicOverlap;
  if (topicOverlap !== undefined && topicOverlap !== "reserve-descendants") {
    return NextResponse.json({ error: "Choose a supported topic overlap setting." }, { status: 400 });
  }
  let years: number[] | undefined;
  if (input.years !== undefined) {
    if (!Array.isArray(input.years) || !input.years.length ||
      input.years.some(year => !Number.isInteger(year) || year < 1900 || year > 2100)) {
      return NextResponse.json({ error: "Choose at least one valid exam year, or use all years." }, { status: 400 });
    }
    years = [...new Set<number>(input.years)].sort((a, b) => a - b);
  }
  if (!Array.isArray(input.topicQuotas) || !input.topicQuotas.length || input.topicQuotas.length > CUSTOM_PRACTICE_MAX_QUESTIONS) {
    return NextResponse.json({ error: "Add at least one syllabus topic and choose its question count." }, { status: 400 });
  }
  const topicQuotas: CustomPracticeQuota[] = [];
  const usedScopes = new Set<string>();
  let total = 0;
  for (const quota of input.topicQuotas) {
    if (!isRecord(quota) || typeof quota.scopeId !== "string" || !quota.scopeId ||
      typeof quota.count !== "number" || !Number.isSafeInteger(quota.count) || quota.count < 1 ||
      usedScopes.has(quota.scopeId)) {
      return NextResponse.json({ error: "Choose a positive whole-number count for each distinct topic." }, { status: 400 });
    }
    usedScopes.add(quota.scopeId);
    topicQuotas.push({ scopeId: quota.scopeId, count: quota.count });
    total += quota.count;
  }
  if (total > CUSTOM_PRACTICE_MAX_QUESTIONS) {
    return NextResponse.json({ error: `Choose up to ${CUSTOM_PRACTICE_MAX_QUESTIONS.toLocaleString("en-IN")} questions in total.` }, { status: 400 });
  }

  const inventory = getPreparationInventory(input.preparationExam);
  if (input.taxonomyVersion !== inventory.taxonomyVersion) {
    return NextResponse.json({
      error: "The syllabus has changed. Reopen Design your own test and review your question mix.",
      code: "catalogue_changed",
    }, { status: 409 });
  }
  const view = customPracticeViews(input.preparationExam, inventory.preparationViews).find(item => item.id === input.viewId);
  if (!view) return NextResponse.json({ error: "Choose a paper offered for this preparation exam." }, { status: 400 });
  const index = buildSelectionIndex(inventory);
  const pool = customPracticePool(index, inventory.questionYearsById, view, sources, years);
  const eligibleScopes = new Set(pool.eligibleScopeIds);
  if (topicQuotas.some(quota => !eligibleScopes.has(quota.scopeId))) {
    return NextResponse.json({ error: "Choose topics from the confirmed paper’s syllabus." }, { status: 400 });
  }

  const newest = getPreparationQuestions(inventory).sort(compareNewest);
  const ranked = order === "shuffle" ? seededShuffle(newest, id) : newest;
  const ids = ranked.map(question => question.id);
  const published = new Set(ids);
  const mix = topicOverlap === "reserve-descendants"
    ? customPracticeMix(pool, index, topicQuotas.map(quota => quota.scopeId))
    : pool;
  const result = allocateCustomPractice(topicQuotas, scopeId => mix.candidateIds(scopeId).filter(id => published.has(id)), ids);
  if (result.shortages.length) {
    return NextResponse.json({
      error: "This mix has too few distinct PYQs. Lower a topic count or broaden your filters.",
      available: result.matchingCount,
      shortages: result.shortages,
    }, { status: 409 });
  }

  const assigned = new Set(result.allocations.flatMap(row => row.questionIds));
  const recipe: PracticeRecipeV6 = {
    version: 6,
    preparationExam: input.preparationExam,
    viewId: view.id,
    taxonomyVersion: input.taxonomyVersion,
    sources,
    ...(years ? { years } : {}),
    topicQuotas,
    ...(topicOverlap ? { topicOverlap } : {}),
    order,
    durationMinutes: typeof input.durationMinutes === "number" ? input.durationMinutes : null,
  };
  return { recipe, eligible: ranked.filter(question => assigned.has(question.id)), ...result };
}

function resolveSubtopics(id: string, subtopics: Map<string, PracticeInventoryNode>, aliases: Record<string, string[]>, allowLegacy: boolean) {
  if (subtopics.has(id)) return [id];
  const candidates = allowLegacy && Object.hasOwn(aliases, id) ? aliases[id] : [];
  return candidates.filter((value) => subtopics.has(value));
}

export async function POST(request: Request) {
  const input: unknown = await request.json().catch(() => null);
  if (!isRecord(input)) return NextResponse.json({ error: "Choose at least one subject." }, { status: 400 });
  if (input.preparationExam !== undefined && input.version !== 6 && (!isPreparationExam(input.preparationExam) || input.version !== 4)) {
    return NextResponse.json({ error: 'Choose a valid preparation exam with a V4 recipe.' }, { status: 400 });
  }
  const preparationExam = isPreparationExam(input.preparationExam) ? input.preparationExam : undefined;
  if (input.sourceExam !== undefined && (input.sourceExam !== 'CAPF' || input.version !== 4 || preparationExam)) {
    return NextResponse.json({ error: 'Choose a valid source archive with a V4 recipe.' }, { status: 400 });
  }
  const sourceExam = input.sourceExam === 'CAPF' ? input.sourceExam : undefined;
  if ("version" in input && input.version !== 2 && input.version !== 3 && input.version !== 4 && input.version !== 5 && input.version !== 6) {
    return NextResponse.json({ error: "Choose a supported practice recipe version." }, { status: 400 });
  }
  if(input.frozenScopes!==undefined&&input.version!==4)return NextResponse.json({error:'Exact question membership requires a V4 recipe.'},{status:400});
  if (input.paperSection !== undefined && input.version !== 5) {
    return NextResponse.json({ error: 'A paper section requires an official paper recipe.' }, { status: 400 });
  }

  const strict = input.version === 3 || input.version === 4 || input.version === 5 || input.version === 6;
  if (strict && input.version !== 6 && input.count !== "all" && (typeof input.count !== "number" || !Number.isInteger(input.count) || input.count < 1 || input.count > 5000)) {
    return NextResponse.json({ error: "Question count must be a positive whole number, or all." }, { status: 400 });
  }
  if (strict && input.order !== "newest" && input.order !== "shuffle") {
    return NextResponse.json({ error: "Choose newest or shuffle order." }, { status: 400 });
  }
  if (strict && input.durationMinutes !== undefined && input.durationMinutes !== null && (typeof input.durationMinutes !== "number" || !Number.isInteger(input.durationMinutes) || input.durationMinutes < 1 || input.durationMinutes > 720)) {
    return NextResponse.json({ error: "Test duration must be a whole number of minutes from 1 to 720, or null for untimed." }, { status: 400 });
  }

  const order = input.order === "shuffle" ? "shuffle" : "newest";
  const requestedCount: number | "all" = input.version === 6 || input.count === "all" ? "all" : strict
    ? input.count as number
    : Math.max(1, Math.min(100, Number(input.count) || 10));
  let recipe: PracticeRecipe;
  let eligible = [] as typeof pyqQuestions;
  let selectedYearsByExam: Partial<Record<PyqExam, number[]>> | undefined;
  let topicAllocations: CustomPracticeAllocation[] | undefined;
  let customMatchingCount: number | undefined;
  let restoredMembership = false;
  const id = crypto.randomUUID();

  if (input.version === 6) {
    const selection = customPracticeSelection(input, order, id);
    if (selection instanceof Response) return selection;
    recipe = selection.recipe;
    eligible = selection.eligible;
    topicAllocations = selection.allocations;
    customMatchingCount = selection.matchingCount;
  } else if(input.version===5){
    if(!Array.isArray(input.paperKeys)||!input.paperKeys.length||input.paperKeys.some(key=>typeof key!=='string'||!isPaperPracticeKey(key)))return NextResponse.json({error:'Choose at least one valid previous paper.'},{status:400});
    const paperKeys = [...new Set(input.paperKeys as string[])];
    let paperSection: NdaGatPaperSection | undefined;
    if (input.paperSection !== undefined) {
      if (paperKeys.length !== 1 || paperKeys[0] !== NDA_2018_I_GAT_PAPER_KEY ||
          typeof input.paperSection !== 'string' || !Object.hasOwn(NDA_GAT_PAPER_SECTIONS, input.paperSection)) {
        return NextResponse.json({ error: 'Choose a section of the NDA I 2018 GAT paper.' }, { status: 400 });
      }
      paperSection = input.paperSection as NdaGatPaperSection;
    }
    eligible = resolvePaperKeys(paperKeys, paperSection);
    if(!eligible.length)return NextResponse.json({error:'No eligible questions are available in the selected papers.'},{status:409});
    recipe = {
      version: 5, paperKeys, count: 'all', order,
      durationMinutes: typeof input.durationMinutes === 'number' ? input.durationMinutes : null,
      ...(paperSection ? { paperSection } : {}),
    } satisfies PracticeRecipeV5;
  } else if (input.version === 2 || input.version === 3 || input.version === 4) {
    const inventory = preparationExam ? getPreparationInventory(preparationExam)
      : sourceExam === 'CAPF' ? getCapfSourceInventory() : getSubjectPracticeInventory(input.version === 4);
    const preparationIds = preparationExam ? preparationQuestionIds(inventory) : undefined;
    const questionPool = preparationExam ? getPreparationQuestions(inventory) : sourceExam ? getExamQuestions(sourceExam) : pyqQuestions;
    if (input.yearsByExam !== undefined) {
      if (input.version !== 4 || !isRecord(input.yearsByExam)) return NextResponse.json({ error: "Choose valid exam years with a V4 recipe." }, { status: 400 });
      selectedYearsByExam = {};
      for (const exam of PYQ_EXAMS) {
        const value = input.yearsByExam[exam];
        if (value === undefined) continue;
        if (!Array.isArray(value) || value.some(year => !Number.isInteger(year) || Number(year) < 1900 || Number(year) > 2100)) return NextResponse.json({ error: "Choose valid examination years." }, { status: 400 });
        selectedYearsByExam[exam] = [...new Set(value as number[])].sort((a, b) => a - b);
      }
    }
    const preparationSubjectIds = new Map<string, Set<string>>();
    if (preparationExam) for (const leaf of inventory.nodes) if (leaf.kind === 'subtopic') {
      const ids = preparationSubjectIds.get(leaf.subjectId) || new Set<string>();
      for (const exam of PYQ_EXAMS) for (const id of leaf.questionIdsByExam?.[exam] || []) ids.add(id);
      preparationSubjectIds.set(leaf.subjectId, ids);
    }
    if(input.version===4&&input.taxonomyVersion!==undefined&&typeof input.taxonomyVersion!=='string')return NextResponse.json({error:'Choose a valid syllabus version.'},{status:400});
    if(input.version===4&&input.frozenScopes===undefined&&input.taxonomyVersion!==undefined&&input.taxonomyVersion!==inventory.taxonomyVersion)return NextResponse.json({error:'The syllabus has changed. Refresh the library before starting a new test.'},{status:409});
    const availableSubjects = new Set(inventory.subjects.map((subject) => subject.id));
    if (strict && (!Array.isArray(input.subjectIds) || !input.subjectIds.length || input.subjectIds.some((value: unknown) => typeof value !== "string" || !availableSubjects.has(value)))) {
      return NextResponse.json({ error: "Choose valid subject IDs." }, { status: 400 });
    }
    const subjectIds = Array.isArray(input.subjectIds)
      ? [...new Set(input.subjectIds.filter((value): value is string => typeof value === "string" && availableSubjects.has(value)))]
      : [];
    const allowedSubjects = new Set(subjectIds);
    const subtopics = new Map(inventory.nodes.filter((node) => node.kind === "subtopic").map((node) => [node.id, node]));
    let frozenScopes:PracticeFrozenScope[]=[];
    if(input.frozenScopes!==undefined) {
      try {frozenScopes=readFrozenScopes(input.frozenScopes);} catch {return NextResponse.json({error:'Choose a valid saved question membership.'},{status:400});}
      const eligibleById=new Map(questionPool.map(question=>[question.id,question]));
      for(const scope of frozenScopes) {
        const current = subtopics.get(scope.id);
        if (!allowedSubjects.has(scope.subjectId) || (current ? current.subjectId !== scope.subjectId : !scope.id.startsWith('draft:'))) {
          return NextResponse.json({ error: 'Every saved scope must belong to a selected subject.' }, { status: 400 });
        }
        if (!current || current.legacyOnly) restoredMembership = true;
        for (const exam of PYQ_EXAMS) {
          const liveIds = (preparationExam || sourceExam) && !restoredMembership ? new Set(current?.questionIdsByExam?.[exam]) : undefined;
          for (const id of scope.questionIdsByExam[exam]) {
            const question = eligibleById.get(id);
            if (!question) return NextResponse.json({ error: 'Some saved questions are no longer eligible. Refresh the library to review the selection.' }, { status: 409 });
            if (question.exam !== exam) return NextResponse.json({ error: 'A saved question has a different examination source.' }, { status: 400 });
            const movedFromGeography = scope.subjectId === 'subject:geography'
              && geomorphicReviewPlacements.get(id)?.scope === 'prelims';
            const movedFromCseGs = preparationExam === 'CSE' && wasCseGsPlacementSubject(id, scope.subjectId);
            const movedFromPdfGeography = wasPdfGeographyPlacementSubject(id, scope.subjectId);
            if (preparationExam && !preparationSubjectIds.get(scope.subjectId)?.has(id) && !movedFromGeography && !movedFromCseGs && !movedFromPdfGeography) {
              return NextResponse.json({ error: 'A saved question does not belong to this preparation subject.' }, { status: 400 });
            }
            if (liveIds && !liveIds.has(id)) restoredMembership = true;
          }
        }
      }
    }
    const frozenById=new Map(frozenScopes.map(scope=>[scope.id,scope]));
    const pathExams = new Map<string, Set<PyqExam>>();
    const legacyPathExams = new Map<string, Set<PyqExam>>();

    if (strict && (!Array.isArray(input.paths) || !input.paths.length)) {
      return NextResponse.json({ error: "Choose at least one subtopic and examination source." }, { status: 400 });
    }
    if (Array.isArray(input.paths)) {
      for (const candidate of input.paths as unknown[]) {
        if (!isRecord(candidate) || typeof candidate.subtopicId !== "string" || !Array.isArray(candidate.exams)) {
          if (strict) return NextResponse.json({ error: "Choose valid subtopic paths and examination sources." }, { status: 400 });
          continue;
        }
        const frozen=frozenById.get(candidate.subtopicId);
        if(input.frozenScopes!==undefined&&!frozen)return NextResponse.json({error:'Every saved path requires exact question membership.'},{status:400});
        if(frozen) {
          if(!candidate.exams.length||candidate.exams.some(exam=>!isExactExam(exam)||!frozen.questionIdsByExam[exam].length))return NextResponse.json({error:'Choose valid examination sources for the saved scope.'},{status:400});
          const sources=pathExams.get(frozen.id)||new Set<PyqExam>();
          for(const exam of candidate.exams as PyqExam[])sources.add(exam);
          pathExams.set(frozen.id,sources);continue;
        }
        const scopeId=input.version===4&&input.taxonomyVersion!==inventory.taxonomyVersion?(inventory.legacyRestoreAliases?.[candidate.subtopicId]||candidate.subtopicId):candidate.subtopicId;
        if (scopeId.startsWith('thematic-history:')) {
          return NextResponse.json({ error: 'Historical topics require an exact saved selection.' }, { status: 400 });
        }
        const historicalIds = inventory.legacyQuestionSets[scopeId];
        const isHistoricalPath = Boolean(historicalIds);
        const resolvedIds = isHistoricalPath ? [] : resolveSubtopics(scopeId, subtopics, inventory.legacyAliases, !strict);
        const nodes = resolvedIds.map((id) => subtopics.get(id)!);
        const historicalQuestions = isHistoricalPath
          ? pyqQuestions.filter((question) => historicalIds.includes(question.id))
          : [];
        if ((!nodes.length && !historicalQuestions.length) || nodes.some((node) => !allowedSubjects.has(node.subjectId)) || (historicalQuestions.length && !allowedSubjects.has("subject:geography"))) {
          if (strict) return NextResponse.json({ error: "Every subtopic must belong to a selected subject." }, { status: 400 });
          continue;
        }
        if (strict && (!candidate.exams.length || candidate.exams.some((exam: unknown) => !isExactExam(exam)))) {
          return NextResponse.json({ error: "Choose valid examination sources for every subtopic." }, { status: 400 });
        }
        if (isHistoricalPath) {
          const exams = legacyPathExams.get(scopeId) || new Set<PyqExam>();
          for (const exam of candidate.exams as unknown[]) {
            if (!isExactExam(exam)) continue;
            if (!historicalQuestions.some((question) => question.exam === exam)) {
              if (strict) return NextResponse.json({ error: "An examination source has no questions for its selected historical subtopic." }, { status: 400 });
              continue;
            }
            exams.add(exam);
          }
          if (exams.size) legacyPathExams.set(scopeId, exams);
        }
        for (const node of nodes) {
          if (strict && candidate.exams.some((exam) => node.examCounts[exam as PyqExam] === 0)) {
            return NextResponse.json({ error: "An examination source has no questions for its selected subtopic." }, { status: 400 });
          }
          const exams = pathExams.get(node.id) || new Set<PyqExam>();
          candidate.exams.forEach((exam: unknown) => {
            if (isPyqExam(exam)) {
              const normalized = exam.toUpperCase() as PyqExam;
              if (node.examCounts[normalized] > 0) exams.add(normalized);
            }
          });
          if (exams.size) pathExams.set(node.id, exams);
        }
      }
    }

    if (!subjectIds.length || (!pathExams.size && !legacyPathExams.size)) {
      return NextResponse.json({ error: "Choose at least one subject and subtopic." }, { status: 400 });
    }
    if(frozenScopes.some(scope=>!pathExams.has(scope.id)))return NextResponse.json({error:'Saved memberships must match the selected paths.'},{status:400});

    const selectedIds=new Set<string>();
    if(input.version===4)for(const [id,exams]of pathExams)for(const exam of exams)for(const questionId of (frozenById.get(id)?.questionIdsByExam[exam]||subtopics.get(id)?.questionIdsByExam?.[exam]||[]))selectedIds.add(questionId);
    eligible = questionPool.filter((question) => {
      if (preparationIds && !preparationIds.has(question.id)) return false;
      if (selectedYearsByExam && !(selectedYearsByExam[question.exam] || []).includes(question.year)) return false;
      if(input.version===3&&!legacySnapshotQuestionIds.has(question.id))return false;
      const path = getLegacyQuestionPath(question);
      if (input.version===4?selectedIds.has(question.id):Boolean(path&&pathExams.get(path.subtopicId)?.has(question.exam))) return true;
      return [...legacyPathExams].some(([legacyId, exams]) => exams.has(question.exam) && inventory.legacyQuestionSets[legacyId].includes(question.id));
    });

    const paths: PracticePathSelection[] = [...pathExams.entries(), ...legacyPathExams.entries()].map(([subtopicId, exams]) => ({
      subtopicId,
      exams: PYQ_EXAMS.filter((exam) => exams.has(exam)),
    }));
    const selection: Omit<PracticeRecipeV2, "version"> = { subjectIds, paths, count: requestedCount, order };
    const durationMinutes = typeof input.durationMinutes === "number" ? input.durationMinutes : null;
    if (input.version === 4) {
      const taxonomyVersion = frozenScopes.length && typeof input.taxonomyVersion === 'string'
        ? input.taxonomyVersion : inventory.taxonomyVersion;
      recipe = {
        ...selection,
        version: 4,
        durationMinutes,
        taxonomyVersion,
        ...(preparationExam ? { preparationExam } : {}),
        ...(sourceExam ? { sourceExam } : {}),
        ...(input.frozenScopes !== undefined ? { frozenScopes } : {}),
        ...(selectedYearsByExam ? { yearsByExam: selectedYearsByExam } : {}),
      };
    } else if (input.version === 3) {
      recipe = { ...selection, version: 3, durationMinutes };
    } else {
      recipe = { ...selection, version: 2 };
    }
  } else {
    if (!isPyqExam(input.exam)) return NextResponse.json({ error: "Choose a valid examination." }, { status: 400 });
    const exam = input.exam.toUpperCase() as PyqExam;
    const all = getExamQuestions(exam);
    const availableYears = [...new Set(all.map((question) => question.year))].sort((a, b) => a - b);
    const yearFrom = Number(input.yearFrom) || availableYears[0];
    const yearTo = Number(input.yearTo) || availableYears.at(-1)!;
    const taxonomyIds = Array.isArray(input.taxonomyIds) ? [...new Set(input.taxonomyIds.filter((value): value is string => typeof value === "string"))] : [];
    const inventory = getSubjectPracticeInventory(false);
    const subtopics = new Map(inventory.nodes.filter((node) => node.kind === "subtopic").map((node) => [node.id, node]));
    const selectedIds = new Set(taxonomyIds.flatMap((id) => resolveSubtopics(id, subtopics, inventory.legacyAliases, true)));
    eligible = getExamQuestions(exam, yearFrom, yearTo).filter((question) => {
      if (!taxonomyIds.length) return true;
      const path = getLegacyQuestionPath(question);
      return Boolean(path && selectedIds.has(path.subtopicId));
    });
    recipe = { exam, yearFrom, yearTo, taxonomyIds, count: requestedCount, order };
  }

  const matchingCount = customMatchingCount ?? eligible.length;
  if (!matchingCount) return NextResponse.json({ error: "No PYQs match this selection." }, { status: 409 });
  if (requestedCount !== "all" && requestedCount > matchingCount) {
    return NextResponse.json({ error: "Only " + matchingCount + " PYQs are available for this selection.", available: matchingCount }, { status: 409 });
  }
  if (input.version !== 6) {
    eligible.sort(compareNewest);
    if (order === "shuffle") eligible = seededShuffle(eligible, id);
    if (requestedCount !== "all") eligible = eligible.slice(0, requestedCount);
  }

  const selectedPreparation = 'version' in recipe && (recipe.version === 6 || recipe.version === 4) ? recipe.preparationExam : undefined;
  const selectedInventory = selectedPreparation ? getPreparationInventory(selectedPreparation) : undefined;
  const paperKeys = 'version' in recipe && recipe.version === 5 ? recipe.paperKeys : undefined;
  const ndaGatKeys = paperKeys?.filter(key => reviewedNdaGatPaperKeys.has(key));
  const ndaGatQuestionIds = ndaGatKeys?.length
    ? new Set(resolvePaperKeys(ndaGatKeys).map(question => question.id)) : undefined;
  const ndaGatInventory = ndaGatQuestionIds?.size ? getPreparationInventory('NDA') : undefined;
  const csePaperInventory = paperKeys?.length && eligible.some(question => question.exam === 'CSE')
    ? getPreparationInventory('CSE') : undefined;
  const reviewedCsePaper = csePaperInventory && eligible.some(question =>
    question.exam === 'CSE' && reviewedThematicClassification(question));
  const singlePaperInventory = paperKeys?.length === 1
    ? ndaGatInventory ?? (reviewedCsePaper ? csePaperInventory : undefined) : undefined;
  const classificationInventory = selectedInventory ?? singlePaperInventory;
  const taxonomyVersion = selectedInventory && 'version' in recipe && (recipe.version === 6 || recipe.version === 4)
    ? recipe.taxonomyVersion : classificationInventory?.taxonomyVersion;
  const classificationRevision = classificationInventory && taxonomyVersion === classificationInventory.taxonomyVersion && !restoredMembership
    ? thematicClassificationRevision(classificationInventory) : undefined;
  const resolvePath = preparationPathResolver(selectedInventory);
  const resolveCsePaperPath = csePaperInventory && preparationPathResolver(csePaperInventory);
  const resolveNdaGatPath = ndaGatInventory && preparationPathResolver(ndaGatInventory);
  const scopeByQuestion = new Map(topicAllocations?.flatMap(allocation => allocation.questionIds.map(questionId => [questionId, allocation.scopeId] as const)));
  const questions: PracticeQuestion[] = eligible.map((question) => {
    const scopeId = scopeByQuestion.get(question.id);
    const selection = 'version' in recipe && recipe.version === 6 && scopeId
      ? { viewId: recipe.viewId, scopeIds: [scopeId] }
      : 'version' in recipe && recipe.version === 4 && !recipe.frozenScopes?.some(scope => scope.id.startsWith('draft:') && scope.questionIdsByExam[question.exam].includes(question.id))
        ? { scopeIds: recipe.paths.filter(item => item.exams.includes(question.exam)).map(item => item.subtopicId) }
        : undefined;
    const isReviewedNdaGatQuestion = ndaGatQuestionIds?.has(question.id);
    const sourceSection = isReviewedNdaGatQuestion ? nda2018IGatSection(question.id) : undefined;
    const ndaGatPrimary = ndaGatInventory && isReviewedNdaGatQuestion
      ? reviewedThematicLeaves(ndaGatInventory, question.id).filter(row => row.role === 'primary' && row.viewId !== 'nda-maths') : [];
    // A native GAT badge follows the closest GAT view when the reviewed concept fits two of them.
    const preferredGatView = sourceSection ? `nda-${sourceSection}`
      : question.questionNumber <= 50 ? 'nda-english' : question.questionNumber <= 100 ? 'nda-science' : 'nda-gs';
    const ndaGatView = ndaGatPrimary.find(row => row.viewId === preferredGatView)?.viewId ?? ndaGatPrimary[0]?.viewId;
    const path = sourceExam === 'CAPF' ? getCapfSourceQuestionPath(question, selection?.scopeIds)
      : question.exam === 'CSE' && resolveCsePaperPath
        ? resolveCsePaperPath(question, isCseCsat(question) ? { viewId: 'cse-csat' } : undefined)
        : resolveNdaGatPath && ndaGatView ? resolveNdaGatPath(question, { viewId: ndaGatView }) : resolvePath(question, selection);
    const reviewStatus = questionReview(question.id)?.status;
    const answerKeyStatus = paperExclusionStatus(question.id)
      ?? (reviewStatus === 'official-provisional' || reviewStatus === 'reasoned-verified' ? reviewStatus : undefined);
    const classification = classificationRevision || isReviewedNdaGatQuestion || (csePaperInventory && question.exam === 'CSE')
      ? reviewedThematicClassification(question) : undefined;
    return {
      id: question.id,
      exam: question.exam,
      year: question.year,
      paper: question.paper,
      ...(question.sourcePaperName ? { sourcePaperName: question.sourcePaperName } : {}),
      ...(sourceSection
        ? { sourceSection: NDA_GAT_PAPER_SECTIONS[sourceSection], sourceMarking: { positive: 4, negative: 4 / 3 } }
        : question.sourceMarking ? { sourceMarking: question.sourceMarking } : {}),
      questionNumber: question.questionNumber,
      subject: path?.subject || question.subject,
      ...(path?.subject && path.subject !== question.subject ? { sourceSubject: question.subject } : {}),
      section: path?.head || question.taxonomyHead || undefined,
      topic: path?.topic || question.taxonomyChapter || question.topic,
      subtopic: path?.subtopic || question.taxonomySubtopic || question.subtopic,
      promptLines: question.promptLines,
      ...(question.sharedContext?{sharedContext:question.sharedContext}:{}),
      ...(question.underlined?.length?{underlined:question.underlined}:{}),
      ...(question.boldItalic?.length ? { boldItalic: question.boldItalic } : {}),
      ...(question.codeColumns?.length ? { codeColumns: question.codeColumns } : {}),
      options: question.options,
      sourceTextHash: question.sourceTextHash,
      contentRevision: questionContentRevision(question.id),
      ...(classification ? { classification } : {}),
      ...(answerKeyStatus ? {answerKeyStatus} : {}),
      ...practiceQuestionMedia(question),
    };
  });
  const snapshot: PracticeSnapshot = {
    id, contentVersion: "pyq-2026-10-physical-v1.2", createdAt: new Date().toISOString(), recipe, matchingCount, questions,
    ...(taxonomyVersion ? { taxonomyVersion } : {}), ...(classificationRevision ? { classificationRevision } : {}),
    ...(topicAllocations ? { topicAllocations } : {}),
  };
  return NextResponse.json(snapshot, { status: 201 });
}
