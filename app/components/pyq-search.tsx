import Link from 'next/link';
import type { CSSProperties } from 'react';
import { searchPyqs } from '../../lib/pyq-search';
import { PYQ_EXAMS, PYQ_EXAM_COLORS, type PyqExam } from '../../lib/pyq-exams';
import { SearchQuestionCard } from './search-question-card';
import './pyq-search-results.css';

const formatCount = new Intl.NumberFormat('en-IN');

function searchUrl(query: string, exam?: PyqExam, page = 1) {
  const params = new URLSearchParams({ q: query });
  if (exam) params.set('exam', exam);
  if (page > 1) params.set('page', String(page));
  return `/?${params}`;
}

export function PyqSearch({ query, exam, page }: { query: string; exam?: string; page?: string }) {
  const search = searchPyqs(query, { exam, page });
  const allTotal = Object.values(search.counts).reduce((sum, count) => sum + count, 0);
  const filters = [
    { label: 'All', count: allTotal, exam: undefined },
    ...PYQ_EXAMS.map(source => ({ label: source, count: search.counts[source], exam: source })),
  ];
  const summary = search.total
    ? `${formatCount.format(search.total)} matching MCQ${search.total === 1 ? '' : 's'}`
    : search.exam && allTotal
      ? `No ${search.exam} questions match this search.`
      : 'No reviewed MCQs match this term.';

  return (
    <section className="pyq-search" aria-label="PYQ search results">
      <div className="pyq-search-results">
        <header className="pyq-search-heading">
          <h1>Results for “{search.query}”</h1>
          <p className="pyq-search-summary" role="status">
            {summary}{search.pageCount > 1 && ` · Showing ${formatCount.format(search.offset + 1)}–${formatCount.format(search.offset + search.results.length)}`}
          </p>
        </header>
        {allTotal > 0 && (
          <nav className="pyq-search-filters" aria-label="Filter by exam">
            {filters.map(filter => (
              <Link key={filter.label} href={searchUrl(search.query, filter.exam)} prefetch={false}
                aria-current={filter.exam === search.exam ? 'true' : undefined}
                aria-label={`${filter.label}, ${formatCount.format(filter.count)} matching MCQ${filter.count === 1 ? '' : 's'}`}
                style={{ '--exam-color': filter.exam ? PYQ_EXAM_COLORS[filter.exam] : 'var(--accent)' } as CSSProperties}>
                {filter.exam && <i aria-hidden="true" />}
                <strong>{filter.label}</strong>
                <span>{formatCount.format(filter.count)}</span>
              </Link>
            ))}
          </nav>
        )}
        {PYQ_EXAMS.map(source => {
          const questions = search.results.filter(question => question.exam === source);
          if (!questions.length) return null;
          return (
            <section className="pyq-search-exam-group" aria-labelledby={`search-${source}`} key={source}
              style={{ '--exam-color': PYQ_EXAM_COLORS[source] } as CSSProperties}>
              <header>
                <i aria-hidden="true" /><h2 id={`search-${source}`}>{source}</h2>
              </header>
              <div className="pyq-search-exam-cards">
                {questions.map(question => <SearchQuestionCard question={question} key={question.id} />)}
              </div>
            </section>
          );
        })}
        {search.pageCount > 1 && (
          <nav className="pyq-search-pages" aria-label="Search pages">
            {search.page > 1 && (
              <Link href={searchUrl(search.query, search.exam, search.page - 1)} rel="prev" prefetch={false}>
                <span aria-hidden="true">←</span> Previous
              </Link>
            )}
            <p>Page {formatCount.format(search.page)} of {formatCount.format(search.pageCount)}</p>
            {search.page < search.pageCount && (
              <Link href={searchUrl(search.query, search.exam, search.page + 1)} rel="next" prefetch={false}>
                Next <span aria-hidden="true">→</span>
              </Link>
            )}
          </nav>
        )}
      </div>
    </section>
  );
}
