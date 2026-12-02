import type { Metadata, Viewport } from "next";
import { DesignTest } from "../components/design-test";
import { SiteHeader } from "../components/site-header";
import { isPreparationExam } from "../../lib/preparation-exams";
import { getDesignPaper } from "../../lib/design-test-draft";
import { preparationExplorerHref } from "../../lib/preparation-explorer-inventory";

export const metadata: Metadata = { title: "Design your own test" };
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover" };

export default async function DesignTestPage({ searchParams }: {
  searchParams: Promise<{ exam?: string; view?: string; step?: string }>;
}) {
  const { exam, view, step } = await searchParams;
  const revision = process.env.VERCEL_DEPLOYMENT_ID || process.env.VERCEL_GIT_COMMIT_SHA;
  const initialPaper = getDesignPaper(exam, view);
  const preloadHref = isPreparationExam(exam) || step === "topics" || step === "review"
    ? preparationExplorerHref(initialPaper.exam, initialPaper.viewId, revision) : undefined;
  return <>
    {preloadHref ? <link rel="preload" as="fetch" href={preloadHref} crossOrigin="anonymous" /> : null}
    <SiteHeader />
    <DesignTest initialExam={exam} initialView={view} initialStep={step} catalogueRevision={revision} />
  </>;
}
