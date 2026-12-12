"use client";
import {csePaperName} from "../../lib/cse-paper";
import {feedbackAnswerLabel,feedbackAcceptsOption} from '../../lib/answer-options';

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { memo, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type MouseEvent } from "react";
import type { Bookmark, LocalAttempt, PracticeQuestion } from "../../lib/practice-types";
import { csePaperExclusionLabel } from "../../lib/cse-paper";
import { deleteBookmark, getAttempt, listBookmarks, putAttempt, saveBookmark } from "../../lib/practice-store";
import { attemptClock, attemptReturnPath, completeAttempt, formatPracticeTime, hasCompleteFeedback, requestAnswerFeedback } from "../../lib/practice-session";
import { formatPracticePrompt } from "../../lib/practice-prompt";
import { PYQ_EXAM_COLORS } from "../../lib/pyq-exams";
import { PracticePromptView } from "./practice-prompt-view";
import {MathText} from './math-text';
import {PracticeOptionContent} from './practice-option-content';
import { questionCorrectionNotice } from '../../lib/question-review';

type ReadingSize = "small" | "standard" | "large";
const READING_SIZE_KEY = "upsc-pyq-reading-size:v1";
const readingSizes: { value: ReadingSize; label: string; symbol: string }[] = [
  { value: "small", label: "Small", symbol: "A−" },
  { value: "standard", label: "Default", symbol: "A" },
  { value: "large", label: "Large", symbol: "A+" },
];

function ReadingSizeControl({ size, onChange }: { size: ReadingSize; onChange: (size: ReadingSize) => void }) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const control = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const dismiss = (event: PointerEvent) => {
      if (event.target instanceof Node && !control.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, [open]);

  function closeAndFocusTrigger() {
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
  }

  return <div className="practice-reading-size" ref={control}
    onBlur={(event) => {
      if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setOpen(false);
    }}
    onKeyDown={(event) => {
      if (event.key === "Escape" && open) {
        event.stopPropagation();
        closeAndFocusTrigger();
      }
    }}>
    <button type="button" className="reading-size-trigger" ref={trigger} aria-label="Text size"
      title="Text size" aria-expanded={open} aria-controls={panelId} onClick={() => setOpen((expanded) => !expanded)}>Aa</button>
    <div className="reading-size-panel" id={panelId} role="group" aria-label="Question text size" hidden={!open}>
      {readingSizes.map((option) => <button key={option.value} type="button" aria-label={`${option.label} question text`}
        aria-pressed={size === option.value} onClick={() => {
          onChange(option.value);
          closeAndFocusTrigger();
        }}><span aria-hidden="true">{option.symbol}</span>{option.label}</button>)}
    </div>
  </div>;
}

function storedReadingSize(): ReadingSize {
  try {
    const saved = typeof window !== "undefined" && window.localStorage.getItem(READING_SIZE_KEY);
    if (saved === "small" || saved === "standard" || saved === "large") return saved;
  } catch { /* The preference is optional when storage is unavailable. */ }
  return "standard";
}

function paperSection(question: PracticeQuestion) {
  if (question.sourceSection) return question.sourceSection;
  if (question.sourcePaperName) return question.sourcePaperName;
  if (question.exam === "NDA") {
    if (question.subject === "Mathematics") return "Mathematics";
    if (question.subject === "English") return "English";
    if (/science|physics|chemistry|biology/i.test(question.subject)) return "Science";
    return "General Studies";
  }
  if (question.section?.trim()) return question.section.trim();
  if (question.subject === "English") return "English";
  if (/science|physics|chemistry|biology/i.test(question.subject)) return "Science";
  return "General Studies";
}

function officialPaperTitle(questions: PracticeQuestion[]) {
  const first = questions[0];
  if (!first) return "Official paper";
  const singleSource = questions.every((question) => question.exam === first.exam && question.year === first.year
    && question.paper === first.paper && question.sourcePaperName === first.sourcePaperName);
  if (!singleSource) return "Combined official papers";
  const mathematics = questions.every((question) => question.subject === "Mathematics");
  if (first.exam === "NDA") return `NDA · ${mathematics ? "Mathematics" : "GAT"} ${first.paper} · ${first.year}`;
  if (first.exam === "CDS") {
    const paperName = first.sourcePaperName ?? (mathematics ? "Elementary Mathematics" : questions.every((question) => question.subject === "English") ? "English" : "General Knowledge");
    return `CDS ${first.paper} · ${paperName} · ${first.year}`;
  }
  if (first.exam === "CAPF") return `CAPF · Paper ${first.paper} · ${first.year}`;
  return `CSE · ${csePaperName(first.paper)} · ${first.year}`;
}

function isOfficialPaperSession(attempt: LocalAttempt) {
  const recipe = attempt.snapshot.recipe;
  if ("version" in recipe && recipe.version === 5) return true;
  const first = attempt.snapshot.questions[0];
  const singleSource = Boolean(first) && attempt.snapshot.questions.every((question) => question.exam === first.exam && question.year === first.year && question.paper === first.paper);
  return singleSource && "version" in recipe && recipe.version === 4 && Boolean(recipe.frozenScopes?.length);
}

type PaletteFilter = "all" | "unanswered" | "bookmarked";
type PaletteProps = {
  questions: PracticeQuestion[];
  answers: Record<string, string>;
  currentIndex: number;
  bookmarkedIds: Set<string>;
  disabled: boolean;
  sectioned: boolean;
  sectionElapsedSeconds: Record<string, number>;
  onNavigate: (index: number) => void;
};

const PaletteGrid = memo(function PaletteGrid({ questions, answers, currentIndex, bookmarkedIds, disabled, sectioned, sectionElapsedSeconds, onNavigate, filter = "all" }: PaletteProps & { filter?: PaletteFilter }) {
  const sections = useMemo(() => {
    const bySection = new Map<string, { item: PracticeQuestion; index: number }[]>();
    questions.forEach((item, index) => {
      const section = sectioned ? paperSection(item) : "";
      const members = bySection.get(section) ?? [];
      members.push({ item, index });
      bySection.set(section, members);
    });
    const order = ["English", "Science", "General Studies", "Mathematics"];
    return [...bySection].sort(([a], [b]) => order.indexOf(a) - order.indexOf(b));
  }, [questions, sectioned]);
  const visibleSections = sections.map(([section, members]) => ({
    section,
    members: members.filter(({ item }) =>
      filter === "all" || (filter === "unanswered" ? !answers[item.id] : bookmarkedIds.has(item.id))),
  })).filter(({ members }) => members.length > 0);

  return <>
    <div className="palette-legend" aria-label="Question status legend"><span><i className="current" />Current</span><span><i className="answered" />Answered</span><span><i className="saved" />Bookmarked</span><span><i className="unanswered" />Not answered</span></div>
    {visibleSections.length ? visibleSections.map(({ section, members }) => {
      const grid = <div className="palette-grid">{members.map(({ item, index }) => {
        const isCurrent = index === currentIndex;
        const isAnswered = Boolean(answers[item.id]);
        const isSaved = bookmarkedIds.has(item.id);
        const state = [isCurrent ? "current" : "", isAnswered ? "answered" : "unanswered", isSaved ? "saved" : ""].filter(Boolean).join(" ");
        return <button key={item.id} type="button" className={state} aria-current={isCurrent ? "step" : undefined} aria-label={`Question ${index + 1}, ${isAnswered ? "answered" : "not answered"}${isSaved ? ", bookmarked" : ""}`} disabled={disabled} onClick={() => onNavigate(index)}>{index + 1}</button>;
      })}</div>;
      return sectioned ? <section className="palette-section" key={section} aria-label={`${section} questions`}>
        <div className="palette-section-heading"><strong>{section}</strong><span>{formatPracticeTime(sectionElapsedSeconds[section] || 0)}</span></div>
        {grid}
      </section> : <div key={section}>{grid}</div>;
    }) : <p className="practice-palette-empty">{filter === "unanswered" ? "Every question is answered." : "No bookmarked questions in this test."}</p>}
  </>;
});

const QuestionPalette = memo(function QuestionPalette({ answeredCount, scoredCount, ...props }: PaletteProps & { answeredCount: number; scoredCount: number }) {
  const countLabel = scoredCount === props.questions.length ? 'answered' : 'scored questions answered';
  return <aside className="question-palette" aria-label="Question palette">
    <div className="palette-heading"><div><strong>Questions</strong><span>{answeredCount}/{scoredCount} {countLabel}</span></div></div>
    <div className="palette-body"><PaletteGrid {...props}/></div>
  </aside>;
});

function MobileQuestionPalette({ onDismiss, ...props }: PaletteProps & { onDismiss: (restoreFocus: boolean) => void }) {
  const [filter, setFilter] = useState<PaletteFilter>("all");
  const dialogRef = useRef<HTMLDialogElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const jumped = useRef(false);

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (!dialog.open) dialog.showModal();
    dialog.querySelector<HTMLElement>(".practice-sheet-close")?.focus();
    const scroller = scrollRef.current;
    const current = scroller?.querySelector('[aria-current="step"]');
    if (scroller && current) {
      scroller.scrollTop = Math.max(0, current.getBoundingClientRect().top - scroller.getBoundingClientRect().top - scroller.clientHeight / 2);
    }
  }, []);

  useEffect(() => {
    const compact = window.matchMedia("(width < 1180px)");
    const closeOnDesktop = () => { if (!compact.matches) dialogRef.current?.close(); };
    compact.addEventListener("change", closeOnDesktop);
    return () => compact.removeEventListener("change", closeOnDesktop);
  }, []);

  const close = () => dialogRef.current?.close();
  return <dialog id="practice-question-sheet" className="practice-question-sheet" ref={dialogRef} aria-labelledby="practice-question-sheet-title" onClose={() => onDismiss(!jumped.current)}>
    <div className="practice-sheet-layout">
      <header className="practice-sheet-header">
        <div><h2 id="practice-question-sheet-title">Questions</h2><p>{props.currentIndex + 1} of {props.questions.length} · {props.sectioned ? paperSection(props.questions[props.currentIndex]) : "Practice"}</p></div>
        <button type="button" className="practice-sheet-close" onClick={close}>Close</button>
      </header>
      <div className="practice-palette-filters" role="group" aria-label="Question filters">
        {([["all", "All"], ["unanswered", "Unanswered"], ["bookmarked", "Bookmarked"]] as const).map(([value, label]) =>
          <button key={value} type="button" aria-pressed={filter === value} onClick={() => {
            setFilter(value);
            scrollRef.current?.scrollTo(0, 0);
          }}>{label}</button>
        )}
      </div>
      <div className="practice-sheet-scroll" ref={scrollRef}>
        <PaletteGrid {...props} filter={filter} onNavigate={(index) => {
          jumped.current = true;
          close();
          props.onNavigate(index);
        }}/>
      </div>
    </div>
  </dialog>;
}

export function PracticeClient({ id }: { id: string }) {
  return <PracticeAttempt key={id} id={id}/>;
}

function PracticeAttempt({ id }: { id: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [attempt, setAttempt] = useState<LocalAttempt | null>();
  const [busy, setBusy] = useState(false);
  const [bookmarkedIds, setBookmarkedIds] = useState<Set<string>>(() => new Set());
  const [bookmarkPending, setBookmarkPending] = useState(false);
  const [readingSize, setReadingSize] = useState(storedReadingSize);
  const [error, setError] = useState("");
  const [gradeError, setGradeError] = useState("");
  const [gradeRetry, setGradeRetry] = useState(0);
  const [saveFailed, setSaveFailed] = useState(false);
  const [pendingSubmit, setPendingSubmit] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const current = useRef<LocalAttempt | null>(null);
  const writes = useRef<Promise<void>>(Promise.resolve());
  const submitting = useRef(false);
  const expiryTried = useRef(false);
  const pendingCompletion = useRef<LocalAttempt | null>(null);
  const lastSectionTick = useRef<number | null>(null);
  const finishDialog = useRef<HTMLDialogElement>(null);
  const finishOpener = useRef<HTMLButtonElement>(null);
  const paletteOpener = useRef<HTMLButtonElement>(null);
  const headerRef = useRef<HTMLDivElement>(null);
  const promptRef = useRef<HTMLDivElement>(null);
  const focusQuestionIndex = useRef<number | null>(null);
  const queryIndex = searchParams.get("q");

  const chooseReadingSize = useCallback((size: ReadingSize) => {
    setReadingSize(size);
    try { window.localStorage.setItem(READING_SIZE_KEY, size); } catch { /* Keep the in-memory choice. */ }
  }, []);

  const showAttempt = useCallback((value: LocalAttempt) => {
    current.current = value;
    setAttempt(value);
  }, []);

  // Queue immutable snapshots: timer, answer and navigation saves cannot race.
  const persist = useCallback(async (value: LocalAttempt) => {
    const write = writes.current.catch(() => {}).then(() => putAttempt(value));
    writes.current = write;
    await write;
  }, []);

  useEffect(() => {
    let active = true;
    lastSectionTick.current = Date.now();
    void getAttempt(id).then((stored) => {
      if (!active) return;
      current.current = stored || null;
      setAttempt(stored || null);
      setNow(Date.now());
    }).catch(() => {
      if (active) { setAttempt(null); setError("This browser could not open your saved practice. Allow browser storage and reload this page."); }
    });
    return () => { active = false; };
  }, [id]);

  useEffect(() => {
    const value = current.current;
    const requestedIndex = queryIndex === null ? NaN : Number(queryIndex);
    if (value && Number.isInteger(requestedIndex) && requestedIndex >= 0 && requestedIndex < value.snapshot.questions.length && requestedIndex !== value.currentIndex) {
      showAttempt({ ...value, currentIndex: requestedIndex });
    }
  }, [attempt?.id, queryIndex, showAttempt]);

  const finish = useCallback(async (reason: "submitted" | "time_expired" = "submitted") => {
    const value = current.current;
    if (!value || submitting.current) return;
    if (value.status === "completed") { router.push(`/practice/${id}/results`); return; }
    submitting.current = true;
    setBusy(true);
    setError("");
    const completed = pendingCompletion.current || completeAttempt(value, attemptClock(value).expired ? "time_expired" : reason);
    pendingCompletion.current = completed;
    setPendingSubmit(true);
    try {
      await persist(completed);
      showAttempt(completed);
      setSaveFailed(false);
      setPendingSubmit(false);
      router.push(`/practice/${id}/results`);
    } catch {
      setSaveFailed(true);
      setError("Your submission could not be saved in this browser. Your answers remain here. Retry saving before leaving this page.");
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }, [id, persist, router, showAttempt]);

  const attemptStatus = attempt?.status;
  useEffect(() => {
    if (attemptStatus !== "in_progress" || !saveFailed) return;
    const warnBeforeLeaving = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", warnBeforeLeaving);
    return () => window.removeEventListener("beforeunload", warnBeforeLeaving);
  }, [attemptStatus, saveFailed]);

  useEffect(() => {
    if (attemptStatus !== "in_progress") return;
    let ticks = 0;
    function tick() {
      const value = current.current;
      if (!value || value.status !== "in_progress" || pendingCompletion.current) return;
      const timestamp = Date.now();
      setNow(timestamp);
      const clock = attemptClock(value, timestamp);
      if (clock.expired) {
        if (!expiryTried.current) { expiryTried.current = true; void finish("time_expired"); }
        return;
      }
      ticks += 1;
      const elapsedSeconds = value.timingMode === "wall_clock" ? clock.elapsedSeconds : value.elapsedSeconds + 1;
      const previousTick = lastSectionTick.current ?? timestamp - 1000;
      const sectionSeconds = Math.max(0, Math.min(5, Math.round((timestamp - previousTick) / 1000)));
      lastSectionTick.current = timestamp;
      const officialSession = isOfficialPaperSession(value);
      const activeQuestion = value.snapshot.questions[value.currentIndex];
      const section = activeQuestion ? paperSection(activeQuestion) : "Paper";
      const sectionElapsedSeconds = officialSession
        ? { ...(value.sectionElapsedSeconds || {}), [section]: (value.sectionElapsedSeconds?.[section] || 0) + sectionSeconds }
        : value.sectionElapsedSeconds;
      const next = { ...value, elapsedSeconds, sectionElapsedSeconds };
      showAttempt(next);
      if (ticks % 5 === 0) void persist(next).catch(() => {
        setSaveFailed(true);
        setError("Your latest progress could not be saved. Retry saving before leaving this page.");
      });
    }
    const timer = window.setInterval(tick, 1000);
    const onVisible = () => { if (document.visibilityState === "visible") tick(); };
    document.addEventListener("visibilitychange", onVisible);
    if (current.current && attemptClock(current.current).expired) { expiryTried.current = true; void finish("time_expired"); }
    return () => { window.clearInterval(timer); document.removeEventListener("visibilitychange", onVisible); };
  }, [attemptStatus, finish, persist, showAttempt]);

  const question = attempt?.snapshot.questions[attempt.currentIndex];
  const bookmarked = question ? bookmarkedIds.has(question.id) : false;
  const feedback = attempt?.status === "completed" && question && hasCompleteFeedback(attempt) ? attempt.feedback[question.id] : undefined;
  const selectedAnswer = question ? attempt?.answers[question.id] : undefined;

  useEffect(() => {
    let active = true;
    void listBookmarks().then((items) => {
      if (!active) return;
      setBookmarkedIds(new Set(items.map((item) => item.questionId)));
    }).catch(() => { if (active) setBookmarkedIds(new Set()); });
    return () => { active = false; };
  }, [id]);

  useEffect(() => {
    const value = current.current;
    if (!value || value.status !== "completed" || pendingCompletion.current || hasCompleteFeedback(value)) return;
    let active = true;
    setGradeError("");
    void requestAnswerFeedback(value).then(async (graded) => {
      if (!active) return;
      const latest = current.current;
      if (!latest || latest.status !== "completed") return;
      const next = { ...latest, feedback: graded };
      showAttempt(next);
      await persist(next);
    }).catch((failure: unknown) => {
      if (active) setGradeError(failure instanceof Error ? failure.message : "Your answer sheet could not be loaded. Please retry.");
    });
    return () => { active = false; };
  }, [attemptStatus, gradeRetry, persist, showAttempt]);

  const saveChange = useCallback(async (next: LocalAttempt) => {
    showAttempt(next);
    setBusy(true);
    setError("");
    try { await persist(next); setSaveFailed(false); }
    catch { setSaveFailed(true); setError("Your latest progress could not be saved. Your answers remain here. Retry saving before leaving this page."); }
    finally { setBusy(false); }
  }, [persist, showAttempt]);

  async function answer(option: string | null) {
    const value = current.current;
    if (!value || !question || busy || saveFailed || pendingCompletion.current || value.status !== "in_progress" || attemptClock(value).expired) return;
    const answers = { ...value.answers };
    if (option === null) delete answers[question.id];
    else answers[question.id] = option;
    // Older in-progress attempts may contain instant-feedback results. Any edit
    // invalidates that cached grading; the final answer sheet must use new answers.
    await saveChange({ ...value, answers, feedback: {} });
  }

  const focusPrompt = useCallback(() => {
    const prompt = promptRef.current;
    if (!prompt) return;
    prompt.focus({ preventScroll: true });
    const headerHeight = headerRef.current?.getBoundingClientRect().height ?? 0;
    window.scrollBy({ top: prompt.getBoundingClientRect().top - headerHeight - 12, behavior: "instant" });
  }, []);

  const currentIndex = attempt?.currentIndex;
  useLayoutEffect(() => {
    if (currentIndex === undefined || focusQuestionIndex.current !== currentIndex) return;
    focusQuestionIndex.current = null;
    focusPrompt();
  }, [currentIndex, focusPrompt]);

  const navigate = useCallback(async (index: number) => {
    const value = current.current;
    if (!value || busy || pendingCompletion.current) return;
    const next = { ...value, currentIndex: Math.max(0, Math.min(value.snapshot.questions.length - 1, index)) };
    if (next.currentIndex === value.currentIndex) { focusPrompt(); return; }
    focusQuestionIndex.current = next.currentIndex;
    await saveChange(next);
    window.history.replaceState(null, "", `/practice/${id}?q=${next.currentIndex}`);
  }, [busy, focusPrompt, id, saveChange]);
  const jumpToQuestion = useCallback((index: number) => { void navigate(index); }, [navigate]);

  async function toggleBookmark() {
    if (!question || bookmarkPending) return;
    setBookmarkPending(true);
    try {
      if (bookmarked) await deleteBookmark(question.id);
      else {
        const bookmark: Bookmark = { questionId: question.id, exam: question.exam, year: question.year, paper: question.paper, questionNumber: question.questionNumber, subject: question.subject, topic: question.topic, prompt: question.promptLines.join("\n"), savedAt: new Date().toISOString() };
        await saveBookmark(bookmark);
      }
      const nextBookmarked = !bookmarked;
      setBookmarkedIds((ids) => {
        const next = new Set(ids);
        if (nextBookmarked) next.add(question.id); else next.delete(question.id);
        return next;
      });
    } catch { setError("Could not update this bookmark. Try again."); }
    finally { setBookmarkPending(false); }
  }

  if (attempt === undefined) return <main className="practice-loading" aria-busy="true"><div /><div /><div /></main>;
  if (!attempt || !question) return <main className="practice-missing"><p className="pyq-kicker">Local practice</p><h1>This session is not on this device.</h1><p>{error || "Practice history is stored only in this browser."}</p><Link href="/">Return to PYQs</Link></main>;

  const clock = attemptClock(attempt, now);
  const locked = busy || saveFailed || pendingSubmit || clock.expired || attempt.status === "completed";
  const isTimed = clock.remainingSeconds !== null;
  const timerValue = isTimed && attempt.status !== "completed" ? clock.remainingSeconds! : clock.elapsedSeconds;
  const prompt = formatPracticePrompt(question.promptLines,{options:question.options,sharedContext:question.sharedContext});
  const originalNumber = Number.isInteger(question.questionNumber) && question.questionNumber > 0
    ? ` · Q${question.questionNumber}` : "";
  const sourceLabel = `${question.exam} · ${question.paper} · ${question.year}${originalNumber}`;
  const officialPaper = isOfficialPaperSession(attempt);
  const paperTitle = officialPaper ? officialPaperTitle(attempt.snapshot.questions) : "Practice session";
  const exclusionLabel = csePaperExclusionLabel(question.answerKeyStatus);
  const scoredQuestions = attempt.snapshot.questions.filter(item => !csePaperExclusionLabel(item.answerKeyStatus));
  const answeredCount = scoredQuestions.filter(item => attempt.answers[item.id]).length;
  const unattemptedCount = scoredQuestions.length - answeredCount;
  const hasUnscored = scoredQuestions.length !== attempt.snapshot.questions.length;
  const questionPosition = `Question ${attempt.currentIndex + 1} of ${attempt.snapshot.questions.length}`;
  const navigationDisabled = busy || pendingSubmit;
  const paletteProps = {
    questions: attempt.snapshot.questions,
    answers: attempt.answers,
    currentIndex: attempt.currentIndex,
    bookmarkedIds,
    disabled: navigationDisabled,
    sectioned: officialPaper && question.exam === "NDA" && !attempt.snapshot.questions.every((item) => item.subject === "Mathematics"),
    sectionElapsedSeconds: attempt.sectionElapsedSeconds || {},
    onNavigate: jumpToQuestion,
  };
  const bookmarkButton = <button type="button" className="bookmark-action" aria-pressed={bookmarked} disabled={bookmarkPending} onClick={() => void toggleBookmark()}>Bookmark</button>;
  const requestFinish = (event: MouseEvent<HTMLButtonElement>) => {
    if (attempt.status === "completed" || pendingCompletion.current) { void finish(); return; }
    const dialog = finishDialog.current;
    if (dialog && !dialog.open) {
      finishOpener.current = event.currentTarget;
      dialog.showModal();
      dialog.querySelector<HTMLElement>(".continue-practice")?.focus();
    }
  };
  return (
    <main className="practice-shell exam-experience">
      <div ref={headerRef} className="practice-header-shell"><header className="practice-topbar">
        <Link href={attemptReturnPath(attempt)} aria-label="Exit test" onClick={(event) => { if (busy || saveFailed || pendingCompletion.current) { event.preventDefault(); setError("Save your latest progress before leaving this page."); } }}><span aria-hidden="true">‹</span> Exit</Link>
        <span className="practice-paper-title"><strong>{paperTitle}</strong><small>{officialPaper ? "Official paper practice" : "Thematic MCQs"}</small></span>
        <div className="practice-compact-context">
          <span className="practice-compact-progress" aria-label={questionPosition}>Q {attempt.currentIndex + 1} / {attempt.snapshot.questions.length}</span>
          <span className="practice-compact-paper-title">{paperTitle}</span>
        </div>
        <div className="practice-topbar-actions">
          <ReadingSizeControl size={readingSize} onChange={chooseReadingSize} />
          <div className={`practice-timer ${isTimed && timerValue <= 60 && attempt.status !== "completed" ? "is-low" : ""}`}><svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="12" cy="13" r="7"/><path d="M12 10v4l2 1M9 3h6M12 3v3"/></svg><time aria-label={`${isTimed && attempt.status !== "completed" ? "Time remaining" : "Elapsed time"} ${formatPracticeTime(timerValue)}`}>{formatPracticeTime(timerValue)}</time></div>
          <button className={`finish-practice ${attempt.status === "completed" ? "view-results" : ""}`} disabled={busy} onClick={requestFinish}>{busy ? "Saving…" : attempt.status === "completed" ? "View results" : pendingSubmit ? "Retry saving" : "Finish"}</button>
        </div>
      </header>
        <div className="practice-position-track" aria-hidden="true">
          <div style={{ width: `${(attempt.currentIndex + 1) / attempt.snapshot.questions.length * 100}%` }} />
        </div>
      </div>
      <dialog ref={finishDialog} className="finish-confirm-dialog" aria-labelledby="finish-confirm-title" onClose={() => finishOpener.current?.focus({ preventScroll: true })}>
        <h2 id="finish-confirm-title">Finish this test?</h2>
        <p>You have answered <strong>{answeredCount}</strong> of <strong>{scoredQuestions.length}</strong> {hasUnscored ? 'scored questions' : 'questions'}. {unattemptedCount > 0 ? `${unattemptedCount} will remain unattempted.` : hasUnscored ? "Every scored question has an answer." : "Every question has an answer."}</p>
        <div><button type="button" className="continue-practice" onClick={() => finishDialog.current?.close()}>Continue test</button><button type="button" className="confirm-finish" onClick={() => { finishDialog.current?.close(); void finish(); }}>Finish and view results</button></div>
      </dialog>
      {error && <div className="practice-save-error" role="alert"><p>{error}</p>{saveFailed && !pendingSubmit && <button onClick={() => { const value = current.current; if (value) void saveChange(value); }}>Retry saving</button>}</div>}
      <div className="exam-workspace">
        {/* Replace the question atomically: an exiting animated question must not
            retain answer buttons after the palette has moved to another ID. */}
        <article className={`practice-question reading-${readingSize}`} key={question.id}>
          <div className="question-heading">
            <div className="question-context"><span className="visually-hidden">{questionPosition}</span><span className="question-subject-badge">{question.subject}</span>{question.topic ? <span className="question-topic-badge">{question.topic}</span> : null}</div>
            <div className="practice-compact-bookmark">{bookmarkButton}</div>
          </div>
          <div className="question-copy">
            <div className="question-paper">
              {exclusionLabel && <p className="question-origin"><strong>{exclusionLabel}</strong> · Does not count toward your score.</p>}
              <PracticePromptView blocks={prompt} className="practice-prompt" figure={question.figure} underlined={question.underlined} boldItalic={question.boldItalic} codeColumns={question.codeColumns} containerRef={promptRef} accessibleName={questionPosition} interactive />
              <p className="question-origin"><span aria-hidden="true" style={{ background: PYQ_EXAM_COLORS[question.exam] }} />First appeared: <strong>{sourceLabel}</strong></p>
              {questionCorrectionNotice(question) && <p className="question-origin">{questionCorrectionNotice(question)}</p>}
            </div>
            <div className="practice-choice-panel">
              <div className="practice-options" role="group" aria-label="Answer options" aria-busy={busy}>
                {Object.entries(question.options).map(([key, value]) => {
                  const isSelected = selectedAnswer === key;
                  const isCorrect = feedbackAcceptsOption(feedback,key);
                  const isWrong = Boolean(feedback && feedback.disposition !== 'excluded' && isSelected && !feedback.correct);
                  return <button key={key} aria-pressed={isSelected} className={`${isSelected ? "selected" : ""} ${isCorrect ? "correct" : ""} ${isWrong ? "incorrect" : ""}`} disabled={locked} onClick={() => void answer(key)}><span>{key}</span><strong><PracticeOptionContent value={value} src={question.optionFigures?.[key]}/></strong>{isCorrect && <em>Correct answer</em>}{isWrong && <em>Your answer</em>}</button>;
                })}
              </div>
              {attempt.status === "in_progress" && selectedAnswer ? <div className="practice-answer-hint"><button disabled={locked} onClick={() => void answer(null)}>Clear answer</button></div> : null}
            </div>
          </div>
          {attempt.status === "completed" && !feedback && <div className="practice-answer-hint" role="status"><p>{gradeError || "Loading your submitted answer sheet…"}</p>{gradeError && <button onClick={() => setGradeRetry((value) => value + 1)}>Retry answers</button>}</div>}
          {feedback && !(exclusionLabel && feedback.disposition === 'excluded') && <section className={`answer-feedback ${feedback.disposition === 'excluded' ? 'is-excluded' : !selectedAnswer ? "is-unattempted" : feedback.correct ? "is-correct" : "is-incorrect"}`}><div><strong>{feedback.disposition === 'excluded' ? 'Excluded from score' : !selectedAnswer ? `Unattempted · Correct answer: ${feedbackAnswerLabel(feedback)}` : feedback.correct ? `Correct · Answer ${feedbackAnswerLabel(feedback)}` : `Correct answer: ${feedbackAnswerLabel(feedback)} · Your answer: ${selectedAnswer}`}</strong></div>{feedback.explanation ? <p><MathText value={feedback.explanation}/></p> : <p className="explanation-unavailable">No published explanation is available for this question.</p>}</section>}
          <nav className="question-navigation" aria-label="Question navigation">
            <button disabled={navigationDisabled || attempt.currentIndex === 0} onClick={() => void navigate(attempt.currentIndex - 1)}>← Previous</button>
            <div className="practice-desktop-bookmark">{bookmarkButton}</div>
            <button type="button" ref={paletteOpener} className="practice-open-sheet" aria-haspopup="dialog" disabled={navigationDisabled} onClick={() => setPaletteOpen(true)}>Questions</button>
            {attempt.currentIndex < attempt.snapshot.questions.length - 1
              ? <button className="next-question" disabled={navigationDisabled} onClick={() => void navigate(attempt.currentIndex + 1)}><span className="practice-next-wide">Save &amp; next →</span><span className="practice-next-compact">Next →</span></button>
              : <button className="next-question" disabled={busy} onClick={requestFinish}>{attempt.status === "completed" ? "View results" : "Submit test"}</button>}
          </nav>
        </article>
        <QuestionPalette {...paletteProps} answeredCount={answeredCount} scoredCount={scoredQuestions.length}/>
      </div>
      {paletteOpen && <MobileQuestionPalette {...paletteProps} onDismiss={(restoreFocus) => {
        setPaletteOpen(false);
        if (restoreFocus) paletteOpener.current?.focus({ preventScroll: true });
      }}/>}
    </main>
  );
}
