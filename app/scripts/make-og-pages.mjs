// Phase P3 (roadmap 2026-11-24): each static page's own link-preview image, site/og/<food|compare>/<slug>.png (1200 × 630).
//   node scripts/make-og-pages.mjs                 -> draw every card whose content changed (cached), then rerun
//                                                     node scripts/make-site-split.mjs so the pages point to them
//   node scripts/make-og-pages.mjs --only=food/cola --limit=10 --force
// The cards come from dist-pages/prerender.mjs (`npx vite build --config vite.pages.config.ts` first): an SVG per page
// (src/v4/pages/og.ts: the name, one number, the curve). One headless browser (Playwright's chrome-headless-shell, or
// Edge, with a throwaway profile; the user's own browser is never touched) draws them ONE AT A TIME and is killed at the
// end. A card is skipped when site/og/.cache.json holds the same hash and its PNG exists, so a rerun only redraws what
// changed. It never runs by itself (make-site-split.mjs only uses the images that exist; pages without one use /og.png,
// and check-site.mjs warns). I24_SKIP_OG=1 skips it outright (e.g. on a machine short of memory).
import { spawn, execSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

if (process.env.I24_SKIP_OG) { console.log('make-og-pages: skipped (I24_SKIP_OG is set)'); process.exit(0); }
const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const OUT = path.resolve('../site/og'), CACHE = path.join(OUT, '.cache.json');
const PRE = 'dist-pages/prerender.mjs';
if (!fs.existsSync(PRE)) { console.error('Run `npx vite build --config vite.pages.config.ts` first.'); process.exit(1); }
const pre = await import(pathToFileURL(path.resolve(PRE)).href);
const only = arg('only', ''), limit = Number(arg('limit', 'Infinity')), force = process.argv.includes('--force');
const cache = fs.existsSync(CACHE) ? JSON.parse(fs.readFileSync(CACHE, 'utf8')) : {};
const cards = pre.ogCards().filter((c) => !only || c.key.startsWith(only));
const todo = cards.filter((c) => force || cache[c.key] !== c.hash || !fs.existsSync(path.join(OUT, `${c.key}.png`))).slice(0, limit);
console.log(`og cards: ${cards.length}, up to date: ${cards.length - todo.length}, to draw: ${todo.length}`);
if (!todo.length) process.exit(0);

function findBrowser() {
  if (process.env.I24_BROWSER) return process.env.I24_BROWSER;
  for (const root of [path.join(os.homedir(), 'AppData', 'Local', 'ms-playwright'), path.join(os.homedir(), '.cache', 'ms-playwright')]) {
    if (!fs.existsSync(root)) continue;
    for (const d of fs.readdirSync(root).filter((n) => n.startsWith('chromium_headless_shell')).sort().reverse())
      for (const sub of ['chrome-headless-shell-win64', 'chrome-win', 'chrome-headless-shell-linux64'])
        for (const exe of ['chrome-headless-shell.exe', 'chrome-headless-shell']) { const f = path.join(root, d, sub, exe); if (fs.existsSync(f)) return f; }
  }
  for (const f of ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/chromium', '/usr/bin/google-chrome']) if (fs.existsSync(f)) return f;
  throw new Error('No headless browser found: set I24_BROWSER');
}
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'i24-og-'));
const proc = spawn(findBrowser(), ['--headless', `--user-data-dir=${profile}`, '--remote-debugging-port=0', '--no-first-run', '--no-default-browser-check',
  '--disable-extensions', '--mute-audio', '--disable-gpu', '--js-flags=--max-old-space-size=256', 'about:blank'], { stdio: 'ignore' });
let killed = false;
function cleanup() {
  if (killed) return; killed = true;
  try { if (process.platform === 'win32') execSync(`taskkill /PID ${proc.pid} /T /F`, { stdio: 'ignore' }); else proc.kill('SIGKILL'); } catch { /* gone */ }
  setTimeout(() => { try { fs.rmSync(profile, { recursive: true, force: true }); } catch { /* locked */ } }, 500);
}
process.on('exit', cleanup);
process.on('SIGINT', () => { cleanup(); process.exit(130); });

const portFile = path.join(profile, 'DevToolsActivePort');
for (let i = 0; i < 100 && !fs.existsSync(portFile); i++) await new Promise((r) => setTimeout(r, 100));
const [port] = fs.readFileSync(portFile, 'utf8').split('\n');
const t = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json();
const ws = new WebSocket(t.webSocketDebuggerUrl);
await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
let id = 0; const pending = new Map();
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); } };
const send = (method, params = {}) => new Promise((ok, no) => { const i = ++id; pending.set(i, (d) => (d.error ? no(new Error(`${method}: ${d.error.message}`)) : ok(d.result))); ws.send(JSON.stringify({ id: i, method, params })); });

let done = 0;
try {
  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1200, height: 630, deviceScaleFactor: 1, mobile: false });
  const { frameTree } = await send('Page.getFrameTree');
  for (const c of todo) {
    await send('Page.setDocumentContent', { frameId: frameTree.frame.id, html: `<!doctype html><html><body style="margin:0;overflow:hidden;background:#04070c"><div style="width:1200px;height:630px;overflow:hidden">${c.svg.replace("<svg ", "<svg style=\"display:block\" ")}</div></body></html>` });
    await new Promise((r) => setTimeout(r, 30));
    const { data } = await send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: 1200, height: 630, scale: 1 } });
    const f = path.join(OUT, `${c.key}.png`);
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, Buffer.from(data, 'base64'));
    cache[c.key] = c.hash;
    if (++done % 25 === 0) { fs.writeFileSync(CACHE, `${JSON.stringify(cache, null, 1)}\n`); console.log(`  ${done}/${todo.length}`); }
  }
} finally {
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(CACHE, `${JSON.stringify(Object.fromEntries(Object.entries(cache).sort()), null, 1)}\n`);
  try { ws.close(); } catch { /* closed */ }
  cleanup();
}
console.log(`drew ${done} og cards into ${OUT}; now rerun node scripts/make-site-split.mjs so the pages point to them`);
