// Phase P5: one small curve figure for the explorables (You Draw It, the what-if ghost). The SVG holds only lines and
// areas (stretched to the box, strokes kept thin with non-scaling-stroke); every text is HTML around it, so nothing is
// squashed on a phone (the Compare chart's lesson, QA 2026-10-23). Each figure has an SVG <title> and <desc> and a data
// table to read it without seeing it (AU-B5).
import { useId, type ReactNode } from 'react';
import { bandOf, H, hourTicks, pathOf, tickText, W, xOf, type Scale } from './ghost';

export interface ChartProps {
  scale: Scale; title: string; desc: string; axis: string;
  band?: { lo: readonly number[]; hi: readonly number[] } | null;
  ghost?: readonly number[] | null; line?: readonly number[] | null;
  /** a drawn guess: values at `xs` minutes */ guess?: { xs: readonly number[]; ys: readonly number[] } | null;
  marks?: { min: number; label: string; /** the mark before the last change (grey) */ ghost?: boolean }[];
  table?: { head: string[]; rows: (string | number)[][]; caption: string } | null;
  children?: ReactNode; className?: string; yTop?: string;
}

export function Chart({ scale, title, desc, axis, band, ghost, line, guess, marks = [], table, children, className, yTop }: ChartProps) {
  const id = useId();
  const gpath = guess ? guess.xs.map((m, i) => `${i ? 'L' : 'M'}${xOf(m, scale).toFixed(1)},${(H - (Math.max(0, Math.min(scale.yMax, guess.ys[i] ?? 0)) / scale.yMax) * H).toFixed(1)}`).join('') : '';
  return (
    <figure className={`xchart ${className ?? ''}`}>
      <div className="xaxis">{axis}</div>
      <div className="xbox">
        <span className="xytop" aria-hidden="true">{yTop}</span>
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-labelledby={`${id}t ${id}d`}>
          <title id={`${id}t`}>{title}</title>
          <desc id={`${id}d`}>{desc}</desc>
          {[0.25, 0.5, 0.75].map((f) => <line key={f} x1={0} x2={W} y1={H * f} y2={H * f} className="xgrid" />)}
          {band && <path d={bandOf(band.lo, band.hi, scale)} className="xband" />}
          {ghost && <path d={pathOf(ghost, scale)} className="xghost" />}
          {line && <path d={pathOf(line, scale)} className="xline" />}
          {gpath && <path d={gpath} className="xguess" />}
          {marks.map((m) => <line key={m.label} x1={xOf(m.min, scale)} x2={xOf(m.min, scale)} y1={0} y2={H} className={m.ghost ? 'xmark xmarkg' : 'xmark'} />)}
        </svg>
        {marks.map((m) => <span key={m.label} className={m.ghost ? 'xmarkl xmarkg' : 'xmarkl'} aria-hidden="true" style={{ left: `${(100 * Math.min(scale.spanMin, m.min)) / scale.spanMin}%` }}>{m.label}</span>)}
        {children}
      </div>
      <div className="xticks" aria-hidden="true"><span style={{ left: 0 }}>0</span>{hourTicks(scale.spanMin).map((m) => <span key={m} style={{ left: `${(100 * m) / scale.spanMin}%` }}>{tickText(m)}</span>)}</div>
      {table && (
        <details className="xtable">
          <summary>Show as a table</summary>
          <table>
            <caption>{table.caption}</caption>
            <thead><tr>{table.head.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
            <tbody>{table.rows.map((r) => <tr key={String(r[0])}>{r.map((c, i) => (i ? <td key={i}>{c}</td> : <th key={i} scope="row">{c}</th>))}</tr>)}</tbody>
          </table>
        </details>
      )}
    </figure>
  );
}
