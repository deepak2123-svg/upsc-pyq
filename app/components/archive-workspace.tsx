"use client";

import Link from "next/link";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useTransition, type CSSProperties, type MouseEvent } from "react";
import { flushSync } from "react-dom";
import { useRouter } from "next/navigation";
import { PYQ_EXAMS, PYQ_EXAM_COLORS, type PyqExam } from "../../lib/pyq-exams";
import type { PracticeInventoryNode, SubjectPracticeInventory } from "../../lib/pyq-catalog";
import type { PracticeOrder, PracticeRecipeV3, PracticeRecipeV4, PracticeSnapshot } from "../../lib/practice-types";
import { createLocalAttempt } from "../../lib/practice-store";
import { addScope, ancestors, buildSelectionIndex, defaultSources, removeScope, restoreVersionedPaths, selectedScopeIds, selectionCounts, selectionCountsByYears, type SelectionPaths } from "../../lib/practice-selection";
import {coalesceCoveredDraftScopes,freezeSelectionMembership,restoreFrozenSelection} from '../../lib/practice-draft-membership';
import {unpackExplorerInventory, type CompactExplorerInventory} from '../../lib/preparation-explorer-inventory';
import { ScopeFlow } from "./scope-flow";
import { SyllabusNavigation } from "./syllabus-navigation";
import { preparationDraftKey, preparationLandingScope, type PreparationExam, type PreparationView } from '../../lib/preparation-exams';
import {PreparationSelector} from './preparation-selector';
import { LibraryPreparation } from "./library-preparation";
import { SiteHeader } from "./site-header";
import { designTestHref } from "../../lib/design-test-draft";

const COUNTS = [10, 20];
const MAX_CUSTOM_COUNT = 5000;
const DURATIONS = [10, 20, 30, 60, 120] as const;
const format = (value: number) => value.toLocaleString("en-IN");
type YearsByExam = Record<PyqExam, number[]>;
type SelectedTopic = { id: string; label: string };

function SourceYearMatrix({ years, selected, counts, disabled, onCell, onExam, onYear, onQuick }: { years:number[]; selected:YearsByExam; counts:Record<PyqExam,Record<number,number>>; disabled:boolean; onCell:(exam:PyqExam,year:number,enabled:boolean)=>void; onExam:(exam:PyqExam)=>void; onYear:(year:number)=>void; onQuick:(mode:"all"|"five"|"ten"|"clear")=>void }) {
  const paint=useRef<{enabled:boolean;active:boolean}>({enabled:false,active:false});
  useEffect(()=>{const stop=()=>{paint.current.active=false;};window.addEventListener("pointerup",stop);return()=>window.removeEventListener("pointerup",stop);},[]);
  return <section className="source-year-matrix" aria-labelledby="source-year-title"><div className="source-year-heading"><div><h3 id="source-year-title">Exams and years</h3><p>Choose whole rows or individual years.</p></div><div className="source-year-quick" aria-label="Quick year selections"><span>Quick</span><button type="button" onClick={()=>onQuick("all")}>All</button><button type="button" onClick={()=>onQuick("five")}>Last 5</button><button type="button" onClick={()=>onQuick("ten")}>Last 10</button><button type="button" onClick={()=>onQuick("clear")}>Clear</button></div></div><div className="source-year-scroll" role="region" aria-label="Exam and year selection grid"><div className="source-year-grid" style={{"--year-columns":years.length} as CSSProperties}><span className="source-year-corner" />{years.map(year=><button type="button" className="source-year-column" key={year} disabled={disabled} aria-label={`Toggle ${year} for every exam`} onClick={()=>onYear(year)}>{String(year).slice(-2)}</button>)}{PYQ_EXAMS.map(exam=><div className="source-year-row" key={exam} style={{"--exam-color":PYQ_EXAM_COLORS[exam]} as CSSProperties}><button type="button" className="source-year-exam" disabled={disabled} aria-pressed={selected[exam].length>0} onClick={()=>onExam(exam)}><i aria-hidden="true">✓</i><strong>{exam}</strong></button>{years.map(year=>{const active=selected[exam].includes(year),count=counts[exam][year]||0;return <button type="button" key={year} className="source-year-cell" disabled={disabled||count===0} aria-pressed={active&&count>0} aria-label={`${exam} ${year}, ${format(count)} questions, ${active?"included":"excluded"}`} onPointerDown={event=>{if(event.pointerType!=="mouse"||event.button===0){paint.current={active:true,enabled:!active};onCell(exam,year,!active);}}} onPointerEnter={()=>{if(paint.current.active)onCell(exam,year,paint.current.enabled);}} onClick={event=>{if(event.detail===0)onCell(exam,year,!active);}}>{format(count)}</button>})}</div>)}</div></div></section>;
}

function PracticeSetupDialog({ matchingCount, selectedTopics, examMetrics, count, order, durationChoice, customMinutes, includeAnswerKey, shortage, validDuration, loading, exporting, canStart, error, opener, onRemoveTopic, onExam, onCount, onOrder, onDuration, onCustomMinutes, onIncludeAnswerKey, onStart, onExport, onCancel }: {
  matchingCount: number; count: number | "all" | null; order: PracticeOrder; durationChoice: string; customMinutes: string; includeAnswerKey: boolean; shortage: boolean; validDuration: boolean; loading: boolean; exporting: boolean; canStart: boolean; error: string;
  opener: HTMLElement | null;
  selectedTopics: SelectedTopic[];
  examMetrics: Record<PyqExam, { available: number; count: number; state: "none" | "partial" | "all" }>;
  onRemoveTopic: (id: string) => void; onExam: (exam: PyqExam) => void; onCount: (value: number | "all" | null) => void; onOrder: (value: PracticeOrder) => void; onDuration: (value: string) => void; onCustomMinutes: (value: string) => void; onIncludeAnswerKey: (value: boolean) => void; onStart: () => void; onExport: () => void; onCancel: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const customCountInput = useRef<HTMLInputElement>(null);
  const [mode, setMode] = useState<"online" | "pdf">("online");
  const [customCount, setCustomCount] = useState<string | null>(() =>
    typeof count === "number" && !COUNTS.includes(count) ? String(count) : null,
  );
  const practiceCount = count === "all" ? matchingCount : count;
  const customCountLimit = Math.min(MAX_CUSTOM_COUNT, matchingCount);
  const customCountError = customCount !== null && ((customCount !== "" && count === null) || shortage);
  const busy = loading || exporting;

  function chooseCustomCount() {
    if (customCount === null) {
      // Focus within the button's tap so mobile browsers can open the keyboard.
      const initialCustomCount = count === "all" ? customCountLimit : count;
      flushSync(() => {
        setCustomCount(initialCustomCount === null ? "" : String(initialCustomCount));
        if (count === "all") onCount(initialCustomCount);
      });
    }
    customCountInput.current?.focus();
  }

  useLayoutEffect(() => {
    const current = dialog.current;
    const workspace = current?.closest(".library-workspace");
    current?.showModal();
    const viewport = window.visualViewport;
    const updateViewport = () => {
      if (viewport?.scale === 1) {
        current?.style.setProperty("--setup-viewport-height", `${viewport.height}px`);
        current?.style.setProperty("--setup-viewport-top", `${viewport.offsetTop}px`);
      } else {
        current?.style.removeProperty("--setup-viewport-height");
        current?.style.removeProperty("--setup-viewport-top");
      }
    };
    updateViewport();
    viewport?.addEventListener("resize", updateViewport);
    viewport?.addEventListener("scroll", updateViewport);
    return () => {
      viewport?.removeEventListener("resize", updateViewport);
      viewport?.removeEventListener("scroll", updateViewport);
      current?.close();
      window.requestAnimationFrame(() => {
        if (document.querySelector("dialog[open]")) return;
        if (opener?.isConnected && !opener.matches(":disabled")) {
          opener.focus({ preventScroll: true });
          return;
        }
        const cart = workspace?.querySelector<HTMLButtonElement>(".explorer-test-toggle");
        const fallback = cart?.getClientRects().length ? cart : workspace?.querySelector<HTMLButtonElement>(".scope-library-browser button:not(:disabled)");
        fallback?.focus({ preventScroll: true });
      });
    };
  }, [opener]);
  return <dialog ref={dialog} className="scope-add-dialog practice-setup-dialog compact-setup" aria-labelledby="practice-setup-title" onCancel={event => { event.preventDefault(); if (!busy) onCancel(); }}>
    <form onSubmit={event => { event.preventDefault(); if (canStart && !busy) { if (mode === "online") onStart(); else onExport(); } }}>
      <header className="compact-setup-heading">
        <button ref={closeButton} type="button" className="compact-setup-back" aria-label="Close test setup" disabled={busy} onClick={onCancel}>←</button>
        <div><h2 id="practice-setup-title">Finalise test</h2><p>{format(matchingCount)} available MCQs</p></div>
      </header>
      <div className="compact-setup-body">
        <div className="compact-selected-topics" role="group" aria-labelledby="compact-selected-topics-label">
          <span id="compact-selected-topics-label">Selected topics</span>
          {selectedTopics.length > 0 ? <ul className="compact-topic-list">
            {selectedTopics.map(topic => <li key={topic.id}>
              <strong>{topic.label}</strong>
              <button type="button" aria-label={`Remove ${topic.label}`} disabled={busy} onClick={event => {
                const row = event.currentTarget.parentElement;
                const sibling = row?.nextElementSibling ?? row?.previousElementSibling;
                const nextTarget = sibling?.querySelector("button") ?? closeButton.current;
                onRemoveTopic(topic.id);
                nextTarget?.focus({ preventScroll: true });
              }}><span aria-hidden="true">−</span></button>
            </li>)}
          </ul> : <p className="compact-topic-empty" role="status">Go back to add a subject or topic.</p>}
        </div>
        <div className="compact-methods" aria-label="Attempt method">{(["online","pdf"] as const).map(value => <button key={value} type="button" disabled={busy} aria-pressed={mode === value} onClick={() => setMode(value)}>{value === "online" ? "Online test" : "Offline - PDF paper"}</button>)}</div>
        <fieldset className="compact-source-options" disabled={busy}><legend>Exam sources <small>Whole test</small></legend><div className="compact-source-grid">{PYQ_EXAMS.map(exam => {
          const metric = examMetrics[exam], included = metric.state !== "none";
          return <button type="button" key={exam} className="compact-source" aria-pressed={included} disabled={busy || metric.available === 0} style={{"--exam-color":PYQ_EXAM_COLORS[exam]} as CSSProperties} onClick={() => onExam(exam)}><span><i aria-hidden="true" />{exam} · {format(included ? metric.count : metric.available)}</span><small>{included ? metric.state === "partial" ? "Selected years" : "Included" : "Excluded"}</small></button>;
        })}</div></fieldset>
        <fieldset className="compact-count-options" disabled={busy || matchingCount === 0}>
          <legend>Questions</legend>
          <div className="compact-counts">
            {COUNTS.map(value => <button type="button" key={value} aria-pressed={customCount === null && count === value} onClick={() => {
              setCustomCount(null);
              onCount(value);
            }}>{value}</button>)}
            <button type="button" aria-pressed={customCount !== null} onClick={chooseCustomCount}>Custom</button>
            <button type="button" aria-pressed={count === "all"} onClick={() => {
              setCustomCount(null);
              onCount("all");
            }}>All</button>
          </div>
          {customCount !== null && <div className="compact-custom-count">
            <label htmlFor="practice-custom-count">Custom question count</label>
            <input id="practice-custom-count" ref={customCountInput} type="number" inputMode="numeric" min={1} max={Math.max(1, customCountLimit)} step={1}
              aria-describedby={customCountLimit > 0 ? "practice-custom-range" : undefined} aria-invalid={customCountError || undefined}
              value={customCount} onChange={event => {
                const raw = event.target.value;
                const value = Number(raw);
                setCustomCount(raw);
                onCount(/^\d+$/.test(raw) && value > 0 && value <= MAX_CUSTOM_COUNT ? value : null);
              }} />
            {customCountLimit > 0 && <p id="practice-custom-range" className="compact-count-range" role={customCountError ? "alert" : undefined}>
              {customCountError ? `Enter a whole number between 1 and ${format(customCountLimit)}.` : `1–${format(customCountLimit)} questions`}
            </p>}
          </div>}
        </fieldset>
        {matchingCount === 0 && selectedTopics.length > 0
          ? <p className="compact-hint" role="alert">Include an exam source with available questions.</p>
          : matchingCount > 0 && count === null && customCount === null ? <p className="compact-hint">Choose a question count.</p> : null}
        {shortage && customCount === null && <p className="compact-hint" role="alert">Only {format(matchingCount)} questions match. Choose All or enter a smaller custom count.</p>}
        <div className="compact-settings">
          <label>{mode === "pdf" ? "Time printed on paper" : "Time limit"}<select aria-label={mode === "pdf" ? "Time printed on paper" : "Time limit"} disabled={busy} value={durationChoice} onChange={event => onDuration(event.target.value)}><option value="untimed">No time limit</option>{DURATIONS.map(minutes => <option key={minutes} value={String(minutes)}>{minutes} minutes</option>)}<option value="custom">Custom</option></select></label>
          <label>Question order<select aria-label="Question order" disabled={busy} value={order} onChange={event => onOrder(event.target.value as PracticeOrder)}><option value="newest">Newest first</option><option value="shuffle">Shuffle questions</option></select></label>
          {durationChoice === "custom" ? <label>Custom minutes<input type="number" inputMode="numeric" min={1} max={720} step={1} disabled={busy} value={customMinutes} onChange={event => onCustomMinutes(event.target.value)} /></label> : null}
          {mode === "pdf" ? <label>Answer key<select aria-label="Answer key" disabled={busy} value={includeAnswerKey ? "yes" : "no"} onChange={event => onIncludeAnswerKey(event.target.value === "yes")}><option value="no">Questions only</option><option value="yes">Include answer key</option></select></label> : null}
        </div>
        {!validDuration ? <p className="inline-error" role="alert">Enter 1–720 whole minutes.</p> : null}
        {error ? <p className="inline-error" role="alert">{error}</p> : null}
      </div>
      <footer className="compact-setup-footer">
        <div aria-live="polite"><strong>{format(matchingCount === 0 ? 0 : practiceCount ?? matchingCount)}</strong><small>{practiceCount === null || matchingCount === 0 ? "MCQs available" : shortage ? "MCQs requested" : "MCQs selected"}</small></div>
        <button type="submit" className="scope-primary confirm-practice" disabled={!canStart || busy}>{busy ? "Preparing…" : mode === "online" ? "Start test →" : "Create PDF →"}</button>
      </footer>
    </form>
  </dialog>;
}

export function ArchiveWorkspace({ initialInventory: encodedInventory, initialExam }: {
  initialInventory: (SubjectPracticeInventory & {preparationExam?: PreparationExam; preparationViews?: PreparationView[]}) | CompactExplorerInventory;
  initialExam?: PyqExam;
}) {
  const initialInventory = useMemo(()=>unpackExplorerInventory(encodedInventory),[encodedInventory]);
  const router = useRouter();
  const [switching, startExamTransition] = useTransition();
  const [requestedExam,setRequestedExam] = useState<PreparationExam>();
  const prefetchedExams=useRef(new Set<PreparationExam>());
  const preparationExam = initialInventory.preparationExam;
  const views = initialInventory.preparationViews;
  const defaultView = views?.find(view => ['nda-gs', 'cds-gk', 'cse-gs'].includes(view.id))?.id;
  const [viewId, setViewId] = useState(defaultView);
  const [workingInventory,setWorkingInventory]=useState(initialInventory);
  const baseIndex=useMemo(()=>buildSelectionIndex(initialInventory),[initialInventory]);
  const index = useMemo(() => buildSelectionIndex(workingInventory), [workingInventory]);
  const [paths, setPaths] = useState<SelectionPaths>({});
  const [focusId, setFocusId] = useState<string>();
  const [expandedIds, setExpandedIds] = useState<string[]>([]);
  const [enabledExams, setEnabledExams] = useState<PyqExam[]>(initialExam ? [initialExam] : [...PYQ_EXAMS]);
  const availableYearsByExam=useMemo(()=>Object.fromEntries(PYQ_EXAMS.map(exam=>{
    const ids=new Set(initialInventory.nodes.filter(node=>node.kind==="subtopic").flatMap(node=>node.questionIdsByExam?.[exam]||[]));
    return [exam,[...new Set([...ids].map(id=>initialInventory.questionYearsById[id]).filter(Number.isInteger))].sort((a,b)=>a-b)];
  })) as YearsByExam,[initialInventory]);
  const [selectedYearsByExam,setSelectedYearsByExam]=useState<YearsByExam>(()=>Object.fromEntries(PYQ_EXAMS.map(exam=>[exam,(!initialExam||exam===initialExam)?[...availableYearsByExam[exam]]:[]])) as YearsByExam);
  const [count, setCount] = useState<number | "all" | null>(null);
  const [order, setOrder] = useState<PracticeOrder>("newest");
  const [durationChoice, setDurationChoice] = useState("untimed");
  const [customMinutes, setCustomMinutes] = useState("30");
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [includeAnswerKey, setIncludeAnswerKey] = useState(false);
  const [error, setError] = useState("");
  const [restored, setRestored] = useState(false);
  const [setupOpener, setSetupOpener] = useState<HTMLButtonElement | null>(null);
  const [syllabusOpen, setSyllabusOpen] = useState(false);
  const [testPanelOpen, setTestPanelOpen] = useState(false);
  const [notice, setNotice] = useState("");
  const [draftWarning, setDraftWarning] = useState("");
  const libraryDrawer = useRef<HTMLDivElement>(null);
  const syllabusTrigger = useRef<HTMLButtonElement>(null);
  const testDrawer = useRef<HTMLElement>(null);
  const testCloseButton = useRef<HTMLButtonElement>(null);
  const libraryBrowser = useRef<HTMLElement>(null);
  const restoreFolderPosition = useRef<{ scrollY?: number; rowId?: string } | null>(null);
  const draftKey = preparationExam ? preparationDraftKey(preparationExam) : "upsc-pyq-builder:v3:" + (initialExam || "all");
  const prefetchExam=useCallback((exam:PreparationExam)=>{
    const connection=(navigator as Navigator & {connection?:{saveData?:boolean;effectiveType?:string}}).connection;
    if(connection?.saveData||['slow-2g','2g'].includes(connection?.effectiveType||''))return;
    if(exam===preparationExam||prefetchedExams.current.has(exam))return;
    prefetchedExams.current.add(exam);
    router.prefetch(`/prepare/${exam}`);
  },[preparationExam,router]);
  useEffect(()=>{
    if(!restored||!preparationExam)return;
    const timers=(["NDA","CDS","CSE"] as PreparationExam[]).filter(exam=>exam!==preparationExam)
      .map((exam,i)=>window.setTimeout(()=>prefetchExam(exam),1200+i*1200));
    return()=>timers.forEach(timer=>window.clearTimeout(timer));
  },[restored,preparationExam,prefetchExam]);
  useEffect(() => {
    if (!syllabusOpen && !testPanelOpen) return;
    const panel = syllabusOpen ? libraryDrawer.current : testDrawer.current;
    const previous = syllabusOpen ? syllabusTrigger.current : document.activeElement as HTMLElement | null;
    const oldOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const focusable = () => Array.from(panel?.querySelectorAll<HTMLElement>('button:not(:disabled), select:not(:disabled), input:not(:disabled), a[href]') || []).filter((element) => element.getClientRects().length);
    focusable()[0]?.focus();
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") { setSyllabusOpen(false); setTestPanelOpen(false); }
      if (event.key !== "Tab") return;
      const elements = focusable();
      const first = elements[0]; const last = elements.at(-1);
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    }
    document.addEventListener("keydown", onKey);
    return () => { document.body.style.overflow = oldOverflow; document.removeEventListener("keydown", onKey); previous?.focus(); };
  }, [syllabusOpen, testPanelOpen]);

  useEffect(() => {
    let restoredViewId=defaultView;
    let restoredFocusId:string|undefined;
    try {
      const raw = window.sessionStorage.getItem(draftKey);
      if (raw) {
        const draft = JSON.parse(raw);
        if (views?.some(view => view.id === draft.viewId)) {setViewId(draft.viewId);restoredViewId=draft.viewId;}
        if ([3, 4, 5, 6, 7, 8].includes(draft.version) && (draft.inventoryVersion === initialInventory.version || draft.inventoryVersion === 3 && initialInventory.version === 4)) {
          let savedPaths:SelectionPaths;
          const upgradingExclusivePreparationDraft = draft.version < 8 && Boolean(preparationExam);
          if(draft.version>=6) {
            const frozen=restoreFrozenSelection(initialInventory,draft.paths,draft.frozenScopes);
            if (upgradingExclusivePreparationDraft) {
              savedPaths = Object.fromEntries(Object.keys(draft.paths).flatMap(id => {
                const leaf = baseIndex.nodesById.get(id);
                return leaf?.kind === "subtopic" ? [[id, defaultSources(leaf, initialExam)]] : [];
              }));
              setWorkingInventory(initialInventory);
            } else {
              savedPaths = frozen.paths;
              setWorkingInventory(frozen.inventory);
              if (frozen.removedCount) setDraftWarning("Some saved questions are no longer eligible and were removed.");
            }
          } else if(draft.taxonomyVersion===initialInventory.taxonomyVersion&&draft.taxonomyVersion&&Object.keys(draft.paths||{}).length) {
            savedPaths={};setDraftWarning('This older selection has no question-membership record. Re-add its parts to confirm the current questions.');
          } else savedPaths=restoreVersionedPaths(draft.paths,baseIndex,initialInventory.legacyAliases,initialInventory.legacyRestoreAliases||{},draft.taxonomyVersion!==initialInventory.taxonomyVersion);
          setPaths(savedPaths);
          if (upgradingExclusivePreparationDraft || draft.version < 8 && !Array.isArray(draft.enabledExams)) {
            const recovered=PYQ_EXAMS.filter(exam=>Object.values(savedPaths).some(exams=>exams.includes(exam))&&(!initialExam||initialExam===exam));
            setEnabledExams(recovered);
            setSelectedYearsByExam(Object.fromEntries(PYQ_EXAMS.map(exam=>[exam,recovered.includes(exam)?[...availableYearsByExam[exam]]:[]])) as YearsByExam);
          } else if (Array.isArray(draft.enabledExams)) setEnabledExams(PYQ_EXAMS.filter((exam) => draft.enabledExams.includes(exam) && (!initialExam || initialExam === exam)));
          else if (Object.keys(savedPaths).length) setEnabledExams(PYQ_EXAMS.filter((exam) => Object.values(savedPaths).some((exams) => exams.includes(exam))));
          const savedExpanded = Array.isArray(draft.expandedIds) ? draft.expandedIds.filter((id: unknown): id is string => typeof id === "string" && baseIndex.nodesById.has(id)) : [];
          setExpandedIds(savedExpanded);
          if (typeof draft.focusId === "string" && baseIndex.nodesById.has(draft.focusId)) {
            restoredFocusId=draft.focusId;
            setFocusId(draft.focusId);
            const currentPath = ancestors(draft.focusId, baseIndex).map((node) => node.id);
            setExpandedIds(currentPath);
          }
          if (draft.version >= 4 && (draft.count === "all" || Number.isInteger(draft.count) && draft.count > 0 && draft.count <= 5000)) setCount(draft.count);
          if (draft.order === "newest" || draft.order === "shuffle") setOrder(draft.order);
          if (!upgradingExclusivePreparationDraft && draft.yearsByExam && typeof draft.yearsByExam === "object") {
            setSelectedYearsByExam(Object.fromEntries(PYQ_EXAMS.map(exam => [exam,
              Array.isArray(draft.yearsByExam[exam])
                ? availableYearsByExam[exam].filter(year => draft.yearsByExam[exam].includes(year))
                : [...availableYearsByExam[exam]],
            ])) as YearsByExam);
          }
          if (Number.isInteger(draft.durationMinutes) && draft.durationMinutes >= 1 && draft.durationMinutes <= 720) {
            const savedMinutes = String(draft.durationMinutes);
            setDurationChoice(DURATIONS.some((minutes) => minutes === draft.durationMinutes) ? savedMinutes : "custom");
            setCustomMinutes(savedMinutes);
          }
        }
      }
    } catch { setPaths({});setWorkingInventory(initialInventory);setDraftWarning("Your builder settings could not be restored in this browser. You can still choose a new practice."); }
    const urlScope = new URL(window.location.href).searchParams.get("scope");
    const urlView = new URL(window.location.href).searchParams.get('view');
    const requestedView=views?.find(view=>view.id===urlView);
    if (requestedView) setViewId(requestedView.id);
    const historyEntry = window.history.state?.pyqLibrary;
    let locationId=urlScope!==null||historyEntry?.draftKey===draftKey
      ? (urlScope&&baseIndex.nodesById.has(urlScope)?urlScope:undefined)
      : restoredFocusId;
    if(requestedView&&urlScope===null&&locationId&&!requestedView.subjectIds.includes(baseIndex.nodesById.get(locationId)?.subjectId||''))locationId=undefined;
    const landing=preparationLandingScope(preparationExam,requestedView||views?.find(view=>view.id===restoredViewId));
    if(!locationId&&landing&&baseIndex.nodesById.has(landing))locationId=landing;
    setFocusId(locationId);
    setExpandedIds(locationId?ancestors(locationId,baseIndex).map(node=>node.id):[]);
    setRestored(true);
  }, [draftKey, initialInventory, baseIndex, initialExam, views, defaultView, preparationExam, availableYearsByExam]);
  useEffect(() => {
    if (!restored) return;
    const url = new URL(window.location.href);
    if (focusId) url.searchParams.set("scope", focusId);
    else url.searchParams.delete("scope");
    if (window.history.state?.pyqLibrary?.draftKey !== draftKey) {
      window.history.replaceState({ ...window.history.state, pyqLibrary: { draftKey, depth: 0 } }, "", url);
    }
    function restoreLocation() {
      const scope = new URL(window.location.href).searchParams.get("scope");
      const view = new URL(window.location.href).searchParams.get('view');
      if (views?.some(item => item.id === view)) setViewId(view!);
      const locationId = scope && baseIndex.nodesById.has(scope) ? scope : undefined;
      const entry = window.history.state?.pyqLibrary;
      restoreFolderPosition.current = entry?.draftKey === draftKey ? entry : {};
      setFocusId(locationId);
      setExpandedIds(locationId ? ancestors(locationId, baseIndex).map((node) => node.id) : []);
      setSetupOpener(null); setSyllabusOpen(false); setTestPanelOpen(false);
    }
    window.addEventListener("popstate", restoreLocation);
    return () => window.removeEventListener("popstate", restoreLocation);
  }, [restored, draftKey, baseIndex, focusId, views]);
  useLayoutEffect(() => {
    const destination = restoreFolderPosition.current;
    if (!restored || !destination) return;
    restoreFolderPosition.current = null;
    if (!window.matchMedia("(max-width: 820px)").matches) return;

    const frame = window.requestAnimationFrame(() => {
      const row = destination.rowId
        ? libraryBrowser.current?.querySelector<HTMLElement>(`[data-scope-id="${CSS.escape(destination.rowId)}"] .explorer-folder`)
        : null;
      const landing = row ?? libraryBrowser.current?.querySelector<HTMLElement>("[data-folder-heading]");
      landing?.focus({ preventScroll: true });
      if (destination.scrollY !== undefined) {
        window.scrollTo({ top: destination.scrollY, behavior: "instant" });
      } else {
        libraryBrowser.current?.scrollIntoView({ block: "start", behavior: "instant" });
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, [focusId, restored, viewId]);
  const frozenMembership=useMemo(()=>freezeSelectionMembership(paths,index),[paths,index]);
  useEffect(() => {
    if (!restored) return;
    const minutes = durationChoice === "untimed" ? null : Number(durationChoice === "custom" ? customMinutes : durationChoice);
    try { window.sessionStorage.setItem(draftKey, JSON.stringify({ version: 8, viewId, inventoryVersion: initialInventory.version, taxonomyVersion:initialInventory.taxonomyVersion, frozenScopes:frozenMembership, paths, focusId, expandedIds, enabledExams, yearsByExam:selectedYearsByExam, count, order, durationMinutes: Number.isInteger(minutes) && Number(minutes) >= 1 && Number(minutes) <= 720 ? minutes : null })); } catch { setDraftWarning("Your builder settings could not be saved. Returning to this page may reset them. Practice storage is checked before starting."); }
  }, [restored, draftKey, viewId, initialInventory.version, initialInventory.taxonomyVersion, frozenMembership, paths, focusId, expandedIds, enabledExams, selectedYearsByExam, count, order, durationChoice, customMinutes]);
  const filteredPaths=useMemo(()=>Object.fromEntries(Object.entries(paths).map(([id,exams])=>[id,exams.filter(exam=>enabledExams.includes(exam))])),[paths,enabledExams]);
  const totals = useMemo(() => selectionCountsByYears(filteredPaths,index,workingInventory.questionYearsById,selectedYearsByExam), [filteredPaths,index,workingInventory.questionYearsById,selectedYearsByExam]);
  const selectedIds = useMemo(() => selectedScopeIds(paths, index), [paths, index]);
  const selectedTopics = useMemo(() => selectedIds.flatMap(id => {
    const topic = index.nodesById.get(id);
    return topic ? [{ id, label: topic.label }] : [];
  }), [selectedIds, index]);
  const current = focusId ? index.nodesById.get(focusId) : undefined;
  const activeView = (current && views?.find(view => view.subjectIds.includes(current.subjectId))) || views?.find(view => view.id === viewId) || views?.[0];
  const visibleSubjectIds = activeView?.subjectIds;
  const filterExams:readonly PyqExam[]=initialExam?[initialExam]:PYQ_EXAMS;
  const sourceFilterCounts=useMemo(()=>Object.fromEntries(PYQ_EXAMS.map(exam=>{
    if(current)return [exam,current.examCounts[exam]];
    const subjectIds=visibleSubjectIds||workingInventory.subjects.map(subject=>subject.id);
    const leaves = subjectIds.flatMap(id => index.leavesById.get(id) ?? []);
    if (leaves.every(leaf=>leaf.questionIdsByExam)) {
      return [exam,new Set(leaves.flatMap(leaf=>leaf.questionIdsByExam?.[exam] ?? [])).size];
    }
    return [exam,subjectIds.reduce((sum,id)=>sum+(index.nodesById.get(id)?.examCounts[exam]||0),0)];
  })) as Record<PyqExam,number>,[current,visibleSubjectIds,workingInventory.subjects,index]);
  function changeView(view: PreparationView) {
    if (loading || exporting || !restored) return;
    const landing=preparationLandingScope(preparationExam,view);
    recordLocation(landing, view.id); setFocusId(landing); setExpandedIds(landing?ancestors(landing,index).map(node=>node.id):[]); setViewId(view.id);
  }
  const focusPath = current ? ancestors(current.id, index) : [];
  const hasExplicitSelection = selectedIds.length > 0;
  const summaryActionLabel = "Finalise test →";
  const sourceLeaves = [...index.nodesById.values()].filter((node):node is PracticeInventoryNode => node.kind === "subtopic" && Object.hasOwn(paths, node.id));
  const matrixYears=[...new Set(PYQ_EXAMS.flatMap(exam=>availableYearsByExam[exam]))].sort((a,b)=>a-b);
  const matrixLeaves=sourceLeaves.length?sourceLeaves:[...index.nodesById.values()].filter((node):node is PracticeInventoryNode=>node.kind==="subtopic"&&!node.legacyOnly);
  const sourceYearCounts=Object.fromEntries(PYQ_EXAMS.map(exam=>{
    const ids=new Set(matrixLeaves.flatMap(leaf=>sourceLeaves.length&&!paths[leaf.id]?.includes(exam)?[]:leaf.questionIdsByExam?.[exam]||[]));
    const counts=Object.fromEntries(matrixYears.map(year=>[year,[...ids].filter(id=>workingInventory.questionYearsById[id]===year).length]));
    return [exam,counts];
  })) as Record<PyqExam,Record<number,number>>;
  const allSourceLeaves = [...index.nodesById.values()].filter((node) => node.kind === "subtopic" && Object.hasOwn(paths, node.id));
  const setupSourceMetrics = Object.fromEntries(PYQ_EXAMS.map((exam) => {
    const eligible = allSourceLeaves.filter((leaf) => paths[leaf.id]?.includes(exam) && leaf.examCounts[exam] > 0);
    const enabled = enabledExams.includes(exam) ? eligible : [];
    const available = selectionCounts(Object.fromEntries(eligible.map(leaf => [leaf.id, [exam]])), index).examTotals[exam];
    const allYears=availableYearsByExam[exam];
    const yearsComplete=allYears.length===selectedYearsByExam[exam].length&&allYears.every(year=>selectedYearsByExam[exam].includes(year));
    return [exam, { available, count: totals.examTotals[exam], state: (enabled.length === 0 ? "none" : yearsComplete ? "all" : "partial") as "none" | "partial" | "all" }];
  })) as Record<PyqExam, { available: number; count: number; state: "none" | "partial" | "all" }>;
  const durationMinutes = durationChoice === "untimed" ? null : Number(durationChoice === "custom" ? customMinutes : durationChoice);
  const validDuration = durationMinutes === null || Number.isInteger(durationMinutes) && durationMinutes >= 1 && durationMinutes <= 720;
  const practiceCount = count === "all" ? totals.matchingCount : count;
  const shortage = count !== null && totals.matchingCount > 0 && practiceCount! > totals.matchingCount;
  const canStart = restored && count !== null && totals.matchingCount > 0 && !shortage && validDuration && !loading && !exporting;
  function toggleSource(exam: PyqExam) {
    if (loading || !restored) return;
    const enabled = !enabledExams.includes(exam);
    setEnabledExams((existing) => enabled ? [...existing, exam] : existing.filter((item) => item !== exam));
    setSelectedYearsByExam(existing=>({...existing,[exam]:enabled?[...availableYearsByExam[exam]]:[]}));
    setError(""); setNotice("");
  }
  function setYearCell(exam:PyqExam,year:number,enabled:boolean){
    if(loading||!restored||!availableYearsByExam[exam].includes(year))return;
    setSelectedYearsByExam(existing=>{
      const years=enabled?[...new Set([...existing[exam],year])].sort((a,b)=>a-b):existing[exam].filter(value=>value!==year);
      setEnabledExams(active=>years.length?[...new Set([...active,exam])]:active.filter(value=>value!==exam));
      return {...existing,[exam]:years};
    });
    setError("");setNotice("");
  }
  function toggleYearColumn(year:number){
    const eligible=PYQ_EXAMS.filter(exam=>availableYearsByExam[exam].includes(year)&&(!initialExam||exam===initialExam));
    const enable=eligible.some(exam=>!selectedYearsByExam[exam].includes(year));
    for(const exam of eligible)setYearCell(exam,year,enable);
  }
  function quickYears(mode:"all"|"five"|"ten"|"clear"){
    const recent=mode==="five"?matrixYears.slice(-5):mode==="ten"?matrixYears.slice(-10):matrixYears;
    const next=Object.fromEntries(PYQ_EXAMS.map(exam=>[exam,mode==="clear"||initialExam&&exam!==initialExam?[]:availableYearsByExam[exam].filter(year=>recent.includes(year))])) as YearsByExam;
    setSelectedYearsByExam(next);setEnabledExams(PYQ_EXAMS.filter(exam=>next[exam].length));
    setError("");setNotice("");
  }
  function toggleSetupSource(exam: PyqExam) {
    if (exporting) return;
    toggleSource(exam);
  }
  function addToTest(id: string) {
    if (loading || !restored) return;
    const sources=[...new Set((index.leavesById.get(id)||[]).flatMap(leaf=>defaultSources(leaf,initialExam)).filter(exam=>enabledExams.includes(exam)))];
    if(!sources.length)return;
    setEnabledExams(existing=>[...new Set([...existing,...sources])]);
    setSelectedYearsByExam(existing=>Object.fromEntries(PYQ_EXAMS.map(exam=>[exam,sources.includes(exam)?[...availableYearsByExam[exam]]:existing[exam]])) as YearsByExam);
    setPaths((existing) => {
      const next = addScope(existing, id, index, initialExam);
      for(const leaf of index.leavesById.get(id)||[]){
        const previous=existing[leaf.id]||[];
        if(next[leaf.id])next[leaf.id]=next[leaf.id].filter(exam=>previous.includes(exam)||sources.includes(exam));
      }
      return coalesceCoveredDraftScopes(next,index);
    });
    setError("");setDraftWarning(""); setNotice("Added to test.");
  }
  function browse(id: string) {
    if (loading || !restored) return;
    recordLocation(id);
    setFocusId(id);
    setExpandedIds(ancestors(id, index).map((node) => node.id));
    setSyllabusOpen(false);
    setNotice("Folder opened.");
  }
  function toggleBranch(id: string) {
    setExpandedIds((existing) => existing.includes(id)
      ? existing.filter((item) => !ancestors(item, index).some((ancestor) => ancestor.id === id))
      : ancestors(id, index).map((node) => node.id));
  }
  function openSyllabus(trigger: HTMLButtonElement) {
    syllabusTrigger.current = trigger;
    setSyllabusOpen(true);
  }
  function browseRoot() {
    if (loading || !restored) return;
    recordLocation();
    setFocusId(undefined); setSyllabusOpen(false); setNotice("Showing all subjects.");
  }
  function recordLocation(id?: string, nextViewId?: string) {
    if (id === focusId && (!nextViewId || nextViewId === viewId)) return;
    const url = new URL(window.location.href);
    if (activeView && !url.searchParams.has("view")) {
      url.searchParams.set("view", activeView.id);
      window.history.replaceState(window.history.state, "", url);
    }
    if (id) url.searchParams.set("scope", id);
    else url.searchParams.delete("scope");
    const locationView = nextViewId || views?.find(view => id && view.subjectIds.includes(index.nodesById.get(id)?.subjectId || ''))?.id || activeView?.id;
    if (locationView) url.searchParams.set('view', locationView);
    const previous = window.history.state?.pyqLibrary;
    const depth = previous?.draftKey === draftKey && Number.isInteger(previous.depth) ? previous.depth : 0;
    if (!nextViewId && window.matchMedia("(max-width: 820px)").matches) {
      window.history.replaceState({
        ...window.history.state,
        pyqLibrary: { draftKey, depth, scrollY: window.scrollY, rowId: id },
      }, "");
      restoreFolderPosition.current = {};
    }
    window.history.pushState({ ...window.history.state, pyqLibrary: { draftKey, depth: depth + 1 } }, "", url);
  }
  function goBack() {
    if (loading || !restored) return;
    const entry = window.history.state?.pyqLibrary;
    if (entry?.draftKey === draftKey && entry.depth > 0) window.history.back();
    else if (current?.parentId) browse(current.parentId);
    else browseRoot();
  }
  function clearSelection() {
    if (loading || !restored) return;
    if (testPanelOpen) testCloseButton.current?.focus({ preventScroll: true });
    setPaths({}); setError(""); setNotice("Selection cleared.");
  }
  function remove(id: string) {
    if (loading || exporting || !restored) return;
    if (testPanelOpen) testCloseButton.current?.focus({ preventScroll: true });
    setPaths((existing) => removeScope(existing, id, index)); setError("");
  }
  function openSetup(event: MouseEvent<HTMLButtonElement>) {
    if (!restored || loading || exporting || totals.matchingCount === 0) return;
    setTestPanelOpen(false);
    setSetupOpener(event.currentTarget);
  }
  async function createSnapshot() {
    if (count === null || practiceCount === null) return;
    const enabledPaths=Object.fromEntries(Object.entries(filteredPaths).filter(([,exams])=>exams.length));
    const recipe: PracticeRecipeV3 | PracticeRecipeV4 = { version: initialInventory.version, ...(initialInventory.version===4?{taxonomyVersion:initialInventory.taxonomyVersion,frozenScopes:freezeSelectionMembership(enabledPaths,index),yearsByExam:selectedYearsByExam, ...(preparationExam ? {preparationExam} : {}), ...(initialExam === 'CAPF' ? {sourceExam: 'CAPF' as const} : {})}:{}), subjectIds: totals.subjectIds, paths: Object.entries(enabledPaths).map(([subtopicId, exams]) => ({ subtopicId, exams: [...exams] })), count, order, durationMinutes };
    const response = await fetch("/api/practice-snapshots", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(recipe) });
    const snapshot = await response.json() as PracticeSnapshot & { error?: string };
    if (!response.ok) throw new Error(snapshot.error || "The paper could not be prepared. Please try again.");
    if (snapshot.matchingCount !== totals.matchingCount || snapshot.questions.length !== practiceCount) throw new Error("The question inventory has changed. Refresh this page to review the updated selection.");
    return snapshot;
  }
  async function startPractice() {
    if (!canStart) return;
    setLoading(true); setError("");
    try {
      const snapshot = await createSnapshot();
      if (!snapshot) return;
      try { await createLocalAttempt(snapshot); } catch { throw new Error("This browser could not save your practice. Allow browser storage, then try again. Your selection is still here."); }
      router.push("/practice/" + snapshot.id);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "The practice could not be prepared. Please try again."); setLoading(false); }
  }
  async function exportPaper() {
    if (!canStart) return;
    const printWindow = window.open("", "_blank");
    if (!printWindow) { setError("Your browser blocked the PDF window. Allow pop-ups for this site, then try again."); return; }
    printWindow.document.title = "Preparing PDF…";
    printWindow.document.body.innerHTML = "<p style='font:16px system-ui;padding:32px'>Preparing your printable paper…</p>";
    setExporting(true); setError("");
    try {
      const snapshot = await createSnapshot();
      if (!snapshot) throw new Error("Choose the number of MCQs before exporting.");
      printWindow.sessionStorage.setItem(`upsc-pyq-print:${snapshot.id}`, JSON.stringify({ snapshot, includeAnswerKey }));
      printWindow.location.href = `/practice/${snapshot.id}/print`;
    } catch (reason) {
      printWindow.close();
      setError(reason instanceof Error ? reason.message : "The PDF could not be prepared. Please try again.");
    } finally { setExporting(false); }
  }
  const preparationControls = {
    exam: preparationExam,
    views,
    activeView,
    pendingExam: switching ? requestedExam : undefined,
    disabled: !restored || loading || exporting || switching,
    onExam: (exam: PreparationExam) => {
      setRequestedExam(exam);
      startExamTransition(() => router.push(`/prepare/${exam}`));
    },
    onView: changeView,
  };

  return <><SiteHeader designTestUrl={preparationExam && activeView
    ? designTestHref({ exam: preparationExam, viewId: activeView.id })
    : undefined} />
  <main className="pyq-page archive-workspace scope-workspace library-workspace" aria-busy={loading||switching}>
    <div className="library-control-bar">
      <PreparationSelector {...preparationControls} onPrefetchExam={prefetchExam} />
      <LibraryPreparation {...preparationControls} />
      <header className="scope-library-heading"><div>{initialExam ? <><Link className="back-link" href="/">← All UPSC sources</Link><p className="pyq-kicker">{initialExam}</p></> : null}<h1>{preparationExam ? `${preparationExam} question library` : initialExam ? `${initialExam} question library` : "Question library"}</h1></div></header>
      <section className="library-source-filter" aria-label="Exam sources"><span className="library-source-filter-label">Sources</span><div role="group" aria-label="Included exam sources">{filterExams.map(exam=>{const active=enabledExams.includes(exam),available=sourceFilterCounts[exam];return <button type="button" key={exam} disabled={!restored||loading||available===0} aria-label={`${exam}, ${format(available)} questions, ${active?'included':'excluded'}`} aria-pressed={active} style={{"--exam-color":PYQ_EXAM_COLORS[exam]} as CSSProperties} onClick={()=>toggleSource(exam)}><strong>{exam}</strong><b>{format(available)}</b></button>})}</div></section>
    </div>
    <div className={`scope-library-layout explorer-layout ${selectedIds.length ? "has-selection" : "no-selection"}`}>
      <h2 className="library-column-label library-column-label-left">Library</h2>
      <h2 className="library-column-label library-column-label-middle">{current ? ({subject:"Sections",head:"Chapters",topic:"Subparts",subtopic:"Subpart"} as const)[current.kind] : "Subjects"}</h2>
      <aside className="scope-syllabus-rail">
          <div ref={libraryDrawer} id="scope-syllabus-content" className="scope-syllabus-content" data-mobile-open={syllabusOpen ? "true" : "false"} role={syllabusOpen ? "dialog" : undefined} aria-modal={syllabusOpen || undefined} aria-label={syllabusOpen ? "Library" : undefined}>
            <button type="button" className="explorer-drawer-close" onClick={() => setSyllabusOpen(false)}>Close library ×</button>
            <SyllabusNavigation index={index} focusPath={focusPath} expandedIds={expandedIds} preferredExam={initialExam} visibleSubjectIds={visibleSubjectIds} disabled={loading || !restored} onBrowse={browse} onBrowseRoot={browseRoot} onToggle={toggleBranch} />
          </div>
      </aside>

      <section ref={libraryBrowser} className="scope-refine scope-library-browser" aria-labelledby="scope-refine-title">
        <h2 id="scope-refine-title" className="visually-hidden">{current ? `Browse ${current.label}` : "Browse subjects"}</h2>
        <ScopeFlow inventory={workingInventory} paths={filteredPaths} focusId={focusId} preferredExam={initialExam} enabledExams={enabledExams} visibleSubjectIds={visibleSubjectIds} onAdd={addToTest} onRemove={remove} onBrowse={browse} onBack={goBack} onBrowseRoot={browseRoot} onBrowseSyllabus={openSyllabus} disabled={loading || !restored} />
        <p className="visually-hidden" role="status" aria-live="polite">{notice}</p>
      </section>

      <aside ref={testDrawer} className="selection-dock scope-dock scope-test-summary" data-mobile-open={testPanelOpen} role={testPanelOpen ? "dialog" : undefined} aria-modal={testPanelOpen || undefined} aria-labelledby="practice-summary-title">
        <div className="explorer-test-heading">
          <div className="test-cart-title">
            <h2 id="practice-summary-title">Your test</h2>
            {hasExplicitSelection ? <span className="test-cart-parts" data-testid="test-scope-label">{format(selectedIds.length)} {selectedIds.length === 1 ? "part" : "parts"}</span> : null}
          </div>
          <button ref={testCloseButton} type="button" className="explorer-drawer-close" aria-label="Close test panel" onClick={() => setTestPanelOpen(false)}>×</button>
          {hasExplicitSelection ? <button type="button" className="explorer-clear" disabled={loading} onClick={clearSelection}>Clear all</button> : null}
        </div>
        <div className="scope-dock-body">
          {hasExplicitSelection ? <ol className="explorer-test-items" role="list">{selectedIds.map((id, position) => {
            const node = index.nodesById.get(id)!;
            const context = ancestors(id, index).slice(0, -1).map((parent) => parent.label).join(" › ");
            const leaves = index.leavesById.get(id) || [];
            const selectedPaths = Object.fromEntries(leaves.filter(leaf => Object.hasOwn(filteredPaths, leaf.id)).map(leaf => [leaf.id, filteredPaths[leaf.id]]));
            const metric = selectionCountsByYears(selectedPaths, index, workingInventory.questionYearsById, selectedYearsByExam);
            return <li key={id}>
              <span className="test-item-number" aria-hidden="true">{format(position + 1)}</span>
              <div className="test-item-copy">
                <strong>{node.label}</strong>
                {context ? <small className="test-item-path">{context}</small> : null}
              </div>
              <div className="test-item-count"><strong>{format(metric.matchingCount)}</strong><small>MCQs</small></div>
              <button type="button" className="test-item-remove" disabled={loading} aria-label={`Remove ${node.label} from test`} onClick={() => remove(id)}>
                <span className="test-item-bin" aria-hidden="true" />
              </button>
            </li>;
          })}</ol> : <p className="test-cart-empty" data-testid="test-scope-label">No questions added</p>}
        </div>
        <div className="scope-dock-footer"><div className="scope-matching test-cart-total" data-testid="matching-count"><strong>{format(totals.matchingCount)}</strong><span>unique MCQs</span></div><button type="button" className="start-practice" disabled={!restored || totals.matchingCount === 0 || loading} onClick={openSetup}>{summaryActionLabel}</button>{draftWarning ? <p className="scope-shortage">{draftWarning}</p> : null}</div>
      </aside>
    </div>
    {syllabusOpen || testPanelOpen ? <button type="button" className="explorer-overlay" aria-label="Close panels" onClick={() => { setSyllabusOpen(false); setTestPanelOpen(false); }} /> : null}
    <div className="scope-mobile-bar"><button type="button" className="explorer-test-toggle" aria-expanded={testPanelOpen} onClick={() => { setSyllabusOpen(false); setTestPanelOpen((open) => !open); }}><strong>{format(totals.matchingCount)} MCQs</strong><span>Your test ↑</span></button><button type="button" disabled={!restored || totals.matchingCount === 0 || loading} onClick={openSetup}>{summaryActionLabel}</button></div>
    {setupOpener ? <PracticeSetupDialog matchingCount={totals.matchingCount} selectedTopics={selectedTopics} examMetrics={setupSourceMetrics} count={count} order={order} durationChoice={durationChoice} customMinutes={customMinutes} includeAnswerKey={includeAnswerKey} shortage={shortage} validDuration={validDuration} loading={loading} exporting={exporting} canStart={canStart} error={error} opener={setupOpener} onRemoveTopic={remove} onExam={toggleSetupSource} onCount={(value) => { setCount(value); setError(""); }} onOrder={setOrder} onDuration={(value) => { setDurationChoice(value); setError(""); }} onCustomMinutes={setCustomMinutes} onIncludeAnswerKey={setIncludeAnswerKey} onStart={() => void startPractice()} onExport={() => void exportPaper()} onCancel={() => { setSetupOpener(null); setError(""); }} /> : null}
  </main></>;
}
