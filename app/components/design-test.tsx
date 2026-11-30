"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useDeferredValue } from "react";
import { allocateCustomPractice, customPracticePool, customPracticeViews, CUSTOM_PRACTICE_MAX_QUESTIONS } from "../../lib/custom-practice";
import { designTestDraftKey, designTestHref, designTestLocationKey, readDesignDraft, writeDesignDraft, emptyDesignDraft, type DesignDraft as Draft } from "../../lib/design-test-draft";
import { PREPARATION_EXAMS, isPreparationExam, type PreparationExam } from "../../lib/preparation-exams";
import { unpackExplorerInventory, type CompactExplorerInventory } from "../../lib/preparation-explorer-inventory";
import { ancestors, buildSelectionIndex, type SelectionIndex } from "../../lib/practice-selection";
import { createLocalAttempt } from "../../lib/practice-store";
import type { PracticeRecipeV6, PracticeSnapshot } from "../../lib/practice-types";
import { PYQ_EXAMS, type PyqExam } from "../../lib/pyq-exams";
import "./design-test.css";

const papers = {
  CSE: [["cse-gs", "GS Paper I"], ["cse-csat", "GS Paper II / CSAT"]],
  CDS: [["cds-gk", "General Knowledge"], ["cds-english", "English"], ["cds-maths", "Elementary Mathematics"]],
  NDA: [["nda-gs", "GAT · General Studies"], ["nda-gat", "GAT · All sections"], ["nda-science", "GAT · Science"], ["nda-english", "GAT · English"], ["nda-maths", "Mathematics"]],
} as const;
const stepNames = ["Paper", "Topics", "Review"] as const;
const stepTitles = ["Confirm the paper", "Build your question mix", "Review your test"];
const format = new Intl.NumberFormat("en-IN");
type Step = (typeof stepNames)[number];
type BuilderLocation = { exam: PreparationExam; viewId: string; step: Step };
type Inventory = ReturnType<typeof unpackExplorerInventory>;
type PaperInventory = { inventory?: Inventory; error?: string };

function getLocation(exam: unknown, viewId: unknown, step: unknown): BuilderLocation {
  const target = isPreparationExam(exam) ? exam : "CSE";
  return {
    exam: target,
    viewId: papers[target].find(([id]) => id === viewId)?.[0] ?? papers[target][0][0],
    step: step === "topics" ? "Topics" : step === "review" ? "Review" : "Paper",
  };
}

function selectYears({ yearMode, chosenYears, fromYear, toYear }: Pick<Draft, "yearMode" | "chosenYears" | "fromYear" | "toYear">, available: number[]) {
  if (yearMode === "all") return undefined;
  if (yearMode === "individual") return available.filter(year => chosenYears.includes(year));
  const from = fromYear ?? available.at(-1);
  const to = toYear ?? available[0];
  return available.filter(year => year >= (from ?? Infinity) && year <= (to ?? -Infinity));
}

function yearsLabel(draft: Draft, years: number[] | undefined) {
  if (!years) return "All years";
  if (draft.yearMode === "range" && years.length > 1) return `${years.at(-1)}–${years[0]}`;
  return years.join(", ");
}

function readAddress(remember: boolean) {
  const params = new URLSearchParams(window.location.search);
  if (remember && !params.has("exam") && !params.has("view") && !params.has("step")) {
    try {
      const saved = JSON.parse(sessionStorage.getItem(designTestLocationKey) || "null");
      if (saved) return getLocation(saved.exam, saved.viewId, String(saved.step).toLowerCase());
    } catch { /* Open on the first step if a remembered location is unavailable. */ }
  }
  return getLocation(params.get("exam"), params.get("view"), params.get("step"));
}

function TopicPicker({ index, roots, scopeIds, candidateIds, added, onAdd, onClose }: {
  index: SelectionIndex;
  roots: string[];
  scopeIds: Set<string>;
  candidateIds: (id: string) => string[];
  added: Set<string>;
  onAdd: (id: string) => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const results = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const search = useDeferredValue(query.trim().toLocaleLowerCase());
  const [folder, setFolder] = useState<string | null>(null);
  const [limit, setLimit] = useState(40);
  const path = folder ? ancestors(folder, index) : [];
  const showIds = useMemo(() => {
    if (!search) return (folder ? (index.childrenById.get(folder) ?? []).map(node => node.id) : roots).filter(id => scopeIds.has(id));
    const matches = [...scopeIds].filter(id => index.nodesById.get(id)!.label.toLocaleLowerCase().includes(search));
    const rank = (id: string) => {
      const node = index.nodesById.get(id)!;
      const label = node.label.toLocaleLowerCase();
      return label === search ? 0 : label.startsWith(search) ? 1 : 2;
    };
    return matches.sort((a, b) => rank(a) - rank(b) || index.nodesById.get(a)!.label.localeCompare(index.nodesById.get(b)!.label));
  }, [search, scopeIds, roots, index, folder]);

  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
    dialog.current?.querySelector<HTMLButtonElement>(".design-dialog-done")?.focus({ preventScroll: true });
  }, []);

  function browse(id: string | null) {
    setFolder(id);
    setQuery("");
    setLimit(40);
    results.current?.scrollTo(0, 0);
    results.current?.focus({ preventScroll: true });
  }

  return <dialog ref={dialog} className="design-topics-dialog" aria-labelledby="design-picker-title" onClose={onClose}>
    <header className="design-dialog-head">
      <h2 id="design-picker-title">Add topics</h2>
      <button type="button" className="design-secondary design-dialog-done" onClick={() => dialog.current?.close()}>Done</button>
    </header>
    <input type="search" className="design-topic-search" aria-label="Search syllabus" placeholder="Search syllabus" value={query} onChange={event => {
      setQuery(event.target.value);
      setLimit(40);
      results.current?.scrollTo(0, 0);
    }} />
    {!search && folder ? <div className="design-topic-location">
      <button type="button" className="design-secondary" onClick={() => browse(path.at(-2)?.id ?? null)}>← Up</button>
      <strong>{path.at(-1)?.label}</strong>
    </div> : null}
    <div ref={results} tabIndex={-1} className="design-dialog-list" aria-label="Syllabus topics">
      {showIds.length ? <ul>
        {showIds.slice(0, limit).map(id => {
          const node = index.nodesById.get(id)!;
          const parent = search ? ancestors(id, index).slice(0, -1).map(part => part.label).join(" › ") : "";
          const children = index.childrenById.get(id)?.some(child => scopeIds.has(child.id));
          const available = candidateIds(id).length;
          const selected = added.has(id);
          return <li key={id} className="design-picker-row">
            <div>
              {children ? <button type="button" className="design-picker-open" aria-label={`Browse ${node.label}`} onClick={() => browse(id)}>{node.label} <span aria-hidden="true">›</span></button> : <strong>{node.label}</strong>}
              {parent ? <small>{parent}</small> : null}
              <small>{format.format(available)} available</small>
            </div>
            <button type="button" className="design-secondary" aria-label={`${selected ? "Added" : "Add"} ${node.label}`} disabled={selected || available === 0} onClick={() => onAdd(id)}>{selected ? "Added" : "Add"}</button>
          </li>;
        })}
      </ul> : <p className="design-empty">No topics match your search. Try a shorter term.</p>}
      {showIds.length > limit ? <button type="button" className="design-secondary design-more" onClick={() => setLimit(value => value + 40)}>Show more topics</button> : null}
    </div>
    <footer className="design-dialog-footer" aria-live="polite">{added.size} {added.size === 1 ? "topic" : "topics"} selected</footer>
  </dialog>;
}

function TestFilters({ draft, availableYears, compatible, onChange }: {
  draft: Draft;
  availableYears: number[];
  compatible: PyqExam[];
  onChange: (changes: Partial<Draft>) => void;
}) {
  const { yearMode, chosenYears, sources } = draft;
  return <details className="design-filters">
    <summary>Years and sources <span>{yearMode === "all" ? "All years" : "Filtered years"}</span></summary>
    <fieldset className="design-years">
      <legend>Years</legend>
      <p>Apply the same years to every topic.</p>
      <div className="design-choice-group" role="group" aria-label="Year filter">
        {([["all", "All years"], ["range", "Year range"], ["individual", "Choose years"]] as const).map(([mode, label]) =>
          <button type="button" key={mode} aria-pressed={yearMode === mode} onClick={() => onChange({ yearMode: mode })}>{label}</button>)}
      </div>
      {yearMode === "range" ? <div className="design-filter-range">
        <label>From year<select value={draft.fromYear ?? availableYears.at(-1) ?? ""} onChange={event => onChange({ fromYear: Number(event.target.value) })}>
          {availableYears.map(year => <option key={year}>{year}</option>)}
        </select></label>
        <label>To year<select value={draft.toYear ?? availableYears[0] ?? ""} onChange={event => onChange({ toYear: Number(event.target.value) })}>
          {availableYears.map(year => <option key={year}>{year}</option>)}
        </select></label>
      </div> : null}
      {yearMode === "individual" ? <div className="design-year-options design-choice-group" role="group" aria-label="Individual years">{availableYears.map(year =>
        <button type="button" key={year} aria-pressed={chosenYears.includes(year)} onClick={() => onChange({
          chosenYears: chosenYears.includes(year) ? chosenYears.filter(item => item !== year) : [...chosenYears, year],
        })}>{year}</button>)}</div> : null}
    </fieldset>
    <fieldset className="design-years">
      <legend>Exam sources</legend>
      <div className="design-choice-group" role="group" aria-label="Exam sources">
        {compatible.map(exam => <button type="button" key={exam} aria-pressed={sources.includes(exam)} onClick={() => onChange({
          sources: sources.includes(exam) ? sources.filter(source => source !== exam) : [...sources, exam],
        })}>{exam}</button>)}
      </div>
    </fieldset>
  </details>;
}

export function DesignTest({ initialExam, initialView, initialStep }: {
  initialExam?: string;
  initialView?: string;
  initialStep?: string;
}) {
  const router = useRouter();
  const [location, setLocation] = useState(() => getLocation(initialExam, initialView, initialStep));
  const [draft, setDraft] = useState(emptyDesignDraft);
  const [ready, setReady] = useState(false);
  const [catalogues, setCatalogues] = useState<Partial<Record<PreparationExam, PaperInventory>>>({});
  const [pickerOpen, setPickerOpen] = useState(false);
  const [sending, setSending] = useState<"online" | "print" | null>(null);
  const [error, setError] = useState("");
  const [revisionChanged, setRevisionChanged] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const pickerTrigger = useRef<HTMLButtonElement>(null);
  const requesting = useRef(false);
  const refreshFocus = useRef(false);
  const main = useRef<HTMLElement>(null);
  const { exam, viewId, step } = location;
  const record = catalogues[exam];
  const inventory = record?.inventory;
  const paperLabel: string = papers[exam].find(([id]) => id === viewId)?.[1] ?? "";
  const stepIndex = stepNames.indexOf(step);

  useEffect(() => {
    function restore(remember: boolean) {
      const target = readAddress(remember);
      const saved = readDesignDraft(target);
      const actual = target.step === "Review" && !saved.topics.length ? { ...target, step: "Topics" as const } : target;
      if (remember && !window.location.search) {
        window.history.replaceState(window.history.state, "", designTestHref(actual, actual.step === "Paper" ? undefined : actual.step === "Topics" ? "topics" : "review"));
      }
      setLocation(actual);
      setDraft(saved);
      setError("");
      setRevisionChanged(false);
      setPickerOpen(false);
      setReady(true);
    }
    const frame = requestAnimationFrame(() => restore(true));
    const restoreHistory = () => { refreshFocus.current = true; restore(false); };
    window.addEventListener("popstate", restoreHistory);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("popstate", restoreHistory);
    };
  }, []);

  useEffect(() => {
    const viewport = window.visualViewport;
    const page = main.current;
    if (!viewport || !page) return;
    const update = () => {
      const offset = viewport.scale === 1 ? Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop) : 0;
      page.style.setProperty("--design-keyboard-inset", `${offset}px`);
      page.style.setProperty("--design-visual-height", `${viewport.height}px`);
    };
    update();
    viewport.addEventListener("resize", update);
    viewport.addEventListener("scroll", update);
    return () => {
      viewport.removeEventListener("resize", update);
      viewport.removeEventListener("scroll", update);
    };
  }, []);

  useEffect(() => {
    if (!ready || step === "Paper" || record) return;
    const controller = new AbortController();
    void fetch(`/api/pyqs/inventory?preparationExam=${exam}&format=compact`, { signal: controller.signal, cache: "no-store" })
      .then(async response => {
        if (!response.ok) throw new Error();
        const inventory = unpackExplorerInventory(await response.json() as CompactExplorerInventory | Inventory);
        if (inventory.preparationExam !== exam) throw new Error();
        if (!controller.signal.aborted) setCatalogues(current => ({ ...current, [exam]: { inventory } }));
      })
      .catch(() => {
        if (!controller.signal.aborted) setCatalogues(current => ({ ...current, [exam]: { error: "Could not load this syllabus. Try again." } }));
      });
    return () => controller.abort();
  }, [ready, step, exam, record]);

  useEffect(() => {
    if (!refreshFocus.current) return;
    refreshFocus.current = false;
    heading.current?.focus();
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [step]);

  const view = useMemo(() => inventory?.preparationViews ? customPracticeViews(exam, inventory.preparationViews).find(item => item.id === viewId) : undefined, [exam, viewId, inventory]);
  const index = useMemo(() => inventory ? buildSelectionIndex(inventory) : undefined, [inventory]);
  const paperFacts = useMemo(() => {
    if (!inventory || !index || !view) return { years: [], sources: [] };
    const years = new Set<number>();
    const sources = new Set<PyqExam>();
    for (const scopeId of view.subjectIds) {
      for (const leaf of index.leavesById.get(scopeId) ?? []) {
        for (const exam of PYQ_EXAMS) {
          for (const id of leaf.questionIdsByExam?.[exam] ?? []) {
            const year = inventory.questionYearsById[id];
            if (Number.isInteger(year) && !leaf.legacyOnly) {
              years.add(year);
              sources.add(exam);
            }
          }
        }
      }
    }
    return { years: [...years].sort((a, b) => b - a), sources: PYQ_EXAMS.filter(source => sources.has(source)) };
  }, [inventory, index, view]);
  const sources = useMemo(() => paperFacts.sources.filter(source => draft.sources.includes(source)), [paperFacts.sources, draft.sources]);
  const { yearMode, chosenYears, fromYear, toYear } = draft;
  const years = useMemo(() => selectYears({ yearMode, chosenYears, fromYear, toYear }, paperFacts.years), [paperFacts.years, yearMode, chosenYears, fromYear, toYear]);
  const pool = useMemo(() => inventory && index && view ? customPracticePool(index, inventory.questionYearsById, view, sources, years) : undefined, [inventory, index, view, sources, years]);
  const scopeIds = useMemo(() => new Set(pool?.eligibleScopeIds ?? []), [pool]);
  const addedIds = useMemo(() => new Set(draft.topics.map(topic => topic.scopeId)), [draft.topics]);
  const topicQuotas = useMemo(() => draft.topics.map(topic => ({ scopeId: topic.scopeId, count: Number(topic.count) })), [draft.topics]);
  const total = topicQuotas.reduce((sum, topic) => sum + (Number.isSafeInteger(topic.count) && topic.count > 0 ? topic.count : 0), 0);
  const validCounts = topicQuotas.length > 0 && total <= CUSTOM_PRACTICE_MAX_QUESTIONS && topicQuotas.every(topic => Number.isSafeInteger(topic.count) && topic.count > 0);
  const allocation = useMemo(() => validCounts && pool ? allocateCustomPractice(topicQuotas, pool.candidateIds) : undefined, [validCounts, pool, topicQuotas]);
  const shortage = new Set(allocation?.shortages.map(row => row.scopeId));
  const canReview = Boolean(allocation && !allocation.shortages.length && sources.length && (years === undefined || years.length));
  const minutes = draft.minutes.trim() ? Number(draft.minutes) : null;
  const validDuration = minutes === null || Number.isInteger(minutes) && minutes >= 1 && minutes <= 720;

  function go(target: BuilderLocation) {
    setError("");
    setRevisionChanged(false);
    if (target.step !== step) refreshFocus.current = true;
    if (designTestDraftKey(target) !== designTestDraftKey(location)) setDraft(readDesignDraft(target));
    setLocation(target);
    const url = designTestHref(target, target.step === "Paper" ? undefined : target.step === "Topics" ? "topics" : "review");
    if (target.step === step) window.history.replaceState(window.history.state, "", url);
    else window.history.pushState(window.history.state, "", url);
    try { sessionStorage.setItem(designTestLocationKey, JSON.stringify(target)); } catch { /* The URL still records the step. */ }
  }

  function save(changes: Partial<Draft>) {
    const next = { ...draft, ...changes };
    setDraft(next);
    try { writeDesignDraft(location, next); } catch { /* Keep the in-memory draft when storage is unavailable. */ }
    setError("");
  }

  function reloadSyllabus() {
    setCatalogues(current => ({ ...current, [exam]: undefined }));
    go({ ...location, step: "Topics" });
  }

  async function launch(kind: "online" | "print") {
    if (!canReview || !validDuration || !inventory?.taxonomyVersion || requesting.current) return;
    const popup = kind === "print" ? window.open("", "_blank") : null;
    if (kind === "print" && !popup) {
      setError("Your browser blocked the print window. Allow pop-ups for this site and try again.");
      return;
    }
    if (popup) {
      popup.document.title = "Preparing your paper…";
      popup.document.body.textContent = "Preparing your paper…";
    }

    const recipe: PracticeRecipeV6 = {
      version: 6,
      preparationExam: exam,
      viewId,
      taxonomyVersion: inventory.taxonomyVersion,
      sources,
      ...(years ? { years } : {}),
      topicQuotas,
      order: draft.order,
      durationMinutes: minutes,
    };
    requesting.current = true;
    setSending(kind);
    setError("");
    try {
      const response = await fetch("/api/practice-snapshots", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(recipe) });
      const snapshot = await response.json() as PracticeSnapshot & { error?: string; code?: string };
      if (!response.ok) {
        setRevisionChanged(snapshot.code === "catalogue_changed");
        throw new Error(snapshot.error || "Could not prepare this test. Try again.");
      }
      if (snapshot.questions.length !== total || snapshot.topicAllocations?.length !== topicQuotas.length) throw new Error("The question mix changed. Review your topic counts and try again.");
      if (popup) {
        if (popup.closed) throw new Error("The print window was closed. Try printing again.");
        popup.sessionStorage.setItem(`upsc-pyq-print:${snapshot.id}`, JSON.stringify({
          snapshot, includeAnswerKey: draft.includeAnswerKey, paperTitle: `${exam} · ${paperLabel} · Custom test`,
        }));
        popup.opener = null;
        popup.location.replace(`/practice/${snapshot.id}/print`);
      } else {
        try { await createLocalAttempt(snapshot, "/design-test"); }
        catch { throw new Error("This browser could not save your test. Allow browser storage, then try again."); }
        router.push(`/practice/${snapshot.id}`);
        return;
      }
    } catch (reason) {
      popup?.close();
      setError(reason instanceof Error ? reason.message : "Could not prepare this test. Try again.");
    }
    requesting.current = false;
    setSending(null);
  }

  const availabilityIssue = !pool ? "" : !sources.length ? "Choose at least one exam source."
    : years?.length === 0 ? "Choose at least one available year."
    : total > CUSTOM_PRACTICE_MAX_QUESTIONS ? `Choose at most ${format.format(CUSTOM_PRACTICE_MAX_QUESTIONS)} questions per test.`
    : allocation?.shortages.length ? "These topics cannot all reach their counts with unique questions. Lower a marked count or broaden your filters." : "";

  return <main className="design-test" ref={main}>
    <Link className="design-back-library" href={`/prepare/${exam}`}>← Question library</Link>
    <h1>Design your own test</h1>
    <ol className="design-steps" aria-label="Test design progress">
      {stepNames.map((name, position) => <li key={name} aria-current={step === name ? "step" : undefined} data-complete={position < stepIndex}>
        <span aria-hidden="true">{position < stepIndex ? "✓" : position + 1}</span>{name}
      </li>)}
    </ol>
    <section className="design-panel" aria-labelledby="design-step-title" aria-busy={step !== "Paper" && !record}>
      <header className="design-panel-heading">
        <h2 id="design-step-title" ref={heading} tabIndex={-1}>{stepTitles[stepIndex]}</h2>
        {step === "Paper" ? <p>Your paper sets the syllabus. Compatible PYQs can come from several exams.</p>
          : <p className="design-paper-tag">{exam} · {paperLabel}</p>}
      </header>
      {step === "Paper" ? <>
        <fieldset className="design-choice-field">
          <legend>Exam</legend>
          <div className="design-choice-group">{PREPARATION_EXAMS.map(target => <button type="button" key={target}
            disabled={!ready} aria-pressed={exam === target} onClick={() => {
              if (target !== exam) go(getLocation(target, undefined, undefined));
            }}>{target}</button>)}</div>
        </fieldset>
        <fieldset className="design-choice-field">
          <legend>Paper</legend>
          <div className="design-choice-group design-paper-options">{papers[exam].map(([id, label]) => <button type="button" key={id}
            disabled={!ready} aria-pressed={viewId === id} onClick={() => {
              if (id !== viewId) go({ ...location, viewId: id });
            }}>{label}</button>)}</div>
        </fieldset>
      </> : null}
      {step !== "Paper" && !record ? <p role="status" className="design-empty">Loading syllabus…</p> : null}
      {step !== "Paper" && record && (!inventory || !view || !pool) ? <div className="design-empty">
        <p role="alert">{record.error ?? "This paper is unavailable. Go back and choose another paper."}</p>
        {record.error ? <button type="button" className="design-secondary" onClick={reloadSyllabus}>Retry</button> : null}
      </div> : null}
      {step === "Topics" && index && pool && view ? <>
        <div className="design-mix-toolbar">
          <p>Add topics, then set how many questions you want from each.</p>
          <button type="button" ref={pickerTrigger} className="design-secondary" aria-haspopup="dialog" onClick={() => setPickerOpen(true)}>Add topics</button>
        </div>
        {draft.topics.length ? <ul className="design-topic-list">
          {draft.topics.map((topic, position) => {
            const node = index.nodesById.get(topic.scopeId);
            const name = node?.label ?? "Unavailable topic";
            const available = pool.candidateIds(topic.scopeId).length;
            const count = Number(topic.count);
            const malformed = topic.count !== "" && (!Number.isSafeInteger(count) || count < 1);
            const invalid = malformed || count > available || shortage.has(topic.scopeId);
            const availabilityId = `design-topic-available-${position}`;
            return <li key={topic.scopeId}>
              <div className="design-topic-name">
                <strong>{name}</strong>
                <small id={availabilityId}>{format.format(available)} available
                  {malformed ? " · enter a positive whole number" : shortage.has(topic.scopeId) && count <= available ? " · overlaps another topic" : ""}</small>
              </div>
              <label className="design-topic-count">Questions
                <input type="number" inputMode="numeric" min={1} step={1} max={available} placeholder="0"
                  aria-label={`Questions from ${name}`} aria-describedby={availabilityId} aria-invalid={invalid || undefined} value={topic.count}
                  onChange={event => save({ topics: draft.topics.map(row => row === topic ? { ...row, count: event.target.value } : row) })} />
              </label>
              <button type="button" className="design-remove" aria-label={`Remove ${name}`} onClick={() => save({ topics: draft.topics.filter(row => row !== topic) })}>×</button>
            </li>;
          })}
        </ul> : <p className="design-empty">Choose a subject, chapter or subtopic to get started.</p>}
        <TestFilters draft={draft} compatible={paperFacts.sources} availableYears={paperFacts.years} onChange={save} />
        {pickerOpen ? <TopicPicker index={index} roots={view.subjectIds} scopeIds={scopeIds} candidateIds={pool.candidateIds}
          added={addedIds} onAdd={scopeId => save({ topics: [...draft.topics, { scopeId, count: "" }] })}
          onClose={() => { setPickerOpen(false); pickerTrigger.current?.focus(); }} /> : null}
      </> : null}
      {step === "Review" && index && pool ? <>
        <dl className="design-review-facts">
          <div><dt>Years</dt><dd>{yearsLabel(draft, years)}</dd></div>
          <div><dt>Sources</dt><dd>{sources.join(", ") || "None selected"}</dd></div>
          <div><dt>Time limit</dt><dd>{minutes === null ? "Untimed" : `${minutes} min`}</dd></div>
        </dl>
        <ul className="design-review-list" aria-label="Question mix">{topicQuotas.map(topic =>
          <li key={topic.scopeId}><span>{index.nodesById.get(topic.scopeId)?.label ?? "Unavailable topic"}</span><strong>{topic.count}</strong></li>)}</ul>
        {!canReview ? <p role="status">Go back to Topics to adjust your question mix.</p> : null}
        <details className="design-settings"><summary>Test options</summary>
          <div className="design-filter-range">
            <label>Question order<select value={draft.order} onChange={event => save({ order: event.target.value === "shuffle" ? "shuffle" : "newest" })}>
              <option value="newest">Newest first</option><option value="shuffle">Shuffle</option>
            </select></label>
            <label>Time limit in minutes<input type="number" inputMode="numeric" min={1} max={720} placeholder="Untimed" value={draft.minutes}
              onChange={event => save({ minutes: event.target.value })} /></label>
          </div>
          <label className="design-answer-key"><input type="checkbox" checked={draft.includeAnswerKey}
            onChange={event => save({ includeAnswerKey: event.target.checked })} /> Include an answer key in the PDF</label>
          {!validDuration ? <p role="status">Enter 1–720 minutes or leave the time blank.</p> : null}
        </details>
        <button type="button" className="design-secondary design-print" disabled={!canReview || !validDuration || !!sending} onClick={() => void launch("print")}>
          {sending === "print" ? "Preparing PDF…" : "Print / Save as PDF"}
        </button>
      </> : null}
      {availabilityIssue && step !== "Paper" ? <p className="design-error" role="status">{availabilityIssue}</p> : null}
      {error ? <div className="design-error" role="alert">{error}
        {revisionChanged ? <button type="button" className="design-secondary" onClick={reloadSyllabus}>Reload syllabus</button> : null}
      </div> : null}
    </section>
    <footer className="design-actions">
      <div className="design-actions-inner">
        <span className="design-total" aria-live="polite">{step === "Paper" ? <strong>{exam} · {paperLabel}</strong>
          : <><strong>{format.format(total)}</strong> {total === 1 ? "question" : "questions"}</>}</span>
        <div className="design-action-buttons">
          {step !== "Paper" ? <button type="button" className="design-secondary" disabled={!!sending}
            onClick={() => go({ ...location, step: step === "Review" ? "Topics" : "Paper" })}>Back</button> : null}
          {step === "Paper" ? <button type="button" className="design-primary" disabled={!ready} onClick={() => go({ ...location, step: "Topics" })}>Confirm paper</button>
            : step === "Topics" ? <button type="button" className="design-primary" disabled={!canReview} onClick={() => go({ ...location, step: "Review" })}>Continue to review</button>
              : <button type="button" className="design-primary" disabled={!canReview || !validDuration || !!sending} onClick={() => void launch("online")}>
                {sending === "online" ? "Starting…" : "Start test"}</button>}
        </div>
      </div>
    </footer>
  </main>;
}
