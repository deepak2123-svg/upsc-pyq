'use client';

import { useMemo, useState, useSyncExternalStore, type CSSProperties } from 'react';
import { useRouter } from 'next/navigation';
import { createLocalAttempt } from '../../lib/practice-store';
import type { PaperPracticeExam, PaperPracticeRow } from '../../lib/paper-practice-catalog';
import type { PracticeSnapshot } from '../../lib/practice-types';

type DisplayRow = PaperPracticeRow & { attempt: string; paper: string };
type PaperOption = { key: string; year: number; row: DisplayRow; count: number };
const subscribe = () => () => {};
const clientReady = () => true;
const serverReady = () => false;

function displayRow(row: PaperPracticeRow): DisplayRow {
  const parts = row.label.split(' · ');
  if (row.exam === 'NDA' || row.exam === 'CDS') {
    return { ...row, attempt: parts[0].split(' ')[1] || '—', paper: parts.slice(1).join(' · ') };
  }
  return { ...row, attempt: '—', paper: parts.slice(1).join(' · ') || row.label };
}

function expectedQuestions(row: DisplayRow) {
  const mathematics = /mathemat/i.test(row.paper);
  if (row.exam === 'NDA') return mathematics ? 120 : 150;
  if (row.exam === 'CDS') return mathematics ? 100 : 120;
  return row.exam === 'CAPF' ? 125 : 100;
}

function availability({row, count}: PaperOption) {
  const expected = expectedQuestions(row);
  return count >= expected ? `${count} questions · Complete paper` : `${count} of ${expected} questions available`;
}

export function PaperPracticeWorkspace({ rows, years }: { rows: PaperPracticeRow[]; years: number[] }) {
  const router = useRouter();
  const [selected, setSelected] = useState<string>();
  const [browsingExam, setBrowsingExam] = useState<PaperPracticeExam>('CSE');
  const [busyAction, setBusyAction] = useState<'online' | 'pdf' | null>(null);
  const loading = busyAction !== null;
  const [error, setError] = useState('');
  const ready = useSyncExternalStore(subscribe, clientReady, serverReady);
  const displayYears = useMemo(() => [...years].sort((a, b) => b - a), [years]);

  const groups = useMemo(() => {
    const result: Array<{ exam: PaperPracticeExam; color: string; attempts: Array<{ attempt: string; rows: DisplayRow[] }> }> = [];
    for (const row of rows.map(displayRow)) {
      let exam = result.find(group => group.exam === row.exam);
      if (!exam) { exam = { exam: row.exam, color: row.color, attempts: [] }; result.push(exam); }
      let attempt = exam.attempts.find(group => group.attempt === row.attempt);
      if (!attempt) { attempt = { attempt: row.attempt, rows: [] }; exam.attempts.push(attempt); }
      attempt.rows.push(row);
    }
    return result;
  }, [rows]);

  const toggle = (key: string) => setSelected(current => current === key ? undefined : key);

  async function start(action: 'online' | 'pdf') {
    if (loading || !selectedPaper) return;
    const printWindow = action === 'pdf' ? window.open('', '_blank') : null;
    if (action === 'pdf' && !printWindow) {
      setError('Allow pop-ups to create the PDF.');
      return;
    }
    setBusyAction(action);
    setError('');
    try {
      const response = await fetch('/api/practice-snapshots', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ version: 5, paperKeys: [selectedPaper.key], count: 'all', order: 'newest', durationMinutes: null }) });
      const snapshot = await response.json() as PracticeSnapshot & { error?: string };
      if (!response.ok) throw new Error(snapshot.error || 'The papers could not be prepared.');
      if (snapshot.questions.length !== selectedPaper.count) throw new Error('Paper availability changed. Reload to see the latest count.');
      if (printWindow) {
        printWindow.sessionStorage.setItem(`upsc-pyq-print:${snapshot.id}`, JSON.stringify({
          snapshot, includeAnswerKey: true, paperTitle: `${selectedPaper.row.label} · ${selectedPaper.year}`,
        }));
        printWindow.location.href = `/practice/${snapshot.id}/print`;
        setBusyAction(null);
        return;
      }
      await createLocalAttempt(snapshot, '/papers');
      router.push(`/practice/${snapshot.id}`);
    } catch (reason) {
      printWindow?.close();
      setError(reason instanceof Error ? reason.message : 'The papers could not be prepared.');
      setBusyAction(null);
    }
  }

  const selectedYear = Number(selected?.split(':').at(-1));
  const selectedRow = rows.find(row => selected === `${row.id}:${selectedYear}`);
  const selectedPaper = selected && selectedRow ? { key: selected, year: selectedYear, row: displayRow(selectedRow), count: selectedRow.counts[selectedYear] } : null;
  const total = selectedPaper?.count ?? 0;
  const partial = selectedPaper ? total < expectedQuestions(selectedPaper.row) : false;
  const browsingRows = groups.find(group => group.exam === browsingExam)?.attempts.flatMap(attempt => attempt.rows) ?? [];
  const paperYears = displayYears.filter(year => browsingRows.some(row => row.counts[year] > 0));
  const unavailablePapers = [...new Set(browsingRows.map(row => row.paper))].filter(paper =>
    browsingRows.filter(row => row.paper === paper).every(row => paperYears.every(year => !row.counts[year])),
  );

  return <main className="pyq-page paper-practice-page" data-paper-selected={Boolean(selectedPaper)}>
    <div className="paper-practice-layout"><section className="source-year-matrix paper-year-matrix" aria-labelledby="paper-grid-title">
      <div className="source-year-heading"><div><h1 id="paper-grid-title">Paper bank</h1><p className="paper-grid-instruction">Select an available question count to practise that paper.</p></div>{selected && <button className="paper-grid-clear" disabled={!ready || loading} onClick={() => setSelected(undefined)}>Clear selection</button>}</div>
      <div className="paper-phone-list">
        <div className="paper-phone-exams" role="group" aria-label="Paper exam">
          {groups.map(({exam}) => <button type="button" key={exam} aria-pressed={browsingExam === exam} disabled={!ready || loading} onClick={() => setBrowsingExam(exam)}>{exam}</button>)}
        </div>
        {paperYears.length === 0 && <p>No papers are available for this exam.</p>}
        {paperYears.length > 0 && unavailablePapers.length > 0 && <p className="paper-phone-availability">{unavailablePapers.join(' and ')} have no questions available.</p>}
        {paperYears.map(year => <section className="paper-phone-year" key={year} aria-labelledby={`paper-year-${year}`}>
          <h2 id={`paper-year-${year}`}>{year}</h2>
          <div className="paper-phone-cards">
            {browsingRows.filter(row => row.counts[year] > 0).map(row => {
              const option = {key: `${row.id}:${year}`, year, row, count: row.counts[year]};
              return <button type="button" key={option.key} aria-pressed={selected === option.key} disabled={!ready || loading} onClick={() => toggle(option.key)}>
                <strong>{row.label}</strong><span>{availability(option)}</span>
              </button>;
            })}
          </div>
        </section>)}
      </div>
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
                {displayYears.map(year => { const key = `${row.id}:${year}`, count = row.counts[year] || 0, active = selected === key; return <button key={year} disabled={!ready || !count || loading} data-available={Boolean(count)} className="source-year-cell" aria-pressed={active} aria-label={`${row.label} ${year}, ${count} questions, ${active ? 'selected' : 'not selected'}`} onClick={() => toggle(key)}>{count||'—'}</button>; })}
              </div>)}
            </div>)}
          </div>)}
        </div>
      </div>
    </section>
    <aside className="paper-selection-bar" aria-label="Selected paper">
      <header className="paper-cart-heading"><h2>Practice paper</h2>{selectedPaper && <button type="button" disabled={loading} onClick={() => setSelected(undefined)}>Clear</button>}</header>
      <div className="paper-cart-body">
        <strong>{selectedPaper ? 'Selected paper' : 'No paper selected'}</strong>
        {selectedPaper ? <>
          <ul className="paper-cart-items"><li style={{'--exam-color':selectedPaper.row.color} as CSSProperties}>
            <i aria-hidden="true"/>
            <div><strong>{selectedPaper.row.exam} {selectedPaper.year}{selectedPaper.row.attempt !== '—' ? ` · Attempt ${selectedPaper.row.attempt}` : ''}</strong><span>{selectedPaper.row.paper} · {total.toLocaleString('en-IN')} MCQs</span></div>
            <button type="button" disabled={loading} aria-label={`Remove ${selectedPaper.row.exam} ${selectedPaper.year} ${selectedPaper.row.attempt !== '—' ? `Attempt ${selectedPaper.row.attempt} ` : ''}${selectedPaper.row.paper}`} onClick={() => toggle(selectedPaper.key)}>Remove</button>
          </li></ul>
          <p className={`paper-cart-availability ${partial ? 'has-dropped' : ''}`}><strong>{partial ? 'Partial paper available' : 'Complete paper available'}</strong><span>{availability(selectedPaper)}</span></p>
        </> : <span>Select one paper-year cell from the table.</span>}
      </div>
      {selectedPaper && <div className="paper-phone-selection">
        <div role="status"><strong>{selectedPaper.row.label} · {selectedPaper.year}</strong><span>{availability(selectedPaper)}</span></div>
        <button type="button" aria-label="Clear paper selection" disabled={loading} onClick={() => setSelected(undefined)}>Clear</button>
      </div>}
      <footer className="paper-cart-footer">
        <div><strong>{total.toLocaleString('en-IN')}</strong><span>questions in this practice</span></div>
        <button type="button" className="paper-start" disabled={!ready || !selectedPaper || loading} onClick={() => void start('online')}>{busyAction === 'online' ? 'Preparing…' : 'Start selected paper →'}</button>
        {selectedPaper && <button type="button" className="paper-pdf" disabled={!ready || loading} onClick={() => void start('pdf')}>{busyAction === 'pdf' ? 'Preparing PDF…' : 'Create PDF'}</button>}
      </footer>
      {error && <p role="alert" className="paper-cart-error">{error}</p>}
    </aside></div>
  </main>;
}
