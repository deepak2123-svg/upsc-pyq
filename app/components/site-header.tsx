import Link from "next/link";

const navigationLinks = [
  { href: "/trends", label: "Trends", prefetch: false },
  { href: "/papers", label: "Practice Official Papers" },
  { href: "/attempts", label: "Attempts" },
  { href: "/bookmarks", label: "Bookmarks" },
];

export function SiteHeader({ searchQuery = "", designTestUrl = "/design-test" }: {
  searchQuery?: string;
  designTestUrl?: string;
}) {
  return (
    <header className="pyq-header">
      <div className="pyq-header-inner">
        <Link className="pyq-brand" href="/" prefetch={false} aria-label="UPSC.PYQ.Practise home">
          <span className="pyq-brand-mark" aria-hidden="true">PYQ</span>
          <span>UPSC.PYQ.Practise</span>
        </Link>
        <form className="pyq-header-search" action="/" method="get" role="search">
          <input id="pyq-term" aria-label="PYQ term" name="q" type="search" defaultValue={searchQuery} maxLength={160} placeholder="Search PYQs" autoComplete="off" />
          <button type="submit" aria-label="Search PYQs"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/></svg></button>
        </form>
        <nav className="pyq-nav" aria-label="Primary navigation">
          <Link className="pyq-design-link" href={designTestUrl} aria-label="Design your own test">
            <span className="pyq-design-full">Design your own test</span>
            <span className="pyq-design-short">Design test</span>
          </Link>
          <div className="pyq-nav-links">
            {navigationLinks.map(({ href, label, prefetch }) => <Link key={href} href={href} prefetch={prefetch}>{label}</Link>)}
          </div>
          <details className="pyq-nav-menu">
            <summary>Menu</summary>
            <div className="pyq-nav-panel">
              {navigationLinks.map(({ href, label, prefetch }) => <Link key={href} href={href} prefetch={prefetch}>{label}</Link>)}
            </div>
          </details>
        </nav>
      </div>
    </header>
  );
}
