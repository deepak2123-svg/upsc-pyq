import { NextResponse } from "next/server";
import { getSubjectPracticeInventory } from "../../../../lib/pyq-catalog";
import { getPreparationExplorerInventory, getPreparationInventory, getPreparationPaperExplorerInventory } from '../../../../lib/preparation-catalog';
import { isPreparationExam } from '../../../../lib/preparation-exams';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const target = searchParams.get('preparationExam');
  const commit = process.env.VERCEL_GIT_COMMIT_SHA;
  const catalogueHeaders: Record<string, string> = commit ? { 'X-Catalogue-Commit': commit } : {};
  if (target !== null && !isPreparationExam(target)) return NextResponse.json({ error: 'Choose NDA, CDS or CSE.' }, { status: 400 });
  if (target && searchParams.get('format') === 'compact') {
    const viewId = searchParams.get('viewId');
    const inventory = viewId === null ? getPreparationExplorerInventory(target) : getPreparationPaperExplorerInventory(target, viewId);
    if (!inventory) return NextResponse.json({ error: 'Choose a paper offered for this preparation exam.' }, {
      status: 400, headers: { 'Cache-Control': 'no-store' },
    });
    const revision = process.env.VERCEL_DEPLOYMENT_ID || process.env.VERCEL_GIT_COMMIT_SHA;
    // The inventory is public and fixed for this deployment. Old clients and
    // explicit retries still read from the current catalogue at the origin.
    const cacheable = revision && searchParams.get('rev') === revision && !searchParams.has('refresh');
    return NextResponse.json(inventory, {
      headers: { ...catalogueHeaders, 'Cache-Control': cacheable ? 'public, max-age=300, s-maxage=3600' : 'no-store' },
    });
  }
  return NextResponse.json(target ? getPreparationInventory(target) : getSubjectPracticeInventory(), {
    headers: { ...catalogueHeaders, "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400" },
  });
}
