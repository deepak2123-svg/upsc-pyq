import Link from 'next/link';
import paper from '../../../content/cse-2026-csat-official-paper.json';
import { resolvePaperKeys } from '../../../lib/paper-practice-catalog';
import type { PracticeRecipeV5 } from '../../../lib/practice-types';
import { OfficialPaperLauncher } from '../../components/official-paper-launcher';
import { SiteHeader } from '../../components/site-header';

const title = 'CSE Prelims 2026 · CSAT';
export const metadata = { title };

const syllabusPath = '/prepare/CSE?view=cse-csat';
const topics = [
  ['Comprehension and Communication', 'comprehension-and-communication'],
  ['Logical Reasoning and Analytical Ability', 'logical-reasoning-and-analytical-ability'],
  ['Decision Making and Problem Solving', 'decision-making-and-problem-solving'],
  ['General Mental Ability', 'general-mental-ability'],
  ['Basic Numeracy', 'basic-numeracy'],
  ['Data Interpretation', 'data-interpretation'],
];

export default function Cse2026CsatPage() {
  const recipe: PracticeRecipeV5 = {
    version: 5, paperKeys: ['CSE:csat:2026'], order: 'newest', count: 'all', durationMinutes: 120,
  };
  const count = resolvePaperKeys(recipe.paperKeys).length;
  return <><SiteHeader/><main className="original-paper-page">
    <Link href="/papers">← Practice official papers</Link>
    <header>
      <div className="eyebrow">UPSC provisional key · Series {paper.evidence.series}</div>
      <h1>{title}</h1>
      <p>{count} scored / {paper.questions.length} printed · 24 May 2026</p>
    </header>
    <p className="original-paper-notice">Each correct answer earns 2.5 marks. A wrong answer deducts one-third of that mark, and a blank earns zero. The qualifying benchmark is 66 out of 200.</p>
    <OfficialPaperLauncher choices={[{label:'Full CSAT paper',count,recipe}]} paperTitle={title} timeLimitLabel="CSAT"/>
    <details className="original-paper-provenance">
      <summary>Source and answer evidence</summary>
      <p><a href={paper.source.originalPdfUrl}>Original bilingual question paper</a> · <a href={paper.evidence.asset}>Preserved provisional key</a> · <a href={paper.evidence.url}>UPSC release announcement</a></p>
      <p>Provisional key SHA-256 <code>{paper.evidence.sha256}</code></p>
    </details>
    <details className="original-paper-provenance">
      <summary>Practise by CSAT syllabus topic</summary>
      <ul>{topics.map(([label, slug]) => <li key={slug}>
        <Link href={syllabusPath+'&scope=head:csat:'+slug}>{label}</Link>
      </li>)}</ul>
    </details>
    <p><Link href="/trends?exam=CSE&view=cse-csat" prefetch={false}>CSAT trends</Link> · <Link href="/papers/cse-2026-gs-i">2026 GS Paper I</Link></p>
  </main></>;
}
