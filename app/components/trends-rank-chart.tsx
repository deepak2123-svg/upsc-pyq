import { useEffect, useId, useMemo, useRef, useState, type CSSProperties } from 'react';
import './trends-rank-chart.css';

type RankRow = { component: string; cells: Record<string, number> };
type Point = { year: number; count: number; rank: number };

const subjectStyles: Record<string, [string, string]> = {
  'Economic and Social Development': ['Economy', '#2563ad'],
  'History of India and Indian National Movement': ['History', '#b95413'],
  'Indian Polity and Governance': ['Polity', '#7453a7'],
  'General Science': ['Science', '#077b70'],
  'Indian and World Geography': ['Geography', '#946b06'],
  'Environmental Ecology, Biodiversity, and Climate Change': ['Environment', '#487923'],
  'Current Events of National and International Importance': ['Current affairs', '#b44168'],
};
const colors = ['#2563ad', '#b95413', '#7453a7', '#077b70', '#946b06', '#487923', '#b44168', '#515d86', '#80543a', '#0e718c', '#87467c'];
const format = new Intl.NumberFormat('en-IN');

function rankByYear(rows: RankRow[], years: number[], terms: string[], components: string[], abbreviate: boolean) {
  // Rows are already sorted by total count and then by name. Keeping that
  // order for ties gives each series a consistent lane at every year.
  const series = rows.map(row => {
    const style = abbreviate ? subjectStyles[row.component] : undefined;
    return { name: row.component, label: style?.[0] ?? row.component,
      color: style?.[1] ?? colors[components.indexOf(row.component) % colors.length], points: [] as Point[] };
  });
  for (const year of years) {
    const counts = rows.map((row, index) => ({
      index,
      count: terms.reduce((sum, term) => sum + (row.cells[`${year}:${term}`] ?? 0), 0),
    })).sort((a, b) => b.count - a.count || a.index - b.index);
    counts.forEach(({ index, count }, rank) => series[index].points.push({ year, count, rank: rank + 1 }));
  }
  return series;
}

function EndpointLabel({ label, side, x, y, width, height }: {
  label: string;
  side: 'start' | 'end';
  x: number;
  y: number;
  width: number;
  height: number;
}) {
  return <foreignObject className="trends-rank-label" data-side={side} x={x} y={y - height / 2} width={width} height={height}>
    <div><span>{label}</span></div>
  </foreignObject>;
}

export function TrendsRankChart({ rows, years, terms, components, abbreviate, ready }: {
  rows: RankRow[];
  years: number[];
  terms: string[];
  components: string[];
  abbreviate: boolean;
  ready: boolean;
}) {
  const [highlighted, setHighlighted] = useState<string | null>(null);
  const [viewportWidth, setViewportWidth] = useState(0);
  const [labelHeight, setLabelHeight] = useState(0);
  const scroller = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const noteId = useId();
  const timeline = useMemo(() => [...years].reverse(), [years]);
  const series = useMemo(() => rankByYear(rows, timeline, terms, components, abbreviate), [rows, timeline, terms, components, abbreviate]);
  const active = series.some(line => line.name === highlighted) ? highlighted : null;
  const toggleHighlight = (name: string) => setHighlighted(current => current === name ? null : name);

  useEffect(() => {
    const element = scroller.current;
    if (!element) return;
    const update = () => setViewportWidth(element.clientWidth);
    const observer = new ResizeObserver(update);
    observer.observe(element);
    update();
    return () => observer.disconnect();
  }, []);

  const compact = viewportWidth > 0 && viewportWidth < 580;
  const maxLabelWidth = compact ? (viewportWidth < 340 ? 110 : 144) : 176;
  const labelWidth = Math.min(maxLabelWidth, Math.max(112, ...series.map(line => line.label.length * 7.6)));
  const labelStart = 56;
  const labelGap = 27;
  const left = labelStart + labelWidth + labelGap;
  const right = 100 + labelWidth;
  const intervals = Math.max(1, timeline.length - 1);
  const width = Math.max(viewportWidth, left + right + (timeline.length - 1) * 79);
  const end = width - right;
  const step = (end - left) / intervals;
  const rowHeight = Math.max(compact ? 45 : 55, labelHeight + 12);
  const firstRowY = Math.max(compact ? 65 : 76, 37 + rowHeight / 2);
  const x = (index: number) => left + index * step;
  const y = (rank: number) => firstRowY + (rank - 1) * rowHeight;
  const height = y(series.length) + rowHeight / 2 + 8;
  const firstYear = timeline[0];
  const multipleYears = timeline.length > 1;

  useEffect(() => {
    const labels = scroller.current?.querySelectorAll('.trends-rank-label[data-side="start"] span');
    if (!labels?.length) return;
    // Both ends use the same column width. Space rows using the actual wrapped text height.
    const update = () => setLabelHeight(Math.ceil(Math.max(...Array.from(labels, label => label.getBoundingClientRect().height))));
    const observer = new ResizeObserver(update);
    labels.forEach(label => observer.observe(label));
    update();
    return () => observer.disconnect();
  }, [series]);

  return <section className="trends-rank-card" aria-label="Ranking visualisation">
    <div className="trends-rank-legend" role="group" aria-label="Highlight a component">
      <span>Highlight</span>
      {series.map(line => <button type="button" key={line.name} aria-pressed={active === line.name}
        disabled={!ready} onClick={() => toggleHighlight(line.name)}
        style={{ '--series-color': line.color } as CSSProperties} title={line.name}>
        <i aria-hidden="true" />{line.label}
      </button>)}
    </div>
    <div className="trends-rank-scroll" ref={scroller} role="region" aria-label="Annual ranking chart"
      aria-describedby={noteId} tabIndex={0}>
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="group" aria-labelledby={titleId}>
        <title id={titleId}>Component ranks by year</title>
        <g className="trends-rank-axis" aria-hidden="true">
          <text x="24" y="28">Rank</text>
          {timeline.map((year, index) => <text key={year} data-year-label={year} x={x(index)} y="28" textAnchor="middle">{year}</text>)}
          {multipleYears && <text x={width - 50} y="28" textAnchor="middle">Since {firstYear}</text>}
          {series.map((line, index) => <g key={line.name}>
            <line x1="56" x2={width - 22} y1={y(index + 1)} y2={y(index + 1)} />
            <text x="34" y={y(index + 1)} textAnchor="middle" dominantBaseline="central">{index + 1}</text>
          </g>)}
        </g>
        {series.map(line => {
          const path = line.points.reduce((segments, point, index) => {
            if (!index) return `M ${x(0)} ${y(point.rank)}`;
            const middle = x(index) - step / 2;
            return `${segments} C ${middle} ${y(line.points[index - 1].rank)}, ${middle} ${y(point.rank)}, ${x(index)} ${y(point.rank)}`;
          }, '');
          return multipleYears && <path key={line.name} className="trends-rank-line" data-muted={active && active !== line.name || undefined}
            d={path} stroke={line.color} fill="none" aria-hidden="true" />;
        })}
        {series.map(line => {
          const first = line.points[0], last = line.points[line.points.length - 1];
          const change = first.rank - last.rank;
          return <g key={line.name} className="trends-rank-series" data-muted={active && active !== line.name || undefined}
            style={{ '--series-color': line.color } as CSSProperties}>
            <EndpointLabel label={line.label} side="start" x={labelStart} y={y(first.rank)} width={labelWidth} height={rowHeight}/>
            {line.points.map(({ year, count, rank }, index) => {
              const cx = x(index), cy = y(rank);
              const description = `${line.name} · ${year} · ${format.format(count)} questions · rank ${rank}`;
              return <g key={year} className="trends-rank-point" role="button" aria-label={description}
                aria-pressed={active === line.name} aria-disabled={!ready || undefined}
                tabIndex={!ready || index > 0 ? -1 : 0}
                onClick={ready ? () => toggleHighlight(line.name) : undefined}
                onKeyDown={event => {
                  if (!ready || (event.key !== 'Enter' && event.key !== ' ')) return;
                  event.preventDefault();
                  if (!event.repeat) toggleHighlight(line.name);
                }}
                data-year={year} data-count={count} data-rank={rank} data-component={line.name}>
                <title>{description}</title>
                <rect className="trends-rank-target" x={cx - 22} y={cy - 22} width="44" height="44" rx="8" />
                <circle cx={cx} cy={cy} r={count >= 100 ? 20 : 18} stroke={line.color} />
                <text className="trends-rank-count" x={cx} y={cy} textAnchor="middle" dominantBaseline="central">{format.format(count)}</text>
              </g>;
            })}
            {multipleYears && <>
              <EndpointLabel label={line.label} side="end" x={end + labelGap} y={y(last.rank)} width={labelWidth} height={rowHeight}/>
              <text className="trends-rank-change" data-direction={Math.sign(change)} x={width - 50} y={y(last.rank)} textAnchor="middle" dominantBaseline="central">
                {change === 0 ? '—' : `${change > 0 ? '↑' : '↓'} ${Math.abs(change)}`}
              </text>
            </>}
          </g>;
        })}
      </svg>
    </div>
    <p className="trends-rank-note" id={noteId}>
      {viewportWidth > 0 && viewportWidth < width && <strong>Scroll sideways to see more years. </strong>}
      Circles show {terms.length > 1 ? 'the combined count for Terms I and II' : 'question counts'}. Select a circle to highlight its line. Ties follow the overall count, then component name.
    </p>
  </section>;
}
