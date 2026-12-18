// "60 fps on an iPhone" (docs/superpowers/plans/2026-12-14-homepage-v4.md, Task 12, moved from Task 22): a performance
// trace of a steady scroll from the top of the built home page to the bottom, in phone emulation, judged section by
// section. Headless Chrome with software WebGL (scripts/cdp.mjs), against the local build only (scripts/serve-dist.mjs).
//
//   npm run build && node scripts/frame-check.mjs
//   ... --runs=3             scroll the page this many times; each section is judged by its worst run (default 2)
//   ... --speed=800          scroll speed in px a second (default 800, Telemetry's smoothness scroll)
//   ... --dump               also write the first raw trace to reports/homepage-v4/frame-trace.json, for DevTools
//   ... --page=privacy.html  trace another page instead, judged as one section
//
// The settings (the plan): 390 x 844 at 3x (an iPhone 12 to 16's screen), touch, mobile, a 4x CPU slowdown. The page
// scrolls itself at a steady speed: on every animation frame it goes where the clock says (a late frame jumps rather
// than slows), so every frame's scroll-driven work (pins, reveals, the 3D) runs on the main thread and is measured.
// Headless Chrome's own touch-scroll gesture was tried first and dropped: here it delivers scroll input at about
// 15 Hz, so it measured the gesture, not the page.
//
// Each section, over the time it is on screen (src/lib/frame-check.ts holds the rules, tests/frame-check.test.ts
// tests them):
//   - under 5% dropped frames: the 60 Hz frames its main thread leaves no room for (a busy stretch L long blocks
//     floor(L / 16.7 ms) frames);
//   - no main-thread task over 50 ms.
// Chrome's own frames drawn a second are printed beside them, with the same scroll of a plain text page (privacy.html)
// as a calibration: on a busy machine headless Chrome draws far fewer than 60 a second even there, so that number
// measures the machine, not the page, and the check does not judge by it.
//
// It prints a table, writes reports/homepage-v4/frame-check.json, and exits 1 if any section fails.
// The stand-in for a real iPhone (the plan's ruling 5): the owner checks a real phone from the preview.
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { launch } from './cdp.mjs';
import { serveDist } from './serve-dist.mjs';
import { HOME_SECTIONS } from '../src/lib/home.ts';
import { FRAME_US, LIMITS, busyStretches, framesBlocked, sectionVerdict, sectionWindows } from '../src/lib/frame-check.ts';

const root = fileURLToPath(new URL('..', import.meta.url));
const args = process.argv.slice(2);
const option = (name) => args.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const number = (name, fallback) => (option(name) === undefined ? fallback : Number(option(name)));
const SPEED = number('speed', 800);
const RUNS = Math.max(1, number('runs', 2));
const DUMP = args.includes('--dump');
const PAGE = option('page') ?? 'index.html';
const HOME = PAGE === 'index.html';
const VIEW = { width: 390, height: 844, scale: number('scale', 3) };
const THROTTLE = number('throttle', 4);
const CALIBRATION = 'privacy.html';
const OUT = `${root}reports/homepage-v4/`;

const started = Date.now();
const log = (s) => process.stderr.write(`  [${((Date.now() - started) / 1000).toFixed(1)} s] ${s}\n`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const CATEGORIES = [
  'toplevel',
  'devtools.timeline',
  'disabled-by-default-devtools.timeline',
  'disabled-by-default-devtools.timeline.frame',
  'blink.user_timing',
  '__metadata',
];

/** The trace being recorded: Chrome's events go to `collecting.events` until `collecting.done()`. */
let collecting = null;

async function trace(chrome, during) {
  const events = [];
  const complete = new Promise((done) => (collecting = { events, done }));
  await chrome.send('Tracing.start', { transferMode: 'ReportEvents', traceConfig: { includedCategories: CATEGORIES, recordMode: 'recordAsMuchAsPossible' } });
  await during();
  await chrome.send('Tracing.end');
  await complete;
  collecting = null;
  return events;
}

/**
 * The page side: where each section starts and ends in the document (a pinned section's pin spacer holds its room),
 * then, on every frame, a user-timing mark each time a section comes on screen (fc:in:<id>) or leaves it
 * (fc:out:<id>). It reads only scrollY each frame, so it adds no layout of its own. A page with no sections is one
 * section, "page". `scroll(speed)` is the steady scroll.
 */
const RECORDER = (names) => `(() => {
  const names = ${JSON.stringify(names)};
  const parts = [...document.querySelectorAll('main [data-home]')].map((el) => ({ el: el.closest('.pin-spacer') ?? el, id: el.dataset.home }));
  if (!parts.length) parts.push({ el: document.documentElement, id: 'page' });
  else {
    const header = document.querySelector('.home-night');
    if (header) parts.unshift({ el: header, id: 'SiteHeader' });
    const footer = document.querySelector('main ~ footer, footer');
    if (footer) parts.push({ el: footer, id: 'SiteFooter' });
  }
  const spans = parts.map(({ el, id }) => {
    const r = el.getBoundingClientRect();
    return { id, top: r.top + scrollY, bottom: r.bottom + scrollY };
  });
  const fc = (window.__fc = { spans, stop: false, missing: names.filter((n) => !spans.some((s) => s.id === n)) });
  let shown = new Set();
  fc.reset = () => { shown = new Set(); };
  fc.scroll = (speed) => new Promise((done) => {
    const from = scrollY;
    const to = document.documentElement.scrollHeight - innerHeight;
    let t0 = 0;
    const step = (t) => {
      if (!t0) t0 = t;
      const y = Math.min(to, from + (speed * (t - t0)) / 1000);
      scrollTo(0, y);
      if (y >= to) return done(Math.round(scrollY));
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
  const tick = () => {
    const top = scrollY;
    const bottom = top + innerHeight;
    const now = new Set(spans.filter((s) => s.bottom > top && s.top < bottom).map((s) => s.id));
    for (const id of shown) if (!now.has(id)) performance.mark('fc:out:' + id);
    for (const id of now) if (!shown.has(id)) performance.mark('fc:in:' + id);
    shown = now;
    if (!fc.stop) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  return { missing: fc.missing, height: document.documentElement.scrollHeight };
})()`;

/** Opens a page and lets it settle as a visitor's would: fonts, the hero's 3D, the stories deciding to pin or not. */
async function open(chrome, page) {
  await chrome.goto(`${site.url}${page}`);
  await chrome.evaluate('document.fonts.ready');
  if (page === 'index.html') await chrome.waitFor('document.querySelectorAll("[data-story]").length >= 3', 30000).catch(() => {});
  await sleep(4000);
}

/** One traced scroll of the open page, top to bottom, judged section by section. */
async function scrollOnce(chrome, names, dump) {
  await chrome.evaluate('scrollTo(0, 0)');
  await sleep(1000);
  const layout = await chrome.evaluate(RECORDER(names));
  if (layout.missing.length) throw new Error(`sections not on the page: ${layout.missing.join(', ')}`);
  const events = await trace(chrome, async () => {
    await sleep(300);
    await chrome.evaluate(`performance.mark('fc:start'); window.__fc.reset();`);
    await chrome.evaluate(`window.__fc.scroll(${SPEED})`);
    await chrome.evaluate(`performance.mark('fc:end'); window.__fc.stop = true;`);
    await sleep(300);
  });
  if (!(await chrome.evaluate('Math.round(scrollY + innerHeight) >= document.documentElement.scrollHeight - 2'))) {
    throw new Error('the scroll did not reach the bottom of the page');
  }
  if (dump) {
    mkdirSync(OUT, { recursive: true });
    writeFileSync(`${OUT}frame-trace.json`, JSON.stringify({ traceEvents: events }));
  }
  return judge(events);
}

/** Each section's numbers over the time it was on screen. */
function judge(events) {
  const startMark = events.find((e) => e.name === 'fc:start' && e.cat?.includes('blink.user_timing'));
  if (!startMark) throw new Error('the trace has no fc:start mark');
  const main = { pid: startMark.pid, tid: startMark.tid };
  const marks = events.filter((e) => e.pid === main.pid && e.cat?.includes('blink.user_timing') && e.name.startsWith('fc:') && e.ph !== 'M');
  const { list } = sectionWindows(marks);
  const drawn = events.filter((e) => e.pid === main.pid && e.name === 'DrawFrame');
  const tasks = events.filter(
    (e) => e.pid === main.pid && e.tid === main.tid && e.ph === 'X' && (e.name === 'RunTask' || e.name === 'ThreadControllerImpl::RunTask') && e.dur,
  );
  const stretches = busyStretches(tasks);
  const per = new Map();
  for (const w of list) {
    const row = per.get(w.id) ?? { id: w.id, us: 0, frames: 0, dropped: 0, drawn: 0, longest: 0, long: [], seen: new Set() };
    row.us += w.to - w.from;
    row.frames += Math.round((w.to - w.from) / FRAME_US);
    row.dropped += framesBlocked(stretches, w.from, w.to);
    row.drawn += drawn.filter((e) => e.ts >= w.from && e.ts < w.to).length;
    // A task counts for every section on screen at any moment while it ran.
    for (const t of tasks.filter((t) => t.ts < w.to && t.ts + t.dur > w.from && !row.seen.has(t))) {
      row.seen.add(t);
      const ms = t.dur / 1000;
      if (ms > row.longest) row.longest = ms;
      if (ms > LIMITS.taskMs) row.long.push(Math.round(ms));
    }
    per.set(w.id, row);
  }
  return [...per.values()].map(({ seen, us, drawn: d, ...r }) => ({
    ...r,
    ms: Math.round(us / 1000),
    droppedPercent: r.frames ? Math.round((1000 * r.dropped) / r.frames) / 10 : 0,
    longest: Math.round(r.longest * 10) / 10,
    drawnFps: Math.round((d * 1e6) / Math.max(us, 1)),
    pass: sectionVerdict(r),
  }));
}

/** The worst of several runs, section by section. */
function worst(runs) {
  const by = new Map();
  for (const rows of runs) {
    for (const r of rows) {
      const w = by.get(r.id);
      if (!w) {
        by.set(r.id, { ...r, long: [...r.long] });
        continue;
      }
      const pick = r.droppedPercent > w.droppedPercent ? r : w;
      by.set(r.id, {
        ...w,
        frames: pick.frames,
        dropped: pick.dropped,
        droppedPercent: pick.droppedPercent,
        longest: Math.max(r.longest, w.longest),
        long: [...w.long, ...r.long],
        drawnFps: Math.min(r.drawnFps, w.drawnFps),
        pass: r.pass && w.pass,
      });
    }
  }
  return [...by.values()];
}

const site = await serveDist({ port: 4401 });
const chrome = await launch({ ...VIEW, mobile: true, port: 9351, args: args.filter((a) => a.startsWith('--chrome=')).map((a) => a.slice(9)) });
chrome.on('Tracing.dataCollected', (p) => collecting?.events.push(...p.value));
chrome.on('Tracing.tracingComplete', () => collecting?.done());
let failed = false;
try {
  await chrome.send('Emulation.setCPUThrottlingRate', { rate: THROTTLE });
  const names = HOME ? [...HOME_SECTIONS] : ['page'];
  await open(chrome, PAGE);
  const stories = await chrome.evaluate('[...document.querySelectorAll("[data-story]")].map((el) => (el.closest("[data-home]")?.dataset.home ?? "?") + ": " + el.dataset.story)');
  const live = await chrome.evaluate('[...document.querySelectorAll("[data-cuff-state=live]")].length');
  log(`${PAGE} open; stories ${stories.join(', ') || 'none'}; ${live} live 3D stage(s)`);
  const runs = [];
  for (let i = 0; i < RUNS; i++) {
    runs.push(await scrollOnce(chrome, names, DUMP && i === 0));
    log(`run ${i + 1} of ${RUNS} done`);
  }
  // The calibration: the same scroll of a plain text page, to show what this machine's headless Chrome draws.
  let calibration = null;
  if (HOME) {
    await open(chrome, CALIBRATION);
    const [page] = await scrollOnce(chrome, ['page'], false);
    calibration = { page: CALIBRATION, drawnFps: page.drawnFps, droppedPercent: page.droppedPercent, longest: page.longest };
    log(`calibration on ${CALIBRATION} done`);
  }

  const order = ['SiteHeader', ...names, 'SiteFooter'];
  const rows = worst(runs).sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
  const unseen = names.filter((id) => !rows.some((r) => r.id === id));
  failed = rows.some((r) => !r.pass) || unseen.length > 0;

  const pad = (s, n) => String(s).padEnd(n);
  console.log(`frame-check: ${PAGE}, ${VIEW.width}x${VIEW.height} at ${VIEW.scale}x, mobile, ${THROTTLE}x CPU slowdown, ${SPEED} px/s, worst of ${RUNS} run(s)`);
  console.log(`stories: ${stories.join(', ') || 'none'}`);
  console.log(`${pad('section', 18)}${pad('on screen', 11)}${pad('frames', 8)}${pad('dropped', 14)}${pad('longest task', 14)}${pad('Chrome drew', 13)}result`);
  for (const r of rows) {
    const result = r.pass ? 'pass' : `FAIL${r.long.length ? ` (tasks over 50 ms: ${r.long.join(', ')} ms)` : ''}`;
    console.log(`${pad(r.id, 18)}${pad(`${r.ms} ms`, 11)}${pad(r.frames, 8)}${pad(`${r.dropped} (${r.droppedPercent}%)`, 14)}${pad(`${r.longest} ms`, 14)}${pad(`${r.drawnFps} fps`, 13)}${result}`);
  }
  for (const id of unseen) console.log(`${pad(id, 18)}not on screen during the scroll: FAIL`);
  if (calibration) {
    console.log(`calibration: a plain text page (${calibration.page}), same scroll: Chrome drew ${calibration.drawnFps} fps, ${calibration.droppedPercent}% dropped, longest task ${calibration.longest} ms`);
  }
  mkdirSync(OUT, { recursive: true });
  writeFileSync(
    `${OUT}${HOME ? 'frame-check' : `frame-check-${PAGE.replace(/\.html$/, '')}`}.json`,
    JSON.stringify({ when: new Date().toISOString(), view: VIEW, throttle: THROTTLE, speed: SPEED, runs: RUNS, limits: LIMITS, stories, calibration, sections: rows }, null, 2),
  );
  console.log(failed ? 'frame-check: FAIL' : `frame-check: ok: every section under ${LIMITS.droppedPercent}% dropped frames, no task over ${LIMITS.taskMs} ms`);
} catch (e) {
  console.error(`frame-check: ${e.message}`);
  failed = true;
} finally {
  await chrome.close();
  await site.close();
}
process.exitCode = failed ? 1 : 0;
