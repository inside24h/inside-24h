// Phase P3: which side does better on each Body Score axis (moved here from CompareAxes.tsx, which re-exports it, so the
// static versus pages can use it without React or CSS). Per axis only: there is never an overall winner from the axes.
import { AXIS_KEYS, type AxisKey, type FoodStory } from './types';

/** Which side does better on one axis: 0, 1, or null (too close, or not comparable). */
export function axisWinner(k: AxisKey, a: FoodStory, b: FoodStory): 0 | 1 | null {
  const v = (s: FoodStory, key: string) => s.numbers[key]?.value;
  const lower = (x: number | undefined, y: number | undefined, minGap: number, rel = 0.1): 0 | 1 | null => {
    if (x === undefined || y === undefined) return null;
    if (Math.abs(x - y) < Math.max(minGap, rel * Math.max(x, y))) return null;
    return x < y ? 0 : 1;
  };
  const ta = a.axes[k].tier, tb = b.axes[k].tier;
  switch (k) {
    case 'energy': return lower(v(a, 'kcal'), v(b, 'kcal'), 20);
    case 'sugar': return ta === null || tb === null ? null : lower(v(a, 'sugarPeak'), v(b, 'sugarPeak'), 0.4, 0);
    case 'fullness': return ta === null || tb === null || ta === tb ? null : ta > tb ? 0 : 1;
    case 'sleep': return ta === null || tb === null || ta === tb ? null : ta < tb ? 0 : 1;
    case 'nutrients': {
      const net = (s: FoodStory) => ['proteinDv', 'fiberDv'].filter((q) => (v(s, q) ?? 0) >= 20).length - ['sodiumDv', 'satFatDv', 'freeSugarDv'].filter((q) => (v(s, q) ?? 0) >= 20).length;
      const x = net(a), y = net(b);
      return x === y ? null : x > y ? 0 : 1;
    }
  }
}

/** Every axis's winner (0, 1 or null), in AXIS_KEYS order. */
export const axisWinners = (a: FoodStory, b: FoodStory): Record<AxisKey, 0 | 1 | null> =>
  Object.fromEntries(AXIS_KEYS.map((k) => [k, axisWinner(k, a, b)])) as Record<AxisKey, 0 | 1 | null>;
