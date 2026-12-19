// The stand-in for Lighthouse where it is not installed (homepage v4, Task 12): the built home page measured in headless
// Chrome (scripts/cdp.mjs) against the local build only (scripts/serve-dist.mjs). It gives the raw numbers and checks,
// never a Lighthouse score: Lighthouse's own scoring and its simulated throttling are not reproduced here.
//
//   npm run build && node scripts/page-audit.mjs
//
// Speed, as Lighthouse's mobile run sets the phone (390 x 844 at 3x here), with Chrome's own throttling: a 4x CPU
// slowdown and its slow 4G (150 ms round trip, 1.6 Mbps down, 750 Kbps up), the cache off, no WebGL (see GL below),
// three loads, the median:
//   FCP, LCP, CLS (largest session window), total blocking time (each main-thread task's time over 50 ms, from first
//   paint to five quiet seconds after load), and the bytes the first load moves before the 3D comes in.
// Accessibility and phones:
//   - the keyboard walk (desktop, 1440 x 900): Tab through the page; every stop must show a visible focus ring, have a
//     name, and be at least 24 x 24 px unless it sits in a line of text;
//   - the accessibility tree: every button, link, text field and tab named;
//   - no sideways scroll at 320, 375 and 390 px wide (WCAG 1.4.10 reflow; CLAUDE.md's 375 px).
// The Cuff in its card, and one note per figure (see cards() below): at 390 px no Cuff canvas or still wider than its
// card, the Cuff off the card's sides and filling a card of its own; at 390 and 1440 px one "Concept design" note for
// the Cuff the reader sees.
//   --only=speed, --only=a11y (the keyboard walk and reflow) or --only=cards run one part.
// It prints the numbers, writes reports/homepage-v4/page-audit.json, and exits 1 if a check fails. Speed numbers are
// printed against Lighthouse's "good" lines and do not fail the run: on a loaded machine they measure the machine too.
//   --strict-speed makes the loading numbers fail it: exit 1 if the median FCP, LCP or CLS misses its good line (see
//   speed-judge.mjs). Total blocking time is still printed and written but never fails the run, as it climbs with the
//   machine's load. The load average (os.loadavg()) is printed and written to page-audit.json with every run.
import { mkdirSync, writeFileSync } from 'node:fs';
import { loadavg } from 'node:os';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { launch } from './cdp.mjs';
import { serveDist } from './serve-dist.mjs';
import { GOOD, judgeSpeed } from './speed-judge.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const OUT = `${root}reports/homepage-v4/`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const args = process.argv.slice(2);
const option = (name) => args.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
/** `--cpu=1` and `--net=off` take one throttle away, to see which one a slow paint comes from; `--only=speed`. */
const CPU = Number(option('cpu') ?? 4);
const NET = option('net') !== 'off';
/**
 * `--gl=soft`: software WebGL (SwiftShader, as scripts/cdp.mjs runs it for renders), where creating the 3D takes about
 * 2 s of main thread. The default is no WebGL, as in a Chrome without a GPU (Lighthouse's servers): recent Chrome no
 * longer falls back to software WebGL by itself, so there every Cuff spot keeps its still.
 */
const GL = option('gl') === 'soft';
const ONLY = option('only');
const LOADS = 3;
/** `--strict-speed`: exit 1 if the median FCP, LCP or CLS misses Lighthouse's good line. TBT never fails the run. */
const STRICT_SPEED = args.includes('--strict-speed');

const site = await serveDist({ port: 4403 });
const page = `${site.url}index.html`;
const failures = [];
const report = { when: new Date().toISOString() };

/** Collects paint, LCP, layout shifts and long tasks from the first byte. */
const OBSERVE = `(() => {
  const lab = (window.__lab = { fcp: 0, lcp: 0, lcpEl: '', shifts: [], tasks: [] });
  new PerformanceObserver((l) => { for (const e of l.getEntries()) if (e.name === 'first-contentful-paint') lab.fcp = e.startTime; }).observe({ type: 'paint', buffered: true });
  new PerformanceObserver((l) => { for (const e of l.getEntries()) { lab.lcp = e.startTime; lab.lcpEl = e.element ? e.element.tagName.toLowerCase() + (e.element.className ? '.' + String(e.element.className).split(' ')[0] : '') + (e.url ? ' ' + e.url.split('/').pop() : '') : e.url; } }).observe({ type: 'largest-contentful-paint', buffered: true });
  new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) lab.shifts.push({ t: e.startTime, v: e.value }); }).observe({ type: 'layout-shift', buffered: true });
  new PerformanceObserver((l) => { for (const e of l.getEntries()) lab.tasks.push({ t: e.startTime, d: e.duration }); }).observe({ type: 'longtask', buffered: true });
})();`;

const median = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];

async function speed() {
  const runs = [];
  for (let i = 0; i < LOADS; i++) {
    const chrome = await launch({ width: 390, height: 844, scale: 3, mobile: true, port: 9381 + i, webgl: GL });
    const loadBefore = loadavg()[0];
    try {
      await chrome.send('Network.enable');
      await chrome.send('Network.setCacheDisabled', { cacheDisabled: true });
      if (NET) await chrome.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 });
      await chrome.send('Emulation.setCPUThrottlingRate', { rate: CPU });
      await chrome.send('Page.addScriptToEvaluateOnNewDocument', { source: OBSERVE });
      await chrome.goto(page);
      await sleep(5000);
      const lab = await chrome.evaluate(`(() => {
        const lab = window.__lab;
        const nav = performance.getEntriesByType('navigation')[0];
        const resources = performance.getEntriesByType('resource');
        const loadEnd = nav.loadEventEnd;
        // CLS: the largest session window (shifts under 1 s apart, a window at most 5 s).
        let cls = 0, win = 0, first = 0, last = -1e9;
        for (const s of lab.shifts) {
          if (s.t - last > 1000 || s.t - first > 5000) { win = 0; first = s.t; }
          win += s.v; last = s.t; cls = Math.max(cls, win);
        }
        const tbt = lab.tasks.filter((t) => t.t >= lab.fcp).reduce((sum, t) => sum + Math.max(0, t.d - 50), 0);
        const before3d = resources.filter((r) => r.startTime <= loadEnd);
        // The 3D chunk: src/lib/cuff3d/stage.ts with three.js, built as stage.<hash>.js (check-bundle.mjs finds it by
        // three's "WebGLRenderer"; here only names are seen).
        const three = resources.filter((r) => /\\/(stage|three)[.-][^/]*\\.js$/i.test(r.name));
        return {
          fcp: Math.round(lab.fcp), lcp: Math.round(lab.lcp), lcpEl: lab.lcpEl, cls: Math.round(cls * 1000) / 1000, tbt: Math.round(tbt),
          longest: Math.round(Math.max(0, ...lab.tasks.map((t) => t.d))),
          load: Math.round(loadEnd),
          firstLoadKB: Math.round((nav.transferSize + before3d.reduce((s, r) => s + (r.transferSize || 0), 0)) / 1024),
          threeBeforeLoad: three.filter((r) => r.startTime <= loadEnd).map((r) => r.name.split('/').pop()),
        };
      })()`);
      runs.push({ ...lab, loadAverage: [loadBefore, loadavg()[0]].map((n) => Math.round(n * 100) / 100) });
    } finally {
      await chrome.close();
    }
  }
  const pick = (k) => median(runs.map((r) => r[k]));
  const result = { fcp: pick('fcp'), lcp: pick('lcp'), cls: pick('cls'), tbt: pick('tbt'), longest: pick('longest'), load: pick('load'), firstLoadKB: pick('firstLoadKB'), lcpElement: runs[0].lcpEl, threeBeforeLoad: runs[0].threeBeforeLoad, loadAverage: loadavg().map((n) => Math.round(n * 100) / 100), runs };
  report.speed = result;
  console.log(`speed (390 x 844 at 3x, ${CPU}x CPU, ${NET ? 'slow 4G' : 'no network throttle'}, ${GL ? 'software WebGL' : 'no WebGL'}, cache off, median of ${LOADS} loads):`);
  const line = (label, v, good, unit) => console.log(`  ${label.padEnd(26)}${`${v}${unit}`.padEnd(10)}${v <= good ? 'good' : 'over'} (Lighthouse's good line ${good}${unit})`);
  line('first contentful paint', result.fcp, GOOD.fcp, ' ms');
  line('largest contentful paint', result.lcp, GOOD.lcp, ' ms');
  line('cumulative layout shift', result.cls, GOOD.cls, '');
  line('total blocking time', result.tbt, GOOD.tbt, ' ms');
  console.log(`  machine load average (1, 5, 15 min) ${result.loadAverage.join(', ')}; 1 min at the start and end of each load: ${runs.map((r) => r.loadAverage.join(' to ')).join('; ')}`);
  console.log(`  LCP element: ${result.lcpElement}; longest task ${result.longest} ms; load event ${result.load} ms; first load ${result.firstLoadKB} KB`);
  if (STRICT_SPEED) {
    const misses = judgeSpeed(result);
    for (const m of misses) failures.push(`${m} (median of ${LOADS} loads, load average ${result.loadAverage.join(', ')})`);
    console.log(`  --strict-speed: ${misses.length ? 'over' : 'good'} (FCP, LCP and CLS must be under the lines; total blocking time is only reported)`);
  }
  if (result.threeBeforeLoad.length) failures.push(`the 3D loaded before the page's load event: ${result.threeBeforeLoad.join(', ')}`);
  if (result.firstLoadKB > 1536) failures.push(`first load ${result.firstLoadKB} KB, over CLAUDE.md's 1.5 MB`);
}

async function keyboard() {
  const chrome = await launch({ width: 1440, height: 900, scale: 1, port: 9391 });
  try {
    await chrome.goto(page);
    await chrome.evaluate('document.fonts.ready');
    await sleep(3000);
    const stops = [];
    for (let i = 0; i < 160; i++) {
      await chrome.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
      await chrome.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
      await sleep(120);
      const stop = await chrome.evaluate(`(() => {
        const el = document.activeElement;
        if (!el || el === document.body) return null;
        const s = getComputedStyle(el);
        const r = el.getBoundingClientRect();
        const name = (el.getAttribute('aria-label') || el.innerText || el.getAttribute('alt') || el.getAttribute('title') || el.labels?.[0]?.innerText || '').replace(/\\s+/g, ' ').trim();
        const inline = s.display === 'inline' && el.closest('p, li, figcaption, dd');
        return {
          key: el.tagName.toLowerCase() + '#' + (el.id || '') + '|' + name.slice(0, 40) + '|' + Math.round(r.top + scrollY),
          tag: el.tagName.toLowerCase(), name: name.slice(0, 60), home: el.closest('[data-home]')?.dataset.home ?? (el.closest('footer') ? 'SiteFooter' : 'SiteHeader'),
          ring: el.matches(':focus-visible') && s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) >= 2,
          w: Math.round(r.width), h: Math.round(r.height), inline: Boolean(inline),
          onScreen: r.bottom > 0 && r.top < innerHeight && r.width > 0,
        };
      })()`);
      if (!stop) continue;
      if (stops.length && stops[0].key === stop.key) break; // round the page and back to the first stop
      stops.push(stop);
    }
    report.keyboard = stops;
    const noRing = stops.filter((s) => !s.ring);
    const noName = stops.filter((s) => !s.name);
    const small = stops.filter((s) => !s.inline && (s.w < 24 || s.h < 24));
    const under44 = stops.filter((s) => !s.inline && (s.w < 44 || s.h < 44) && !(s.w < 24 || s.h < 24));
    const offScreen = stops.filter((s) => !s.onScreen);
    console.log(`keyboard walk (1440 x 900): ${stops.length} stops; ${noRing.length} without a visible ring, ${noName.length} without a name, ${small.length} under 24 px, ${under44.length} under 44 px (not inline), ${offScreen.length} left off screen`);
    for (const s of [...noRing, ...noName, ...small, ...offScreen]) console.log(`  ${s.home}: ${s.tag} "${s.name}" ${s.w} x ${s.h}${s.ring ? '' : ', no ring'}${s.onScreen ? '' : ', off screen'}`);
    for (const s of under44) console.log(`  (under 44 px) ${s.home}: ${s.tag} "${s.name}" ${s.w} x ${s.h}`);
    if (noRing.length) failures.push(`${noRing.length} keyboard stop(s) without a visible focus ring`);
    if (noName.length) failures.push(`${noName.length} keyboard stop(s) without a name`);
    if (small.length) failures.push(`${small.length} control(s) under 24 x 24 px`);
    if (offScreen.length) failures.push(`${offScreen.length} keyboard stop(s) not scrolled into view`);

    const { nodes } = await chrome.send('Accessibility.getFullAXTree');
    const ROLES = new Set(['button', 'link', 'textbox', 'checkbox', 'combobox', 'tab', 'slider', 'radio', 'switch']);
    const unnamed = nodes.filter((n) => !n.ignored && ROLES.has(n.role?.value) && !String(n.name?.value ?? '').trim());
    report.unnamed = unnamed.map((n) => n.role.value);
    console.log(`accessibility tree: ${nodes.filter((n) => !n.ignored && ROLES.has(n.role?.value)).length} controls, ${unnamed.length} without a name`);
    if (unnamed.length) failures.push(`${unnamed.length} control(s) without a name in the accessibility tree`);
  } finally {
    await chrome.close();
  }
}

async function reflow() {
  report.reflow = {};
  for (const width of [320, 375, 390]) {
    const chrome = await launch({ width, height: 700, scale: 1, mobile: true, port: 9395 });
    try {
      await chrome.goto(page);
      await chrome.evaluate('document.fonts.ready');
      await sleep(2500);
      const wide = await chrome.evaluate(`(() => {
        const vw = document.documentElement.clientWidth;
        const over = [...document.querySelectorAll('main *, header *, footer *')].filter((el) => {
          const r = el.getBoundingClientRect();
          if (!r.width || r.right <= vw + 1) return false;
          // A scroller's own children (the carousel, the lineup) may run past the edge: the scroller clips them.
          for (let n = el.parentElement; n; n = n.parentElement) {
            const s = getComputedStyle(n);
            if (/(auto|scroll|hidden|clip)/.test(s.overflowX)) return false;
          }
          return true;
        });
        return { scrollWidth: document.documentElement.scrollWidth, vw, over: over.slice(0, 5).map((el) => el.tagName.toLowerCase() + '.' + [...el.classList].join('.') + ' ' + Math.round(el.getBoundingClientRect().right)) };
      })()`);
      report.reflow[width] = wide;
      const sideways = wide.scrollWidth > wide.vw + 1;
      console.log(`${width} px wide: ${sideways ? `scrolls sideways (${wide.scrollWidth} px)` : 'no sideways scroll'}${wide.over.length ? `; past the edge: ${wide.over.join(', ')}` : ''}`);
      if (sideways) failures.push(`sideways scroll at ${width} px`);
    } finally {
      await chrome.close();
    }
  }
}

// ---------------------------------------------------------------------------------------------------------------
// The Cuff in its card, and one note per figure (the Task 12 follow-up, December 17, 2026: the owner's gates found the
// opened Cuff and the see-through Cuff running past their cards' sides on a phone, the lineup's Cuff small in a tall
// dark card, and the hero showing "Concept design" twice). In headless Chrome with software WebGL, so the pinned
// stories pin and the live Cuff draws, as a visitor with motion on sees them:
//   - at 390 x 844 (2x), every Cuff card on screen: the hero, the inside story and What the Cuff tracks at three points
//     of their pins (10%, 50% and 90%, as the contact sheet shows them), each lineup card and the charging dish. A card
//     is a Cuff picture's frame (.cuff-stage-frame, .cuff-picture-frame);
//       (a) wider: no live Cuff canvas or stage still (img[data-cuff-still], the 3D's first frame) is wider than its
//           card: the 3D is framed for its square, so one drawn bigger and clipped cuts the band at the sides. A studio
//           render (CuffPicture) may be drawn larger than its card, its empty night clipped (the lineup does on a
//           phone), and (b) holds its Cuff inside;
//       (b) sides: the Cuff's pixels keep off the card's left and right edges (the frame's ground runs down both);
//       (c) small: where the card is a panel of its own (its ground is not the page's around it), the Cuff spans at
//           least FILL of its width;
//   - at 390 x 844 and 1440 x 900, every section: no two visible "Concept design" notes whose figures overlap or sit
//     closer than NOTE_GAP px, one above the other (two notes for the one Cuff the reader sees).
// ---------------------------------------------------------------------------------------------------------------
const FILL = 0.6;
const NOTE_GAP = 32;
/** A pixel differs from the card's ground by more than this (the largest of R, G and B) where the Cuff is drawn. */
const EDGE_DIFF = 28;
const FILL_DIFF = 40;
const CUFF_SECTIONS = ['HomeHero', 'InsideStory', 'CuffTracks', 'CuffLineup'];

/** Waits for the scroll to rest, the images on screen to load and the Cuff spots on screen to settle. */
const SETTLE = `(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const onScreen = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth; };
  await sleep(400);
  const end = performance.now() + 10000;
  while (performance.now() < end) {
    const loading = [...document.images].filter(onScreen).some((i) => !i.complete);
    const stages = [...document.querySelectorAll('[data-cuff-state]')].filter(onScreen);
    const deciding = stages.some((s) => !s.closest('[data-home="CuffLineup"]') && (!s.dataset.cuffMode || s.dataset.cuffMode === 'pending'));
    const waking = stages.some((s) => ['turn', 'still-3d'].includes(s.dataset.cuffMode)) && !stages.some((s) => s.dataset.cuffState === 'live');
    if (!loading && !deciding && !waking) break;
    await sleep(200);
  }
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  await sleep(1600);
})()`;

/** Each Cuff card on screen: its box, whether it is a panel of its own, and anything drawn wider than it. */
const CARDS = `(() => {
  const ground = (el) => {
    for (let n = el; n; n = n.parentElement) {
      const c = getComputedStyle(n).backgroundColor;
      if (c && c !== 'transparent' && !/rgba\\(.*,\\s*0\\)$/.test(c)) return c;
    }
    return 'rgb(255, 255, 255)';
  };
  const shown = (el) => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
  const inView = (r) => r.width > 0 && r.top >= 0 && r.bottom <= innerHeight && r.left >= -1 && r.right <= innerWidth + 1;
  const drawn = [...document.querySelectorAll('[data-home] img[data-cuff-still], [data-home] canvas')].filter(shown);
  return [...document.querySelectorAll('.cuff-stage-frame, .cuff-picture-frame')].filter(shown).flatMap((card) => {
    const r = card.getBoundingClientRect();
    if (!inView(r)) return [];
    const home = card.closest('[data-home]')?.dataset.home ?? '';
    const inside = (e) => {
      const b = e.getBoundingClientRect();
      const x = (b.left + b.right) / 2, y = (b.top + b.bottom) / 2;
      return e.closest('[data-home]') === card.closest('[data-home]') && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
    };
    const wider = drawn.filter(inside).filter((e) => e.getBoundingClientRect().width > r.width + 1).map((e) => {
      const b = e.getBoundingClientRect();
      return e.tagName.toLowerCase() + (e.dataset.key ? ' ' + e.dataset.key : '') + ' ' + Math.round(b.width) + ' px in a ' + Math.round(r.width) + ' px card';
    });
    const radius = parseFloat(getComputedStyle(card).borderTopLeftRadius) || 0;
    return [{ home, left: r.left, top: r.top, width: r.width, height: r.height, radius, panel: ground(card) !== ground(card.parentElement.closest('section, [data-home]') ?? document.body), wider }];
  });
})()`;

/** The figures on screen that show a "Concept design" note, with their boxes. */
const NOTES = `(() => {
  const visible = (el) => {
    if (!el.getClientRects().length) return false;
    for (let n = el; n && n !== document.documentElement; n = n.parentElement) {
      const s = getComputedStyle(n);
      if (s.visibility === 'hidden' || s.display === 'none' || Number(s.opacity) < 0.05) return false;
    }
    return true;
  };
  let next = document.querySelectorAll('figure[data-audit-id]').length;
  return [...document.querySelectorAll('figure[data-cuff-image]')].flatMap((figure) => {
    figure.dataset.auditId ??= String(next++);
    const notes = [...figure.querySelectorAll(':scope > figcaption')].filter((c) => c.textContent.includes('Concept design') && visible(c));
    if (!notes.length) return [];
    const r = figure.getBoundingClientRect();
    return [{ id: figure.dataset.auditId, home: figure.closest('[data-home]')?.dataset.home ?? '', cls: figure.className.split(' ')[0], notes: notes.length, top: r.top + scrollY, bottom: r.bottom + scrollY, left: r.left, right: r.right }];
  });
})()`;

/** The pixels of each card in a screenshot: does the Cuff touch a side, and how much of the width does it span. */
async function measureCards(chrome, cards, dpr) {
  const shot = await chrome.send('Page.captureScreenshot', { format: 'png' });
  const { data, info } = await sharp(Buffer.from(shot.data, 'base64')).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const px = (x, y) => {
    const i = (Math.min(info.height - 1, Math.max(0, y)) * info.width + Math.min(info.width - 1, Math.max(0, x))) * 3;
    return [data[i], data[i + 1], data[i + 2]];
  };
  const diff = (a, b) => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]), Math.abs(a[2] - b[2]));
  return cards.map((c) => {
    const L = Math.round(c.left * dpr), T = Math.round(c.top * dpr), W = Math.round(c.width * dpr), H = Math.round(c.height * dpr);
    const R = Math.round(c.radius * dpr) + 2;
    // The ground: the median of the card's top row, inside its corners.
    const row = [];
    for (let x = L + R; x < L + W - R; x += 2) row.push(px(x, T + 3));
    const g = [0, 1, 2].map((k) => row.map((p) => p[k]).sort((a, b) => a - b)[Math.floor(row.length / 2)]);
    let left = 0, right = 0, x0 = Infinity, x1 = -Infinity;
    for (let y = T + R; y < T + H - R; y++) {
      if (diff(px(L + 2, y), g) > EDGE_DIFF) left++;
      if (diff(px(L + W - 3, y), g) > EDGE_DIFF) right++;
    }
    for (let y = T + 2; y < T + H - 2; y += 2) {
      const corner = y < T + R || y > T + H - R; // the rounded corners show the page, not the card
      for (let x = L + 2; x < L + W - 2; x += 2) {
        if (corner && (x < L + R || x > L + W - R)) continue;
        if (diff(px(x, y), g) > FILL_DIFF) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); }
      }
    }
    return { ...c, touches: left > 2 || right > 2, edgeRows: { left, right }, fill: x1 > x0 ? Math.round(((x1 - x0) / W) * 100) / 100 : 0 };
  });
}

async function cards() {
  report.cards = [];
  report.notes = {};
  // The notes, at both sizes, section by section.
  for (const [label, view] of [['390 x 844', { width: 390, height: 844, scale: 2, mobile: true }], ['1440 x 900', { width: 1440, height: 900, scale: 1 }]]) {
    const chrome = await launch({ ...view, port: 9397 });
    try {
      await chrome.goto(page);
      await chrome.evaluate('document.fonts.ready');
      await sleep(2500);
      const tops = await chrome.evaluate(`[...document.querySelectorAll('main [data-home]')].map((el) => Math.round((el.closest('.pin-spacer') ?? el).getBoundingClientRect().top + scrollY))`);
      // Compared within one view at a time: a pinned figure sits at a new page position at every scroll.
      const ids = new Set();
      const doubled = new Set();
      for (const y of tops) {
        await chrome.evaluate(`scrollTo(0, ${y})`);
        await chrome.evaluate(SETTLE);
        const figures = await chrome.evaluate(NOTES);
        for (const f of figures) {
          ids.add(f.id);
          if (f.notes > 1) doubled.add(`${f.home}: one figure (${f.cls}) shows ${f.notes} notes`);
        }
        for (let i = 0; i < figures.length; i++) {
          for (let j = i + 1; j < figures.length; j++) {
            const a = figures[i], b = figures[j];
            if (a.home !== b.home) continue;
            const across = Math.min(a.right, b.right) - Math.max(a.left, b.left);
            const gap = Math.max(a.top, b.top) - Math.min(a.bottom, b.bottom);
            if (across > 0.5 * Math.min(a.right - a.left, b.right - b.left) && gap < NOTE_GAP) {
              doubled.add(`${a.home}: two "Concept design" notes for one Cuff (${a.cls} and ${b.cls}, ${gap < 0 ? 'overlapping' : `${Math.round(gap)} px apart`})`);
            }
          }
        }
      }
      report.notes[label] = { figures: ids.size, doubled: [...doubled] };
      console.log(`notes (${label}): ${ids.size} noted figures, ${doubled.size ? [...doubled].join('; ') : 'one note per figure'}`);
      for (const d of doubled) failures.push(`${label}: ${d}`);
    } finally {
      await chrome.close();
    }
  }

  // The cards, on a phone.
  const dpr = 2;
  const chrome = await launch({ width: 390, height: 844, scale: dpr, mobile: true, port: 9398 });
  try {
    await chrome.goto(page);
    await chrome.evaluate('document.fonts.ready');
    await chrome.waitFor('document.querySelectorAll("[data-story]").length >= 2', 30000).catch(() => {});
    await sleep(2500);
    const spots = await chrome.evaluate(`(() => ${JSON.stringify(CUFF_SECTIONS)}.flatMap((id) => {
      const el = document.querySelector('main [data-home="' + id + '"]');
      if (!el) return [];
      const spacer = el.closest('.pin-spacer') ?? el.querySelector('.pin-spacer');
      if (spacer) {
        const top = spacer.getBoundingClientRect().top + scrollY, h = spacer.getBoundingClientRect().height;
        return [0.1, 0.5, 0.9].map((f) => ({ id, at: Math.round(f * 100) + '% through the pin', y: Math.round(top + f * (h - innerHeight)) }));
      }
      const frames = [...el.querySelectorAll('.cuff-stage-frame, .cuff-picture-frame')];
      return frames.map((fr, i) => ({ id, at: 'picture ' + (i + 1), index: i }));
    }))()`);
    for (const s of spots) {
      if (s.y !== undefined) await chrome.evaluate(`scrollTo(0, ${s.y})`);
      else await chrome.evaluate(`document.querySelectorAll('main [data-home="${s.id}"] :is(.cuff-stage-frame, .cuff-picture-frame)')[${s.index}].scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' })`);
      await chrome.evaluate(SETTLE);
      const found = (await chrome.evaluate(CARDS)).filter((c) => c.home === s.id);
      for (const c of await measureCards(chrome, found, dpr)) {
        const where = `${s.id}, ${s.at}`;
        const fails = [];
        if (c.wider.length) fails.push(`drawn wider than its card: ${c.wider.join(', ')}`);
        if (c.touches) fails.push(`the Cuff runs past the card's sides (${c.edgeRows.left} rows at the left edge, ${c.edgeRows.right} at the right)`);
        if (c.panel && c.fill < FILL) fails.push(`the Cuff spans ${Math.round(c.fill * 100)}% of its card's width, under ${FILL * 100}%`);
        report.cards.push({ where, width: Math.round(c.width), height: Math.round(c.height), panel: c.panel, fill: c.fill, edgeRows: c.edgeRows, wider: c.wider, fails });
        console.log(`card (390 x 844) ${where}: ${Math.round(c.width)} x ${Math.round(c.height)}, Cuff spans ${Math.round(c.fill * 100)}%${c.panel ? '' : ' (no panel of its own)'}${fails.length ? `: ${fails.join('; ')}` : ', ok'}`);
        for (const f of fails) failures.push(`390 x 844, ${where}: ${f}`);
      }
    }
    const checked = new Set(report.cards.map((c) => c.where.split(',')[0]));
    for (const id of CUFF_SECTIONS) if (!checked.has(id)) failures.push(`390 x 844: no Cuff card measured in ${id}`);
  } finally {
    await chrome.close();
  }
}

try {
  if (!ONLY || ONLY === 'speed') await speed();
  if (!ONLY || ONLY === 'a11y') {
    await keyboard();
    await reflow();
  }
  if (!ONLY || ONLY === 'cards') await cards();
  mkdirSync(OUT, { recursive: true });
  writeFileSync(`${OUT}page-audit.json`, JSON.stringify({ ...report, failures }, null, 2));
  console.log(failures.length ? `page-audit: FAIL\n  ${failures.join('\n  ')}` : 'page-audit: ok');
} catch (e) {
  console.error(`page-audit: ${e.stack ?? e.message}`);
  failures.push(e.message);
} finally {
  await site.close();
}
process.exitCode = failures.length ? 1 : 0;
