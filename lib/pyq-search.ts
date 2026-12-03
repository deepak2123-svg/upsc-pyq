import { historicalPyqQuestions, type PyqQuestion } from './pyq-catalog';
import { questionContentRevision, questionEligible } from './question-review';
import { PYQ_EXAMS, type PyqExam } from './pyq-exams';
import { geomorphicReviewPlacements } from './geomorphic-review-placements';
import {getPreparationInventory, preparationPathResolver} from './preparation-catalog';
import { isPreparationExam, type PreparationExam } from './preparation-exams';
import {isReviewedCapfPaperQuestion,isReviewedCsePaperQuestion} from './paper-practice-catalog';
import {practiceQuestionMedia} from './practice-question-media';
import type {PracticeQuestion} from './practice-types';

export type PyqSearchResult = Pick<PyqQuestion,'id'|'exam'|'year'|'paper'|'questionNumber'|'subject'|'topic'|'promptLines'|'options'|'sharedContext'|'underlined'>
  & Pick<PracticeQuestion,'figure'|'optionFigures'> & {
    detailsPath?: string;
    contentRevision: number;
    syllabus: {
      subject: string;
      head: string;
      chapter: string;
      subtopic: string;
      scopeId: string;
      target: PreparationExam;
      view: string;
    } | null;
  };

const PAGE_SIZE = 20;
const normalize=(value:string)=>value.toLocaleLowerCase('en-IN').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/\s+/g,' ').trim();

function preparationTarget(exam: PyqExam): PreparationExam {
  return isPreparationExam(exam) ? exam : 'CSE';
}

export function searchPyqs(rawQuery: string, filters: { exam?: string; page?: string } = {}) {
  const displayQuery = rawQuery.trim().slice(0, 160);
  const query = normalize(displayQuery).slice(0, 160);
  const terms = query.split(' ').filter(Boolean);
  const exam = PYQ_EXAMS.find(source => source === filters.exam?.toUpperCase());
  const counts: Record<PyqExam, number> = { CSE: 0, CAPF: 0, CDS: 0, NDA: 0 };
  const matches: { question: PyqQuestion; score: number }[] = [];

  if (terms.length) for (const question of historicalPyqQuestions) {
    if (!questionEligible(question.id) || geomorphicReviewPlacements.get(question.id)?.scope === 'original-paper-only') continue;
    const prompt = normalize(question.promptLines.join(' '));
    const options = normalize(Object.values(question.options).join(' '));
    const metadata = normalize(`${question.exam} ${question.year} ${question.paper} question ${question.questionNumber} ${question.subject} ${question.topic} ${question.subtopic}`);
    const searchable = `${prompt} ${options} ${metadata}`;
    if (!terms.every(term => searchable.includes(term))) continue;
    counts[question.exam]++;
    if (exam && question.exam !== exam) continue;
    const score = (prompt.includes(query) ? 12 : 0) + (options.includes(query) ? 8 : 0) + (metadata.includes(query) ? 6 : 0)
      + terms.reduce((sum, term) => sum + (prompt.includes(term) ? 3 : 0) + (metadata.includes(term) ? 2 : 0) + (options.includes(term) ? 1 : 0), 0);
    matches.push({ question, score });
  }

  matches.sort((a, b) => b.question.year - a.question.year
    || b.question.paper.localeCompare(a.question.paper, undefined, { numeric: true })
    || b.score - a.score
    || a.question.questionNumber - b.question.questionNumber);
  const total = matches.length;
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const requestedPage = Number(filters.page);
  const page = /^[1-9]\d*$/.test(filters.page ?? '') && Number.isSafeInteger(requestedPage)
    ? Math.min(requestedPage, pageCount) : 1;
  const offset = (page - 1) * PAGE_SIZE;
  const pageMatches = matches.slice(offset, offset + PAGE_SIZE);
  const targets = new Set(pageMatches.map(({ question }) => preparationTarget(question.exam)));
  const syllabuses = new Map([...targets].map(target => {
    const inventory = getPreparationInventory(target);
    return [target, {
      resolve: preparationPathResolver(inventory),
      scopes: new Set(inventory.nodes.filter(node => !node.legacyOnly).map(node => node.id)),
      views: inventory.preparationViews,
    }] as const;
  }));

  const results: PyqSearchResult[] = pageMatches.map(({ question }) => {
    const target = preparationTarget(question.exam);
    const syllabus = syllabuses.get(target);
    const path = syllabus?.resolve(question);
    const view = path && syllabus?.views.find(candidate => candidate.subjectIds.includes(path.subjectId));
    return {
      id: question.id,
      exam: question.exam,
      year: question.year,
      paper: question.paper,
      questionNumber: question.questionNumber,
      subject: question.subject,
      topic: question.topic,
      promptLines: question.promptLines,
      options: question.options,
      sharedContext: question.sharedContext,
      underlined: question.underlined,
      ...practiceQuestionMedia(question),
      detailsPath: (isReviewedCsePaperQuestion(question.id) || isReviewedCapfPaperQuestion(question.id)) ? '/pyqs/' + question.exam + '/' + question.year + '/' + question.id : undefined,
      contentRevision: questionContentRevision(question.id),
      syllabus: path && view && syllabus?.scopes.has(path.subtopicId)
        ? { subject: path.subject, head: path.head, chapter: path.topic, subtopic: path.subtopic, scopeId: path.subtopicId, target, view: view.id }
        : null,
    };
  });
  return { query: displayQuery, exam, total, counts, page, pageCount, offset, results };
}
