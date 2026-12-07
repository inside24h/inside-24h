// Phase P3 (roadmap 2026-11-24, AU-B5): the font floor. Fails when any CSS rule the hosted site ships sets a font size
// under 12 px: the built stylesheets (site/assets/*.css, or dist-site/assets with --dist), the inline <style> of
// index.html and of every static page (site/food/…, site/compare/…, site/method/). `npm run check:mobile` runs it first.
//   node scripts/check-fonts.mjs [--site=../site] [--dist] [--min=12]
// Reads `font-size: …` and the size in the `font: …` shorthand: px as is, rem × 16, em × 16 (an em inside a 16 px
// parent; a smaller parent can only make it smaller, so an em under 0.75 always fails), clamp()/min()/max() by their
// smallest px term, % / keywords / var() skipped.
import fs from 'node:fs';
import path from 'node:path';

const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const SITE = path.resolve(arg('site', '../site'));
const MIN = Number(arg('min', '12'));
const sources = [];
const cssDir = process.argv.includes('--dist') ? path.resolve('dist-site/assets') : path.join(SITE, 'assets');
for (const f of fs.existsSync(cssDir) ? fs.readdirSync(cssDir) : []) if (f.endsWith('.css')) sources.push([path.join(cssDir, f), fs.readFileSync(path.join(cssDir, f), 'utf8')]);
const html = [path.join(SITE, 'index.html')];
for (const top of ['food', 'compare', 'method']) {
  const d = path.join(SITE, top);
  if (!fs.existsSync(d)) continue;
  html.push(path.join(d, 'index.html'));
  for (const s of fs.readdirSync(d)) html.push(path.join(d, s, 'index.html'));
}
for (const f of html.filter((x) => fs.existsSync(x))) for (const m of fs.readFileSync(f, 'utf8').matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)) sources.push([f, m[1]]);
if (!sources.length) { console.error(`check-fonts: no CSS found under ${SITE}`); process.exit(1); }

/** The smallest size (px) a font value can take, or null when it has none we can read. */
function sizePx(v) {
  const sizes = [...v.matchAll(/(-?\d*\.?\d+)(px|rem|em)\b/g)].map((m) => Number(m[1]) * (m[2] === 'px' ? 1 : 16));
  return sizes.length ? Math.min(...sizes) : null;
}
const bad = new Map();
let rules = 0;
for (const [file, css] of sources) {
  for (const m of css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    for (const d of m[2].split(';')) {
      const k = /^\s*(font-size|font)\s*:\s*(.+)$/i.exec(d);
      if (!k) continue;
      rules++;
      // shorthand: the size is the token before an optional /line-height ("600 11px/1.4 var(--mono)")
      const v = k[1].toLowerCase() === 'font' ? (/(-?\d*\.?\d+(?:px|rem|em))(?:\s*\/\s*[^\s]+)?(?=\s|$)/.exec(k[2])?.[1] ?? '') : k[2];
      const px = sizePx(v);
      if (px !== null && px < MIN - 1e-9) {
        const key = `${path.relative(process.cwd(), file)}: ${m[1].trim().slice(0, 80)} { ${d.trim()} }`;
        bad.set(key, px);
      }
    }
  }
}
console.log(`check-fonts: ${rules} font declarations in ${sources.length} stylesheets; under ${MIN} px: ${bad.size}`);
for (const [k, px] of bad) console.log(`  ${px} px  ${k}`);
process.exit(bad.size ? 1 : 0);
