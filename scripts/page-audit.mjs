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
// It prints the numbers, writes reports/homepage-v4/page-audit.json, and exits 1 if a check fails. Speed numbers are
// printed against Lighthouse's "good" lines and do not fail the run: on a loaded machine they measure the machine too.
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { launch } from './cdp.mjs';
import { serveDist } from './serve-dist.mjs';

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
const GOOD = { fcp: 1800, lcp: 2500, cls: 0.1, tbt: 200 };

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
      runs.push(lab);
    } finally {
      await chrome.close();
    }
  }
  const pick = (k) => median(runs.map((r) => r[k]));
  const result = { fcp: pick('fcp'), lcp: pick('lcp'), cls: pick('cls'), tbt: pick('tbt'), longest: pick('longest'), load: pick('load'), firstLoadKB: pick('firstLoadKB'), lcpElement: runs[0].lcpEl, threeBeforeLoad: runs[0].threeBeforeLoad, runs };
  report.speed = result;
  console.log(`speed (390 x 844 at 3x, ${CPU}x CPU, ${NET ? 'slow 4G' : 'no network throttle'}, ${GL ? 'software WebGL' : 'no WebGL'}, cache off, median of ${LOADS} loads):`);
  const line = (label, v, good, unit) => console.log(`  ${label.padEnd(26)}${`${v}${unit}`.padEnd(10)}${v <= good ? 'good' : 'over'} (Lighthouse's good line ${good}${unit})`);
  line('first contentful paint', result.fcp, GOOD.fcp, ' ms');
  line('largest contentful paint', result.lcp, GOOD.lcp, ' ms');
  line('cumulative layout shift', result.cls, GOOD.cls, '');
  line('total blocking time', result.tbt, GOOD.tbt, ' ms');
  console.log(`  LCP element: ${result.lcpElement}; longest task ${result.longest} ms; load event ${result.load} ms; first load ${result.firstLoadKB} KB`);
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

try {
  await speed();
  if (ONLY !== 'speed') {
    await keyboard();
    await reflow();
  }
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
