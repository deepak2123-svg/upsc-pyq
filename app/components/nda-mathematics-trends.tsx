import Link from 'next/link';
import { useState } from 'react';
import './nda-mathematics-trends.css';

type Chapter = {
  component: string;
  componentStudyPath?: string;
  cells: Record<string, number>;
  total: number;
};

type AnnualCoverage = { year: number; scored: number; combined: boolean };

const format = new Intl.NumberFormat('en-IN');
const share = (count: number, scored: number) => scored ? count / scored * 100 : 0;

export function NdaMathematicsTrends({ chapters, annualCoverage, total, ready, annualCount }: {
  chapters: Chapter[];
  annualCoverage: AnnualCoverage[];
  total: number;
  ready: boolean;
  annualCount: (cells: Record<string, number>, year: number) => number;
}) {
  const [selectedChapter, setSelectedChapter] = useState<string>();
  const current = chapters.find(chapter => chapter.component === selectedChapter) ?? chapters[0];
  const leading = chapters.slice(0, 6);
  const weightageCeiling = Math.max(5, Math.ceil(share(leading[0].total, total) / 5) * 5);
  const series = annualCoverage.map(({ year, scored, combined }) => {
    const count = annualCount(current.cells, year);
    return { year, scored, count, combined, share: share(count, scored) };
  });
  const step = Math.max(1, Math.ceil(Math.max(...series.map(point => point.share)) / 4));
  const ceiling = step * 4;
  const grid = [ceiling, step * 3, step * 2, step, 0];
  const combinedYears = series.filter(point => point.combined).map(point => point.year);

  return <section className="nda-trends-analysis" aria-label="NDA Mathematics chapter analysis">
    <div className="nda-trends-weightage">
      <header>
        <h2>Chapter weightage</h2>
        <p>Top {leading.length} chapters by share of scored questions</p>
      </header>
      <ol className="nda-trends-leading">
        {leading.map(chapter => <li key={chapter.component}>
          <button type="button" disabled={!ready} aria-pressed={current === chapter}
            onClick={() => setSelectedChapter(chapter.component)}>
            <span className="nda-trends-chapter">{chapter.component}</span>
            <strong>{share(chapter.total, total).toFixed(1)}%</strong>
            <span className="nda-trends-track" aria-hidden="true">
              <span style={{ width: `${share(chapter.total, total) / weightageCeiling * 100}%` }} />
            </span>
            <span className="nda-trends-count">{format.format(chapter.total)}</span>
          </button>
        </li>)}
      </ol>
    </div>
    <div className="nda-trends-history">
      <header>
        <label className="nda-trends-select">
          <span>Chapter to analyse</span>
          <select value={current.component} disabled={!ready} onChange={event => setSelectedChapter(event.target.value)}>
            {chapters.map(chapter => <option key={chapter.component} value={chapter.component}>{chapter.component}</option>)}
          </select>
        </label>
      </header>
      <div className="nda-trends-history-summary">
        <span><strong>{format.format(current.total)}</strong> questions · {share(current.total, total).toFixed(1)}% overall</span>
        {current.componentStudyPath && <Link href={current.componentStudyPath}>Practice chapter</Link>}
      </div>
      <div className="nda-trends-plot" role="region" aria-label="Year-by-year chapter share" tabIndex={0}>
        <div className="nda-trends-plot-inner">
          <ol className="nda-trends-axis" aria-hidden="true">
            {grid.map(tick => <li key={tick}>{tick}%</li>)}
          </ol>
          <ol className="nda-trends-bars">
            {series.map(point => {
              const percent = point.share.toFixed(1);
              const label = `${point.year}, ${point.count} of ${point.scored} scored questions, ${percent}%${point.combined ? ', combined paper' : ''}`;
              return <li className="nda-trends-bar" key={point.year} data-year={point.year} data-count={point.count}
                data-scored={point.scored} aria-label={label} title={label}>
                <div className="nda-trends-bar-track" aria-hidden="true">
                  <div className="nda-trends-bar-fill" style={{height: `${point.share / ceiling * 100}%`}}>
                    <span>{percent}%</span>
                  </div>
                </div>
                <span className="nda-trends-year" aria-hidden="true">{point.year}</span>
              </li>;
            })}
          </ol>
        </div>
      </div>
      <p className="nda-trends-note">Each bar shows the chapter’s share of scored questions that year.
        {combinedYears.length > 0 && ` NDA held a combined paper in ${combinedYears.join(', ')}.`}
      </p>
    </div>
  </section>;
}
