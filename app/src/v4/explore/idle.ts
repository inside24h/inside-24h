// Phase P5: the explorables run the model when the page is idle (never during the body's first frames), from the run
// the Story card already made when it is there (story/run.ts).
import { useEffect, useState } from 'react';
import type { Part } from '../food/parse';
import type { Profile } from '../../science/profile';
import type { Analysis } from '../analyze';
import type { FoodStory } from '../story/types';
import { cachedRun, runFor } from '../story/run';

type IdleWin = Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number; cancelIdleCallback?: (id: number) => void };
/** Run `fn` when the page is idle; returns a cancel function. */
export function whenIdle(fn: () => void, timeout = 800): () => void {
  const w = window as IdleWin;
  if (w.requestIdleCallback) { const id = w.requestIdleCallback(fn, { timeout }); return () => w.cancelIdleCallback?.(id); }
  const id = setTimeout(fn, 50); return () => clearTimeout(id);
}

/** The model run and story of what is on screen (null until it is ready). */
export function useRun(parts: Part[], profile: Profile, overMin = 0): { x: Analysis; s: FoodStory } | null {
  const [r, setR] = useState(() => (parts.length ? cachedRun(parts, profile, overMin) : null));
  useEffect(() => {
    if (!parts.length) { setR(null); return; }
    const now = cachedRun(parts, profile, overMin);
    if (now) { setR(now); return; }
    return whenIdle(() => setR(runFor(parts, profile, overMin)));
  }, [parts, profile, overMin]);
  return r;
}

/** Local only: read / write a small JSON value in this browser (never sent anywhere). */
export function readLocal<T>(key: string, fallback: T): T {
  try { const raw = localStorage.getItem(key); return raw ? (JSON.parse(raw) as T) : fallback; } catch { return fallback; }
}
export function writeLocal(key: string, v: unknown) {
  try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* storage blocked: fine */ }
}
/** Save a text file on this device (made in the browser; nothing is uploaded). */
export function saveFile(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
