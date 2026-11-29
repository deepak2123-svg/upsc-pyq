"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";

const destinations = [
  { href: "/", label: "Library" },
  { href: "/papers", label: "Practice Official Papers" },
  { href: "/trends", label: "Trends" },
  { href: "/attempts", label: "Attempts" },
  { href: "/bookmarks", label: "Bookmarks" },
];
const subscribe = () => () => {};
const clientReady = () => true;
const serverReady = () => false;

export function SiteHeader({ searchQuery = "" }: { searchQuery?: string }) {
  const pathname = usePathname() ?? "/";
  return <HeaderContent key={JSON.stringify([pathname, searchQuery])} pathname={pathname} searchQuery={searchQuery} />;
}

function HeaderContent({ pathname, searchQuery }: { pathname: string; searchQuery: string }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState(searchQuery);
  const ready = useSyncExternalStore(subscribe, clientReady, serverReady);
  const header = useRef<HTMLElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  const primaryNav = useRef<HTMLElement>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    primaryNav.current?.querySelector("a")?.focus({ preventScroll: true });
    function dismissOutside(event: PointerEvent) {
      if (event.target instanceof Node && !header.current?.contains(event.target)) setOpen(false);
    }
    function dismissOnEscape(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      setOpen(false);
      menuButton.current?.focus();
    }
    document.addEventListener("pointerdown", dismissOutside);
    document.addEventListener("keydown", dismissOnEscape);
    return () => {
      document.removeEventListener("pointerdown", dismissOutside);
      document.removeEventListener("keydown", dismissOnEscape);
    };
  }, [open]);

  const libraryIsCurrent = (pathname === "/" && !searchQuery) || pathname === "/library"
    || pathname.startsWith("/prepare/") || pathname.startsWith("/exams/");

  return (
    <header className="pyq-header" ref={header}>
      <div className="pyq-header-inner">
        <Link className="pyq-brand" href="/" aria-label="UPSC.PYQ.Practise home">
          <span className="pyq-brand-mark" aria-hidden="true">PYQ</span>
          <span>UPSC.PYQ.Practise</span>
        </Link>
        <form className="pyq-header-search" action="/" method="get" role="search" onFocus={() => setOpen(false)}>
          <input
            ref={input}
            id="pyq-term"
            aria-label="PYQ term"
            name="q"
            type="search"
            enterKeyHint="search"
            defaultValue={searchQuery}
            onChange={event => setQuery(event.target.value)}
            maxLength={160}
            placeholder="Search PYQs"
            autoComplete="off"
          />
          {query && <button className="pyq-search-clear" type="button" aria-label="Clear search term" disabled={!ready} onClick={() => {
            setQuery("");
            if (input.current) {
              input.current.value = "";
              input.current.focus();
            }
          }}><span aria-hidden="true">×</span></button>}
          <button type="submit" aria-label="Search PYQs"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/></svg></button>
        </form>
        <button
          type="button"
          className="pyq-menu-toggle"
          ref={menuButton}
          aria-expanded={open}
          aria-controls="pyq-primary-nav"
          disabled={!ready}
          onClick={() => {
            if (open) menuButton.current?.focus({ preventScroll: true });
            setOpen(!open);
          }}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d={open ? "m6 6 12 12M18 6 6 18" : "M4 6h16M4 12h16M4 18h16"}/></svg>
          Menu
        </button>
        <nav
          className="pyq-nav"
          ref={primaryNav}
          id="pyq-primary-nav"
          aria-label="Primary navigation"
          data-open={open}
          onBlur={event => {
            if (open && event.relatedTarget && !event.currentTarget.contains(event.relatedTarget) && event.relatedTarget !== menuButton.current) {
              setOpen(false);
            }
          }}
        >
          {destinations.map(({ href, label }) => (
            <Link
              key={href}
              href={href}
              aria-current={(href === "/" ? libraryIsCurrent : pathname === href || pathname.startsWith(href + "/")) ? "page" : undefined}
              onClick={() => setOpen(false)}
            >
              {label}
            </Link>
          ))}
        </nav>
      </div>
    </header>
  );
}
