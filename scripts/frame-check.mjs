// "60 fps on an iPhone" (docs/superpowers/plans/2026-12-14-homepage-v4.md, Task 12, moved from Task 22): a performance
// trace of a steady scroll from the top of the built home page to the bottom, in phone emulation, judged section by
// section. Headless Chrome with software WebGL (scripts/cdp.mjs), against the local build only (scripts/serve-dist.mjs).
//
//   npm run build && node scripts/frame-check.mjs
//   ... --runs=3             scroll the page this many times; each section is judged by its worst run (default 2)
//   ... --speed=800          scroll speed in px a second (default 800, Telemetry's smoothness scroll)
//   ... --dump               also write each run's raw trace to reports/homepage-v4/ (frame-trace.json for the first,
//                            frame-trace-run2.json and on for the rest), for DevTools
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
//   - no main-thread task over 50 ms (a task inside another, as Chrome writes them, is the same task). A failing row
//     lists each one with its time on a CPU beside it: far under the wall time means the thread sat waiting for a
//     busy machine. That note is for reading the result; the verdict goes by the wall clock.
// Chrome's own frames drawn a second are printed beside them, with the same scroll of a plain text page (privacy.html)
// as a calibration: on a busy machine headless Chrome draws far fewer than 60 a second even there, so that number
// measures the machine, not the page, and the check does not judge by it.
//
// The motion rules the scroll can break (Task 22, the motion pass; motionProblems in src/lib/frame-check.ts) are
// checked on the way, on the home page:
//   - at most one live WebGL renderer: the most 3D stages live at once ([data-cuff-state=live]), counted each time a
//     stage's state changes;
//   - nothing left faded out: the page is walked back up a screen at a time, and anything on screen and past its
//     reveal line (90% down the view) that still has an inline opacity under 1 after a second, and again two
//     seconds later, fails;
//   - Reduce Motion, on a fresh load with prefers-reduced-motion: reduce and the same steady scroll: no pinned
//     section, no smooth scroll (lenis), no inline transform that changes, no number that changes: fades only.
//
// It prints a table, writes reports/homepage-v4/frame-check.json, and exits 1 if any section or motion rule fails.
// The stand-in for a real iPhone (the plan's ruling 5): the owner checks a real phone from the preview.
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { launch } from './cdp.mjs';
import { serveDist } from './serve-dist.mjs';
import { HOME_SECTIONS } from '../src/lib/home.ts';
import { LIMITS, judgeTrace, motionProblems, sectionTable, worstRuns } from '../src/lib/frame-check.ts';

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
  const fc = (window.__fc = { spans, stop: false, liveMax: 0, missing: names.filter((n) => !spans.some((s) => s.id === n)) });
  // Whether each section was on screen at the last frame: one flag per section, so a frame allocates nothing.
  const shown = spans.map(() => false);
  // Each live 3D stage owns a WebGL renderer that is drawing (src/lib/cuff3d/stage.ts): at most one at once. Counted
  // as a stage's state changes, so the recorder adds no work to the frames it measures.
  const live = () => document.querySelectorAll('[data-cuff-state="live"]').length;
  const note = () => { fc.liveMax = Math.max(fc.liveMax, live()); };
  fc.reset = () => { shown.fill(false); fc.liveMax = live(); };
  new MutationObserver(note).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['data-cuff-state'] });
  note();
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
    for (let i = 0; i < spans.length; i++) {
      const now = spans[i].bottom > top && spans[i].top < bottom;
      if (now === shown[i]) continue;
      performance.mark((now ? 'fc:in:' : 'fc:out:') + spans[i].id);
      shown[i] = now;
    }
    if (!fc.stop) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  return { missing: fc.missing, height: document.documentElement.scrollHeight };
})()`;

/** How the page side names an element in a report: its home section, tag, id or first class. */
const DESCRIBE = `const describe = (el) => {
  const home = el.closest('[data-home]')?.dataset.home ?? 'page';
  const name = el.id ? '#' + el.id : el.classList[0] ? '.' + el.classList[0] : '';
  return home + ' ' + el.tagName.toLowerCase() + name;
};`;

/**
 * After the scroll: walks back up from the bottom a screen at a time and lists what is left faded out (an inline
 * opacity under 1) while on screen and past its reveal line (the kit reveals at 90% down the view; this allows 85%).
 * At each stop it looks after a second, and again two seconds later at what it found, so a line or chart still
 * playing its reveal (a story's step that just came in) is not counted; one stuck faded out is. A reveal pauses off
 * screen (FrameLoop), so this is what a visitor could see.
 */
const HIDDEN_WALK = `(async () => {
  ${DESCRIBE}
  const view = innerHeight;
  const found = new Set();
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const faded = (els = document.querySelectorAll('main [style]')) =>
    [...els].filter((el) => {
      if (el.style.opacity === '' || !(Number(el.style.opacity) < 1)) return false;
      const r = el.getBoundingClientRect();
      return r.bottom > 0 && r.top < view * 0.85 && (r.width > 0 || r.height > 0);
    });
  for (let y = document.documentElement.scrollHeight - view; ; y -= Math.round(view * 0.8)) {
    scrollTo(0, Math.max(0, y));
    await wait(1000);
    const first = faded();
    if (first.length) {
      await wait(2000);
      for (const el of faded(first)) found.add(describe(el));
    }
    if (y <= 0) break;
  }
  return [...found];
})()`;

/**
 * Under Reduce Motion, before the scroll: watches main for an inline transform that changes, a number that changes,
 * a section that pins, and smooth scroll starting. window.__rm.result() reads what it saw.
 */
const REDUCED_WATCH = `(() => {
  ${DESCRIBE}
  const moved = new Set();
  const counted = new Set();
  const pinned = new Set();
  const main = document.querySelector('main') ?? document.body;
  const transforms = new Map([...main.querySelectorAll('[style]')].map((el) => [el, el.style.transform]));
  const texts = new Map();
  const textOf = (el) => (texts.has(el) ? texts.get(el) : el.textContent);
  for (const el of main.querySelectorAll('*')) if (/\\d/.test(el.textContent ?? '') && el.children.length === 0) texts.set(el, el.textContent);
  const notePins = () => {
    for (const el of document.querySelectorAll('[data-story="pinned"], .pin-spacer')) pinned.add(describe(el.closest('[data-home]') ?? el));
  };
  const observer = new MutationObserver((list) => {
    for (const m of list) {
      if (m.type === 'attributes' && m.attributeName === 'style') {
        const el = m.target;
        const before = transforms.has(el) ? transforms.get(el) : '';
        if (el.style.transform !== before) moved.add(describe(el));
        transforms.set(el, el.style.transform);
      } else if (m.type === 'attributes') notePins();
      else {
        const el = m.type === 'characterData' ? m.target.parentElement : m.target;
        if (!el) continue;
        const now = el.textContent ?? '';
        if (/\\d/.test(now) && now !== textOf(el)) counted.add(describe(el));
        texts.set(el, now);
      }
    }
  });
  observer.observe(main, { subtree: true, attributes: true, attributeFilter: ['style', 'data-story'], characterData: true, childList: true });
  notePins();
  window.__rm = {
    result: () => {
      notePins();
      observer.disconnect();
      return { pinned: [...pinned], smooth: document.documentElement.classList.contains('lenis'), moved: [...moved], counted: [...counted] };
    },
  };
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
    writeFileSync(`${OUT}frame-trace${dump === 1 ? '' : `-run${dump}`}.json`, JSON.stringify({ traceEvents: events }));
  }
  return { rows: judgeTrace(events), liveMax: await chrome.evaluate('window.__fc.liveMax') };
}

/** The same steady scroll, untraced, of a fresh load under Reduce Motion, and what moved, counted or pinned on the way. */
async function reducedScroll(chrome, names) {
  await chrome.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  try {
    await open(chrome, 'index.html');
    await chrome.evaluate('scrollTo(0, 0)');
    await sleep(500);
    await chrome.evaluate(RECORDER(names));
    await chrome.evaluate(REDUCED_WATCH);
    await chrome.evaluate(`window.__fc.scroll(${SPEED})`);
    await sleep(1000);
    return await chrome.evaluate('window.__fc.stop = true, window.__rm.result()');
  } finally {
    await chrome.send('Emulation.setEmulatedMedia', { features: [] });
  }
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
  let liveMax = 0;
  for (let i = 0; i < RUNS; i++) {
    const run = await scrollOnce(chrome, names, DUMP ? i + 1 : 0);
    runs.push(run.rows);
    liveMax = Math.max(liveMax, run.liveMax);
    const over = run.rows.filter((r) => !r.pass).map((r) => `${r.id} ${r.droppedPercent}%, ${r.longest} ms`);
    log(`run ${i + 1} of ${RUNS} done${over.length ? `; over the limits: ${over.join('; ')}` : ''}`);
  }
  // The motion rules (home page only): nothing left faded out once every reveal has played, then Reduce Motion.
  let watch = null;
  let reduced = null;
  if (HOME) {
    watch = { liveMax, hidden: await chrome.evaluate(HIDDEN_WALK) };
    log('walked back up for anything left faded out');
  }
  // The calibration: the same scroll of a plain text page, to show what this machine's headless Chrome draws.
  let calibration = null;
  if (HOME) {
    await open(chrome, CALIBRATION);
    const { rows: [page] } = await scrollOnce(chrome, ['page'], 0);
    calibration = { page: CALIBRATION, drawnFps: page.drawnFps, droppedPercent: page.droppedPercent, longest: page.longest };
    log(`calibration on ${CALIBRATION} done`);
    reduced = await reducedScroll(chrome, names);
    log('Reduce Motion scroll done');
  }

  const rows = worstRuns(runs);
  const table = sectionTable(rows, HOME ? names : []);
  const problems = watch ? motionProblems(watch, reduced ?? undefined) : [];
  failed = table.failed || problems.length > 0;

  console.log(`frame-check: ${PAGE}, ${VIEW.width}x${VIEW.height} at ${VIEW.scale}x, mobile, ${THROTTLE}x CPU slowdown, ${SPEED} px/s, worst of ${RUNS} run(s)`);
  console.log(`stories: ${stories.join(', ') || 'none'}`);
  for (const line of table.lines) console.log(line);
  if (calibration) {
    console.log(`calibration: a plain text page (${calibration.page}), same scroll: Chrome drew ${calibration.drawnFps} fps, ${calibration.droppedPercent}% dropped, longest task ${calibration.longest} ms`);
  }
  if (watch) {
    console.log(`motion: at most ${watch.liveMax} live WebGL renderer(s) at once; ${watch.hidden.length} element(s) left faded out`);
    console.log(`Reduce Motion: ${reduced.pinned.length} pinned, smooth scroll ${reduced.smooth ? 'on' : 'off'}, ${reduced.moved.length} moved, ${reduced.counted.length} counted`);
    for (const p of problems) console.log(`motion: FAIL: ${p}`);
  }
  mkdirSync(OUT, { recursive: true });
  writeFileSync(
    `${OUT}${HOME ? 'frame-check' : `frame-check-${PAGE.replace(/\.html$/, '')}`}.json`,
    JSON.stringify(
      { when: new Date().toISOString(), view: VIEW, throttle: THROTTLE, speed: SPEED, runs: RUNS, limits: LIMITS, stories, calibration, sections: rows, motion: watch, reduced, problems },
      null,
      2,
    ),
  );
  console.log(
    failed
      ? 'frame-check: FAIL'
      : `frame-check: ok: every section under ${LIMITS.droppedPercent}% dropped frames, no task over ${LIMITS.taskMs} ms${watch ? ', and the motion rules hold' : ''}`,
  );
} catch (e) {
  console.error(`frame-check: ${e.message}`);
  failed = true;
} finally {
  await chrome.close();
  await site.close();
}
process.exitCode = failed ? 1 : 0;
