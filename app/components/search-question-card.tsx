'use client';

import Link from 'next/link';
import { useState, useSyncExternalStore } from 'react';
import type { PyqSearchResult } from '../../lib/pyq-search';
import { MathText } from './math-text';
import { PracticePromptView } from './practice-prompt-view';

type CheckResult = {
  disposition: 'scored' | 'excluded';
  correct: boolean | null;
  correctAnswer: string | null;
  correctAnswers?: string[];
};

const subscribe = () => () => {};
const clientReady = () => true;
const serverReady = () => false;

export function SearchQuestionCard({ question }: { question: PyqSearchResult }) {
  const [selected, setSelected] = useState('');
  const [result, setResult] = useState<CheckResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const ready = useSyncExternalStore(subscribe, clientReady, serverReady);

  const { syllabus } = question;
  const target = question.exam === 'CAPF' ? 'CSE' : question.exam;
  const accepted = result?.correctAnswers ?? (result?.correctAnswer ? [result.correctAnswer] : []);
  const excluded = result?.disposition === 'excluded';
  const status = loading ? 'Checking answer.' : excluded ? 'Excluded from scoring.'
    : result?.correct === true ? 'Correct.' : result ? `Incorrect. Correct answer: ${accepted.join(' or ')}.` : '';

  async function check(option: string) {
    if (loading || result) return;
    setSelected(option);
    setLoading(true);
    setError('');
    try {
      const response = await fetch('/api/practice/check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ questionId: question.id, selectedOption: option, contentRevision: question.contentRevision }),
      });
      if (!response.ok) throw new Error('Answer check failed.');
      setResult(await response.json() as CheckResult);
    } catch {
      setSelected('');
      setError('Could not check this answer. Choose an option to try again.');
    } finally {
      setLoading(false);
    }
  }

  return <article className="pyq-search-card">
    <header>
      <span>{question.exam} {question.year} · {question.paper} · Q{question.questionNumber}</span>
      {syllabus ? (
        <Link
          className="pyq-search-syllabus"
          href={`/prepare/${target}?scope=${encodeURIComponent(syllabus.scopeId)}`}
          aria-label={`Open ${syllabus.subtopic} in the ${target} syllabus`}
          prefetch={false}
        >
          <small className="pyq-search-wide-path">Syllabus location</small>
          <strong className="pyq-search-wide-path">{syllabus.subject} → {syllabus.head} → {syllabus.chapter} → {syllabus.subtopic}</strong>
          <strong className="pyq-search-short-path">{syllabus.subject} · {syllabus.subtopic}</strong>
        </Link>
      ) : <small>{question.subject} · {question.topic}</small>}
    </header>
    <PracticePromptView questionId={question.id} promptLines={question.promptLines} options={question.options} figure={question.figure} className="pyq-search-prompt" interactive />
    <div className="pyq-search-options" role="group" aria-label={`Answer question ${question.questionNumber}`}>
      {Object.entries(question.options).map(([letter, option]) => {
        const isSelected = selected === letter;
        const isCorrect = accepted.includes(letter);
        const feedback = isSelected && excluded ? { state: 'is-excluded', label: 'Excluded from scoring' }
          : isCorrect ? { state: 'is-correct', label: isSelected ? 'Correct' : 'Correct answer' }
          : isSelected && result ? { state: 'is-incorrect', label: 'Incorrect' }
          : isSelected ? { state: 'is-selected', label: 'Checking…' } : null;
        return (
          <button
            type="button"
            aria-pressed={isSelected}
            aria-label={`${letter}: ${option}`}
            aria-disabled={loading || Boolean(result)}
            className={feedback?.state}
            disabled={!ready}
            key={letter}
            onClick={event => {
              event.currentTarget.focus({ preventScroll: true });
              void check(letter);
            }}
          >
            <strong>{letter}</strong>
            <span><MathText value={option} />{feedback && <small className="pyq-option-feedback">{feedback.label}</small>}</span>
          </button>
        );
      })}
    </div>
    <span className="pyq-announce-only" role="status">{status}</span>
    {error && <p className="pyq-search-answer-status is-error" role="alert">{error}</p>}
  </article>;
}
