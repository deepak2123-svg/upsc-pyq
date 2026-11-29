import type { Metadata } from "next";
import { SiteHeader } from "./components/site-header";
import { ArchiveWorkspace } from "./components/archive-workspace";
import { PyqSearch } from './components/pyq-search';
import { getPreparationExplorerInventory } from "../lib/preparation-catalog";
import { PYQ_EXAMS } from "../lib/pyq-exams";

export const metadata: Metadata = {
  title: "Practise Official UPSC PYQs by Subject",
  description: "Combine subjects and subtopics, choose CSE, CAPF, CDS or NDA sources for each path, and practise exact official PYQs.",
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function Home({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q.trim().slice(0, 160) : "";
  const source = typeof params.exam === "string" ? params.exam.toUpperCase() : undefined;
  const exam = PYQ_EXAMS.find(candidate => candidate === source);
  const page = typeof params.page === "string" && /^[1-9]\d*$/.test(params.page) ? Number(params.page) : 1;
  const searching = Boolean(q);
  const inventory = searching ? null : getPreparationExplorerInventory('CSE');
  return <>
    <SiteHeader searchQuery={q} />
    {inventory
      ? <ArchiveWorkspace key="CSE" initialInventory={inventory} />
      : <main className="pyq-page is-searching"><PyqSearch query={q} exam={exam} page={page} /></main>}
  </>;
}
