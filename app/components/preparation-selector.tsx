"use client";

import { Fragment, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { PREPARATION_EXAMS, type PreparationExam, type PreparationView } from "../../lib/preparation-exams";
import "./preparation-selector.css";

type SelectorExam = PreparationExam | 'CAPF';

type Props = {
  onCapf?: () => void;
  exam?: SelectorExam;
  views?: PreparationView[];
  activeView?: PreparationView;
  pendingExam?: PreparationExam;
  onPrefetchExam?: (exam: PreparationExam) => void;
  disabled: boolean;
  onExam: (exam: PreparationExam) => void;
  onView: (view: PreparationView) => void;
};

export function PreparationSelector({ onCapf, exam, views, activeView, pendingExam, onPrefetchExam, disabled, onExam, onView }: Props) {
  const [expanded, setExpanded] = useState(false);
  const shell = useRef<HTMLDivElement>(null);
  const editor = useRef<HTMLDivElement>(null);
  const summary = useRef<HTMLButtonElement>(null);
  const nextFocus = useRef<"summary" | "editor" | null>(null);
  const editorId = useId();
  const gatViews = views?.filter(view => view.paper === "GAT");
  const examOptions: readonly SelectorExam[] = onCapf ? [...PREPARATION_EXAMS, 'CAPF'] : PREPARATION_EXAMS;
  const showGatSections = exam === "NDA" && activeView?.paper === "GAT";
  const labels = exam ? [`UPSC ${exam}`] : ["Choose exam"];
  if (activeView) {
    labels.push(activeView.paper);
    if (showGatSections) labels.push(activeView.label);
  }

  function changeExpanded(open: boolean) {
    nextFocus.current = open ? "editor" : "summary";
    setExpanded(open);
  }

  function selectView(view: PreparationView) {
    onView(view);
    changeExpanded(false);
  }

  useLayoutEffect(() => {
    const target = nextFocus.current;
    nextFocus.current = null;
    if (target === "summary") summary.current?.focus({ preventScroll: true });
    if (target === "editor") {
      const selected = editor.current?.querySelector<HTMLButtonElement>('.preparation-exam-row button[aria-pressed="true"]');
      (selected ?? editor.current?.querySelector<HTMLButtonElement>(".preparation-exam-row button"))?.focus({ preventScroll: true });
    }
  }, [expanded]);

  useEffect(() => {
    if (!expanded) return;
    function dismissFromOutside(event: PointerEvent) {
      if (event.target instanceof Node && !shell.current?.contains(event.target)) setExpanded(false);
    }
    document.addEventListener("pointerdown", dismissFromOutside);
    return () => document.removeEventListener("pointerdown", dismissFromOutside);
  }, [expanded]);

  return <section className="preparation-navigation" aria-label="Preparation exam and paper" onKeyDown={event => {
    if (event.key === "Escape" && expanded) {
      event.preventDefault();
      changeExpanded(false);
    }
  }}>
    <div className="preparation-selector-shell" ref={shell}>
      <button type="button" className="preparation-selection" ref={summary} disabled={disabled}
        aria-label="Change preparation selection" aria-expanded={expanded} aria-controls={editorId}
        onClick={() => changeExpanded(!expanded)}>
        <span className="preparation-selection-path">{labels.map((label, index) => <Fragment key={index}>
          {index > 0 ? <span className="preparation-selection-separator" aria-hidden="true">›</span> : null}
          {index === 0 ? <strong>{label}</strong> : <span>{label}</span>}
        </Fragment>)}</span>
        <span className="preparation-change">Change <span className="preparation-chevron" aria-hidden="true" /></span>
      </button>
      <div className="preparation-selector-options" ref={editor} id={editorId} hidden={!expanded}>
        <header className="preparation-options-heading">
          <strong>Preparation</strong>
          <button type="button" className="preparation-close" aria-label="Close preparation picker" onClick={() => changeExpanded(false)}>×</button>
        </header>
        <div className="preparation-choice-row preparation-exam-row">
          <span className="preparation-choice-label">Exam</span>
          <div className="preparation-choices" role="group" aria-label="Preparing for">
            {examOptions.map(target => <button type="button" key={target} disabled={disabled}
              aria-label={`UPSC ${target}`} aria-pressed={(pendingExam ?? exam) === target}
              onPointerEnter={event => {
                if (target !== 'CAPF' && event.pointerType !== 'touch') onPrefetchExam?.(target);
              }}
              onFocus={event => {
                if (target !== 'CAPF' && event.currentTarget.matches(':focus-visible')) onPrefetchExam?.(target);
              }}
              onClick={() => {
                if (target === exam && activeView) changeExpanded(false);
                else if (target === 'CAPF') onCapf?.();
                else onExam(target);
              }}>{target}</button>)}
          </div>
        </div>
        {pendingExam ? <p className="preparation-selector-note" role="status">Switching to UPSC {pendingExam}…</p> : <>
          {views?.length ? <div className="preparation-choice-row">
            <span className="preparation-choice-label">Paper</span>
            <div className="preparation-choices" role="group" aria-label="Paper">
              {[...new Set(views.map(view => view.paper))].map(paper => <button type="button" key={paper}
                disabled={disabled} aria-pressed={activeView?.paper === paper} onClick={() => {
                  const view = views.find(item => item.paper === paper)!;
                  if (exam === "NDA" && paper === "GAT") onView(showGatSections ? activeView : view);
                  else selectView(view);
                }}>{paper}</button>)}
            </div>
          </div> : null}
          {showGatSections ? <div className="preparation-choice-row">
            <span className="preparation-choice-label">GAT section</span>
            <div className="preparation-choices" role="group" aria-label="GAT section">
              {gatViews?.map(view => <button type="button" key={view.id} disabled={disabled}
                aria-pressed={activeView.id === view.id} onClick={() => selectView(view)}>{view.label}</button>)}
            </div>
          </div> : null}
          {exam === "CDS" ? <p className="preparation-selector-note">OTA uses English and General Knowledge. Mathematics applies to IMA, INA and AFA.</p> : null}
        </>}
      </div>
    </div>
  </section>;
}
