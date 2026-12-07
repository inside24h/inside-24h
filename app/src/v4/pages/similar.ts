// Phase P3: the anti-template guard (roadmap: R-B6, Google's 2024 scaled-content policy). Two pages of the same class
// must not share more than MAX_SIMILAR of their word 5-shingles (Jaccard), so pages are never a template with the name
// swapped. Counted on each page's own text: its <main> without the disclosures every page carries word for word (owner
// decision: "What we don't know", the sources, the estimate label, chart captions, navigation lists; marked data-shared).
// Two foods that really are nearly the same (a tomato and a tomato salad of one tomato) cannot be told apart by text:
// the less-searched one keeps its page for people but gets noindex and stays out of the sitemap (dedupe()).

export const MAX_SIMILAR = 0.55;

const main = (html: string) => html.slice(html.indexOf('<main>'), html.indexOf('</main>'));
/** The visible words of an HTML fragment. */
export const textOf = (html: string) => html.replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<style[\s\S]*?<\/style>/g, ' ').replace(/<title>[\s\S]*?<\/title>/g, ' ')
  .replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim();

/** Word 5-shingles of a page's own text (numbers kept: they are what makes a page its food's own). */
export function shingles(html: string, k = 5): Set<string> {
  const own = main(html).replace(/<(section|p|figcaption)\b[^>]*\bdata-shared\b[^>]*>[\s\S]*?<\/\1>/g, ' ');
  const w = textOf(own).toLowerCase().split(/[^a-z0-9.%½–-]+/).filter(Boolean), out = new Set<string>();
  for (let i = 0; i + k <= w.length; i++) out.add(w.slice(i, i + k).join(' '));
  return out;
}
export const jaccard = (a: Set<string>, b: Set<string>) => { let n = 0; for (const x of a) if (b.has(x)) n++; return n / (a.size + b.size - n || 1); };

/** Pages in keep-first order, grouped by class: the keys that must be noindex because an earlier page of the same group
 *  is more similar than MAX_SIMILAR. */
export function dedupe<T extends { key: string; html: string; group: string }>(xs: T[]): Map<string, { like: string; j: number }> {
  const out = new Map<string, { like: string; j: number }>(), kept: { x: T; s: Set<string> }[] = [];
  for (const x of xs) {
    const s = shingles(x.html);
    let hit: { like: string; j: number } | null = null;
    for (const k of kept) if (k.x.group === x.group) { const j = jaccard(s, k.s); if (j > MAX_SIMILAR && (!hit || j > hit.j)) hit = { like: k.x.key, j }; }
    if (hit) out.set(x.key, hit); else kept.push({ x, s });
  }
  return out;
}
