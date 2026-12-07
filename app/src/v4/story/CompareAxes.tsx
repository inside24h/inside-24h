// Phase P1: Compare's Body Score row: the five axes side by side, the winner marked on each axis where the difference
// is clear (never an overall winner from these: that stays the verdict's job, analyze.ts verdictOf).
import type { Profile } from '../../science/profile';
import type { Analysis } from '../analyze';
import { RUBRIC } from './axes';
import { storyOf } from './foodStory';
import { AXIS_KEYS } from './types';
import { axisWinner } from './versus';
import './story.css';

export { axisWinner } from './versus';

export function CompareAxes({ a, b, profile }: { a: Analysis; b: Analysis; profile: Profile }) {
  const sa = storyOf(a, a.parts, profile), sb = storyOf(b, b.parts, profile);
  return (
    <div className="cmpaxes" role="group" aria-label="Body Score, side by side">
      <div className="ctl">Body Score, side by side <span className="note">(✓ = clearly better on that measure; no overall score)</span></div>
      <table>
        <thead><tr><th scope="col">Measure</th><th scope="col">{a.label}</th><th scope="col">{b.label}</th></tr></thead>
        <tbody>
          {AXIS_KEYS.map((k) => { const w = axisWinner(k, sa, sb); return (
            <tr key={k}>
              <th scope="row">{RUBRIC[k].label}</th>
              {[sa, sb].map((s, i) => <td key={i} className={w === i ? 'win' : undefined}><b>{s.axes[k].word}</b><small>{s.axes[k].why}</small>{w === i && <span className="sr"> (clearly better)</span>}</td>)}
            </tr>
          ); })}
        </tbody>
      </table>
    </div>
  );
}
