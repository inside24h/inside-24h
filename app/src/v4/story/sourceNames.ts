// Phase P2b (critique 2026-12-06, M5: the video's end frame said "Sources: Inside 24h · Cola", the app citing itself):
// a source's short name, made from its own citation (content/sources, content/food via tipSource), so a sources line
// can name the real ones: "USDA FDC · Gardiner 2023 · Jones 2010". Pure; nothing is fetched.
import { tipSource } from '../../content/tips';

/** Bodies cited by their name, not an author's ("EFSA NDA Panel 2015, …" → "EFSA 2015"). */
const BODIES: [RegExp, string][] = [
  [/^USDA\b/, 'USDA FDC'], [/^EFSA\b/, 'EFSA'], [/^WHO\b|World Health Organization/, 'WHO'], [/^Institute of Medicine\b/, 'IOM'], [/^NIAAA\b/, 'NIAAA'],
  [/^(?:US |U\.S\. )?FDA\b|Food and Drug Administration/, 'FDA'], [/^NHTSA\b/, 'NHTSA'], [/^American Heart Association/, 'AHA'], [/^American Diabetes Association/, 'ADA'], [/^CDC\b/, 'CDC'],
];
/** "Gardiner C et al. 2023, Sleep Med Rev" → "Gardiner 2023"; "USDA FoodData Central, SR Legacy" → "USDA FDC";
 *  "EFSA NDA Panel 2015, …" → "EFSA 2015"; null for an id no citation resolves. */
export function sourceShort(id: string): string | null {
  const s = tipSource(id);
  if (!s) return null;
  const cite = s.cite.trim(), year = /\b(19|20)\d\d\b/.exec(cite)?.[0];
  const body = BODIES.find(([re]) => re.test(cite));
  if (body) return body[1] === 'USDA FDC' ? body[1] : `${body[1]}${year ? ` ${year}` : ''}`;
  // (the first author's family name: the first word, with a particle kept, "van Dam")
  const m = /^((?:van |de |von |le |la )?[A-Z][\p{L}'’-]+)/u.exec(cite);
  if (!m) return year ? `${cite.split(/[ ,]/)[0]} ${year}` : cite.split(',')[0].slice(0, 24);
  return `${m[1]}${year ? ` ${year}` : ''}`;
}
