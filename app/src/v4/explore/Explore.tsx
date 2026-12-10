// Phase P5 (roadmap 2026-11-24): "Try it yourself", the explorables of the food on screen in one panel: guess the curve,
// what-if sliders with the ghost curve, the best-time heatmap (caffeine and alcohol, for sleep), and every number with its
// depth layers (Story / Why / Science / Pro). A lazy chunk of its own (lazyUi.tsx): the first load does not grow.
import type { Part } from '../food/parse';
import type { Profile } from '../../science/profile';
import { depthKeys, numberLabel } from '../story/depth';
import { BestTime } from './BestTime';
import { DepthToggle, ExportButtons } from './DepthToggle';
import { WhatIf } from './WhatIf';
import { useRun } from './idle';
import './explore.css';

export function Explore({ parts, profile, overMin = 0, code, onCode, onGuess }: {
  parts: Part[]; profile: Profile; overMin?: number; code?: string | null; onCode?: (code: string) => void; onGuess?: () => void;
}) {
  const run = useRun(parts, profile, overMin);
  if (!parts.length) return <p className="xnote">Pick a food or drink first.</p>;
  const s = run?.s;
  return (
    <div className="explore">
      {s && <p className="xest">{s.name} · Estimate for {s.body.label} · not medical advice</p>}
      {onGuess && <button className="ghost xguessbtn" onClick={onGuess}><span aria-hidden="true">✎ </span>Guess the curve first</button>}
      <section aria-labelledby="xh-whatif"><h3 id="xh-whatif">What if…?</h3>
        <WhatIf parts={parts} profile={profile} overMin={overMin} code={code} onCode={onCode} />
      </section>
      <section aria-labelledby="xh-best"><h3 id="xh-best">Best time for your sleep</h3>
        <BestTime parts={parts} profile={profile} overMin={overMin} />
      </section>
      {s && (
        <section aria-labelledby="xh-depth"><h3 id="xh-depth">Every number, four ways</h3>
          <p className="xnote">Story: the number. Why: what causes it. Science: the model, its sources and grade. Pro: the data.</p>
          <ul className="xnums">
            {depthKeys(s).filter((k) => s.numbers[k].itemSpecific).slice(0, 14).map((k) => (
              <li key={k}><details><summary><span>{numberLabel(k)}</span> <b>{s.numbers[k].text}</b></summary><DepthToggle story={s} numberKey={k} /></details></li>
            ))}
          </ul>
        </section>
      )}
      {s && (
        <section aria-labelledby="xh-pro"><h3 id="xh-pro">Pro: the data</h3>
          <ExportButtons story={s} />
        </section>
      )}
    </div>
  );
}
