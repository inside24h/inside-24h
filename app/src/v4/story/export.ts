// Phase P5 (roadmap 2026-11-24, R-B3 "Pro"): the story's curves as CSV and JSON, made in the browser and saved on the
// device (nothing is sent anywhere). One row per 5 minutes from the first sip or bite, one column per curve, the unit in
// each column's name. It replaces "Pro · coming soon". Pure: no DOM (the download itself is the caller's).
import { tipSource } from '../../content/tips';
import type { CurveKey, FoodStory } from './types';

/** Column name of each curve, unit included. */
export const CURVE_COLUMN: Record<CurveKey, string> = {
  glucose: 'blood_sugar_rise_mmol_per_l', insulin: 'insulin_rise_mu_per_l', bac: 'blood_alcohol_permille', caffeine: 'caffeine_in_body_mg',
  tg: 'blood_fat_rise_mmol_per_l', kcal: 'energy_absorbed_kcal', stomach: 'stomach_content_g',
};
const ORDER: CurveKey[] = ['glucose', 'insulin', 'caffeine', 'bac', 'tg', 'kcal', 'stomach'];
const STEP = 5;

/** The curves present, in a fixed order. */
export const exportKeys = (s: FoodStory): CurveKey[] => ORDER.filter((k) => s.curves[k]?.y.length);

export function storyCsv(s: FoodStory): string {
  const keys = exportKeys(s);
  const n = Math.max(0, ...keys.map((k) => s.curves[k]!.y.length));
  const rows = [['minute', ...keys.map((k) => CURVE_COLUMN[k])].join(',')];
  for (let i = 0; i < n; i++) rows.push([String(i * STEP), ...keys.map((k) => { const v = s.curves[k]!.y[i]; return v === undefined ? '' : String(v); })].join(','));
  return `${rows.join('\r\n')}\r\n`;
}
/** The CSV back as curves (the round-trip the tests check). */
export function parseCsv(csv: string): { minutes: number[]; cols: Record<string, number[]> } {
  const lines = csv.trim().split(/\r?\n/), head = lines[0].split(',');
  const cols: Record<string, number[]> = Object.fromEntries(head.slice(1).map((h) => [h, [] as number[]]));
  const minutes: number[] = [];
  for (const ln of lines.slice(1)) {
    const c = ln.split(',');
    minutes.push(Number(c[0]));
    head.slice(1).forEach((h, j) => { if (c[j + 1] !== '') cols[h].push(Number(c[j + 1])); });
  }
  return { minutes, cols };
}

export interface StoryExport {
  format: 'inside24h-curves'; version: 1; name: string; estimateFor: string; stepMin: 5;
  note: string;
  curves: Partial<Record<CurveKey, { column: string; unit: string; y: number[] }>>;
  numbers: { key: string; text: string; value: number; unit: string; grade: string; sources: string[] }[];
}
export function storyJson(s: FoodStory): StoryExport {
  const curves: StoryExport['curves'] = {};
  for (const k of exportKeys(s)) curves[k] = { column: CURVE_COLUMN[k], unit: s.curves[k]!.unit, y: [...s.curves[k]!.y] };
  return {
    format: 'inside24h-curves', version: 1, name: s.name, estimateFor: s.body.label, stepMin: 5,
    note: 'Model estimates for a typical body, not measurements and not medical advice. Minutes count from the first sip or bite.',
    curves,
    numbers: Object.values(s.numbers).map((n) => ({ key: n.key, text: n.text, value: n.value, unit: n.unit, grade: n.grade, sources: n.sources.map((id) => tipSource(id)?.cite ?? id) })),
  };
}
/** A file name for the download ("inside24h-cola-curves.csv"). */
export const exportName = (s: FoodStory, ext: 'csv' | 'json') => `inside24h-${s.slug}-curves.${ext}`;
