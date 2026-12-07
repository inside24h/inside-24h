// Phase P3: the frame every static page shares: <head> (title, description, canonical, robots, link previews, JSON-LD),
// one small inline stylesheet (no web fonts, no JS: the answer is readable before anything else loads), the top bar
// and the footer with the method link, the last-updated date and the not-medical-advice line.
import type { Level } from '../../content/types';
import { LEVEL_LABEL } from '../../content/types';
import { jsonLdTag } from './jsonld';
import { CONTENT_UPDATED, esc, urlOf, type PageCtx } from './site';

// Font floor (P3): nothing under 12 px; body text 16 px, small print 13 px.
export const PAGE_CSS = [
  ':root{--bg:#04070c;--card:#0b1420;--line:#1d2a3a;--tx:#e6edf5;--mut:#9fb0c4;--acc:#5cd3ff;--ok:#3ddc84;--warn:#ffc83d;--bad:#ff7a7a;color-scheme:dark}',
  '*{box-sizing:border-box}html{-webkit-text-size-adjust:100%}',
  'body{margin:0;background:var(--bg);color:var(--tx);font:16px/1.55 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}',
  'a{color:var(--acc)}a:focus-visible{outline:2px solid var(--acc);outline-offset:2px}',
  '.top{display:flex;flex-wrap:wrap;gap:4px 16px;align-items:center;justify-content:space-between;padding:6px 16px;border-bottom:1px solid var(--line)}',
  '.brand{font-weight:700;color:var(--tx);text-decoration:none;font-size:17px;padding:10px 0}.top nav{display:flex;gap:16px;font-size:15px}.top nav a{text-decoration:none;padding:11px 0;display:inline-block}',
  'main{max-width:760px;margin:0 auto;padding:12px 16px 32px}',
  '.crumbs{font-size:13px;color:var(--mut);margin:4px 0 8px}.crumbs a{color:var(--mut)}',
  'h1{font-size:26px;line-height:1.25;margin:6px 0 10px}h2{font-size:20px;margin:28px 0 8px}h3{font-size:17px;margin:16px 0 6px}',
  '.answer{font-size:18px;line-height:1.5;margin:0 0 10px}',
  '.est{font-size:13px;color:var(--mut);margin:0 0 14px}',
  '.lv{display:inline-block;min-width:20px;padding:0 5px;border-radius:6px;font:700 12px/20px ui-monospace,Consolas,monospace;text-align:center;background:#1d2a3a;color:var(--tx);vertical-align:1px;text-decoration:none}',
  '.lv-A{background:#14432c;color:#b8f5d2}.lv-B{background:#3d3510;color:#ffe9a8}.lv-C{background:#43221f;color:#ffc9c2}.lv-q{background:#2a2f3a}',
  '.run{display:inline-block;margin:6px 0 4px;padding:12px 18px;min-height:44px;border-radius:12px;background:var(--acc);color:#04121c;font-weight:700;text-decoration:none}',
  '.nums{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px;margin:12px 0;padding:0;list-style:none}',
  '.nums li{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:8px 10px}',
  '.nums b{display:block;font-size:18px}.nums span{font-size:13px;color:var(--mut)}',
  'figure{margin:14px 0;padding:10px;background:var(--card);border:1px solid var(--line);border-radius:12px}',
  'figcaption{font-size:13px;color:var(--mut);margin-top:6px}',
  '.curve{display:block;width:100%;max-width:600px;height:auto;margin:0 auto}',
  '.curve .g{stroke:#1d2a3a;stroke-width:1}.curve .ax{fill:#9fb0c4;font-size:12.5px}',
  '.curve .band{opacity:.22;stroke:none}.curve .ln{fill:none;stroke-width:2.5;stroke-linejoin:round}.curve .ln2{stroke-dasharray:6 4}',
  '.curve .th{stroke:#ff7a7a;stroke-dasharray:4 3}.curve .thl{fill:#ffb3b3;font-size:12.5px}',
  '.curve .mk{stroke:#9fb0c4;stroke-dasharray:2 3}.curve .mkl{fill:#e6edf5;font-size:12.5px}',
  '.key{display:flex;flex-wrap:wrap;gap:4px 14px;font-size:13px;color:var(--mut);margin-top:6px}.key i{display:inline-block;width:14px;height:3px;margin-right:5px;vertical-align:middle}',
  'table{width:100%;border-collapse:collapse;margin:8px 0;font-size:15px}th,td{text-align:left;vertical-align:top;padding:8px 6px;border-bottom:1px solid var(--line)}',
  'th{color:var(--mut);font-weight:600}td small{display:block;color:var(--mut);font-size:13px}',
  '.win{background:rgba(61,220,132,.08)}.win b::after{content:" \\2713";color:var(--ok)}',
  '.steps{list-style:none;padding:0;margin:8px 0}.steps li{padding:8px 0 8px 12px;border-left:2px solid var(--line);margin-left:4px}',
  '.steps .t{font:600 13px ui-monospace,Consolas,monospace;color:var(--acc)}',
  '.cheat dt{font-weight:700;margin-top:10px}.cheat dd{margin:2px 0 0}',
  'details{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:8px 12px;margin:8px 0}summary{cursor:pointer;font-weight:600;min-height:28px}',
  '.qa dt{font-weight:700;margin-top:12px}.qa dd{margin:2px 0 0}',
  '.warn{border-left:3px solid var(--bad);padding:8px 12px;background:rgba(255,122,122,.08);border-radius:6px;margin:10px 0}',
  '.src{font-size:13px;padding-left:18px}.src li{margin:4px 0}',
  '.links{display:flex;flex-wrap:wrap;gap:8px;list-style:none;padding:0;margin:8px 0}.links a{display:inline-block;padding:10px 12px;border:1px solid var(--line);border-radius:10px;text-decoration:none;min-height:44px}',
  '.cols{columns:2 220px;column-gap:24px;padding-left:18px}.cols li{margin:6px 0;break-inside:avoid}.cols a{display:inline-block;padding:4px 0}',
  'footer{max-width:760px;margin:0 auto;padding:16px;border-top:1px solid var(--line);font-size:13px;color:var(--mut)}footer p{margin:6px 0}',
  '@media (max-width:420px){h1{font-size:23px}.answer{font-size:17px}table{font-size:14px}}',
].join('');

/** "B" → the grade badge, with its meaning as a tooltip and for screen readers. */
export const badge = (g: Level) => `<abbr class="lv lv-${g === '?' ? 'q' : g}" title="Evidence ${g}: ${esc(LEVEL_LABEL[g])}">${esc(g)}</abbr>`;

export interface Shell { ctx: PageCtx; path: string; title: string; description: string; noindex?: boolean; ogKey: string; ogAlt: string; ld: Record<string, unknown>; body: string }

const ICON = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Ccircle cx='32' cy='32' r='30' fill='%2304070c' stroke='%235cd3ff' stroke-width='4'/%3E%3Ctext x='32' y='41' font-size='24' text-anchor='middle' fill='%235cd3ff' font-family='Arial' font-weight='700'%3E24%3C/text%3E%3C/svg%3E";

export function shell(o: Shell): string {
  const canonical = urlOf(o.ctx, o.path);
  const img = urlOf(o.ctx, o.ctx.og(o.ogKey) ?? '/og.png');
  return [
    '<!doctype html>',
    '<html lang="en">',
    '<head>',
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    `<title>${esc(o.title)}</title>`,
    `<meta name="description" content="${esc(o.description)}">`,
    `<link rel="canonical" href="${esc(canonical)}">`,
    `<meta name="robots" content="${o.noindex ? 'noindex, follow' : 'index, follow'}">`,
    '<meta name="theme-color" content="#04070c">',
    '<meta property="og:type" content="article">',
    '<meta property="og:site_name" content="Inside 24h">',
    `<meta property="og:title" content="${esc(o.title)}">`,
    `<meta property="og:description" content="${esc(o.description)}">`,
    `<meta property="og:url" content="${esc(canonical)}">`,
    `<meta property="og:image" content="${esc(img)}">`,
    '<meta property="og:image:width" content="1200">',
    '<meta property="og:image:height" content="630">',
    `<meta property="og:image:alt" content="${esc(o.ogAlt)}">`,
    `<meta property="article:modified_time" content="${CONTENT_UPDATED}">`,
    '<meta name="twitter:card" content="summary_large_image">',
    `<meta name="twitter:image" content="${esc(img)}">`,
    `<link rel="icon" href="${ICON}">`,
    `<style>${PAGE_CSS}</style>`,
    jsonLdTag(o.ld),
    '</head>',
    '<body>',
    '<header class="top"><a class="brand" href="/">Inside 24h</a><nav aria-label="Site"><a href="/food/">Foods</a><a href="/compare/">Compare</a><a href="/method/">Method</a></nav></header>',
    '<main>',
    o.body,
    '</main>',
    '<footer>',
    '<p>Estimates for a typical healthy adult from published studies and the USDA food database: not medical advice and not a measurement of you. If you have a health condition or take medicines, ask your doctor.</p>',
    `<p><a href="/method/">How we estimate: method, grades and sources</a> · Last updated <time datetime="${CONTENT_UPDATED}">${CONTENT_UPDATED}</time></p>`,
    '</footer>',
    '</body>',
    '</html>',
    '',
  ].join('\n');
}
