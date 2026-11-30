"use client";

import { useMemo, useState, type CSSProperties } from "react";
import type { SubjectPracticeInventory } from "../../lib/pyq-catalog";
import { PYQ_EXAMS, PYQ_EXAM_COLORS, type PyqExam } from "../../lib/pyq-exams";
import {
  buildSelectionIndex,
  prelimsFolderNumber,
  scopeDisplayNumber,
  scopeMetrics,
  ancestors,
  type ScopeNode,
  type SelectionPaths,
  type SelectionState,
} from "../../lib/practice-selection";

type ScopeCardsProps = {
  inventory: SubjectPracticeInventory;
  paths: SelectionPaths;
  focusId?: string;
  preferredExam?: PyqExam;
  enabledExams?: readonly PyqExam[];
  visibleSubjectIds?: string[];
  onAdd: (id: string) => void;
  onRemove: (id: string) => void;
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
  return { selectedCount: metric.selectedCount, state: metric.state, availableExams };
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

export function ScopeFlow({ inventory, paths, focusId, preferredExam, enabledExams=PYQ_EXAMS, visibleSubjectIds, onAdd, onRemove, onBrowse, onBack, onBrowseRoot, onBrowseSyllabus, disabled = false }: ScopeCardsProps) {
  const index = useMemo(() => buildSelectionIndex(inventory), [inventory]);
  const [showExamCounts, setShowExamCounts] = useState(false);
  const [selectingScope, setSelectingScope] = useState<string | null>(null);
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
  const focusState = focus ? scopeMetrics(focus.id, paths, index).state : "none";
  const activeExams=preferredExam?[preferredExam]:enabledExams;
  const focusAvailable=focus?activeExams.reduce((sum,exam)=>sum+focus.examCounts[exam],0):0;

  const scopeId = focus?.id || "root";
  const selecting = selectingScope === scopeId;
  const syllabusButton = <button
    type="button"
    className="scope-syllabus-mobile-toggle"
    aria-label="Browse syllabus"
    aria-haspopup="dialog"
    disabled={disabled}
    onClick={event => onBrowseSyllabus(event.currentTarget)}
  >Syllabus</button>;

  return <section className="scope-cards" aria-label={`${subjectLabel} ${pluralLevel}`} data-focus-id={scopeId} data-exam-counts={showExamCounts} data-selecting={selecting} data-has-children={cards.length > 0}>
    {focus ? <nav className="scope-phone-navigation" aria-label="Folder navigation">
      <button type="button" disabled={disabled} aria-label="Back to previous folder" onClick={onBack}>← Back</button>
      {syllabusButton}
    </nav> : null}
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
    <div className="scope-folder-tools">
      {cards.length > 0 ? <h4 className={focus ? "explorer-contents-label" : "scope-phone-subjects"}>{heading}</h4> : null}
      <div className="scope-phone-actions">
        {!focus ? syllabusButton : null}
        {activeExams.length > 1 ? <button type="button" className="scope-exam-counts-toggle" disabled={disabled} aria-pressed={showExamCounts} onClick={() => setShowExamCounts((visible) => !visible)}>Exam counts</button> : null}
        {cards.length > 0 ? <button type="button" className="scope-select-toggle" disabled={disabled} onClick={() => setSelectingScope(selecting ? null : scopeId)}>{selecting ? "Done" : "Select topics"}</button> : null}
      </div>
    </div>
    {selecting ? <p className="scope-select-hint">Tap a topic to add or remove it.</p> : null}
    {!cards.length && focus ? <div className="explorer-leaf"><SourceDistribution counts={cardMetrics(focus, paths, index, preferredExam,enabledExams).availableExams} exams={activeExams} /></div> : null}
    <div className="scope-card-grid">
      {cards.map((node) => {
        const metrics = cardMetrics(node, paths, index, preferredExam,enabledExams);
        const availableCount = activeExams.reduce((sum,exam)=>sum+node.examCounts[exam],0);
        const displayNumber = scopeDisplayNumber(node.id, index);
        const folderNumber = prelimsFolderNumber(node, index, visibleSubjectIds);
        const numberPrefix = folderNumber === undefined ? null : <span className="scope-syllabus-number" aria-hidden="true">{folderNumber}. </span>;
        const countText = `${number(availableCount)} questions`;
        const eligibleLeaves = selecting ? (index.leavesById.get(node.id) || []).filter((leaf) => activeExams.some((exam) => leaf.examCounts[exam] > 0)) : [];
        const selectedLeaves = eligibleLeaves.filter((leaf) => paths[leaf.id]?.length).length;
        const checked = selectedLeaves > 0 && selectedLeaves === eligibleLeaves.length;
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
                <h4><button type="button" className="explorer-folder" disabled={disabled} aria-label={`Open ${node.label}`} onClick={() => onBrowse(node.id)}><span>{numberPrefix ?? (node.kind === "head" && subjectLabel === "Geography" ? <span className="scope-folder-order">{node.order}. </span> : null)}{node.label}</span><span aria-hidden="true">›</span></button></h4>
                <p>{countText}</p>
                {metrics.state !== "none" ? <small className="explorer-added">{metrics.state === "all" ? "Added" : "Partly added"}</small> : null}
              </div>
              <button type="button" className="explorer-add" disabled={disabled || availableCount===0 || metrics.state === "all"} aria-label={`${metrics.state === "all" ? "Added" : "Add to test:"} ${node.label}`} onClick={() => onAdd(node.id)}>{metrics.state === "all" ? "Added" : metrics.state === "partial" ? "Add remaining" : node.kind === "subject" ? "+ Add to test" : "Add to test"}</button>
              {selecting ? <button
                type="button"
                role="checkbox"
                className="scope-phone-checkbox"
                aria-label={node.label}
                aria-checked={checked ? true : selectedLeaves > 0 ? "mixed" : false}
                disabled={disabled || eligibleLeaves.length === 0}
                onClick={() => checked ? onRemove(node.id) : onAdd(node.id)}
              >
                <span className="scope-phone-box" aria-hidden="true" />
                <span className="scope-phone-topic">
                  <strong>{numberPrefix}{node.label}</strong>
                  <span>{countText}</span>
                </span>
              </button> : null}
            </div>
            <SourceDistribution counts={metrics.availableExams} exams={preferredExam ? [preferredExam] : node.kind === "subject" ? SUBJECT_SOURCE_ORDER.filter(exam=>activeExams.includes(exam)) : activeExams} />
          </div>
        </article>;
      })}
    </div>
  </section>;
}
