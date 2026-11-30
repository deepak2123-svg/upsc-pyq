"use client";

import { useId, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";

const subscribe = () => () => {};
const clientReady = () => true;
const serverReady = () => false;

function useHorizontalOverflow<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [overflow, setOverflow] = useState(false);
  useLayoutEffect(() => {
    const region = ref.current;
    if (!region) return;
    const update = () => setOverflow(region.scrollWidth > region.clientWidth + 1);
    const observer = new ResizeObserver(update);
    observer.observe(region);
    if (region.firstElementChild) observer.observe(region.firstElementChild);
    update();
    return () => observer.disconnect();
  }, []);
  return { ref, overflow };
}

export function PracticeTable({ children, label }: { children: ReactNode; label: string }) {
  const { ref, overflow } = useHorizontalOverflow<HTMLDivElement>();
  return <div className="practice-table">
    {overflow && <p className="practice-table-hint">Scroll to see the full table.</p>}
    <div ref={ref} className="matching-list-scroll" tabIndex={overflow ? 0 : undefined} role={overflow ? "region" : undefined} aria-label={overflow ? label : undefined}>
      {children}
    </div>
  </div>;
}

export function PracticeFormula({ html, display }: { html: string; display: boolean }) {
  const { ref, overflow } = useHorizontalOverflow<HTMLSpanElement>();
  return <span
    ref={ref}
    className={display ? "math-latex math-latex-display practice-formula" : "math-latex practice-formula"}
    tabIndex={overflow ? 0 : undefined}
    role={overflow ? "region" : undefined}
    aria-label={overflow ? "Formula, scroll to see the full expression" : undefined}
    dangerouslySetInnerHTML={{ __html: html }}
  />;
}

export function PracticeFigure({ src, alt }: { src: string; alt: string }) {
  const titleId = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const [zoomed, setZoomed] = useState(false);
  const [open, setOpen] = useState(false);
  const ready = useSyncExternalStore(subscribe, clientReady, serverReady);

  return <>
    <figure className="question-figure">
      <img src={src} alt={alt}/>
      <figcaption>Figure supplied with the original question</figcaption>
      <button ref={opener} className="practice-figure-open" type="button" aria-haspopup="dialog" disabled={!ready} onClick={() => {
        setOpen(true);
        dialog.current?.showModal();
        close.current?.focus();
      }}>Enlarge figure</button>
    </figure>
    <dialog className="practice-figure-dialog" ref={dialog} aria-labelledby={titleId} onClose={() => {
      setOpen(false);
      setZoomed(false);
      opener.current?.focus({ preventScroll: true });
    }}>
      <header className="practice-sheet-header">
        <h2 id={titleId}>Question figure</h2>
        <button type="button" ref={close} onClick={() => dialog.current?.close()}>Close</button>
      </header>
      {open && <div className="practice-figure-scroll" ref={scroller} tabIndex={0} role="region" aria-label="Question figure viewer" data-zoomed={zoomed}>
        <img src={src} alt={alt}/>
      </div>}
      <footer className="practice-figure-actions">
        <button type="button" onClick={() => {
          setZoomed(!zoomed);
          if (zoomed) scroller.current?.scrollTo(0, 0);
        }}>{zoomed ? "Fit to screen" : "Zoom in"}</button>
      </footer>
    </dialog>
  </>;
}
