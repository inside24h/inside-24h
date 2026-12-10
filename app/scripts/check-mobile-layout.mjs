// Audit C4 / C11 (2026-11-12): phone layout regression check, run against a built site/ (no dev server needed).
//   node scripts/check-mobile-layout.mjs                  -> check ../site at 360x740, 390x844, 430x932 (+ 1440x900 info)
//   node scripts/check-mobile-layout.mjs --site=../site --out=<dir> --food=cola --no-strict
// For each phone size it opens a food (#q=<food>), waits for the body, and measures in the page:
//   - canvas share: visible canvas area / viewport area, and the share NOT covered by overlays (a grid of
//     elementFromPoint samples over the canvas); the body must get >= 55 % of the screen;
//   - horizontal overflow: the page must not scroll sideways and no visible element may stick out on the right;
//   - primary controls (search, play, timeline, quick answers, menu, ...) must be on screen, not covered, >= 44 px;
//   - phase P1: the food's own numbers above the fold: at least 4 item-specific numbers ([data-sn], the Story card's
//     line) fully on screen, not clipped and not covered, without scrolling or tapping.
// Then the same page with WebGL switched off must show the 2D body (C11) with a friendly message, and the first
// screen (nothing chosen yet) must not overflow and must keep its search, tiles and menu reachable.
// Phase P5: the explorable screens too (--explore-food=coffee): You Draw It as the first-visit onboarding (drawn with
// touch, then revealed), the event pins on the slider (one opened), and "Try it yourself" (#w=: a what-if change with
// its ghost curve, the best-time heatmap, a number's depth layers). Each must fit the screen without sideways scroll,
// with no text under 12 px and every control in it at least 44 px. The other screens are measured as a returning
// visitor (You Draw It already seen), so the onboarding does not cover them.
// Screenshots go to --out (default: a temp folder). One headless browser at a time (Playwright's chrome-headless-shell,
// or Edge, with its own throwaway profile; the user's Chrome is never touched); it is killed at the end.
// Exit code 1 when a check fails (unless --no-strict).
import { spawn, execSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';

const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const SITE = path.resolve(arg('site', '../site'));
const OUT = path.resolve(arg('out', path.join(os.tmpdir(), 'i24-mobile-check')));
const FOOD = arg('food', 'cola');
const XFOOD = arg('explore-food', 'coffee'); // phase P5: a food whose what-if has sliders and a best-time heatmap
const STRICT = !process.argv.includes('--no-strict');
const MIN_SHARE = 0.55, MIN_TAP = 44, MIN_NUMS = 4;
const SIZES = [[360, 740], [390, 844], [430, 932]];
fs.mkdirSync(OUT, { recursive: true });

// ---- a tiny static server for site/ ----
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.glb': 'model/gltf-binary', '.woff2': 'font/woff2', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain' };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p.endsWith('/')) p += fs.existsSync(path.join(SITE, 'index.html')) ? 'index.html' : 'index-v4.html'; // site/ or a fresh dist-site/
  const f = path.join(SITE, p);
  if (!f.startsWith(SITE) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': TYPES[path.extname(f)] ?? 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const BASE = `http://127.0.0.1:${server.address().port}/`;

// ---- one headless browser ----
function findBrowser() {
  if (process.env.I24_BROWSER) return process.env.I24_BROWSER;
  const pw = path.join(os.homedir(), 'AppData', 'Local', 'ms-playwright');
  const linuxPw = path.join(os.homedir(), '.cache', 'ms-playwright');
  for (const root of [pw, linuxPw]) {
    if (!fs.existsSync(root)) continue;
    for (const d of fs.readdirSync(root).filter((n) => n.startsWith('chromium_headless_shell')).sort().reverse()) {
      for (const sub of ['chrome-headless-shell-win64', 'chrome-win', 'chrome-headless-shell-linux64']) {
        for (const exe of ['chrome-headless-shell.exe', 'chrome-headless-shell']) {
          const f = path.join(root, d, sub, exe);
          if (fs.existsSync(f)) return f;
        }
      }
    }
  }
  for (const f of ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/chromium', '/usr/bin/google-chrome']) if (fs.existsSync(f)) return f;
  throw new Error('No headless browser found: set I24_BROWSER');
}
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'i24-chk-'));
const proc = spawn(findBrowser(), ['--headless', `--user-data-dir=${profile}`, '--remote-debugging-port=0', '--no-first-run', '--no-default-browser-check',
  '--disable-extensions', '--mute-audio', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--js-flags=--max-old-space-size=512', 'about:blank'], { stdio: 'ignore' });
let killed = false;
function cleanup() {
  if (killed) return; killed = true;
  try { if (process.platform === 'win32') execSync(`taskkill /PID ${proc.pid} /T /F`, { stdio: 'ignore' }); else proc.kill('SIGKILL'); } catch { /* gone */ }
  server.close();
  setTimeout(() => { try { fs.rmSync(profile, { recursive: true, force: true }); } catch { /* locked */ } }, 500);
}
process.on('exit', cleanup);
process.on('SIGINT', () => { cleanup(); process.exit(130); });

const portFile = path.join(profile, 'DevToolsActivePort');
for (let i = 0; i < 100 && !fs.existsSync(portFile); i++) await new Promise((r) => setTimeout(r, 100));
const [port] = fs.readFileSync(portFile, 'utf8').split('\n');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// ---- minimal CDP client (Node >= 22 has WebSocket) ----
async function openPage() {
  const t = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json();
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
  let id = 0; const pending = new Map();
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); } };
  const send = (method, params = {}) => new Promise((ok, no) => { const i = ++id; pending.set(i, (d) => (d.error ? no(new Error(`${method}: ${d.error.message}`)) : ok(d.result))); ws.send(JSON.stringify({ id: i, method, params })); });
  const evaluate = async (expr) => { const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? 'eval failed'); return r.result.value; };
  const close = async () => { try { ws.close(); await fetch(`http://127.0.0.1:${port}/json/close/${t.id}`); } catch { /* closed */ } };
  return { send, evaluate, close };
}

// Everything measured inside the page. `mode`: 'gl' (the 3D canvas) or 'nogl' (the 2D body, .body2d).
const MEASURE = (mode) => `(() => {
  const W = innerWidth, H = innerHeight;
  const vis = (el) => { const s = getComputedStyle(el); return s.display !== 'none' && s.visibility !== 'hidden' && +s.opacity > 0.05 && el.getClientRects().length > 0; };
  const target = document.querySelector(${JSON.stringify(mode === 'nogl' ? '.stage .body2d svg' : '.stage canvas')});
  let share = 0, clear = 0, covered = [];
  if (target) {
    const r = target.getBoundingClientRect();
    const x0 = Math.max(0, r.left), x1 = Math.min(W, r.right), y0 = Math.max(0, r.top), y1 = Math.min(H, r.bottom);
    share = Math.max(0, x1 - x0) * Math.max(0, y1 - y0) / (W * H);
    // the canvas share nobody covers: sample a 24 x 40 grid over the visible canvas
    let n = 0, ok = 0; const by = {};
    for (let i = 0; i < 24; i++) for (let j = 0; j < 40; j++) {
      const x = x0 + (i + 0.5) * (x1 - x0) / 24, y = y0 + (j + 0.5) * (y1 - y0) / 40; n++;
      const e = document.elementFromPoint(x, y);
      if (e && (e === target || target.contains(e) || (e.closest && e.closest('.stage > div:first-child') && !e.closest('button,a,input,[role=dialog]')))) ok++;
      else if (e) { const k = (e.closest('[class]')?.className || e.tagName).toString().split(' ')[0]; by[k] = (by[k] || 0) + 1; }
    }
    clear = share * ok / n;
    covered = Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, v]) => k + ' ' + Math.round(100 * v / n) + '%');
  }
  // horizontal overflow
  const docW = document.documentElement.scrollWidth;
  const wide = [...document.querySelectorAll('body *')].filter((e) => vis(e) && !e.closest('svg') && !e.closest('.sr')).filter((e) => {
    const r = e.getBoundingClientRect(); if (r.width === 0 || r.height === 0) return false;
    if (r.right <= W + 1 && r.left >= -1) return false;
    // clipped by a scrolling / hidden-overflow ancestor (e.g. a sideways chip row) is fine
    for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) { const o = getComputedStyle(p).overflowX; if (o !== 'visible') { const pr = p.getBoundingClientRect(); return pr.right > W + 1 || pr.left < -1; } }
    return true;
  }).slice(0, 8).map((e) => (e.className || e.tagName).toString().slice(0, 40) + ' ' + Math.round(e.getBoundingClientRect().right));
  // primary controls: [label, selector, required]
  const PRIMARY = ${JSON.stringify(mode === 'cold' ? [
    ['search', '.startsheet input', true],
    ['first tile', '.startsheet .tile', true],
    ['menu', '.menubtn', true],
  ] : mode === 'gl' ? [
    ['search', '.topsearch input, .topsearch button.mealchip, .topsearch button', true],
    ['play', '.calmbar .play, .calmbar button[aria-label="Play"], .calmbar button[aria-label="Pause"], .moments .play', true],
    ['timeline', '.calmbar input[type=range], .tl input[type=range]', true],
    ['quick answers', '.anstoggle', true],
    ['menu', '.menubtn', true],
    ['your body', '.topactions > .primary', false],
    ['share', '.sharebtn', false],
  ] : [
    ['search', '.topsearch input, .topsearch button', true],
    ['play', '.calmbar .play, .calmbar button[aria-label="Play"], .calmbar button[aria-label="Pause"], .moments .play', true],
    ['timeline', '.calmbar input[type=range], .tl input[type=range]', true],
    ['menu', '.menubtn', true],
  ])};
  const controls = PRIMARY.map(([label, sel, req]) => {
    const el = [...document.querySelectorAll(sel)].find(vis);
    if (!el) return { label, req, found: false };
    const r = el.getBoundingClientRect();
    const onScreen = r.top >= -1 && r.left >= -1 && r.bottom <= H + 1 && r.right <= W + 1;
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    const reachable = !!hit && (hit === el || el.contains(hit) || hit.contains(el) || (hit.tagName === 'LABEL' && hit.control === el));
    // a range slider's touch box is its own height or its row's (the thumb is what is dragged)
    const h = el.type === 'range' ? Math.max(r.height, el.parentElement.getBoundingClientRect().height) : r.height;
    return { label, req, found: true, w: Math.round(r.width), h: Math.round(h), onScreen, reachable, big: r.width >= ${MIN_TAP} - 0.5 && h >= ${MIN_TAP} - 0.5 };
  });
  const msg = document.querySelector('.body2d .b2msg')?.textContent ?? null;
  // phase P1: item-specific numbers above the fold (fully inside the viewport and every clipping ancestor, not covered)
  const nums = [...document.querySelectorAll('[data-sn]')].filter((e) => {
    if (!vis(e)) return false;
    const r = e.getBoundingClientRect();
    if (r.width === 0 || r.top < -0.5 || r.left < -0.5 || r.bottom > H + 0.5 || r.right > W + 0.5) return false;
    for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) {
      const s = getComputedStyle(p);
      if (s.overflowX === 'visible' && s.overflowY === 'visible') continue;
      const q = p.getBoundingClientRect();
      if (r.left < q.left - 0.5 || r.right > q.right + 0.5 || r.top < q.top - 0.5 || r.bottom > q.bottom + 0.5) return false;
    }
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return !!hit && (hit === e || e.contains(hit) || hit.contains(e));
  }).map((e) => e.dataset.sn + '=' + e.textContent);
  // phase P5: the story's events on the slider, each with a touch box of at least 44 x 44 px (its invisible ::before
  // and the dot), and every point of that box (a 5 x 5 grid) really reaches that pin
  const pinEls = [...document.querySelectorAll('.pins .pin')].filter(vis), pins = pinEls.length;
  const pinTaps = pinEls.map((p) => {
    const r = p.getBoundingClientRect(), b = getComputedStyle(p, '::before'), px = (v) => parseFloat(v) || 0;
    // (::before is placed from the padding box: inside the border)
    const pl = r.left + p.clientLeft, pt = r.top + p.clientTop, pr = pl + p.clientWidth, pb = pt + p.clientHeight;
    const x0 = Math.min(r.left, pl + px(b.left)), x1 = Math.max(r.right, pr - px(b.right)), y0 = Math.min(r.top, pt + px(b.top)), y1 = Math.max(r.bottom, pb - px(b.bottom));
    let hit = 0;
    for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) { const e = document.elementFromPoint(x0 + 1 + (i / 4) * (x1 - x0 - 2), y0 + 1 + (j / 4) * (y1 - y0 - 2)); if (e && (e === p || p.contains(e))) hit++; }
    return { w: Math.round(x1 - x0), h: Math.round(y1 - y0), hit };
  });
  return { W, H, share, clear, covered, docW, wide, controls, msg, nums, pins, pinTaps, started: !!document.querySelector('.calmbar, .moments') };
})()`;

async function shot(page, file) {
  const { data } = await page.send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(OUT, file), Buffer.from(data, 'base64'));
}

async function run(w, h, mode) {
  const page = await openPage();
  await page.send('Page.enable'); await page.send('Runtime.enable');
  await page.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: w < 720, screenWidth: w, screenHeight: h });
  if (w < 720) await page.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  // the "Personalize" prompt and the gesture hint are first-visit extras: measured as a first visit
  // no WebGL: getContext('webgl') gives null; I24_KEEP_API=1 keeps window.WebGLRenderingContext (the 3D part then fails
  // while starting, the other path to the 2D body)
  // phase P5: a returning visitor (You Draw It, the first-visit onboarding, has its own screens below)
  await page.send('Page.addScriptToEvaluateOnNewDocument', { source: "try { localStorage.setItem('i24-ydi-seen', '1'); } catch {}" });
  if (mode === 'nogl') await page.send('Page.addScriptToEvaluateOnNewDocument', { source: `(() => { const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, ...a) { return /webgl/i.test(t) ? null : g.call(this, t, ...a); }; ${process.env.I24_KEEP_API ? '' : 'try { delete window.WebGLRenderingContext; delete window.WebGL2RenderingContext; } catch {}'} })();` });
  await page.send('Page.navigate', { url: mode === 'cold' ? BASE : `${BASE}#q=${encodeURIComponent(FOOD)}` });
  const sel = mode === 'nogl' ? '.stage .body2d svg' : mode === 'cold' ? '.startsheet input' : '.stage canvas';
  let okSel = false;
  for (let i = 0; i < 120 && !okSel; i++) { await wait(250); okSel = await page.evaluate(`!!document.querySelector(${JSON.stringify(sel)})`).catch(() => false); }
  await wait(mode === 'gl' ? 4500 : 1500); // the camera flight and the first frames
  // phase P1: the Story card's numbers line is a lazy chunk computed when the page is idle: give it up to 5 s more to arrive
  if (mode !== 'cold') for (let i = 0; i < 20 && !(await page.evaluate("!!document.querySelector('[data-sn]')").catch(() => false)); i++) await wait(250);
  if (process.env.I24_EVAL) console.log(`[${w}x${h} ${mode}]`, await page.evaluate(process.env.I24_EVAL).catch((e) => e.message)); // debugging aid
  const m = await page.evaluate(MEASURE(mode));
  await shot(page, `${w}x${h}-${mode}.png`);
  // phase P5: open the first event pin (the clock jumps there, its ladder rung and depth layers open above the slider)
  if (mode === 'gl' && m.pins) {
    await page.evaluate("document.querySelector('.pins .pin')?.click()");
    await wait(1200);
    m.pinpop = await page.evaluate(EXPLORE_MEASURE('.pinpop'));
    await shot(page, `${w}x${h}-pins.png`);
  }
  await page.close();
  return m;
}

// ---- phase P5: the explorable screens ----
/** Inside `root`: on screen without sideways scroll, no text under 12 px, every visible control >= 44 px. */
const EXPLORE_MEASURE = (root, opts = {}) => `(() => {
  const W = innerWidth, H = innerHeight, el = document.querySelector(${JSON.stringify(root)});
  if (!el) return { found: false };
  const vis = (e) => { const s = getComputedStyle(e); return s.display !== 'none' && s.visibility !== 'hidden' && e.getClientRects().length > 0; };
  const r = el.getBoundingClientRect();
  const small = [...el.querySelectorAll('*')].filter((e) => vis(e) && !e.closest('svg') && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()))
    .filter((e) => parseFloat(getComputedStyle(e).fontSize) < 12).slice(0, 6).map((e) => (e.className || e.tagName) + ' ' + getComputedStyle(e).fontSize);
  const wide = [...el.querySelectorAll('*')].filter((e) => vis(e) && !e.closest('svg')).filter((e) => { const q = e.getBoundingClientRect(); return q.width > 0 && (q.right > W + 1 || q.left < -1); })
    .slice(0, 6).map((e) => (e.className || e.tagName).toString().slice(0, 30) + ' ' + Math.round(e.getBoundingClientRect().right));
  const tiny = [...el.querySelectorAll('button, input, summary, [role=slider]')].filter(vis).filter((e) => !e.closest('.blegend'))
    .map((e) => { const q = e.getBoundingClientRect(); const h = e.type === 'range' ? Math.max(q.height, e.parentElement.getBoundingClientRect().height) : q.height; return [e, q.width, h]; })
    .filter(([e, w, h]) => h < ${MIN_TAP} - 0.5 || (w < ${MIN_TAP} - 0.5 && e.tagName !== 'SUMMARY' && e.type !== 'range'))
    .slice(0, 6).map(([e, w, h]) => (e.getAttribute('aria-label') || e.textContent || e.className || e.tagName).toString().trim().slice(0, 24) + ' ' + Math.round(w) + 'x' + Math.round(h));
  return { found: true, inView: ${opts.scrolls ? 'true' : 'r.top >= -1 && r.bottom <= H + 1'} && r.left >= -1 && r.right <= W + 1, docW: document.documentElement.scrollWidth, W, small, wide, tiny,
    ghost: !!document.querySelector('.whatif .xghost'), reveal: !!document.querySelector('.ydi .yresult'), cells: document.querySelectorAll('.bgrid .bcell').length };
})()`;
const until = async (page, expr, ms = 15000) => { for (let t = 0; t < ms; t += 250) { if (await page.evaluate(expr).catch(() => false)) return true; await wait(250); } return false; };
async function newPhone(w, h, seen) {
  const page = await openPage();
  await page.send('Page.enable'); await page.send('Runtime.enable');
  await page.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: true, screenWidth: w, screenHeight: h });
  await page.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  // (the browser profile is shared by every page of this run: a first visit forgets the flag and the guesses of the others)
  await page.send('Page.addScriptToEvaluateOnNewDocument', { source: seen ? "try { localStorage.setItem('i24-ydi-seen', '1'); } catch {}" : "try { localStorage.removeItem('i24-ydi-seen'); localStorage.removeItem('i24-guesses'); } catch {}" });
  return page;
}
async function runExplore(w, h) {
  const out = {};
  // You Draw It: the first visit's onboarding on the first food; draw a guess with a finger, then reveal
  let page = await newPhone(w, h, false);
  await page.send('Page.navigate', { url: `${BASE}#q=${encodeURIComponent(XFOOD)}` });
  out.ydiShown = await until(page, "!!document.querySelector('.ydi .ydraw')", 25000);
  if (out.ydiShown) {
    await wait(600);
    out.ydi = await page.evaluate(EXPLORE_MEASURE('.ydi'));
    await shot(page, `${w}x${h}-ydi-draw.png`);
    const box = await page.evaluate("(() => { const r = document.querySelector('.ydi .ydraw').getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; })()");
    const pt = (f, v) => ({ x: box.x + f * box.w, y: box.y + (1 - v) * box.h });
    const path = Array.from({ length: 21 }, (_, i) => i / 20).map((f) => pt(Math.max(0.03, f), f < 0.15 ? f / 0.15 * 0.8 : Math.max(0.02, 0.8 * Math.exp(-(f - 0.15) * 3))));
    await page.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [path[0]] });
    for (const p of path.slice(1)) { await page.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [p] }); await wait(16); }
    await page.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await wait(300);
    out.drawn = await page.evaluate("!!document.querySelector('.ydi .xguess')");
    await shot(page, `${w}x${h}-ydi-drawn.png`);
    await page.evaluate("document.querySelector('.ydi .ybtns .primary')?.click()");
    await until(page, "!!document.querySelector('.ydi .yresult')", 5000);
    await wait(500);
    out.reveal = await page.evaluate(EXPLORE_MEASURE('.ydi'));
    await shot(page, `${w}x${h}-ydi-reveal.png`);
  }
  await page.close();
  // "Try it yourself" from a link (#w=): a what-if change and its ghost, the heatmap, a depth layer
  page = await newPhone(w, h, true);
  await page.send('Page.navigate', { url: `${BASE}#q=${encodeURIComponent(XFOOD)}&w=` });
  out.explore = (await until(page, "!!document.querySelector('.explore .wlevers')", 25000)) ? await page.evaluate(EXPLORE_MEASURE('.explore', { scrolls: true })) : { found: false };
  if (out.explore.found) {
    await shot(page, `${w}x${h}-explore.png`);
    await page.evaluate(`(() => {
      const r = document.querySelector('.whatif input[type=range]');
      if (r) { const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(r, String(+r.max - 3 * +r.step)); r.dispatchEvent(new Event('input', { bubbles: true })); return; }
      document.querySelector('.whatif .wseg button[aria-pressed=false]:not(:disabled)')?.click();
    })()`);
    out.ghost = await until(page, "!!document.querySelector('.whatif .xghost')", 5000);
    await page.evaluate("document.querySelector('.whatif .wchart')?.scrollIntoView({ block: 'start' })");
    await wait(400);
    await shot(page, `${w}x${h}-whatif-ghost.png`);
    await page.evaluate("document.querySelector('.whatif .wdiff')?.scrollIntoView({ block: 'center' })");
    await wait(300);
    await shot(page, `${w}x${h}-whatif-diff.png`);
    if (await page.evaluate("!!document.querySelector('.besttime')")) {
      await page.evaluate("document.querySelector('.besttime .bgrid button:nth-child(16)')?.click(); document.querySelector('.besttime')?.scrollIntoView({ block: 'start' })");
      await wait(400);
      await shot(page, `${w}x${h}-besttime.png`);
    }
    await page.evaluate("(() => { const d = document.querySelector('.xnums details'); if (!d) return; d.open = true; d.scrollIntoView({ block: 'start' }); })()");
    await wait(300);
    await page.evaluate("[...document.querySelectorAll('.xnums details[open] .dtabs button')].find((b) => b.textContent === 'Science')?.click()");
    await wait(400);
    await shot(page, `${w}x${h}-depth.png`);
    out.explore2 = await page.evaluate(EXPLORE_MEASURE('.explore', { scrolls: true }));
  }
  await page.close();
  return out;
}

// Phase P3: the static pages (a food page, a versus page) at the same phone sizes: no sideways scroll, the heading and
// the direct answer on the first screen without scrolling, the "Run it in your body" button on screen and >= 44 px tall,
// and nothing written under 12 px (computed style of every visible text element). --pages=/food/cola/,/compare/…/
const PAGES = arg('pages', '/food/cola/,/compare/filter-coffee-vs-black-tea/').split(',').filter(Boolean);
const PAGE_MEASURE = `(() => {
  const W = innerWidth, H = innerHeight;
  const vis = (el) => { const s = getComputedStyle(el); return s.display !== 'none' && s.visibility !== 'hidden' && el.getClientRects().length > 0; };
  const r = (sel) => { const e = document.querySelector(sel); return e ? e.getBoundingClientRect() : null; };
  const h1 = r('h1'), ans = r('.answer'), run = r('.run');
  const small = [...document.querySelectorAll('body *')].filter((e) => vis(e) && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && !e.closest('svg'))
    .filter((e) => parseFloat(getComputedStyle(e).fontSize) < 12).slice(0, 6).map((e) => (e.className || e.tagName) + ' ' + getComputedStyle(e).fontSize);
  return { W, H, docW: document.documentElement.scrollWidth, h1: !!h1 && h1.bottom <= H, answer: !!ans && ans.top < H, run: run ? { h: Math.round(run.height), w: Math.round(run.width), top: Math.round(run.top) } : null, small };
})()`;
async function runPage(w, h, url) {
  const page = await openPage();
  await page.send('Page.enable'); await page.send('Runtime.enable');
  await page.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: true, screenWidth: w, screenHeight: h });
  await page.send('Page.navigate', { url: BASE + url.replace(/^\//, '') });
  for (let i = 0; i < 40 && !(await page.evaluate("document.readyState === 'complete' && !!document.querySelector('h1')").catch(() => false)); i++) await wait(150);
  const m = await page.evaluate(PAGE_MEASURE);
  await shot(page, `${w}x${h}-page${url.replace(/[^a-z0-9]+/gi, '-')}png`);
  await page.close();
  return m;
}

const fails = [];
const pct = (x) => `${(100 * x).toFixed(1)} %`;
/** Phase P5: print and judge one explorable measurement. */
function explain(tag, e) {
  if (!e?.found) { console.log(`${tag}: MISSING`); fails.push(`${tag}: missing`); return; }
  console.log(`${tag}: ${e.inView ? 'fits the screen' : 'DOES NOT FIT'}; page width ${e.docW}${e.cells ? `; heatmap cells ${e.cells}` : ''}${e.small.length ? `; under 12 px: ${e.small.join(', ')}` : ''}${e.wide.length ? `; sticks out: ${e.wide.join(', ')}` : ''}${e.tiny.length ? `; under 44 px: ${e.tiny.join(', ')}` : ''}`);
  if (!e.inView) fails.push(`${tag}: does not fit the screen`);
  if (e.docW > e.W + 1 || e.wide.length) fails.push(`${tag}: sideways overflow ${e.wide.join(', ')}`);
  if (e.small.length) fails.push(`${tag}: text under 12 px: ${e.small.join(', ')}`);
  if (e.tiny.length) fails.push(`${tag}: controls under ${MIN_TAP} px: ${e.tiny.join(', ')}`);
}
try {
  for (const url of PAGES) for (const [w, h] of SIZES) {
    const m = await runPage(w, h, url), tag = `${w}x${h} page ${url}`;
    console.log(`${tag}: page width ${m.docW}; heading on first screen ${m.h1 ? 'yes' : 'NO'}, answer starts on it ${m.answer ? 'yes' : 'NO'}; button ${m.run ? `${m.run.w}x${m.run.h} at ${m.run.top}` : 'MISSING'}${m.small.length ? `; under 12 px: ${m.small.join(', ')}` : ''}`);
    if (m.docW > m.W + 1) fails.push(`${tag}: the page scrolls sideways (${m.docW} > ${m.W})`);
    if (!m.h1 || !m.answer) fails.push(`${tag}: the question and its answer are not on the first screen`);
    if (!m.run || m.run.h < MIN_TAP - 0.5) fails.push(`${tag}: the app button is ${m.run ? `${m.run.h} px tall` : 'missing'}`);
    if (m.small.length) fails.push(`${tag}: text under 12 px: ${m.small.join(', ')}`);
  }
} catch (e) { cleanup(); throw e; }
try {
  for (const [w, h] of [...SIZES, [1440, 900]]) {
    for (const mode of ['gl', 'nogl', 'cold']) {
      if (w > 720 && mode !== 'gl') continue;
      const m = await run(w, h, mode);
      const tag = `${w}x${h} ${mode}`;
      console.log(`${tag}${w > 720 ? ' (desktop, information only: mouse-sized controls are fine here)' : ''}: body ${pct(m.share)} of the screen, uncovered ${pct(m.clear)}${m.covered.length ? ` (covered by: ${m.covered.join(', ')})` : ''}; page width ${m.docW}${m.msg ? `; message: "${m.msg}"` : ''}`);
      if (mode !== 'cold') console.log(`    numbers above the fold: ${m.nums.length} (${m.nums.join(', ')}); event pins on the slider: ${m.pins}`);
      for (const c of m.controls) console.log(`    ${c.found ? `${c.big ? 'ok ' : 'SMALL'} ${c.label} ${c.w}x${c.h}${c.onScreen ? '' : ' OFF-SCREEN'}${c.reachable ? '' : ' COVERED'}` : `${c.req ? 'MISSING' : '(none)'} ${c.label}`}`);
      if (w > 720) continue; // desktop: information only
      if (mode !== 'cold' && !m.started) fails.push(`${tag}: the simulation did not start`);
      // (the first screen keeps its start sheet under the body: only overflow and controls are checked there)
      if (mode !== 'cold' && m.share < MIN_SHARE) fails.push(`${tag}: body only ${pct(m.share)} of the screen (< ${pct(MIN_SHARE)})`);
      if (mode === 'gl' && m.clear < MIN_SHARE - 0.05) fails.push(`${tag}: only ${pct(m.clear)} of the screen shows the body uncovered`);
      if (m.docW > m.W + 1) fails.push(`${tag}: the page scrolls sideways (${m.docW} > ${m.W})`);
      if (m.wide.length) fails.push(`${tag}: sticks out on the right: ${m.wide.join('; ')}`);
      for (const c of m.controls) {
        if (!c.found) { if (c.req) fails.push(`${tag}: ${c.label} is missing`); continue; }
        if (!c.onScreen || !c.reachable) fails.push(`${tag}: ${c.label} is ${!c.onScreen ? 'off-screen' : 'covered'}`);
        if (!c.big) fails.push(`${tag}: ${c.label} is ${c.w}x${c.h} (< ${MIN_TAP} px)`);
      }
      if (mode === 'nogl' && !m.msg) fails.push(`${tag}: no friendly 2D-fallback message`);
      if (mode !== 'cold' && m.nums.length < MIN_NUMS) fails.push(`${tag}: only ${m.nums.length} of the food's own numbers above the fold (< ${MIN_NUMS})`);
      if (mode !== 'cold' && !m.pins) fails.push(`${tag}: no event pins on the slider`);
      if (mode !== 'cold') {
        console.log(`    pin touch boxes: ${m.pinTaps.map((t) => `${t.w}x${t.h} (${t.hit}/25 reach it)`).join(', ')}`);
        for (const t of m.pinTaps) if (t.w < MIN_TAP - 0.5 || t.h < MIN_TAP - 0.5 || t.hit < 25) fails.push(`${tag}: an event pin's touch box is ${t.w}x${t.h} px, ${t.hit}/25 of it reaches the pin (< ${MIN_TAP} x ${MIN_TAP} px, all of it)`);
      }
      if (m.pinpop) explain(`${tag} opened pin`, m.pinpop);
    }
    if (w > 720) continue;
    // phase P5: the explorable screens
    const x = await runExplore(w, h), tag = `${w}x${h} explore ${XFOOD}`;
    if (!x.ydiShown) fails.push(`${tag}: You Draw It did not open as the first-visit onboarding`);
    else {
      explain(`${tag} You Draw It`, x.ydi);
      if (!x.drawn) fails.push(`${tag}: drawing with a finger left no guess line`);
      explain(`${tag} You Draw It revealed`, x.reveal);
      if (!x.reveal?.reveal) fails.push(`${tag}: "Show me" did not reveal the curve`);
    }
    explain(`${tag} Try it yourself`, x.explore);
    if (x.explore.found) {
      if (!x.ghost) fails.push(`${tag}: a what-if change left no ghost curve`);
      if (!x.explore2?.cells) fails.push(`${tag}: no best-time heatmap`);
      explain(`${tag} Try it yourself, depth open`, x.explore2);
    }
  }
} finally { cleanup(); }
console.log(`screenshots: ${OUT}`);
if (fails.length) { console.log(`\n${fails.length} problem(s):\n  ${fails.join('\n  ')}`); if (STRICT) process.exitCode = 1; }
else console.log('\nall phone layout checks passed');
