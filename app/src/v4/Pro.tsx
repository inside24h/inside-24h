// "Pro": phase P5 (roadmap 2026-11-24, R-B3 / AU-B6) replaces "Pro · coming soon" with something that works today: the
// curves of the food on screen as CSV or JSON, made in this browser and saved on this device (nothing is uploaded).
// Below it, what stays free and the ideas that may come later (nothing is sold).
import type { Part } from './food/parse';
import type { Profile } from '../science/profile';
import { ExportButtons } from './explore/DepthToggle';
import { useRun } from './explore/idle';
import './explore/explore.css';

const FREE = [
  'See any food or drink travel through your body, minute by minute',
  'Quick answers: sugar, hunger, sleep, driving, energy',
  'Your body, your city, your time of day',
  'Compare two foods and make videos to share',
  'Guess the curve, try what-ifs, and download the data',
];
const LATER = [
  ['📅', 'Your history', 'Everything you ate this week in one view, with your sugar and sleep day by day.'],
  ['👨‍👩‍👧', 'Family profiles', 'Separate bodies for you, your partner, your kids or your parents.'],
  ['🍲', 'Your own meals', 'Save your recipes and favorite meals and open them in one tap.'],
  ['⇄', 'Bigger comparisons', 'Compare up to four foods or whole meals at once.'],
];
const NO_PARTS: Part[] = [];

export function Pro({ parts = NO_PARTS, profile, overMin = 0 }: { parts?: Part[]; profile: Profile; overMin?: number }) {
  const run = useRun(parts, profile, overMin);
  return (
    <div className="about pro">
      <h3>Your data</h3>
      {run ? (
        <>
          <p><b>{run.s.name}</b>: every curve of this simulation, every 5 minutes for 24 hours, plus its numbers with their grades and sources. Estimate for {run.s.body.label}.</p>
          <ExportButtons story={run.s} />
        </>
      ) : <p className="note">Pick a food or drink first: its curves can then be saved as CSV (for a spreadsheet) or JSON.</p>}
      <h3>Always free</h3>
      <ul className="profree">{FREE.map((f) => <li key={f}><span aria-hidden="true">✓ </span>{f}</li>)}</ul>
      <h3>Ideas for later</h3>
      <div className="prolist">
        {LATER.map(([i, t, d]) => <div key={t} className="proitem"><span aria-hidden="true">{i}</span><span><b>{t}</b><em>{d}</em></span></div>)}
      </div>
      <p className="note">None of these exist yet and nothing is for sale. Follow @inside24h to hear about new features.</p>
    </div>
  );
}
