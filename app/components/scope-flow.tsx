"use client";

import { useMemo, type CSSProperties } from "react";
import type { SubjectPracticeInventory } from "../../lib/pyq-catalog";
import type { PreparationExam } from "../../lib/preparation-exams";
import { PYQ_EXAMS, PYQ_EXAM_COLORS, type PyqExam } from "../../lib/pyq-exams";
import {
  buildSelectionIndex,
  scopeDisplayNumber,
  scopeMetrics,
  ancestors,
  type ScopeNode,
  type SelectionPaths,
  type SelectionState,
} from "../../lib/practice-selection";

type ScopeCardsProps = {
  inventory: SubjectPracticeInventory & { preparationExam?: PreparationExam };
  paths: SelectionPaths;
  focusId?: string;
  preferredExam?: PyqExam;
  enabledExams?: readonly PyqExam[];
  visibleSubjectIds?: string[];
  onAdd: (id: string) => void;
  onBrowse: (id: string) => void;
  onBack: () => void;
  onBrowseRoot: () => void;
  onBrowseSyllabus: (trigger: HTMLButtonElement) => void;
  disabled?: boolean;
};

type ExamCounts = Record<PyqExam, number>;
type CardMetrics = {
  selectedCount: number;
  state: SelectionState;
  availableExams: ExamCounts;
};

const number = (value: number) => value.toLocaleString("en-IN");
const SUBJECT_SOURCE_ORDER: readonly PyqExam[] = ["CSE", "CDS", "CAPF", "NDA"];
const emptyExamCounts = (): ExamCounts => ({ CSE: 0, CAPF: 0, CDS: 0, NDA: 0 });
const levelNames: Record<ScopeNode["kind"], string> = {
  subject: "subject",
  head: "section",
  topic: "chapter",
  subtopic: "subpart",
};

function cardMetrics(node: ScopeNode, paths: SelectionPaths, index: ReturnType<typeof buildSelectionIndex>, preferredExam?: PyqExam, enabledExams:readonly PyqExam[]=PYQ_EXAMS): CardMetrics {
  const metric = scopeMetrics(node.id, paths, index);
  const availableExams = emptyExamCounts();
  for (const exam of PYQ_EXAMS) if ((!preferredExam || exam === preferredExam)&&enabledExams.includes(exam)) availableExams[exam] = node.examCounts[exam];
  const availableCount = Object.values(availableExams).reduce((sum, count) => sum + count, 0);
  const state = metric.selectedCount === 0 ? "none" : metric.selectedCount >= availableCount ? "all" : "partial";
  return { selectedCount: metric.selectedCount, state, availableExams };
}

function SourceDistribution({ counts, exams = PYQ_EXAMS }: { counts: ExamCounts; exams?: readonly PyqExam[] }) {
  const total = exams.reduce((sum, exam) => sum + counts[exam], 0);
  return <>
    <span className="scope-card-source-strip" aria-hidden="true">
      {exams.map((exam) => counts[exam] > 0 ? <i
        key={exam}
        data-exam={exam}
        style={{ "--exam-color": PYQ_EXAM_COLORS[exam], flexGrow: counts[exam] } as CSSProperties}
      /> : null)}
    </span>
    <span className="scope-card-source-counts" role="group" aria-label={`Available sources: ${exams.map((exam) => `${exam} ${number(counts[exam])}`).join(", ")}. ${number(total)} questions total.`}>
      {exams.map((exam) => <span key={exam} data-exam={exam}>
        <i style={{ "--exam-color": PYQ_EXAM_COLORS[exam] } as CSSProperties} aria-hidden="true" />
        <b>{exam}</b> {number(counts[exam])}
      </span>)}
    </span>
  </>;
}

export function ScopeFlow({ inventory, paths, focusId, preferredExam, enabledExams=PYQ_EXAMS, visibleSubjectIds, onAdd, onBrowse, onBack, onBrowseRoot, onBrowseSyllabus, disabled = false }: ScopeCardsProps) {
  const index = useMemo(() => buildSelectionIndex(inventory), [inventory]);
  const focus = index.nodesById.get(focusId || "");

  const cards = useMemo(() => {
    if (!focus) return inventory.subjects.map((subject) => index.nodesById.get(subject.id)!).filter((node) => node&&!node.legacyOnly&&(!visibleSubjectIds||visibleSubjectIds.includes(node.id)));
    const children = index.childrenById.get(focus.id) || [];
    return children
      .filter((node) => focus.legacyOnly||!node.legacyOnly)
      .sort((a, b) => ("order" in a ? a.order : 0) - ("order" in b ? b.order : 0) || a.label.localeCompare(b.label));
  }, [focus, index, inventory.subjects, visibleSubjectIds]);

  const subjectLabel = focus ? index.nodesById.get(focus.subjectId)?.label || "this subject" : "UPSC";
  const isNdaScience = inventory.preparationExam === "NDA" && focus?.subjectId === "subject:science";
  const isNdaMathRoot = inventory.preparationExam === "NDA" && focus?.id === "head:nda-mathematics:nda-mathematics";
  const nextKind = cards[0]?.kind || focus?.kind || "subject";
  const nextLevel = isNdaScience && nextKind === "subtopic" ? "topic" : levelNames[nextKind];
  const pluralLevel = `${nextLevel}${nextLevel === "subpart" ? "s" : "s"}`;
  const heading = pluralLevel.charAt(0).toUpperCase() + pluralLevel.slice(1);
  const focusState = focus ? cardMetrics(focus, paths, index, preferredExam, enabledExams).state : "none";
  const activeExams=preferredExam?[preferredExam]:enabledExams;
  const focusAvailable=focus?activeExams.reduce((sum,exam)=>sum+focus.examCounts[exam],0):0;

  return <section className="scope-cards" aria-label={`${subjectLabel} ${pluralLevel}`} data-focus-id={focus?.id || "root"}>
    <div className="library-mobile-navigation">
      {focus ? <button type="button" className="library-mobile-back" aria-label="Back to previous folder" disabled={disabled} onClick={onBack}>← Back</button> : null}
      <button type="button" className="scope-syllabus-mobile-toggle" aria-label="Browse syllabus" aria-haspopup="dialog" onClick={event => onBrowseSyllabus(event.currentTarget)}>Syllabus</button>
    </div>
    {focus ? <nav className="library-breadcrumbs" aria-label="Folder path">
      <button type="button" className="library-back-arrow" aria-label="Back to previous folder" disabled={disabled} onClick={onBack}>←</button>
      <ol>
        <li><button type="button" disabled={disabled} onClick={onBrowseRoot}>Subjects</button></li>
        {ancestors(focus.id,index).filter(node=>!isNdaMathRoot||node.id!==focus.id).map(node=><li key={node.id}>{node.id===focus.id
          ? <span aria-current="location">{node.label}</span>
          : <button type="button" disabled={disabled} onClick={()=>onBrowse(node.id)}>{node.label}</button>}</li>)}
      </ol>
    </nav> : null}
    <header className="scope-cards-heading">
      <div>
        {focus&&!isNdaMathRoot ? <small>{scopeDisplayNumber(focus.id, index)}</small> : null}
        <h3 tabIndex={-1} data-folder-heading>{isNdaMathRoot?subjectLabel:focus?.label || "Subjects"}</h3>
        {focus ? <span>{number(focusAvailable)} MCQs</span> : null}
        {isNdaScience ? <p>NCERT-style chapter order · class labels omitted</p> : null}
      </div>
      <div className="scope-card-exam-key" aria-label="Exam source colours">
        {activeExams.map((exam) => <span key={exam}><i style={{ "--exam-color": PYQ_EXAM_COLORS[exam] } as CSSProperties} />{exam}</span>)}
      </div>
      {focus ? <button type="button" className="explorer-add" disabled={disabled || focusAvailable===0 || focusState === "all"} onClick={() => onAdd(focus.id)}>{focusState === "all" ? "Added" : focusState === "partial" ? "Add remaining" : "Add entire folder"}</button> : null}
    </header>
    {cards.length && focus ? <h4 className="explorer-contents-label">{heading}</h4> : !cards.length && focus ? <div className="explorer-leaf"><SourceDistribution counts={cardMetrics(focus, paths, index, preferredExam,enabledExams).availableExams} exams={activeExams} /></div> : null}
    <div className="scope-card-grid">
      {cards.map((node) => {
        const metrics = cardMetrics(node, paths, index, preferredExam,enabledExams);
        const availableCount = activeExams.reduce((sum,exam)=>sum+node.examCounts[exam],0);
        const displayNumber = scopeDisplayNumber(node.id, index);
        const countText = `${number(availableCount)} questions`;
        return <article
          key={node.id}
          className={`scope-card${node.kind === "subject" ? " subject-overview" : ""}`}
          data-state={metrics.state}
          data-active={node.id === focus?.id}
          data-scope-id={node.id}
          data-available-count={availableCount}
          data-selected-count={metrics.selectedCount}
        >
          <div className="scope-card-body">
            <div className="scope-card-main">
              <div className="scope-card-copy">
                {displayNumber ? <div className="scope-card-meta"><span className="scope-card-number">{displayNumber}</span></div> : null}
                <h4><button type="button" className="explorer-folder" disabled={disabled} aria-label={`Open ${node.label}`} onClick={() => onBrowse(node.id)}>{node.kind === "head" && subjectLabel === "Geography" ? `${node.order}. ` : null}{node.label}<span aria-hidden="true">›</span></button></h4>
                <p>{countText}</p>
                {metrics.state !== "none" ? <small className="explorer-added">{metrics.state === "all" ? "Added" : "Partly added"}</small> : null}
              </div>
              <button type="button" className="explorer-add" disabled={disabled || availableCount===0 || metrics.state === "all"} aria-label={`${metrics.state === "all" ? "Added" : "Add to test:"} ${node.label}`} onClick={() => onAdd(node.id)}>{metrics.state === "all" ? "Added" : metrics.state === "partial" ? "Add remaining" : node.kind === "subject" ? "+ Add to test" : "Add to test"}</button>
            </div>
            <SourceDistribution counts={metrics.availableExams} exams={preferredExam ? [preferredExam] : node.kind === "subject" ? SUBJECT_SOURCE_ORDER.filter(exam=>activeExams.includes(exam)) : activeExams} />
          </div>
        </article>;
      })}
    </div>
  </section>;
}
