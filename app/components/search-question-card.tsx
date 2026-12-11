'use client';

import Link from 'next/link';
import { useState } from 'react';
import { feedbackAnswerOptions } from '../../lib/answer-options';
import { formatPracticePrompt } from '../../lib/practice-prompt';
import type { PyqSearchResult, SearchSyllabus } from '../../lib/pyq-search';
import { useHydrated } from '../../lib/use-hydrated';
import { MathText } from './math-text';
import { PracticeOptionContent } from './practice-option-content';
import { PracticePromptView } from './practice-prompt-view';
import './search-question-card.css';

type CheckResult = {
  disposition: 'scored' | 'excluded';
  correct: boolean | null;
  correctAnswer: string | null;
  correctAnswers?: string[];
  explanation: string | null;
  exclusionReason?: string;
};

function syllabusHref({ target, scopeId, view }: SearchSyllabus) {
  const query = new URLSearchParams({ scope: scopeId });
  if (view) query.set('view', view);
  return (target === 'CAPF' ? '/exams/' : '/prepare/') + target + '?' + query.toString();
}

export function SearchQuestionCard({ question }: { question: PyqSearchResult }) {
  const [selected, setSelected] = useState('');
  const [result, setResult] = useState<CheckResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const ready = useHydrated();
  const syllabus = question.syllabus;
  const levels = syllabus
    ? [...new Set([syllabus.subject, syllabus.head, syllabus.chapter, syllabus.subtopic].map(level => level.trim()).filter(Boolean))]
    : [];
  const leaf = levels[levels.length - 1];
  const ancestors = levels.slice(0, -1);
  const location = syllabus && leaf ? syllabusHref(syllabus) : '';
  const source = `${question.exam} ${question.year} · ${question.paper} · Q${question.questionNumber}`;
  const options = Object.entries(question.options);
  const wideOptions = options.some(([letter, value]) => question.optionFigures?.[letter] || value.length > 95);
  const accepted = feedbackAnswerOptions(result ?? undefined);
  const verdict = result?.disposition === 'excluded' ? 'Excluded from scoring'
    : result ? result.correct ? 'Correct' : 'Incorrect' : '';
  const answerLabel = accepted.length === 1 ? 'Correct answer' : 'Accepted answers';

  async function check(option: string) {
    if (loading || result) return;
    setSelected(option);
    setLoading(true);
    setError('');
    try {
      const response = await fetch('/api/practice/check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          questionId: question.id,
          selectedOption: option,
          contentRevision: question.contentRevision,
        }),
      });
      const data = await response.json() as CheckResult & { error?: string };
      if (!response.ok) throw new Error(data.error || 'The answer could not be checked.');
      setResult(data);
    } catch (reason) {
      setSelected('');
      setError(reason instanceof Error ? reason.message : 'The answer could not be checked.');
    } finally {
      setLoading(false);
    }
  }

  function optionState(letter: string) {
    if (!result) return selected === letter ? 'is-selected' : '';
    if (result.disposition === 'excluded') return selected === letter ? 'is-excluded' : '';
    if (accepted.includes(letter)) return 'is-correct';
    return letter === selected ? 'is-incorrect' : '';
  }

  return <article className="pyq-search-card">
    <header className="pyq-search-card-header">
      {question.detailsPath
        ? <Link className="pyq-search-source" href={question.detailsPath} aria-label={`Original source for ${source}`} prefetch={false}>
          {source}<span aria-hidden="true">↗</span>
        </Link>
        : <span className="pyq-search-source">{source}</span>}
    </header>

    <PracticePromptView
      blocks={formatPracticePrompt(question.promptLines, { options: question.options, sharedContext: question.sharedContext })}
      className="pyq-search-prompt"
      figure={question.figure}
      underlined={question.underlined}
      boldItalic={question.boldItalic}
      codeColumns={question.codeColumns}
      interactive
    />
    <div className="pyq-search-options" data-wide={wideOptions || undefined} role="radiogroup" aria-label={`Answer question ${question.questionNumber}`}>
      {options.map(([letter, value]) => (
        <button type="button" role="radio" aria-checked={selected === letter} aria-label={`${letter}: ${value}`}
          className={optionState(letter)} disabled={!ready} aria-disabled={loading || !!result} key={letter} onClick={() => void check(letter)}>
          <strong>{letter}</strong>
          <span><PracticeOptionContent value={value} src={question.optionFigures?.[letter]} /></span>
        </button>
      ))}
    </div>

    <div className="pyq-search-feedback" role="status" aria-atomic="true"
      data-verdict={result?.disposition === 'excluded' ? 'excluded' : result ? result.correct ? 'correct' : 'incorrect' : undefined}>
      {loading && 'Checking…'}
      {result && <>
        <div className="pyq-search-feedback-heading">
          <strong>{verdict}</strong>{' '}
          {accepted.length > 0 && <span>{answerLabel} <b>{accepted.join(' / ')}</b></span>}
        </div>
        {result.disposition === 'excluded'
          ? result.exclusionReason && <p>{result.exclusionReason}</p>
          : result.explanation && <p><MathText value={result.explanation} /></p>}
      </>}
    </div>
    {error && <p className="pyq-search-error" role="alert">{error} Select an option to try again.</p>}

    {location ? <Link className="pyq-search-syllabus" href={location} aria-label={`Open ${leaf} in the ${syllabus?.target} syllabus`} prefetch={false}>
      <span className="pyq-search-syllabus-copy">
        <small>Syllabus location</small>
        <strong>{leaf}</strong>
        {ancestors.length > 0 && <span className="pyq-search-ancestors">
          {ancestors.map((level, index) => <span key={level}>
            {index > 0 && <span aria-hidden="true">›</span>}{level}
          </span>)}
        </span>}
      </span>
      <span className="pyq-search-syllabus-arrow" aria-hidden="true">›</span>
    </Link> : <p className="pyq-search-topic">{[question.subject, question.topic].filter(Boolean).join(' · ')}</p>}
    {question.additionalSyllabuses?.length ? <details className="pyq-search-other-syllabuses">
      <summary>More syllabus locations</summary>
      <ul>{question.additionalSyllabuses.map(link =>
        <li key={link.target + '/' + (link.view ?? '') + '/' + link.scopeId}>
          <Link href={syllabusHref(link)} prefetch={false}>
            {link.target} · {link.subtopic}
          </Link>
        </li>
      )}</ul>
    </details> : null}
  </article>;
}
