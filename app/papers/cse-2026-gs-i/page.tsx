import Link from 'next/link';
import paper from '../../../content/cse-2026-gs-i-official-paper.json';
import { SiteHeader } from '../../components/site-header';
import { OfficialPaperLauncher } from '../../components/official-paper-launcher';
import type { PracticeRecipeV5 } from '../../../lib/practice-types';
import { resolvePaperKeys } from '../../../lib/paper-practice-catalog';

const title = 'CSE Prelims 2026 · GS Paper I';
export const metadata = { title };

export default function Cse2026GsPage() {
  const recipe: PracticeRecipeV5 = {
    version: 5, paperKeys: ['CSE:paper:2026'], order: 'newest', count: 'all', durationMinutes: 120,
  };
  const count = resolvePaperKeys(recipe.paperKeys).length;
  return <><SiteHeader/><main className="original-paper-page">
    <Link href="/papers">← Practice official papers</Link>
    <header>
      <div className="eyebrow">UPSC provisional key · Series {paper.evidence.series}</div>
      <h1>{title}</h1><p>{count - paper.evidence.droppedQuestions.length} scored / {paper.questions.length} printed · 24 May 2026</p>
    </header>
    <p className="original-paper-notice">UPSC dropped Series A Q{paper.evidence.droppedQuestions.join(', Q')}. It appears in the paper and does not count toward your score.</p>
    <OfficialPaperLauncher choices={[{label:'Full GS Paper I',count,recipe}]} paperTitle={title} timeLimitLabel="GS Paper I"/>
    <details className="original-paper-provenance">
      <summary>Source and answer evidence</summary>
      <p><a href={paper.source.originalPdfUrl}>Original bilingual question paper</a> · <a href={paper.evidence.asset}>Preserved provisional key</a> · <a href={paper.evidence.url}>UPSC release announcement</a></p>
      <p>Provisional key SHA-256 <code>{paper.evidence.sha256}</code></p>
    </details>
    <p><Link href="/prepare/CSE" prefetch={false}>Practise by syllabus topic</Link> · <Link href="/trends?exam=CSE" prefetch={false}>CSE trends</Link></p>
  </main></>;
}
