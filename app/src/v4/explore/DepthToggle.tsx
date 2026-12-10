// Phase P5 (roadmap 2026-11-24, R-B3): the depth layers on a number. Story (the number, its anchor, grade and "Estimate
// for …") · Why (the ladder rung: cause, number, so what) · Science (the model's claims with formula or method, this run's
// parameters, the range, the grade, the real sources) · Pro (the curves as CSV / JSON, saved on this device).
import { useState } from 'react';
import type { FoodStory } from '../story/types';
import { depthOf } from '../story/depth';
import { exportName, storyCsv, storyJson } from '../story/export';
import { saveFile } from './idle';

export const LAYERS = ['Story', 'Why', 'Science', 'Pro'] as const;
type Layer = (typeof LAYERS)[number];

export function ExportButtons({ story }: { story: FoodStory }) {
  return (
    <div className="xexport">
      <button className="ghost" onClick={() => saveFile(exportName(story, 'csv'), storyCsv(story), 'text/csv')}>Download CSV</button>
      <button className="ghost" onClick={() => saveFile(exportName(story, 'json'), JSON.stringify(storyJson(story), null, 2), 'application/json')}>Download JSON</button>
      <p className="xnote">Every curve every 5 minutes, from the first sip or bite, units in the column names. Made on this device: nothing is uploaded.</p>
    </div>
  );
}

export function DepthToggle({ story, numberKey, compact = false }: { story: FoodStory; numberKey: string; compact?: boolean }) {
  const [layer, setLayer] = useState<Layer>(compact ? 'Why' : 'Story');
  const d = depthOf(story, numberKey);
  if (!d) return null;
  return (
    <div className={`depth ${compact ? 'compact' : ''}`}>
      <div className="dtabs" role="group" aria-label={`${d.label}: how deep`}>
        {LAYERS.map((l) => <button key={l} aria-pressed={layer === l} onClick={() => setLayer(l)}>{l}</button>)}
      </div>
      <div className="dbody" aria-live="polite">
        {layer === 'Story' && <p><b className="dnum">{d.story.text}</b>{d.story.anchor ? <> ({d.story.anchor})</> : null} <span className={`lv lv-${d.story.grade === '?' ? 'q' : d.story.grade}`} title={d.story.gradeWord}>{d.story.grade}</span> <span className="dmute">{d.story.gradeWord}. {d.story.estimateFor}.</span></p>}
        {layer === 'Why' && <p>{d.why.join(' ')}</p>}
        {layer === 'Science' && (
          <div className="dsci">
            <p>{d.science.origin} Grade <span className={`lv lv-${d.science.grade === '?' ? 'q' : d.science.grade}`}>{d.science.grade}</span> ({d.science.gradeWord}){d.science.range ? `. Range where people differ: ${d.science.range}` : ''}.</p>
            <ul>{d.science.params.map((p) => <li key={p}>{p}</li>)}</ul>
            {d.science.claims.map((c) => (
              <p key={c.id} className="dclaim"><span className={`lv lv-${c.level === '?' ? 'q' : c.level}`}>{c.level}</span> {c.text}{c.method ? <em> Method: {c.method}</em> : null}{' '}
                {c.cites.map((s) => <a key={s.url + s.cite} href={s.url} target="_blank" rel="noreferrer">{s.cite}</a>)}</p>
            ))}
            <p className="dsrc">Sources: {d.science.cites.map((s, i) => <span key={s.cite}>{i ? '; ' : ''}<a href={s.url} target="_blank" rel="noreferrer">{s.cite}</a></span>)}</p>
          </div>
        )}
        {layer === 'Pro' && <ExportButtons story={story} />}
      </div>
    </div>
  );
}
