import type { Metadata } from "next";
import { SiteHeader } from "./components/site-header";
import { ArchiveWorkspace } from "./components/archive-workspace";
import { PyqSearch } from './components/pyq-search';
import { getPreparationExplorerInventory } from "../lib/preparation-catalog";

export const metadata: Metadata = {
  title: "Practise Official UPSC PYQs by Subject",
  description: "Combine subjects and subtopics, choose CSE, CAPF, CDS or NDA sources for each path, and practise exact official PYQs.",
};

export default async function Home({searchParams}:{searchParams:Promise<{q?:string}>}) {
  const {q=''}=await searchParams;
  if (q.trim()) return <><SiteHeader searchQuery={q} /><main className="pyq-page is-searching"><PyqSearch query={q}/></main></>;
  return <ArchiveWorkspace key="CSE" initialInventory={getPreparationExplorerInventory("CSE")} />;
}
