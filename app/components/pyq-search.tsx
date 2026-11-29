import type {CSSProperties} from 'react';
import Link from 'next/link';
import { searchPyqs } from '../../lib/pyq-search';
import { PYQ_EXAMS, PYQ_EXAM_COLORS, type PyqExam } from '../../lib/pyq-exams';
import {SearchQuestionCard} from './search-question-card';

const formatCount = (count: number) => count.toLocaleString('en-IN');

function searchHref(query: string, exam?: PyqExam, page = 1) {
  const params = new URLSearchParams({ q: query });
  if (exam) params.set('exam', exam);
  if (page > 1) params.set('page', String(page));
  return '/?' + params.toString();
}

export function PyqSearch({ query, exam, page }: { query: string; exam?: PyqExam; page: number }) {
  const search = searchPyqs(query, { exam, page });
  const sources = [undefined, ...PYQ_EXAMS];
  const groups = PYQ_EXAMS.map(source => ({
    source,
    questions: search.results.filter(question => question.exam === source),
  })).filter(group => group.questions.length);

  return <section className="pyq-search" aria-labelledby="pyq-search-title">
    <div className="pyq-search-results">
      <div className="pyq-search-heading">
        <div>
          <h1 id="pyq-search-title">“{search.query}” in PYQs</h1>
          <p className="pyq-search-summary" aria-live="polite" aria-atomic="true">
            {search.total > 0
              ? `${formatCount(search.total)} matching MCQ${search.total === 1 ? '' : 's'}`
              : exam ? `No ${exam} MCQs match this term.` : 'No reviewed MCQs match this term.'}
            {search.pageCount > 1 && <> · Showing {formatCount(search.offset + 1)}–{formatCount(search.offset + search.results.length)}</>}
          </p>
        </div>
      </div>

      {search.totalMatches > 0 && (
        <nav className="pyq-search-exam-summary" aria-label="Filter search results by exam">
          {sources.map(source => (
            <Link
              key={source ?? 'all'}
              href={searchHref(search.query, source)}
              prefetch={false}
              aria-current={source === exam ? 'page' : undefined}
              style={{ '--exam-color': source ? PYQ_EXAM_COLORS[source] : 'var(--accent)' } as CSSProperties}
            >
              <strong>{source ?? 'All'}</strong>
              <b>{formatCount(source ? search.counts[source] : search.totalMatches)}</b>
            </Link>
          ))}
        </nav>
      )}

      {groups.map(({ source, questions }) => (
        <section
          className="pyq-search-exam-group"
          aria-labelledby={`search-${source}`}
          key={source}
          style={{ '--exam-color': PYQ_EXAM_COLORS[source] } as CSSProperties}
        >
          <header><div><i aria-hidden="true" /><h2 id={`search-${source}`}>{source}</h2></div></header>
          <div className="pyq-search-exam-cards">
            {questions.map(question => <SearchQuestionCard question={question} key={question.id} />)}
          </div>
        </section>
      ))}

      {search.pageCount > 1 && (
        <nav className="pyq-search-pagination" aria-label="Search result pages">
          {search.page > 1 && <Link href={searchHref(search.query, exam, search.page - 1)} prefetch={false} rel="prev">Previous</Link>}
          <span>Page {search.page} of {search.pageCount}</span>
          {search.page < search.pageCount && <Link href={searchHref(search.query, exam, search.page + 1)} prefetch={false} rel="next">Next</Link>}
        </nav>
      )}
    </div>
  </section>;
}
