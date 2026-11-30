import { NextResponse } from "next/server";
import { getSubjectPracticeInventory } from "../../../../lib/pyq-catalog";
import { getPreparationExplorerInventory, getPreparationInventory } from '../../../../lib/preparation-catalog';
import { isPreparationExam } from '../../../../lib/preparation-exams';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const target = searchParams.get('preparationExam');
  if (target !== null && !isPreparationExam(target)) return NextResponse.json({ error: 'Choose NDA, CDS or CSE.' }, { status: 400 });
  if (target && searchParams.get('format') === 'compact') {
    return NextResponse.json(getPreparationExplorerInventory(target), { headers: { 'Cache-Control': 'no-store' } });
  }
  return NextResponse.json(target ? getPreparationInventory(target) : getSubjectPracticeInventory(), {
    headers: { "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400" },
  });
}
