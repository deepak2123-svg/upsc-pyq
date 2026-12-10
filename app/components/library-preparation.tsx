"use client";

import { PREPARATION_EXAMS, type PreparationExam, type PreparationView } from "../../lib/preparation-exams";
import "./library-preparation.css";

type Props = {
  exam?: PreparationExam;
  views?: PreparationView[];
  activeView?: PreparationView;
  pendingExam?: PreparationExam;
  onPrefetchExam?: (exam: PreparationExam) => void;
  disabled: boolean;
  onExam: (exam: PreparationExam) => void;
  onView: (view: PreparationView) => void;
};

export function LibraryPreparation({ exam, views, activeView, pendingExam, onPrefetchExam, disabled, onExam, onView }: Props) {
  const papers = exam === "NDA" && views
    ? [...views].sort((a, b) => Number(b.paper === "GAT") - Number(a.paper === "GAT"))
    : views;

  return <section className="library-quick-preparation" aria-label="Preparation">
    <div className="library-preparation-field">
      <span className="library-preparation-label" aria-hidden="true">Exam</span>
      <div className="library-preparation-exams" role="group" aria-label="Preparation exam">
        {PREPARATION_EXAMS.map(target => <button type="button" key={target}
          aria-label={`UPSC ${target}`} aria-pressed={(pendingExam ?? exam) === target} disabled={disabled}
          onPointerEnter={event => {
            if (event.pointerType !== "touch") onPrefetchExam?.(target);
          }}
          onFocus={event => {
            if (event.currentTarget.matches(":focus-visible")) onPrefetchExam?.(target);
          }}
          onClick={() => { if (target !== exam) onExam(target); }}>
          {target}
        </button>)}
      </div>
    </div>
    {pendingExam || papers?.length ? <div className="library-preparation-field">
      <span className="library-preparation-label" aria-hidden="true">Paper</span>
      {pendingExam
        ? <p className="library-preparation-status" role="status">Switching to UPSC {pendingExam}…</p>
        : <div className="library-preparation-papers" role="group" aria-label="Preparation paper">
          {papers?.map(view => <button type="button" key={view.id}
            aria-pressed={activeView?.id === view.id} disabled={disabled}
            onClick={() => { if (activeView?.id !== view.id) onView(view); }}>
            {view.id === "nda-maths" ? "Maths" : exam === "NDA" && view.paper === "GAT" ? `GAT ${view.label}` : view.label}
          </button>)}
        </div>}
    </div> : null}
  </section>;
}
