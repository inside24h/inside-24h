// Phase P5 (roadmap 2026-11-24, R-B9#5): the best-time heatmap. 24 hourly cells: had at that hour, what this leaves for
// your sleep (caffeine: mg at bedtime and extra minutes to fall asleep; alcohol: when it is about zero against bedtime).
// Sugar gets no heatmap (no circadian model) and the panel says why. Labeled "Estimate for you · sleep only", so it never
// reads as advice; nothing about driving.
import { useMemo, useState } from 'react';
import type { Part } from '../food/parse';
import type { Profile } from '../../science/profile';
import { tipSource } from '../../content/tips';
import { BEST_LABEL, bestTimeOf, cellClock } from '../story/bestTime';
import { useRun } from './idle';

const LEGEND = {
  caffeine: ['nothing for sleep expected', 'may matter if caffeine affects you easily', 'a little longer to fall asleep', '5 min or more longer to fall asleep'],
  alcohol: ['about zero an hour or more before bed', 'about zero within the hour before bed', 'a little still there at bedtime', 'still in your blood at bedtime'],
};

export function BestTime({ parts, profile, overMin = 0 }: { parts: Part[]; profile: Profile; overMin?: number }) {
  const run = useRun(parts, profile, overMin);
  const bt = useMemo(() => (run ? bestTimeOf(run.x, profile) : null), [run, profile]);
  const nowH = Math.floor(profile.drinkAtMin / 60) % 24;
  const [sel, setSel] = useState<number>(nowH);
  if (!bt) return null;
  if (bt.kind === 'none') return <p className="xnote bnone">{bt.note}</p>;
  const c = bt.cells[sel] ?? bt.cells[0];
  return (
    <div className="besttime">
      <p className="blabel">{BEST_LABEL}</p>
      <p className="bttl">{bt.title}</p>
      <div className="bgrid" role="group" aria-label={bt.title}>
        {bt.cells.map((x) => (
          <button key={x.hour} className={`bcell t${x.tier}${x.asleep ? ' asleep' : ''}${x.hour === nowH ? ' bnow' : ''}`} aria-pressed={sel === x.hour}
            aria-label={`${cellClock(x)}: ${x.text}${x.hour === nowH ? ' (when you had it)' : ''}`} onClick={() => setSel(x.hour)}>
            {String(x.hour).padStart(2, '0')}
          </button>
        ))}
      </div>
      <p className="bsel" aria-live="polite"><b>{cellClock(c)}</b> {c.text}{c.hour === nowH ? ' · when you had it' : ''}</p>
      <ul className="blegend">{LEGEND[bt.kind].map((t, i) => <li key={t}><i className={`bcell t${i}`} aria-hidden="true" />{t}</li>)}<li><i className="bcell asleep" aria-hidden="true" />you’re asleep</li></ul>
      <p className="xnote">{bt.note} <span className={`lv lv-${bt.grade}`}>{bt.grade}</span> {bt.sources.map((id) => tipSource(id)?.cite).filter(Boolean).join('; ')}</p>
      <details className="xtable">
        <summary>Show as a table</summary>
        <table>
          <caption>{bt.title}</caption>
          <thead><tr><th scope="col">Had at</th><th scope="col">For your sleep</th></tr></thead>
          <tbody>{bt.cells.map((x) => <tr key={x.hour}><th scope="row">{cellClock(x)}</th><td>{x.text}</td></tr>)}</tbody>
        </table>
      </details>
    </div>
  );
}
