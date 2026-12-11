"use client";
import {feedbackAnswerLabel} from '../../lib/answer-options';

import { useEffect, useRef, useState } from "react";
import type { AnswerFeedback, PracticeQuestion, PracticeSnapshot } from "../../lib/practice-types";
import { csePaperExclusionLabel } from "../../lib/cse-paper";
import { isPracticeRecipeV3 } from "../../lib/practice-types";
import { formatPracticePrompt } from "../../lib/practice-prompt";
import {printPromptLines} from '../../lib/print-shared-context';
import { PYQ_EXAMS } from "../../lib/pyq-exams";
import { PracticePromptView } from "./practice-prompt-view";
import {PracticeOptionContent} from './practice-option-content';

type PrintPayload = { snapshot: PracticeSnapshot; includeAnswerKey: boolean; paperTitle?: string };
function keyLabel(question: PracticeQuestion, feedback?: AnswerFeedback) {
  if (feedback?.disposition === 'excluded') return question.answerKeyStatus === 'dropped' ? 'Dropped' : 'Excluded';
  const marker = question.answerKeyStatus === 'official-provisional' ? ' †' : question.answerKeyStatus === 'reasoned-verified' ? ' ‡' : '';
  return feedbackAnswerLabel(feedback) + marker;
}

export function PrintPaperClient({ id }: { id: string }) {
  const [payload, setPayload] = useState<PrintPayload | null>();
  const [feedback, setFeedback] = useState<Record<string, AnswerFeedback>>({});
  const [error, setError] = useState("");
  const printed = useRef<string | null>(null);
  const [assetsReadyFor, setAssetsReadyFor] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    async function loadPaper() {
      await Promise.resolve();
      if (controller.signal.aborted) return;
      try {
        const raw = window.sessionStorage.getItem(`upsc-pyq-print:${id}`);
        const parsed = raw ? JSON.parse(raw) as PrintPayload : null;
        if (!parsed?.snapshot || parsed.snapshot.id !== id || !Array.isArray(parsed.snapshot.questions)) throw new Error("This printable paper is no longer available. Return to the builder and export it again.");
        setPayload(parsed);
        if (parsed.includeAnswerKey) {
          const response = await fetch("/api/practice/grade", { signal: controller.signal, method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ questionIds: parsed.snapshot.questions.map((question) => question.id), answers: {}, contentRevisions: Object.fromEntries(parsed.snapshot.questions.map(question => [question.id, question.contentRevision ?? 0])) }) });
          const result = await response.json();
          if (!response.ok || !result.feedback) throw new Error(result.error || "The answer key could not be prepared.");
          if (!controller.signal.aborted) setFeedback(result.feedback);
        }
      } catch (reason) {
        if (controller.signal.aborted) return;
        setError(reason instanceof Error ? reason.message : "This printable paper could not be opened.");
        setPayload(previous => previous ?? null);
      }
    }
    void loadPaper();
    return () => controller.abort();
  }, [id]);

  const keyReady = Boolean(payload && (!payload.includeAnswerKey || payload.snapshot.questions.every((question) => feedback[question.id])));
  useEffect(() => {
    if (!payload || !keyReady || printed.current === payload.snapshot.id) return;
    let cancelled = false;
    const snapshotId = payload.snapshot.id;
    const images = [...document.querySelectorAll<HTMLImageElement>('.print-question img')];
    // A font-only delay is insufficient on a cold CDN: never print a paper
    // until every required original diagram is downloaded AND decoded.
    void Promise.all([document.fonts.ready, ...images.map(image => image.decode())])
      .then(() => {
        if (cancelled) return;
        if (images.some(image => !image.complete || !image.naturalWidth)) throw new Error('Required diagram unavailable');
        setAssetsReadyFor(snapshotId);
        window.requestAnimationFrame(() => {
          if (cancelled || printed.current === snapshotId) return;
          printed.current = snapshotId;
          window.print();
        });
      })
      .catch(() => { if (!cancelled) setError('A required diagram could not be loaded. Reload this paper before printing; an incomplete paper will not be printed.'); });
    return () => { cancelled = true; };
  }, [payload, keyReady]);

  if (payload === undefined) return <main className="print-paper-status">Preparing your paper…</main>;
  if (!payload) return <main className="print-paper-status"><h1>Paper unavailable</h1><p>{error}</p></main>;
  const { snapshot, includeAnswerKey } = payload;
  const singlePaper = 'version' in snapshot.recipe && snapshot.recipe.version === 5 && snapshot.recipe.paperKeys.length === 1;
  const printReady = keyReady && assetsReadyFor === snapshot.id && !error;
  const duration = isPracticeRecipeV3(snapshot.recipe) ? snapshot.recipe.durationMinutes : null;
  const subjects = [...new Set(snapshot.questions.map((question) => question.subject))].join(" + ");
  const coverage = {
    subjects: [...new Set(snapshot.questions.map((question) => question.subject).filter(Boolean))],
    sections: [...new Set(snapshot.questions.map((question) => question.section).filter(Boolean))],
    chapters: [...new Set(snapshot.questions.map((question) => question.topic).filter(Boolean))],
    subparts: [...new Set(snapshot.questions.map((question) => question.subtopic).filter(Boolean))],
  };
  const primaryCoverage = payload.paperTitle || [coverage.subjects.join(" + "), coverage.sections.join(" + "), coverage.chapters.join(" + ")].filter(Boolean).join(" › ");
  const examCounts = Object.fromEntries(PYQ_EXAMS.map((exam) => [exam, snapshot.questions.filter((question) => question.exam === exam).length]));
  const answerKeySplit = Math.ceil(snapshot.questions.length / 2);
  const answerKeyColumns = [snapshot.questions.slice(0, answerKeySplit), snapshot.questions.slice(answerKeySplit)];
  const printedPrompts=printPromptLines(snapshot.questions,singlePaper);

  return <main className="print-paper">
    <div className="print-toolbar"><button type="button" disabled={!printReady} onClick={() => window.print()}>{error ? "Paper not ready" : printReady ? "Print / Save as PDF" : keyReady ? "Preparing diagrams…" : "Preparing answer key…"}</button><span>Choose <strong>Save as PDF</strong> and turn off <strong>Headers and footers</strong> in the print dialog.</span>{error ? <p role="alert">{error} <button type="button" onClick={() => window.location.reload()}>Reload paper</button></p> : null}</div>
    <header className="print-paper-header">
      <div className="print-title-row"><h1>{payload.paperTitle || 'Previous-Year Questions'}</h1></div>
      <table className="print-paper-summary" aria-label="Paper summary"><thead><tr><th>Syllabus</th><th>MCQs</th>{PYQ_EXAMS.map((exam) => <th key={exam}>{exam}</th>)}<th>Time</th></tr></thead><tbody><tr><td><strong>{primaryCoverage || subjects || "Selected syllabus"}</strong>{!payload.paperTitle && coverage.subparts.length ? <small>{coverage.subparts.join(" · ")}</small> : null}</td><td>{snapshot.questions.length}</td>{PYQ_EXAMS.map((exam) => <td key={exam}>{examCounts[exam] || "—"}</td>)}<td>{duration ? `${duration} min` : "Untimed"}</td></tr></tbody></table>
    </header>
    <ol className="print-question-list">{snapshot.questions.map((question, index) => {
      const prompt = printedPrompts.get(question.id) ?? question.promptLines;
      const options = Object.entries(question.options);
      const exclusionLabel = csePaperExclusionLabel(question.answerKeyStatus);
      const anchor = question.figure?.after;
      const sharedFigure = anchor && question.sharedContext?.promptLines.includes(anchor);
      const figure = sharedFigure && !prompt.includes(anchor) ? undefined : question.figure;
      const contextReference = prompt !== question.promptLines ? prompt[0] : undefined;
      const blocks = formatPracticePrompt(contextReference ? prompt.slice(1) : prompt,
        { options: question.options, sharedContext: question.sharedContext });
      if (contextReference) blocks.unshift({ kind: 'text', text: contextReference });
      const textLength = prompt.join(" ").length + options.reduce((length, [, option]) => length + option.length, 0);
      const keepTogether = Boolean(figure || question.optionFigures) || blocks.some(block => block.kind === 'data-table') || (prompt.length <= 4 && textLength <= 320);
      return <li key={question.id} className="print-question"
        data-question-id={question.id} data-keep-together={keepTogether || undefined}>
        <div className="print-question-meta">
          <strong>Question {singlePaper ? question.questionNumber : index + 1}</strong>
          <span>{question.exam} {question.year} · {question.paper} · Q{question.questionNumber}</span>
        </div>
        {exclusionLabel && <p className="print-drop-note">{exclusionLabel} · No marks</p>}
        <PracticePromptView blocks={blocks}
          className="print-question-prompt" figure={figure} underlined={question.underlined} boldItalic={question.boldItalic} codeColumns={question.codeColumns} />
        <div className="print-option-list">{options.map(([key, option]) =>
          <div key={key} data-option-key={key}><b>{key}.</b><span><PracticeOptionContent value={option} src={question.optionFigures?.[key]} /></span></div>
        )}</div>
      </li>;
    })}</ol>
    {includeAnswerKey ? <section className="print-answer-key"><h2>Answer key</h2>{snapshot.sourceExclusions?.map(item => <p key={`${item.exam}-${item.year}-${item.paper}-${item.questionNumber}`}>{item.exam} {item.year} · {item.paper} · Q{item.questionNumber} · {item.reason}</p>)}{snapshot.questions.some(q=>q.answerKeyStatus==='reasoned-verified') ? <p>‡ Independently verified from primary sources; no matching official key recovered.</p> : null}{snapshot.questions.some(q=>q.answerKeyStatus==='official-provisional') ? <p>† Official provisional key; subject to revision.</p> : null}{Object.values(feedback).some(item => item.disposition === 'excluded') && <p>Excluded questions do not count towards the score.</p>}{error ? <p>{error}</p> : <table><thead><tr><th>Q.</th><th>Ans.</th><th>Original source</th><th>Q.</th><th>Ans.</th><th>Original source</th></tr></thead><tbody>{answerKeyColumns[0].map((left, row) => { const right = answerKeyColumns[1][row]; return <tr key={left.id}><td>{singlePaper ? left.questionNumber : row + 1}</td><td>{keyLabel(left,feedback[left.id])}</td><td>{left.exam} {left.year} · {left.paper} · Q{left.questionNumber}</td>{right ? <><td>{singlePaper ? right.questionNumber : answerKeySplit + row + 1}</td><td>{keyLabel(right,feedback[right.id])}</td><td>{right.exam} {right.year} · {right.paper} · Q{right.questionNumber}</td></> : <td colSpan={3} />}</tr>; })}</tbody></table>}</section> : null}
  </main>;
}
