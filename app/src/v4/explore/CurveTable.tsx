// Phase P5 (roadmap 2026-11-24, AU-B5): the readings' small curves as a table, to read them without seeing them. Every
// hour for 24 hours, one column per reading (lazy: only the detailed view shows it).
import './explore.css';

export interface Series { label: string; unit: string; y: ArrayLike<number>; f: (v: number) => string }
const HOURS = Array.from({ length: 25 }, (_, h) => h * 60);

export function CurveTable({ series, clock }: { series: Series[]; clock: (min: number) => string }) {
  if (!series.length) return null;
  return (
    <details className="xtable readtable">
      <summary>Show these readings as a table</summary>
      <table>
        <caption>Your readings, every hour for 24 hours</caption>
        <thead><tr><th scope="col">Time</th>{series.map((s) => <th key={s.label} scope="col">{s.label} ({s.unit})</th>)}</tr></thead>
        <tbody>{HOURS.map((m) => (
          <tr key={m}><th scope="row">{clock(m)}</th>{series.map((s) => <td key={s.label}>{m < s.y.length ? s.f(s.y[m]) : '—'}</td>)}</tr>
        ))}</tbody>
      </table>
    </details>
  );
}
