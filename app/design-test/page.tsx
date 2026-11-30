import type { Metadata, Viewport } from "next";
import { DesignTest } from "../components/design-test";
import { SiteHeader } from "../components/site-header";

export const metadata: Metadata = { title: "Design your own test" };
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover" };

export default async function DesignTestPage({ searchParams }: {
  searchParams: Promise<{ exam?: string; view?: string; step?: string }>;
}) {
  const { exam, view, step } = await searchParams;
  return <><SiteHeader /><DesignTest initialExam={exam} initialView={view} initialStep={step} /></>;
}
