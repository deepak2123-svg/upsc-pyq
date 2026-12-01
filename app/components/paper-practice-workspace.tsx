'use client';

import Link from 'next/link';
import { useMemo, useState, type CSSProperties } from 'react';
import { useRouter } from 'next/navigation';
import { createLocalAttempt } from '../../lib/practice-store';
import type { PaperPracticeRow } from '../../lib/paper-practice-catalog';
import type { PracticeSnapshot } from '../../lib/practice-types';
import { useHydrated } from '../../lib/use-hydrated';

type DisplayRow = PaperPracticeRow & { attempt: string; paper: string };

function displayRow(row: PaperPracticeRow): DisplayRow {
  const parts = row.label.split(' · ');
  if (row.exam === 'NDA' || row.exam === 'CDS') {
    return { ...row, attempt: parts[0].split(' ')[1] || '—', paper: parts.slice(1).join(' · ') };
  }
  return { ...row, attempt: '—', paper: parts.slice(1).join(' · ') || row.label };
}

export function PaperPracticeWorkspace({ rows, years }: { rows: PaperPracticeRow[]; years: number[] }) {
  const router = useRouter();
  const [selected, setSelected] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const ready = useHydrated();
  const displayYears = useMemo(() => [...years].sort((a, b) => b - a), [years]);

  const groups = useMemo(() => {
    const result: Array<{ exam: string; color: string; attempts: Array<{ attempt: string; rows: DisplayRow[] }> }> = [];
    for (const row of rows.map(displayRow)) {
      let exam = result.find(group => group.exam === row.exam);
      if (!exam) { exam = { exam: row.exam, color: row.color, attempts: [] }; result.push(exam); }
      let attempt = exam.attempts.find(group => group.attempt === row.attempt);
      if (!attempt) { attempt = { attempt: row.attempt, rows: [] }; exam.attempts.push(attempt); }
      attempt.rows.push(row);
    }
    return result;
  }, [rows]);

  const toggle = (key: string) => setSelected(current => current[0] === key ? [] : [key]);

  async function start() {
    setLoading(true); setError('');
    try {
      const response = await fetch('/api/practice-snapshots', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ version: 5, paperKeys: selected, count: 'all', order: 'newest', durationMinutes: null }) });
      const snapshot = await response.json() as PracticeSnapshot & { error?: string };
      if (!response.ok) throw new Error(snapshot.error || 'The papers could not be prepared.');
      await createLocalAttempt(snapshot, '/papers');
      router.push(`/practice/${snapshot.id}`);
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'The papers could not be prepared.'); setLoading(false); }
  }

  const total = selected.reduce((sum, key) => {
    const year = Number(key.split(':').at(-1));
    const row = rows.find(item => key.startsWith(`${item.id}:`));
    return sum + (row?.counts[year] || 0);
  }, 0);
  const selectedPapers = selected.flatMap(key => {
    const year = Number(key.split(':').at(-1));
    const row = rows.map(displayRow).find(item => key === `${item.id}:${year}`);
    return row ? [{ key, year, row, count: row.counts[year] || 0, coverage: row.coverage?.[year] }] : [];
  }).sort((a, b) => b.year - a.year || a.row.exam.localeCompare(b.row.exam) || a.row.paper.localeCompare(b.row.paper));
  const expectedQuestions = (row: DisplayRow) => row.exam === 'NDA' ? (/mathemat/i.test(row.paper) ? 120 : 150) : row.exam === 'CDS' ? (/mathemat/i.test(row.paper) ? 100 : 120) : row.exam === 'CAPF' ? 125 : 100;
  const selectedPaper = selectedPapers[0];
  const coverage = selectedPaper?.coverage;
  const dropped = coverage ? (coverage.withdrawn?.length ?? 0) : selectedPaper ? Math.max(0, expectedQuestions(selectedPaper.row) - selectedPaper.count) : 0;

  return <main className="pyq-page paper-practice-page">
    <div className="paper-practice-layout"><section className="source-year-matrix paper-year-matrix" aria-labelledby="paper-grid-title">
      <div className="source-year-heading"><div><h1 id="paper-grid-title">Paper bank</h1><p>Select an available question count to practise that paper.</p></div>{selected.length ? <button className="paper-grid-clear" disabled={!ready || loading} onClick={() => setSelected([])}>Clear selection</button> : null}</div>
      <div className="source-year-scroll" role="region" aria-label="Previous paper selection grid">
        <div className="paper-grouped-grid" style={{ '--year-columns': years.length } as CSSProperties}>
          <span className="paper-column-heading">Exam</span><span className="paper-column-heading">Attempt</span><span className="paper-column-heading">Paper</span>
          {displayYears.map(year => <span key={year} className="source-year-column">{year}</span>)}
          {groups.map(exam => <div className="paper-exam-group" key={exam.exam} style={{ '--exam-color': exam.color } as CSSProperties}>
            <div className="paper-merged-exam" style={{ gridRow: `span ${exam.attempts.reduce((sum, item) => sum + item.rows.length, 0)}` }}><i aria-hidden="true" /> <strong>{exam.exam}</strong></div>
            {exam.attempts.map(attempt => <div className="paper-attempt-group" key={`${exam.exam}-${attempt.attempt}`}>
              <div className="paper-merged-attempt" style={{ gridRow: `span ${attempt.rows.length}` }}><strong>{attempt.attempt}</strong></div>
              {attempt.rows.map(row => <div className="paper-grid-row" key={row.id}>
                <div className="paper-row-label"><strong>{row.paper}</strong></div>
                {displayYears.map(year => { const key = `${row.id}:${year}`, count = row.counts[year] || 0, active = selected.includes(key); return <button key={year} disabled={!ready || !count || loading} data-available={Boolean(count)} className="source-year-cell" aria-pressed={active} aria-label={`${row.label} ${year}, ${count} questions, ${active ? 'selected' : 'not selected'}`} onClick={() => toggle(key)}>{count||'—'}</button>; })}
              </div>)}
            </div>)}
          </div>)}
        </div>
      </div>
    </section>
    <aside className="paper-selection-bar" aria-label="Selected paper"><header className="paper-cart-heading"><h2>Practice paper</h2>{selected.length ? <button type="button" disabled={loading} onClick={() => setSelected([])}>Clear</button> : null}</header><div className="paper-cart-body"><strong>{selected.length ? 'Selected paper' : 'No paper selected'}</strong>{selectedPapers.length ? <ul className="paper-cart-items">{selectedPapers.map(item => <li key={item.key} style={{'--exam-color':item.row.color} as CSSProperties}><i aria-hidden="true"/><div><strong>{item.row.exam} {item.year}{item.row.attempt !== '—' ? ` · Attempt ${item.row.attempt}` : ''}</strong><span>{item.row.paper} · {item.count.toLocaleString('en-IN')} MCQs</span></div><button type="button" disabled={loading} aria-label={`Remove ${item.row.exam} ${item.year} ${item.row.attempt !== '—' ? `Attempt ${item.row.attempt} ` : ''}${item.row.paper}`} onClick={() => toggle(item.key)}>Remove</button></li>)}</ul>:<span>Select one paper-year cell from the table.</span>}{selected.length ? <p className={`paper-cart-availability ${dropped ? 'has-dropped' : ''}`}>{coverage ? <><strong>{coverage.available} available / {coverage.printed} printed</strong><span>{coverage.withdrawn?.length ? `UPSC dropped Q${coverage.withdrawn.join(', Q')}.` : coverage.available < coverage.printed ? 'This release covers part of the source paper.' : 'Complete paper available.'}</span>{coverage.detailsPath && <Link href={coverage.detailsPath}>Paper details and answer key</Link>}</> : dropped ? <><strong>{dropped} {dropped === 1 ? 'question is' : 'questions are'} dropped</strong><span>This practice will contain the {total.toLocaleString('en-IN')} currently available questions.</span></> : <><strong>Complete paper available</strong><span>All {total.toLocaleString('en-IN')} questions are included.</span></>}</p> : null}</div><footer className="paper-cart-footer"><div><strong>{total.toLocaleString('en-IN')}</strong><span>questions in this practice</span></div><button disabled={!ready || !selected.length || loading} onClick={() => void start()}>{loading ? 'Preparing…' : 'Start selected paper →'}</button></footer>{error ? <p role="alert">{error}</p> : null}</aside></div>
  </main>;
}
