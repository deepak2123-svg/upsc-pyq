import type { Metadata } from "next";
import { SiteHeader } from "./components/site-header";
import { ArchiveWorkspace } from "./components/archive-workspace";
import { PyqSearch } from './components/pyq-search';
import { getPreparationExplorerInventory } from "../lib/preparation-catalog";

export const metadata: Metadata = {
  title: "Practise Official UPSC PYQs by Subject",
  description: "Combine subjects and subtopics, choose CSE, CAPF, CDS or NDA sources for each path, and practise exact official PYQs.",
};

function firstValue(value?: string | string[]) {
  return Array.isArray(value) ? value[0] : value;
}

export default async function Home({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const query = firstValue(params.q)?.trim().slice(0, 160);
  if (query) {
    return <>
      <SiteHeader searchQuery={query} />
      <main className="pyq-page is-searching">
        <PyqSearch query={query} exam={firstValue(params.exam)} page={firstValue(params.page)} />
      </main>
    </>;
  }
  return <ArchiveWorkspace key="CSE" initialInventory={getPreparationExplorerInventory("CSE")} />;
}
