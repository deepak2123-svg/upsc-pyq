import { getQuestionPath, historicalPyqQuestions, type PyqQuestion } from './pyq-catalog';
import { questionContentRevision, questionEligible } from './question-review';
import { PYQ_EXAMS, type PyqExam } from './pyq-exams';
import { geomorphicReviewPlacements } from './geomorphic-review-placements';
import { questionDisplayPrompt } from './question-display';

export type PyqSearchResult = Pick<PyqQuestion, 'id' | 'exam' | 'year' | 'paper' | 'questionNumber' | 'subject' | 'topic' | 'subtopic' | 'promptLines' | 'options'> & {
  contentRevision: number;
  figure?: { src: string; alt: string };
  syllabus: { subject: string; head: string; chapter: string; subtopic: string; scopeId: string } | null;
};

const pageSize = 20;
const normalize = (value: string) => value.toLocaleLowerCase('en-IN').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();

function buildSearchIndex() {
  return historicalPyqQuestions
    .filter(question => questionEligible(question.id) && geomorphicReviewPlacements.get(question.id)?.scope !== 'original-paper-only')
    .map(question => {
      const { lines } = questionDisplayPrompt(question.id, question.promptLines);
      const searchablePrompt = lines === question.promptLines ? lines : [...lines, ...question.promptLines];
      return {
        question,
        prompt: normalize(searchablePrompt.join(' ')),
        options: normalize(Object.values(question.options).join(' ')),
        metadata: normalize(`${question.exam} ${question.year} ${question.paper} question ${question.questionNumber} ${question.subject} ${question.topic} ${question.subtopic}`),
      };
    });
}

let searchIndex: ReturnType<typeof buildSearchIndex> | undefined;

export function searchPyqs(rawQuery: string, { exam, page = 1 }: { exam?: PyqExam; page?: number } = {}) {
  const displayQuery = rawQuery.trim().slice(0, 160);
  const query = normalize(displayQuery);
  const terms = query.split(' ').filter(Boolean);
  const counts = Object.fromEntries(PYQ_EXAMS.map(source => [source, 0])) as Record<PyqExam, number>;
  const matches: { question: PyqQuestion; score: number }[] = [];
  let totalMatches = 0;

  if (terms.length) {
    searchIndex ??= buildSearchIndex();
    for (const { question, prompt, options, metadata } of searchIndex) {
      const searchable = `${prompt} ${options} ${metadata}`;
      if (!terms.every(term => searchable.includes(term))) continue;
      counts[question.exam]++;
      totalMatches++;
      if (exam && question.exam !== exam) continue;
      const score = (prompt.includes(query) ? 12 : 0) + (options.includes(query) ? 8 : 0) + (metadata.includes(query) ? 6 : 0)
        + terms.reduce((sum, term) => sum + (prompt.includes(term) ? 3 : 0) + (metadata.includes(term) ? 2 : 0) + (options.includes(term) ? 1 : 0), 0);
      matches.push({ question, score });
    }
  }

  matches.sort((a, b) => b.question.year - a.question.year
    || b.question.paper.localeCompare(a.question.paper, undefined, { numeric: true })
    || b.score - a.score
    || a.question.questionNumber - b.question.questionNumber
    || a.question.id.localeCompare(b.question.id));

  const total = matches.length;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const currentPage = Number.isSafeInteger(page) ? Math.min(Math.max(1, page), pageCount) : 1;
  const offset = (currentPage - 1) * pageSize;
  const results = matches.slice(offset, offset + pageSize).map(({ question }): PyqSearchResult => {
    const path = getQuestionPath(question);
    const { id, exam, year, paper, questionNumber, subject, topic, subtopic, promptLines, options } = question;
    return {
      id, exam, year, paper, questionNumber, subject, topic, subtopic, promptLines, options,
      contentRevision: questionContentRevision(id),
      figure: question.requiresFigure && question.figureKey ? {
        src: question.figureKey,
        alt: question.figureAlt || 'Original figure supplied with this question',
      } : undefined,
      syllabus: path ? { subject: path.subject, head: path.head, chapter: path.topic, subtopic: path.subtopic, scopeId: path.subtopicId } : null,
    };
  });

  return { query: displayQuery, total, totalMatches, counts, page: currentPage, pageCount, offset, results };
}
