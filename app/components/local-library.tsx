"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode, type Ref } from "react";
import type { Bookmark, LocalAttempt } from "../../lib/practice-types";
import {
  clearPracticeData, deleteAttempt, deleteBookmark, exportPracticeData, listAttempts, listBookmarks,
} from "../../lib/practice-store";

const dateFormat = new Intl.DateTimeFormat("en-IN", {
  day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit",
});

function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Date unavailable" : dateFormat.format(date);
}

function sessionScope(attempt: LocalAttempt) {
  const subjects = [...new Set(attempt.snapshot.questions.map(question => question.subject))];
  return subjects.length === 1 ? subjects[0] : subjects.length ? `${subjects.length} subjects` : "Official PYQs";
}

function sessionExams(attempt: LocalAttempt) {
  return [...new Set(attempt.snapshot.questions.map(question => question.exam))].join(" + ");
}

function useSavedItems<T>(read: () => Promise<T[]>) {
  const [items, setItems] = useState<T[] | null>();

  useEffect(() => {
    let active = true;
    void read().then(result => {
      if (active) setItems(result);
    }, () => {
      if (active) setItems(null);
    });
    return () => { active = false; };
  }, [read]);

  return [items, setItems] as const;
}

type Confirmation = {
  opener: HTMLButtonElement;
  title: string;
  message: string;
  label: string;
  confirm: () => Promise<void>;
};

function useLocalConfirmation() {
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  function close() {
    const opener = confirmation?.opener;
    setConfirmation(null);
    window.requestAnimationFrame(() => {
      if (opener?.isConnected) opener.focus();
      else heading.current?.focus();
    });
  }

  return {
    heading,
    ask: setConfirmation,
    confirmationDialog: confirmation && <LocalDataDialog confirmation={confirmation} onClose={close} />,
  };
}

function LocalDataDialog({ confirmation, onClose }: { confirmation: Confirmation; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    const current = dialog.current;
    current?.showModal();
    cancel.current?.focus();
    return () => { current?.close(); };
  }, []);

  async function confirm() {
    if (pending) return;
    setPending(true);
    setError(false);
    try {
      await confirmation.confirm();
      onClose();
    } catch {
      setPending(false);
      setError(true);
    }
  }

  return (
    <dialog ref={dialog} className="library-confirmation" aria-labelledby="library-confirmation-title"
      aria-describedby="library-confirmation-message" onCancel={event => {
        event.preventDefault();
        if (!pending) onClose();
      }}>
      <h2 id="library-confirmation-title">{confirmation.title}</h2>
      <p id="library-confirmation-message">{confirmation.message}</p>
      {error && <p className="library-error" role="alert">This browser could not update your saved data. Try again.</p>}
      <div className="library-confirmation-actions">
        <button className="library-button" ref={cancel} type="button" aria-disabled={pending}
          onClick={() => { if (!pending) onClose(); }}>Cancel</button>
        <button className="library-button library-button-danger" type="button" aria-disabled={pending}
          onClick={() => void confirm()}>{pending ? "Working…" : confirmation.label}</button>
      </div>
    </dialog>
  );
}

export function AttemptsLibrary() {
  const [attempts, setAttempts] = useSavedItems(listAttempts);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState(false);
  const { heading, ask, confirmationDialog } = useLocalConfirmation();

  async function exportData() {
    if (exporting) return;
    setExporting(true);
    setExportError(false);
    try {
      const blob = new Blob([await exportPracticeData()], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `upsc-pyq-practise-history-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.append(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
    } catch {
      setExportError(true);
    } finally {
      setExporting(false);
    }
  }

  return <LibraryShell title="Attempts" heading={heading} description="Pick up a practice session or review your results."
    actions={<button className="library-button" type="button" onClick={() => void exportData()}
      disabled={!attempts || exporting}>{exporting ? "Exporting…" : "Export history"}</button>}>
    {exportError && <p className="library-error" role="alert">Could not export your history. Try again.</p>}
    {attempts === undefined ? <LibraryLoading item="attempts" /> : attempts === null ? <LibraryStorageError item="attempts" /> :
      attempts.length === 0 ? <EmptyLibrary title="No attempts yet" action="Choose PYQs" /> : (
        <ul className="library-list" role="list" aria-label="Saved attempts">
          {attempts.map(attempt => {
            const completed = attempt.status === "completed";
            const answered = Object.keys(attempt.answers).length;
            const correct = Object.values(attempt.feedback).filter(feedback => feedback.correct).length;
            const accuracy = answered ? Math.round(correct / answered * 100) : 0;
            const scope = sessionScope(attempt);
            const exams = sessionExams(attempt);
            return <li key={attempt.id}>
              <div className="library-attempt-description">
                <p className="library-source">{exams}</p>
                <h2>{scope}</h2>
                <time dateTime={attempt.updatedAt}>{formatDate(attempt.updatedAt)}</time>
              </div>
              <div className="library-attempt-progress">
                <span className="library-session-status" data-completed={completed}>{completed ? "Completed" : "In progress"}</span>
                <p>{answered} of {attempt.snapshot.questions.length} answered</p>
                {completed && <p>{accuracy}% accuracy</p>}
              </div>
              <div className="library-item-actions">
                <Link className="library-button library-button-primary"
                  href={completed ? `/practice/${attempt.id}/results` : `/practice/${attempt.id}`}>
                  {completed ? "View results" : "Resume"}
                </Link>
                <button className="library-button library-button-secondary" type="button"
                  aria-label={`Delete ${scope} attempt`} onClick={event => ask({
                    opener: event.currentTarget,
                    title: "Delete this attempt?",
                    message: `This removes your ${scope} attempt and its answers from this browser.`,
                    label: "Delete attempt",
                    confirm: async () => {
                      await deleteAttempt(attempt.id);
                      setAttempts(current => current?.filter(item => item.id !== attempt.id));
                    },
                  })}>Delete</button>
              </div>
            </li>;
          })}
        </ul>
      )}
    {attempts && <section className="library-storage" aria-labelledby="library-storage-title">
      <div>
        <h2 id="library-storage-title">Data on this device</h2>
        <p>Attempts and bookmarks are saved in this browser.</p>
      </div>
      <button className="library-button library-button-secondary" type="button"
        onClick={event => ask({
          opener: event.currentTarget,
          title: "Clear local practice data?",
          message: "This permanently removes all attempts and bookmarks stored in this browser.",
          label: "Clear local data",
          confirm: async () => {
            await clearPracticeData();
            setAttempts([]);
          },
        })}>Clear local data</button>
    </section>}
    {confirmationDialog}
  </LibraryShell>;
}

export function BookmarksLibrary() {
  const [bookmarks, setBookmarks] = useSavedItems(listBookmarks);
  const { heading, ask, confirmationDialog } = useLocalConfirmation();

  return <LibraryShell title="Bookmarks" heading={heading} description="Questions saved in this browser for another look.">
    {bookmarks === undefined ? <LibraryLoading item="bookmarks" /> : bookmarks === null ? <LibraryStorageError item="bookmarks" /> :
      bookmarks.length === 0 ? <EmptyLibrary title="No bookmarks yet" action="Browse PYQs" /> : (
        <ul className="bookmark-list" role="list" aria-label="Saved bookmarks">
          {bookmarks.map(bookmark => <BookmarkItem key={bookmark.questionId} bookmark={bookmark}
            remove={async () => {
              await deleteBookmark(bookmark.questionId);
              setBookmarks(current => current?.filter(item => item.questionId !== bookmark.questionId));
            }} ask={ask} />)}
        </ul>
      )}
    {confirmationDialog}
  </LibraryShell>;
}

function BookmarkItem({ bookmark, remove, ask }: { bookmark: Bookmark; remove: () => Promise<void>; ask: (confirmation: Confirmation) => void }) {
  const source = `${bookmark.exam} ${bookmark.year} · ${bookmark.paper} · Question ${bookmark.questionNumber}`;
  return <li>
    <div className="library-bookmark-text">
      <h2 className="library-source">{source}</h2>
      <p className="library-bookmark-prompt">{bookmark.prompt}</p>
      <p>{bookmark.subject} · {bookmark.topic}</p>
    </div>
    <button className="library-button library-button-secondary" type="button"
      aria-label={`Remove bookmark for ${source}`} onClick={event => ask({
        opener: event.currentTarget,
        title: "Remove this bookmark?",
        message: source,
        label: "Remove bookmark",
        confirm: remove,
      })}>Remove bookmark</button>
  </li>;
}

function LibraryShell({ title, heading, description, actions, children }: {
  title: string;
  heading: Ref<HTMLHeadingElement>;
  description: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return <main className="pyq-page library-page">
    <header>
      <div>
        <h1 ref={heading} tabIndex={-1}>{title}</h1>
        <p>{description}</p>
      </div>
      {actions && <div className="library-actions">{actions}</div>}
    </header>
    {children}
  </main>;
}

function LibraryLoading({ item }: { item: string }) {
  return <p className="library-state" role="status">Loading saved {item}…</p>;
}

function LibraryStorageError({ item }: { item: string }) {
  return <section className="library-state">
    <p className="library-error" role="alert">Could not load {item} from this browser.</p>
    <button className="library-button" type="button" onClick={() => window.location.reload()}>Reload page</button>
  </section>;
}

function EmptyLibrary({ title, action }: { title: string; action: string }) {
  return <section className="library-state">
    <h2>{title}</h2>
    <Link className="library-button library-button-primary" href="/library">{action} →</Link>
  </section>;
}
