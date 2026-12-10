"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, useDeferredValue, type CSSProperties, type DragEvent, type MouseEvent } from "react";
import { allocateCustomPractice, customPracticeMix, customPracticePaperFacts, customPracticePool, customPracticeViews, CUSTOM_PRACTICE_MAX_QUESTIONS } from "../../lib/custom-practice";
import { designTestDraftKey, designTestHref, designTestLocationKey, designTestPapers as papers, getDesignPaper, readDesignDraft, writeDesignDraft, emptyDesignDraft, type DesignDraft as Draft, type DesignPaper } from "../../lib/design-test-draft";
import { PREPARATION_EXAMS } from "../../lib/preparation-exams";
import { preparationExplorerHref, unpackExplorerInventory, type CompactExplorerInventory } from "../../lib/preparation-explorer-inventory";
import { ancestors, buildSelectionIndex, type SelectionIndex } from "../../lib/practice-selection";
import { createLocalAttempt } from "../../lib/practice-store";
import type { PracticeRecipeV6, PracticeSnapshot } from "../../lib/practice-types";
import { PYQ_EXAMS } from "../../lib/pyq-exams";
import "./design-test.css";

const format = new Intl.NumberFormat("en-IN");
type Step = "Paper" | "Topics" | "Review";
type Pane = "topics" | "mix";
type BuilderLocation = DesignPaper & { step: Step };
type Inventory = ReturnType<typeof unpackExplorerInventory>;
type PaperInventory = { inventory?: Inventory; error?: string };

const phoneWorkbench = "(max-width: 640px)";

function paneScrollStart(workarea: HTMLElement, tabs: HTMLElement) {
  const stickyTop = Number.parseFloat(getComputedStyle(tabs).top) || 0;
  const gap = Number.parseFloat(getComputedStyle(tabs).marginBottom) || 0;
  return Math.max(0, window.scrollY + workarea.getBoundingClientRect().top - stickyTop - tabs.offsetHeight - gap);
}

function getLocation(exam: unknown, viewId: unknown, step: unknown): BuilderLocation {
  return {
    ...getDesignPaper(exam, viewId),
    step: step === "topics" ? "Topics" : step === "review" ? "Review" : "Paper",
  };
}

function selectYears({ yearMode, chosenYears, fromYear, toYear }: Pick<Draft, "yearMode" | "chosenYears" | "fromYear" | "toYear">, available: number[]) {
  if (yearMode === "all") return undefined;
  if (yearMode === "individual") return available.filter(year => chosenYears.includes(year));
  const from = fromYear ?? available[available.length - 1];
  const to = toYear ?? available[0];
  return available.filter(year => year >= (from ?? Infinity) && year <= (to ?? -Infinity));
}

function yearsLabel(draft: Draft, years: number[] | undefined) {
  if (!years) return "All years";
  if (draft.yearMode === "range" && years.length > 1) return `${years[years.length - 1]}–${years[0]}`;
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

function YearFilters({ draft, availableYears, onChange }: {
  draft: Draft;
  availableYears: number[];
  onChange: (changes: Partial<Draft>) => void;
}) {
  const { yearMode, chosenYears } = draft;
  const oldestYear = availableYears[availableYears.length - 1];
  function changeBoundary(boundary: "fromYear" | "toYear", year: number) {
    const from = draft.fromYear ?? oldestYear ?? year;
    const to = draft.toYear ?? availableYears[0] ?? year;
    onChange(boundary === "fromYear"
      ? { fromYear: year, toYear: Math.max(year, to) }
      : { fromYear: Math.min(year, from), toYear: year });
  }

  return <fieldset id="design-year-panel" className="design-years">
    <legend className="design-sr">Question years</legend>
    <div className="design-choice-group" role="group" aria-label="Year filter">
      {([["all", "All years"], ["range", "Year range"], ["individual", "Choose years"]] as const).map(([mode, label]) =>
        <button type="button" key={mode} aria-pressed={yearMode === mode} onClick={() => onChange({ yearMode: mode })}>{label}</button>)}
    </div>
    {yearMode === "range" ? <div className="design-filter-range">
      <label>From year<select value={draft.fromYear ?? oldestYear ?? ""}
        onChange={event => changeBoundary("fromYear", Number(event.target.value))}>
        {availableYears.map(year => <option key={year}>{year}</option>)}
      </select></label>
      <label>To year<select value={draft.toYear ?? availableYears[0] ?? ""}
        onChange={event => changeBoundary("toYear", Number(event.target.value))}>
        {availableYears.map(year => <option key={year}>{year}</option>)}
      </select></label>
    </div> : null}
    {yearMode === "individual" ? <div className="design-year-options design-choice-group" role="group" aria-label="Individual years">
      {availableYears.map(year => <button type="button" key={year} aria-pressed={chosenYears.includes(year)} onClick={() => onChange({
        chosenYears: chosenYears.includes(year) ? chosenYears.filter(item => item !== year) : [...chosenYears, year],
      })}>{year}</button>)}
    </div> : null}
  </fieldset>;
}

type TopicTreeProps = {
  index: SelectionIndex;
  roots: readonly string[];
  scopeIds: ReadonlySet<string>;
  added: ReadonlySet<string>;
  candidateIds: (id: string) => readonly string[];
  hasSelectedDescendant: (id: string) => boolean;
  dragging: string | null;
  onAdd: (id: string, keyboard: boolean) => void;
  onDrag: (id: string | null) => void;
};

function TopicTree({ index, roots, scopeIds, added, candidateIds, hasSelectedDescendant, dragging, onAdd, onDrag }: TopicTreeProps) {
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set());
  const [visited, setVisited] = useState<ReadonlySet<string>>(() => new Set());

  function toggle(id: string) {
    setVisited(current => current.has(id) ? current : new Set(current).add(id));
    setExpanded(current => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }

  function renderNode(id: string) {
    const node = index.nodesById.get(id);
    if (!node || !scopeIds.has(id)) return null;
    const children = (index.childrenById.get(id) ?? []).filter(child => scopeIds.has(child.id));
    const available = candidateIds(id).length;
    const selected = added.has(id);
    const enabled = !selected && available > 0;
    const open = expanded.has(id);
    const childId = "design-children-" + id;
    const availabilityId = "design-available-" + id;
    const label = node.label;
    const description = selected ? "In your test" : format.format(available) +
      (hasSelectedDescendant(id) ? " remaining" : " available");
    const action = selected ? "Added " + label : "Add " + label;
    const summary = <><span className="design-grip" aria-hidden="true">⠿</span>
      <span><span className="design-name">{label}</span><span id={availabilityId} className="design-availability">{description}</span></span></>;
    const addIcon = <span className="design-add-icon" aria-hidden="true">{selected ? "✓" : enabled ? "+" : "−"}</span>;
    const dragProps = {
      draggable: enabled,
      "data-dragging": dragging === id || undefined,
      onDragStart(event: DragEvent<HTMLButtonElement>) {
        if (!enabled) return;
        event.dataTransfer.setData("text/plain", label);
        event.dataTransfer.effectAllowed = "copy";
        onDrag(id);
      },
      onDragEnd: () => onDrag(null),
    };
    const addProps = {
      disabled: !enabled,
      "aria-label": action,
      "aria-describedby": availabilityId,
      onClick: (event: MouseEvent<HTMLButtonElement>) => onAdd(id, event.detail === 0),
    };
    if (!children.length) return <div className="design-branch" key={id}>
      <button type="button" className="design-topic" {...addProps} {...dragProps}>{summary}{addIcon}</button>
    </div>;

    return <div className="design-branch" key={id} data-open={open || undefined}>
      <div className="design-topic-head">
        <button type="button" className="design-topic design-expand" id={"design-open-" + id} aria-expanded={open}
          aria-controls={childId} aria-label={(open ? "Hide " : "Show ") + label + " subtopics"} onClick={() => toggle(id)} {...dragProps}>
          {summary}<span className="design-chevron" aria-hidden="true">›</span>
        </button>
        <button type="button" className="design-add" {...addProps}>{addIcon}</button>
      </div>
      <div className="design-children" id={childId} inert={!open}>
        <div className="design-children-window"><div className="design-children-list">
          {visited.has(id) ? children.map(child => renderNode(child.id)) : null}
        </div></div>
      </div>
    </div>;
  }

  return <section className="design-tray" id="design-syllabus" aria-labelledby="design-topics-heading">
    <h3 id="design-topics-heading">Topics</h3>
    <div className="design-tree">{roots.map(renderNode)}</div>
  </section>;
}

function QuestionBar({ id, name, label, detail, tone, count, requested, available, shortage, entering, onCount, onRemove }: {
  id: string;
  name: string;
  label: string;
  detail: string;
  tone: string;
  count: number;
  requested: number;
  available: number;
  shortage: boolean;
  entering: boolean;
  onCount: (count: number) => void;
  onRemove: () => void;
}) {
  const [editing, setEditing] = useState<string | null>(null);
  const max = Math.min(available, CUSTOM_PRACTICE_MAX_QUESTIONS);
  const noteId = "design-note-" + id;
  const rangeId = "design-quota-" + id;
  const level = max > 1 ? (count - 1) / (max - 1) : max > 0 ? 1 : 0;

  function commit() {
    if (max > 0 && editing !== null && editing.trim() && Number.isSafeInteger(Number(editing))) {
      onCount(Math.max(1, Math.min(max, Number(editing))));
    }
    setEditing(null);
  }

  return <article className="design-block" data-tone={tone} data-entering={entering || undefined}>
    <div className="design-block-head">
      <label htmlFor={rangeId}><strong>{label}</strong>{detail ? <span className="design-parent">{detail}</span> : null}</label>
      <div className="design-quantity">
        <input type="number" className="design-exact-count" aria-label={"Questions from " + name} aria-describedby={noteId}
          inputMode="numeric" disabled={!max} min={1} max={max} step={1} value={editing ?? count}
          onFocus={() => setEditing(String(count))} onChange={event => setEditing(event.target.value)}
          onBlur={commit} onKeyDown={event => { if (event.key === "Enter") event.currentTarget.blur(); }} />
        <span aria-hidden="true"> / {format.format(available)}</span>
        {requested > count ? <small className="design-requested">{format.format(requested)} requested</small> : null}
      </div>
      <button type="button" className="design-remove" aria-label={"Remove " + name} onClick={onRemove}>×</button>
    </div>
    <input type="range" className="design-range" id={rangeId} aria-label={name + " question count"} aria-describedby={noteId}
      aria-invalid={shortage || undefined} disabled={!max} min={max ? 1 : 0} max={max || 1} value={count}
      style={{ "--design-level": level * 100 + "%" } as CSSProperties}
      onChange={event => onCount(Number(event.target.value))} />
    <p className={shortage || !available ? "design-block-note" : "design-sr"} id={noteId}>
      {shortage ? "Shares questions with another selected topic" : available ? format.format(available) + " available" : "No matching questions in this pool"}
    </p>
  </article>;
}

export function DesignTest({ initialExam, initialView, initialStep, catalogueRevision }: {
  initialExam?: string;
  initialView?: string;
  initialStep?: string;
  catalogueRevision?: string;
}) {
  const router = useRouter();
  const [location, setLocation] = useState(() => getLocation(initialExam, initialView, initialStep));
  const [draft, setDraft] = useState(emptyDesignDraft);
  const [ready, setReady] = useState(false);
  const [catalogues, setCatalogues] = useState<Partial<Record<string, PaperInventory>>>({});
  const [pane, setPane] = useState<Pane>("topics");
  const [yearOpen, setYearOpen] = useState(false);
  const [dragging, setDragging] = useState<string | null>(null);
  const [overBoard, setOverBoard] = useState(false);
  const [entering, setEntering] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const [sending, setSending] = useState<"online" | "print" | null>(null);
  const [error, setError] = useState("");
  const [revisionChanged, setRevisionChanged] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const mixHeading = useRef<HTMLHeadingElement>(null);
  const paperControl = useRef<HTMLSelectElement>(null);
  const workarea = useRef<HTMLDivElement>(null);
  const paneTabs = useRef<HTMLDivElement>(null);
  const mixRows = useRef<HTMLDivElement>(null);
  const topicsTab = useRef<HTMLButtonElement>(null);
  const mixTab = useRef<HTMLButtonElement>(null);
  const requesting = useRef(false);
  const refreshCatalogues = useRef(new Set<string>());
  const refreshFocus = useRef(false);
  const phonePositions = useRef<Partial<Record<Pane, number>>>({});
  const pendingPosition = useRef<number | undefined>(undefined);
  const reviewPosition = useRef<{ viewId: string; pane: Pane; y: number; phone: boolean } | undefined>(undefined);
  const { exam, viewId, step } = location;
  const record = catalogues[viewId];
  const inventory = record?.inventory;
  const paperLabel: string = papers[exam].find(([id]) => id === viewId)?.[1] ?? "";

  useEffect(() => {
    function restore(remember: boolean) {
      const target = readAddress(remember);
      const saved = readDesignDraft(target);
      const actual = target.step === "Review" && !saved.topics.length ? { ...target, step: "Topics" as const } : target;
      if (remember && !window.location.search && actual.step !== "Paper") {
        window.history.replaceState(window.history.state, "", designTestHref(actual, actual.step === "Topics" ? "topics" : "review"));
      }
      setLocation(actual);
      setDraft(saved);
      setError("");
      setRevisionChanged(false);
      const savedPosition = reviewPosition.current;
      if (actual.step === "Topics" && savedPosition?.viewId === actual.viewId) {
        setPane(savedPosition.pane);
        pendingPosition.current = savedPosition.phone ? phonePositions.current[savedPosition.pane] : undefined;
      } else {
        setPane(actual.step === "Review" ? "mix" : "topics");
        pendingPosition.current = undefined;
      }
      setYearOpen(false);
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
    if (!ready || step === "Paper" || record) return;
    const controller = new AbortController();
    const refreshing = refreshCatalogues.current.has(viewId);
    const timeout = window.setTimeout(() => controller.abort(), 15_000);
    let active = true;
    void fetch(preparationExplorerHref(exam, viewId, catalogueRevision, refreshing), {
      signal: controller.signal,
      ...(refreshing ? { cache: "no-store" } : {}),
    })
      .then(async response => {
        if (!response.ok) throw new Error();
        const inventory = unpackExplorerInventory(await response.json() as CompactExplorerInventory | Inventory);
        if (inventory.preparationExam !== exam || !inventory.preparationViews ||
          !customPracticeViews(exam, inventory.preparationViews).some(view => view.id === viewId)) throw new Error();
        if (active) {
          refreshCatalogues.current.delete(viewId);
          setCatalogues(current => ({ ...current, [viewId]: { inventory } }));
        }
      })
      .catch(() => {
        if (!active) return;
        const error = controller.signal.aborted
          ? "The syllabus is taking longer than expected. Try again."
          : "Could not load this syllabus. Try again.";
        setCatalogues(current => ({ ...current, [viewId]: { error } }));
      })
      .finally(() => window.clearTimeout(timeout));
    return () => {
      active = false;
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [ready, step, exam, viewId, record, catalogueRevision]);

  useLayoutEffect(() => {
    const phone = matchMedia(phoneWorkbench).matches;
    if (step === "Topics" && phone && pendingPosition.current !== undefined && workarea.current && paneTabs.current) {
      window.scrollTo({ top: paneScrollStart(workarea.current, paneTabs.current) + pendingPosition.current, behavior: "instant" });
      pendingPosition.current = undefined;
      if (refreshFocus.current) {
        const activeTab = pane === "mix" ? mixTab.current : topicsTab.current;
        activeTab?.focus({ preventScroll: true });
      }
      refreshFocus.current = false;
      return;
    }
    if (!refreshFocus.current) return;
    const workbenchFocus = phone ? paperControl.current : mixHeading.current ?? paperControl.current;
    const target = step === "Topics" ? workbenchFocus : heading.current;
    if (!target) return;
    refreshFocus.current = false;
    target.focus({ preventScroll: true });
    const saved = reviewPosition.current;
    const top = step === "Topics" && !phone && saved?.viewId === viewId && !saved.phone ? saved.y : 0;
    pendingPosition.current = undefined;
    window.scrollTo({ top, behavior: "instant" });
  }, [step, pane, inventory, viewId]);

  const view = useMemo(() => inventory?.preparationViews ? customPracticeViews(exam, inventory.preparationViews).find(item => item.id === viewId) : undefined, [exam, viewId, inventory]);
  const index = useMemo(() => inventory ? buildSelectionIndex(inventory) : undefined, [inventory]);
  const paperFacts = useMemo(() => inventory && index && view
    ? customPracticePaperFacts(index, inventory.questionYearsById, view)
    : { years: [], sources: [], sourceCounts: { CSE: 0, CAPF: 0, CDS: 0, NDA: 0 } }, [inventory, index, view]);
  const sources = useMemo(() => paperFacts.sources.filter(source => draft.sources.includes(source)), [paperFacts.sources, draft.sources]);
  const { yearMode, chosenYears, fromYear, toYear } = draft;
  const years = useMemo(() => selectYears({ yearMode, chosenYears, fromYear, toYear }, paperFacts.years), [paperFacts.years, yearMode, chosenYears, fromYear, toYear]);
  const pool = useMemo(() => inventory && index && view ? customPracticePool(index, inventory.questionYearsById, view, sources, years) : undefined, [inventory, index, view, sources, years]);
  const scopeIds = useMemo(() => new Set(pool?.eligibleScopeIds ?? []), [pool]);
  const scopeKey = JSON.stringify(draft.topics.map(topic => topic.scopeId));
  const selectedIds = useMemo(() => JSON.parse(scopeKey) as string[], [scopeKey]);
  const addedIds = useMemo(() => new Set(selectedIds), [selectedIds]);
  const mix = useMemo(() => pool && index ? customPracticeMix(pool, index, selectedIds) : undefined, [pool, index, selectedIds]);
  const rows = useMemo(() => draft.topics.map(({ scopeId, count }) => {
    const available = mix?.candidateIds(scopeId).length ?? 0;
    const stored = Number(count);
    const requested = Number.isSafeInteger(stored) && stored > 0 ? stored : 5;
    return { scopeId, requested, available, count: Math.min(available, requested, CUSTOM_PRACTICE_MAX_QUESTIONS) };
  }), [draft.topics, mix]);
  const topicQuotas = useMemo(() => rows.filter(row => row.count > 0)
    .map(({ scopeId, count }) => ({ scopeId, count })), [rows]);
  const total = topicQuotas.reduce((sum, topic) => sum + topic.count, 0);
  const deferredQuotas = useDeferredValue(topicQuotas);
  const allocation = useMemo(() => {
    if (!mix || !deferredQuotas.length || deferredQuotas.reduce((sum, row) => sum + row.count, 0) > CUSTOM_PRACTICE_MAX_QUESTIONS) return undefined;
    return allocateCustomPractice(deferredQuotas, mix.candidateIds);
  }, [mix, deferredQuotas]);
  const allocationCurrent = deferredQuotas === topicQuotas;
  const shortages = new Set(allocationCurrent ? allocation?.shortages.map(row => row.scopeId) : []);
  const canReview = allocationCurrent && !!allocation && allocation.shortages.length === 0;
  const breakdown = new Map<string, number>();
  if (index) for (const row of topicQuotas) {
    const subject = index.nodesById.get(row.scopeId)?.subjectId;
    if (subject) breakdown.set(subject, (breakdown.get(subject) ?? 0) + row.count);
  }
  const minutes = draft.minutes.trim() ? Number(draft.minutes) : null;
  const validDuration = minutes === null || Number.isInteger(minutes) && minutes >= 1 && minutes <= 720;

  function go(target: BuilderLocation) {
    setError("");
    setRevisionChanged(false);
    if (target.step !== step) refreshFocus.current = true;
    if (target.step === "Review" && step === "Topics") {
      const phone = matchMedia(phoneWorkbench).matches;
      if (phone && workarea.current && paneTabs.current) {
        phonePositions.current[pane] = window.scrollY - paneScrollStart(workarea.current, paneTabs.current);
      }
      reviewPosition.current = { viewId, pane, y: window.scrollY, phone };
    } else if (target.step === "Topics" && step === "Review") {
      setPane("mix");
      pendingPosition.current = phonePositions.current.mix;
    }
    if (designTestDraftKey(target) !== designTestDraftKey(location)) {
      setDraft(readDesignDraft(target));
      setYearOpen(false);
      phonePositions.current = {};
      pendingPosition.current = undefined;
      reviewPosition.current = undefined;
    }
    setDragging(null);
    setOverBoard(false);
    setLocation(target);
    const url = designTestHref(target, target.step === "Paper" ? undefined : target.step === "Topics" ? "topics" : "review");
    if (target.step === step) window.history.replaceState(window.history.state, "", url);
    else window.history.pushState(window.history.state, "", url);
    try { sessionStorage.setItem(designTestLocationKey, JSON.stringify(target)); } catch { /* The URL still records the step. */ }
  }

  function switchPane(next: Pane) {
    if (next === pane) return;
    if (workarea.current && paneTabs.current && matchMedia(phoneWorkbench).matches) {
      const offset = window.scrollY - paneScrollStart(workarea.current, paneTabs.current);
      phonePositions.current[pane] = offset;
      pendingPosition.current = phonePositions.current[next] ?? Math.min(0, offset);
    }
    setPane(next);
  }

  function save(changes: Partial<Draft>) {
    const next = { ...draft, ...changes };
    setDraft(next);
    try { writeDesignDraft(location, next); } catch { /* Keep the in-memory draft when storage is unavailable. */ }
    setError("");
  }

  function setDrag(id: string | null) {
    setDragging(id);
    if (!id) setOverBoard(false);
  }

  function addTopic(id: string, keyboard: boolean) {
    const available = mix?.candidateIds(id).length ?? 0;
    if (!available || addedIds.has(id)) return;
    save({ topics: [...draft.topics, { scopeId: id, count: String(Math.min(5, available)) }] });
    setEntering(id);
    setAnnouncement((index?.nodesById.get(id)?.label ?? "Topic") + " added to your test.");
    if (keyboard) requestAnimationFrame(() => {
      if (matchMedia(phoneWorkbench).matches) mixTab.current?.focus({ preventScroll: true });
      else document.getElementById("design-quota-" + id)?.focus();
    });
  }

  function updateCount(id: string, count: number) {
    save({ topics: draft.topics.map(row => row.scopeId === id ? { ...row, count: String(count) } : row) });
  }

  function removeTopic(id: string) {
    const name = index?.nodesById.get(id)?.label ?? "Topic";
    const position = draft.topics.findIndex(row => row.scopeId === id);
    const rows = mixRows.current;
    const hadFocus = rows?.contains(document.activeElement);
    save({ topics: draft.topics.filter(row => row.scopeId !== id) });
    setAnnouncement(name + " removed.");
    requestAnimationFrame(() => {
      if (!hadFocus) return;
      const buttons = mixRows.current?.querySelectorAll<HTMLButtonElement>(".design-remove");
      const next = buttons?.[position] ?? (buttons?.length ? buttons[buttons.length - 1] : undefined);
      (next ?? (matchMedia(phoneWorkbench).matches ? mixTab.current : mixHeading.current))?.focus({ preventScroll: true });
    });
  }

  function reloadSyllabus() {
    refreshCatalogues.current.add(viewId);
    setCatalogues(current => ({ ...current, [viewId]: undefined }));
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
      topicOverlap: "reserve-descendants",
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

  const availabilityIssue = !pool ? "" : !sources.length ? "Choose at least one question source."
    : years?.length === 0 ? "Choose at least one available year."
    : total > CUSTOM_PRACTICE_MAX_QUESTIONS ? "Choose at most " + format.format(CUSTOM_PRACTICE_MAX_QUESTIONS) + " questions per test."
    : shortages.size ? "Some topics share questions. Lower a marked count or broaden your filters."
    : rows.length && !total ? "No questions match this mix. Broaden your filters or add another topic." : "";
  const selectedYearsLabel = yearsLabel(draft, years) || "Choose years";
  const yearButtonLabel = draft.yearMode === "individual" && years && years.length > 2
    ? format.format(years.length) + " years" : selectedYearsLabel;
  const build = step === "Topics";
  const review = step === "Review";
  const loaded = !!index && !!mix && !!view;
  const subjectTone = (subject?: string) => {
    const label = subject ? index?.nodesById.get(subject)?.label.toLowerCase() ?? "" : "";
    if (label.includes("geography")) return "geography";
    if (label.includes("history")) return "history";
    if (label.includes("econom")) return "economy";
    if (label.includes("environ")) return "environment";
    if (/science|physics|biology|chemistry/.test(label)) return "science";
    return "";
  };

  function rowLabel(id: string) {
    const name = index?.nodesById.get(id)?.label ?? "Unavailable topic";
    return mix?.hasSelectedDescendant(id) ? "Other " + name : name;
  }

  function dropTopic(event: DragEvent<HTMLDivElement>) {
    if (!dragging) return;
    event.preventDefault();
    addTopic(dragging, false);
    setDrag(null);
  }

  return <main className="design-test">
    <Link className="design-back-library" href={"/prepare/" + exam} prefetch={false}>← Question library</Link>
    <h1>Design your own test</h1>
    {step === "Paper" ? <section className="design-exam-screen" aria-labelledby="design-exam-title">
      <h2 id="design-exam-title" ref={heading} tabIndex={-1}>Choose your exam</h2>
      <div className="design-exams">
        {PREPARATION_EXAMS.map(target => <button key={target} type="button" className="design-exam" disabled={!ready}
          onClick={() => {
            setPane("topics");
            go(target === exam ? { ...location, step: "Topics" } : getLocation(target, undefined, "topics"));
          }}>
          <strong>UPSC {target}</strong><span className="design-arrow" aria-hidden="true">→</span>
          <small>{{ CSE: "GS Paper I · CSAT", CDS: "GK · English · Mathematics", NDA: "GAT · Mathematics" }[target]}</small>
        </button>)}
      </div>
    </section> : null}
    {review && !record ? <p role="status" className="design-empty">Loading syllabus…</p> : null}
    {review && record && !loaded ? <div className="design-empty">
      <p role="alert">{record.error ?? "This paper is unavailable. Choose another paper."}</p>
      {record.error ? <button type="button" className="design-quiet" onClick={reloadSyllabus}>Retry</button> : null}
      <button type="button" className="design-quiet" onClick={() => go({ ...location, step: "Paper" })}>Change exam</button>
    </div> : null}
    {build || review && loaded ? <section className="design-build-screen" aria-label="Build your test" hidden={!build}>
      <div className="design-toolbar">
        <button type="button" className="design-quiet design-exam-back" aria-label="Change exam" onClick={() => go({ ...location, step: "Paper" })}>‹ {exam}</button>
        <select ref={paperControl} aria-label="Paper" value={viewId} onChange={event => go({ ...location, viewId: event.target.value })}>
          {papers[exam].map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
        <button type="button" className="design-quiet design-year-trigger" disabled={!loaded} aria-expanded={yearOpen}
          aria-controls={yearOpen ? "design-year-panel" : undefined} onClick={() => setYearOpen(open => !open)}>
          {yearButtonLabel} <span aria-hidden="true">{yearOpen ? "▴" : "▾"}</span>
        </button>
      </div>
      {!record ? <div className="design-syllabus-loading">
        <p role="status">Loading syllabus…</p>
        <div className="design-skeleton" aria-hidden="true"><span /><span /><span /></div>
      </div> : null}
      {record && !loaded ? <div className="design-empty">
        <p role="alert">{record.error ?? "This paper is unavailable. Choose another paper."}</p>
        {record.error ? <button type="button" className="design-quiet" onClick={reloadSyllabus}>Retry</button> : null}
      </div> : null}
      {index && mix && view ? <>
      {yearOpen ? <YearFilters draft={draft} availableYears={paperFacts.years} onChange={save} /> : null}
      <div className="design-sources" role="group" aria-labelledby="design-source-label">
        <span className="design-source-label" id="design-source-label">Question sources</span>
        <div className="design-source-pills">{PYQ_EXAMS.map(source => {
          const compatible = paperFacts.sourceCounts[source] > 0;
          const selected = sources.includes(source);
          return <button key={source} type="button" className="design-source" data-source={source} aria-pressed={selected}
            aria-label={source} disabled={!compatible} aria-description={compatible ? undefined : "No questions for this paper"}
            title={compatible ? undefined : "No questions for this paper"}
            onClick={() => {
              save({ sources: selected ? draft.sources.filter(item => item !== source) : [...draft.sources, source] });
              setAnnouncement(source + (selected ? " excluded." : " included."));
            }}>
            <span className="design-source-mark" aria-hidden="true" />{source}
          </button>;
        })}</div>
        {!sources.length ? <p className="design-source-message">{availabilityIssue}</p> : null}
      </div>
      <div className="design-panes" ref={paneTabs} data-pane={pane} role="group" aria-label="Workbench panels">
        <button type="button" ref={topicsTab} aria-controls="design-syllabus" aria-pressed={pane === "topics"}
          onClick={() => switchPane("topics")}>Topics</button>
        <button type="button" ref={mixTab} aria-controls="design-mix" aria-pressed={pane === "mix"}
          aria-label={"Mix, " + format.format(total) + (total === 1 ? " question" : " questions")}
          onClick={() => switchPane("mix")}>Mix <span className="design-pane-count" aria-hidden="true">{format.format(total)}</span></button>
      </div>
      <div className="design-workarea" ref={workarea} data-pane={pane}>
        <TopicTree key={viewId} index={index} roots={view.subjectIds} scopeIds={scopeIds} added={addedIds}
          candidateIds={mix.candidateIds} hasSelectedDescendant={mix.hasSelectedDescendant} dragging={dragging} onAdd={addTopic} onDrag={setDrag} />
        <section className="design-mix" id="design-mix" aria-labelledby="design-mix-title">
          <header className="design-mix-head">
            <div><h2 id="design-mix-title" ref={mixHeading} tabIndex={-1}>Your test</h2>
              <p className="design-count"><strong>{format.format(total)}</strong> {total === 1 ? "question" : "questions"}</p>
            </div>
            <button type="button" className="design-primary" disabled={!canReview}
              onClick={() => go({ ...location, step: "Review" })}>Preview test <span aria-hidden="true">→</span></button>
          </header>
          {breakdown.size > 1 ? <div className="design-composition" aria-hidden="true">
            {[...breakdown].map(([subject, count]) => <span key={subject} data-tone={subjectTone(subject)} style={{ flexGrow: count }} />)}
          </div> : null}
          {sources.length > 0 && availabilityIssue ? <p className="design-mix-message" role="status">{availabilityIssue}</p> : null}
          <div className="design-board" data-dragging={!!dragging || undefined} data-over={overBoard || undefined}
            onDragOver={event => {
              if (!dragging) return;
              event.preventDefault();
              event.dataTransfer.dropEffect = "copy";
              setOverBoard(true);
            }}
            onDragLeave={event => {
              if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) setOverBoard(false);
            }}
            onDrop={dropTopic}>
            <div className="design-mix-rows" ref={mixRows}>{rows.map(row => {
              const node = index.nodesById.get(row.scopeId);
              const label = rowLabel(row.scopeId);
              const detail = node?.parentId ? ancestors(row.scopeId, index).slice(0, -1).map(part => part.label).join(" › ")
                : mix.hasSelectedDescendant(row.scopeId) ? "Excludes subtopics added separately" : "";
              return <QuestionBar key={row.scopeId} id={row.scopeId} name={node?.label ?? "Unavailable topic"}
                label={label} detail={detail} tone={subjectTone(node?.subjectId)} count={row.count} requested={row.requested}
                available={row.available} shortage={shortages.has(row.scopeId)} entering={entering === row.scopeId}
                onCount={count => updateCount(row.scopeId, count)} onRemove={() => removeTopic(row.scopeId)} />;
            })}</div>
            <div className="design-target">
              {!rows.length ? <span className="design-target-icon" aria-hidden="true">+</span> : null}
              <strong className="design-mouse">{overBoard && dragging ? "Add " + rowLabel(dragging) : rows.length ? "Drop another topic here" : "Drag a topic here"}</strong>
              {!rows.length ? <>
                <strong className="design-touch">Add a topic to start</strong>
                <button className="design-quiet design-compact" type="button" onClick={() => {
                  switchPane("topics");
                  topicsTab.current?.focus({ preventScroll: true });
                }}>Browse topics</button>
              </> : null}
            </div>
          </div>
        </section>
      </div>
      </> : null}
    </section> : null}
    {review && index && mix ? <section className="design-preview" aria-labelledby="design-review-title">
      <button type="button" className="design-quiet design-return" disabled={!!sending}
        onClick={() => go({ ...location, step: "Topics" })}>← Edit mix</button>
      <h2 id="design-review-title" ref={heading} tabIndex={-1}>Review your test</h2>
      <p className="design-paper-tag">{exam} · {paperLabel}</p>
      <dl className="design-review-facts">
        <div><dt>Questions</dt><dd>{format.format(total)}</dd></div>
        <div><dt>Years</dt><dd>{selectedYearsLabel}</dd></div>
        <div><dt>Sources</dt><dd>{sources.join(", ") || "None selected"}</dd></div>
        <div><dt>Time limit</dt><dd>{minutes === null ? "Untimed" : minutes + " min"}</dd></div>
      </dl>
      <ul className="design-review-list" aria-label="Question mix">{topicQuotas.map(topic =>
        <li key={topic.scopeId}><span>{rowLabel(topic.scopeId)}</span><strong>{format.format(topic.count)}</strong></li>)}</ul>
      {availabilityIssue ? <p className="design-error" role="status">{availabilityIssue}</p> : null}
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
      {error ? <div className="design-error" role="alert">{error}
        {revisionChanged ? <button type="button" className="design-quiet" onClick={reloadSyllabus}>Reload syllabus</button> : null}
      </div> : null}
      <div className="design-action-buttons">
        <button type="button" className="design-quiet design-print" disabled={!canReview || !validDuration || !!sending} onClick={() => void launch("print")}>
          {sending === "print" ? "Preparing PDF…" : "Print / Save as PDF"}
        </button>
        <button type="button" className="design-primary" disabled={!canReview || !validDuration || !!sending} onClick={() => void launch("online")}>
          {sending === "online" ? "Starting…" : "Start test"}
        </button>
      </div>
    </section> : null}
    <span className="design-sr" role="status">{announcement}</span>
  </main>;
}
