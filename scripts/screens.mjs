// The owner's screenshots of every section before anything goes live (docs/superpowers/plans/2026-12-14-homepage-v4.md,
// Task 12): headless Chrome with software WebGL (scripts/cdp.mjs) against the local build only (scripts/serve-dist.mjs).
//
//   npm run build && node scripts/screens.mjs
//   ... --only=phone,desktop,reduced,nojs,nogl   run some of the parts (the sheet is written only on a full run)
//
// It writes reports/homepage-v4/ (gitignored):
//   phone/NN-<id>.png (390 x 844 at 2x) and desktop/NN-<id>.png (1440 x 900) for every section in src/lib/home.ts's
//     order, scrolled into view with its reveals finished, its images loaded and its 3D live where it has one; a section
//     taller than the screen adds NN-<id>-2.png and on, a screen each;
//   NN-<id>-pin-1..3.png: a pinned section (the inside story, Sick Warning, What the Cuff tracks) at three scroll points;
//   NN-WhatHealmDoes-face-1.5s.png, -4.5s, -8s: the face scan demo in the scans card at those video times;
//   full-reduced-motion.png and full-js-off.png at both sizes: the whole page with Reduce Motion on, and JavaScript off;
//   index.html, the contact sheet (scripts/screens-sheet.mjs), and screens.json, the run's data.
//
// It also checks the page's fallbacks while it is there (the plan's Review Focus 1, 2 and 8) and exits 1 if one fails:
//   Reduce Motion: no pinning, no turning 3D, no smooth scroll, the counted numbers at their final values, nothing left
//     hidden once scrolled past;
//   JavaScript off: no pinning, the counted numbers at their final values, every line and still visible;
//   WebGL off: every Cuff spot keeps its still (no canvas, nothing live), every still loaded.
import { copyFileSync, mkdirSync, readFileSync, existsSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { launch } from './cdp.mjs';
import { serveDist } from './serve-dist.mjs';
import { contactSheet, shotName } from './screens-sheet.mjs';
import { HOME_SECTIONS } from '../src/lib/home.ts';

const root = fileURLToPath(new URL('..', import.meta.url));
const OUT = `${root}reports/homepage-v4/`;
const args = process.argv.slice(2);
const only = args.find((a) => a.startsWith('--only='))?.slice(7).split(',');
const runs = (part) => !only || only.includes(part);

const SIZES = {
  phone: { width: 390, height: 844, scale: 2, mobile: true },
  desktop: { width: 1440, height: 900, scale: 1, mobile: false },
};
const PIN_POINTS = [0.1, 0.5, 0.9];
const FACE_AT = [1.5, 4.5, 8];
const MAX_SLICES = 6;
/** The counted-up facts in What the Cuff tracks (CuffTracks.astro): their final text. */
const FACTS = ['1 to 2 days', '10 to 14 days'];

const started = Date.now();
const log = (s) => process.stderr.write(`  [${((Date.now() - started) / 1000).toFixed(0)} s] ${s}\n`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------------------------------------------------------------------------------------------------------------
// What the sheet says under each section. The build skills are read from the plan and the commit messages (each task's
// own report is in ~/Developer/foreman/reports/, outside this worktree, which this task cannot read), so they are
// marked not confirmed. The check skills are the owner's six gates, run on the finished page in Task 12.
// ---------------------------------------------------------------------------------------------------------------
const STANDING = ['frontend-design', 'test-driven-development', 'copywriting'];
const THREE = ['threejs', 'webgl-3d-object'];
const SCROLL = ['gsap-scrolltrigger-storytelling', 'cinematic-gsap-lenis-motion-system'];
const SOURCE =
  "the plan's standing rule (docs/superpowers/plans/2026-12-14-homepage-v4.md: frontend-design, test-driven-development and copywriting for every task; Task 9 names pricing-page, laws-of-ux-and-psychology and ethical-design-and-dark-patterns), CLAUDE.md's skills by job, and the commit messages; each task's own report could not be read from this worktree";
const BUILD = {
  PromoBar: [...STANDING, 'pricing-page', 'laws-of-ux-and-psychology', 'ethical-design-and-dark-patterns'],
  HomeHero: [...STANDING, ...THREE, 'better-accessibility (commit f55fdc1)', 'improve-animations (commit f55fdc1, plans/001)'],
  InsideStory: [...STANDING, ...THREE, ...SCROLL],
  SickWarningStory: [...STANDING, ...SCROLL],
  CuffTracks: [...STANDING, ...THREE, ...SCROLL, 'number-details'],
  WhatHealmDoes: [...STANDING],
  CuffLineup: [...STANDING, ...THREE],
  Membership: [...STANDING, 'pricing-page', 'laws-of-ux-and-psychology', 'ethical-design-and-dark-patterns'],
  FaqWaitlist: [...STANDING, 'ux-writing-and-content'],
};
const GATES = [
  'interface-review',
  'audit-ai-design-slop',
  'better-accessibility',
  'accessibility-and-inclusive-design',
  'responsive-and-multi-device',
  'performance-and-perceived-speed',
];
const ANIMATED = new Set(['HomeHero', 'InsideStory', 'SickWarningStory', 'CuffTracks', 'WhatHealmDoes', 'CuffLineup']);
/** Each gate's verdict per section, from Task 12's pass (its report has the findings and fixes). */
const GATE_RESULTS = JSON.parse(readFileSync(new URL('./screens-gates.json', import.meta.url), 'utf8'));

// ---------------------------------------------------------------------------------------------------------------
// Page helpers, run in the page.
// ---------------------------------------------------------------------------------------------------------------

/** Where each section sits in the document; a pinned one by its pin spacer, which holds the pin's room. */
const LAYOUT = (ids) => `(() => ${JSON.stringify(ids)}.map((id) => {
  const el = document.querySelector('main [data-home="' + id + '"]');
  if (!el) return { id, missing: true };
  // The pin spacer wraps the section (the inside story, Sick Warning) or a part of it (What the Cuff tracks).
  const around = el.closest('.pin-spacer');
  const spacer = around ?? el.querySelector('.pin-spacer');
  const box = (around ?? el).getBoundingClientRect();
  const pin = spacer?.getBoundingClientRect();
  const heading = el.querySelector('h1, h2');
  return {
    id,
    name: (heading?.textContent ?? id).replace(/\\s+/g, ' ').trim(),
    top: Math.round(box.top + scrollY),
    height: Math.round(box.height),
    pinned: Boolean(spacer),
    pinTop: pin ? Math.round(pin.top + scrollY) : 0,
    pinHeight: pin ? Math.round(pin.height) : 0,
  };
}))()`;

/**
 * Waits for what's on screen to settle: the scroll to rest (the 3D waits for it), the images on screen loaded, the
 * Cuff spots on screen decided and, where one turns, one live, then the reveals' time.
 */
const SETTLE = `(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const onScreen = (el) => {
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth;
  };
  await sleep(400);
  const start = performance.now();
  const end = start + 12000;
  let waiting = [];
  while (performance.now() < end) {
    waiting = [];
    for (const img of [...document.images].filter(onScreen)) if (!img.complete) waiting.push('img ' + (img.currentSrc || img.src).split('/').pop());
    const stages = [...document.querySelectorAll('[data-cuff-state]')].filter(onScreen);
    // A spot decides in the browser's next quiet moment; the lineup's cards are decided by the lineup, not each card.
    if (performance.now() - start < 4000 && stages.some((s) => !s.closest('[data-home="CuffLineup"]') && (!s.dataset.cuffMode || s.dataset.cuffMode === 'pending'))) {
      waiting.push('a Cuff spot deciding');
    }
    const turning = stages.filter((s) => s.dataset.cuffMode === 'turn');
    if (turning.length && !turning.some((s) => s.dataset.cuffState === 'live')) waiting.push('the live Cuff');
    if (!waiting.length) break;
    await sleep(200);
  }
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  await sleep(1400);
  return waiting;
})()`;

/**
 * One step of the fallback check, run at each quarter screen of the scroll: every line, picture and control in the
 * middle of the screen must be showing (a reveal that never ran leaves its lines at opacity 0). Left out, as right:
 * the hero's words and Cuff fading out as the hero scrolls off (home.css's home-dusk-fade, scroll-driven, under Reduce
 * Motion off), a still under a live Cuff (the canvas shows it instead), tooltips (the grid's lines, shown on hover,
 * focus or tap) and anything hidden on purpose.
 */
const LOOK = `(() => {
  const seen = (window.__hidden ??= new Map());
  const shown = (el) => {
    for (let n = el; n && n !== document.documentElement; n = n.parentElement) {
      const s = getComputedStyle(n);
      if (s.visibility === 'hidden') return false;
      if (Number(s.opacity) < 0.05 && s.animationName !== 'home-dusk-fade') return false;
    }
    return true;
  };
  for (const el of document.querySelectorAll('main :is(h1, h2, h3, p, li, img, figcaption, button, a)')) {
    if (el.closest('[hidden], [aria-hidden="true"], .sr-only, [role="tooltip"]')) continue;
    if (el.matches('[data-cuff-state="live"] img')) continue;
    const r = el.getBoundingClientRect();
    const middle = (r.top + r.bottom) / 2;
    if (!r.width || !r.height || middle < innerHeight * 0.3 || middle > innerHeight * 0.7 || r.right < 0 || r.left > innerWidth) continue;
    if (!shown(el)) seen.set(el, el.tagName.toLowerCase() + ': ' + (el.textContent || el.getAttribute('alt') || '').replace(/\\s+/g, ' ').trim().slice(0, 50));
  }
})()`;

/** The fallback check: what the page shows once scrolled from top to bottom. */
const STATE = `(() => {
  const norm = (s) => s.replace(/\\s+/g, ' ').trim();
  const counted = [...document.querySelectorAll('[data-tracks-count]')].map((el) => norm(el.textContent));
  const hidden = [...(window.__hidden ?? new Map()).values()];
  const stages = [...document.querySelectorAll('[data-cuff-state]')];
  const stills = [...document.querySelectorAll('[data-cuff-state] img')].filter((i) => i.getClientRects().length);
  return {
    pins: document.querySelectorAll('.pin-spacer').length,
    stages: stages.length,
    turning: document.querySelectorAll('[data-cuff-mode="turn"]').length,
    // A spot that never came near the view (What the Cuff tracks' stage is not shown without its pin) is still
    // 'pending', and shows its still.
    offStill: stages.filter((s) => s.dataset.cuffState !== 'still' || !['image', 'pending', undefined].includes(s.dataset.cuffMode)).length,
    live: document.querySelectorAll('[data-cuff-state="live"]').length,
    canvases: document.querySelectorAll('main canvas').length,
    smoothScroll: document.documentElement.classList.contains('lenis'),
    counted,
    factsMissing: ${JSON.stringify(FACTS)}.filter((f) => !counted.includes(f)),
    hidden: hidden.length,
    hiddenSample: hidden.slice(0, 5),
    stillsMissing: stills.filter((i) => !(i.complete && i.naturalWidth)).length,
  };
})()`;

// ---------------------------------------------------------------------------------------------------------------

const site = await serveDist({ port: 4402 });
const page = `${site.url}index.html`;
let port = 9361;
const problems = [];
const data = { sections: [], full: [], checks: {} };

async function open({ width, height, scale, mobile }, o = {}) {
  const chrome = await launch({ width, height, scale, mobile, port: port++, reducedMotion: o.reducedMotion, webgl: o.webgl ?? true });
  if (o.noScript) await chrome.send('Emulation.setScriptExecutionDisabled', { value: true });
  await chrome.goto(page);
  await chrome.evaluate('document.fonts.ready');
  if (!o.noScript && !o.reducedMotion) await chrome.waitFor('document.querySelectorAll("[data-story]").length >= 3', 30000).catch(() => {});
  await sleep(2500);
  return chrome;
}

async function to(chrome, y) {
  await chrome.evaluate(`scrollTo(0, ${Math.max(0, Math.round(y))})`);
  const waiting = await chrome.evaluate(SETTLE);
  if (waiting.length) log(`  still waiting at ${Math.round(y)}: ${waiting.join(', ')}`);
}

/** Every section of the page at one size, in order. */
async function sections(size) {
  const view = SIZES[size];
  const dir = `${OUT}${size}/`;
  mkdirSync(dir, { recursive: true });
  const chrome = await open(view);
  try {
    const layout = await chrome.evaluate(LAYOUT([...HOME_SECTIONS]));
    const missing = layout.filter((s) => s.missing).map((s) => s.id);
    if (missing.length) throw new Error(`sections not on the page: ${missing.join(', ')}`);
    const maxY = await chrome.evaluate('document.documentElement.scrollHeight - innerHeight');
    const out = [];
    for (const [i, s] of layout.entries()) {
      const n = i + 1;
      const shot = { id: s.id, name: s.name, files: [], pins: [], moments: [], pinned: s.pinned };
      if (s.pinned) {
        await to(chrome, s.top);
        await chrome.screenshot(`${dir}${shotName(n, s.id)}`);
        shot.files.push(`${size}/${shotName(n, s.id)}`);
        for (const [k, f] of PIN_POINTS.entries()) {
          await to(chrome, s.pinTop + f * (s.pinHeight - view.height));
          const name = `${String(n).padStart(2, '0')}-${s.id}-pin-${k + 1}.png`;
          await chrome.screenshot(`${dir}${name}`);
          shot.pins.push(`${size}/${name}`);
        }
        // What the Cuff tracks goes on past its pin (the grid): a screen each, as below.
        const after = s.top + s.height - (s.pinTop + s.pinHeight);
        for (let k = 0, y = s.pinTop + s.pinHeight; k < MAX_SLICES && after > 40 && y < s.top + s.height - 40; k++, y += view.height) {
          await to(chrome, Math.min(maxY, y));
          const name = shotName(n, s.id, k + 2);
          await chrome.screenshot(`${dir}${name}`);
          shot.files.push(`${size}/${name}`);
        }
      } else {
        const slices = Math.min(MAX_SLICES, Math.max(1, Math.ceil((s.height - 4) / view.height)));
        for (let k = 0; k < slices; k++) {
          await to(chrome, Math.min(maxY, s.top + k * view.height));
          const name = shotName(n, s.id, k ? k + 1 : undefined);
          await chrome.screenshot(`${dir}${name}`);
          shot.files.push(`${size}/${name}`);
        }
      }
      if (s.id === 'WhatHealmDoes') shot.moments = await faceDemo(chrome, dir, size, n);
      log(`${size}: ${shotName(n, s.id)}${s.pinned ? ' (pinned)' : ''}, ${shot.files.length + shot.pins.length + shot.moments.length} shot(s)`);
      out.push(shot);
    }
    const errors = chrome.logs.filter((l) => /^(error|exception)/.test(l));
    if (errors.length) problems.push(`${size}: console errors: ${errors.slice(0, 3).join(' | ')}`);
    return out;
  } finally {
    await chrome.close();
  }
}

/** The face scan demo in the scans card at FACE_AT seconds of its video, from the start of a loop. */
async function faceDemo(chrome, dir, size, n) {
  await chrome.evaluate(`(() => {
    const demo = document.querySelector('healm-face-scan');
    (demo.closest('[data-slide]') ?? demo).scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
  })()`);
  await chrome.evaluate(SETTLE);
  await chrome.waitFor('document.querySelector("healm-face-scan")?.hasAttribute("data-playing")', 45000);
  // Back to the start of the loop, as a visitor arriving would see it.
  await chrome.evaluate(`(async () => {
    const v = document.querySelector('video[data-fs-video]');
    v.pause();
    v.currentTime = 0;
    await new Promise((r) => v.addEventListener('seeked', r, { once: true }));
    await new Promise((r) => setTimeout(r, 600));
    await v.play();
  })()`);
  const shots = [];
  for (const at of FACE_AT) {
    const t = await chrome.evaluate(`new Promise((done) => {
      const v = document.querySelector('video[data-fs-video]');
      if (v.paused) v.play();
      const step = (_now, meta) => {
        if (meta.mediaTime >= ${at}) { v.pause(); done(meta.mediaTime); }
        else v.requestVideoFrameCallback(step);
      };
      v.requestVideoFrameCallback(step);
    })`);
    await sleep(900);
    const name = `${String(n).padStart(2, '0')}-WhatHealmDoes-face-${at}s.png`;
    await chrome.screenshot(`${dir}${name}`);
    shots.push({ label: `${at} s (the video at ${t.toFixed(2)} s)`, file: `${size}/${name}` });
  }
  await chrome.evaluate(`document.querySelector('video[data-fs-video]').play()`);
  return shots;
}

/** Scrolls the open page from top to bottom a screen at a time, so lazy images load and reveals run. */
async function scrollThrough(chrome, script = true) {
  const { height, view } = await chrome.evaluate('({ height: document.documentElement.scrollHeight, view: innerHeight })');
  for (let y = 0; y < height; y += view * 0.25) {
    await chrome.evaluate(`scrollTo(0, ${Math.round(y)})`);
    await sleep(script ? 900 : 150);
    await chrome.evaluate(LOOK);
  }
  await chrome.evaluate(`scrollTo(0, document.documentElement.scrollHeight)`);
  await sleep(1500);
  await chrome.evaluate(LOOK);
}

/** The whole page as one image, captured in pieces and stitched (one capture that tall is past Chrome's limit). */
async function fullPage(chrome, path) {
  await chrome.evaluate('scrollTo(0, 0)');
  await sleep(800);
  const { width, height, ratio } = await chrome.evaluate(
    '({ width: document.documentElement.clientWidth, height: document.documentElement.scrollHeight, ratio: devicePixelRatio })',
  );
  const CHUNK = 2400;
  const parts = [];
  for (let y = 0; y < height; y += CHUNK) {
    const h = Math.min(CHUNK, height - y);
    const r = await chrome.send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y, width, height: h, scale: 1 }, captureBeyondViewport: true });
    parts.push({ input: Buffer.from(r.data, 'base64'), top: Math.round(y * ratio), left: 0 });
  }
  await sharp({ create: { width: Math.round(width * ratio), height: Math.round(height * ratio), channels: 3, background: '#0d1f22' } })
    .composite(parts)
    .png({ compressionLevel: 9 })
    .toFile(path);
  return { width, height };
}

/** The whole page with Reduce Motion on or JavaScript off, and its fallback check. */
async function fallback(size, kind) {
  const view = { ...SIZES[size], scale: 1 };
  const o = kind === 'reduced' ? { reducedMotion: true } : { noScript: true };
  const chrome = await open(view, o);
  try {
    await scrollThrough(chrome, kind === 'reduced');
    const state = await chrome.evaluate(STATE);
    const label = kind === 'reduced' ? 'Reduce Motion on' : 'JavaScript off';
    const fails = [];
    if (state.pins) fails.push(`${state.pins} pinned section(s)`);
    if (state.factsMissing.length) fails.push(`counted numbers not at their final values: ${state.factsMissing.join(', ')}`);
    if (state.hidden) fails.push(`${state.hidden} element(s) left hidden: ${state.hiddenSample.join('; ')}`);
    if (state.stillsMissing) fails.push(`${state.stillsMissing} Cuff still(s) not loaded`);
    if (kind === 'reduced' && state.turning) fails.push(`${state.turning} turning 3D spot(s)`);
    if (kind === 'reduced' && state.smoothScroll) fails.push('smooth scroll on');
    if (kind === 'nojs' && (state.live || state.canvases)) fails.push('3D running with JavaScript off');
    data.checks[`${size}, ${label}`] = { ...state, pass: !fails.length, fails };
    for (const f of fails) problems.push(`${size}, ${label}: ${f}`);
    const name = kind === 'reduced' ? 'full-reduced-motion.png' : 'full-js-off.png';
    mkdirSync(`${OUT}${size}/`, { recursive: true });
    const box = await fullPage(chrome, `${OUT}${size}/${name}`);
    log(`${size}: ${name} (${box.width} x ${box.height}), fallback check ${fails.length ? 'FAIL' : 'ok'}`);
    return { label, file: `${size}/${name}` };
  } finally {
    await chrome.close();
  }
}

/** WebGL off, on a phone: every Cuff spot keeps its still. */
async function noWebGL() {
  const chrome = await open(SIZES.phone, { webgl: false });
  try {
    await scrollThrough(chrome);
    const state = await chrome.evaluate(STATE);
    const fails = [];
    if (state.live || state.canvases || state.turning) fails.push(`3D running without WebGL (${state.live} live, ${state.canvases} canvas)`);
    if (state.offStill) fails.push(`${state.offStill} of ${state.stages} Cuff spot(s) not on their still`);
    if (state.hidden) fails.push(`${state.hidden} element(s) left hidden: ${state.hiddenSample.join('; ')}`);
    if (state.stillsMissing) fails.push(`${state.stillsMissing} Cuff still(s) not loaded`);
    if (state.factsMissing.length) fails.push(`counted numbers not at their final values: ${state.factsMissing.join(', ')}`);
    data.checks['phone, WebGL off'] = { ...state, pass: !fails.length, fails };
    for (const f of fails) problems.push(`phone, WebGL off: ${f}`);
    log(`phone: WebGL off check ${fails.length ? 'FAIL' : 'ok'} (${state.stages} Cuff spots, ${state.stages - state.offStill} on their still)`);
  } finally {
    await chrome.close();
  }
}

try {
  mkdirSync(OUT, { recursive: true });
  const phone = runs('phone') ? await sections('phone') : [];
  const desktop = runs('desktop') ? await sections('desktop') : [];
  for (const kind of ['reduced', 'nojs']) {
    if (!runs(kind)) continue;
    const p = await fallback('phone', kind);
    const d = await fallback('desktop', kind);
    data.full.push({ label: p.label, phone: p.file, desktop: d.file });
  }
  if (runs('nogl')) await noWebGL();

  if (!only) {
    // The flagged images are copied beside the sheet (reports/ outlives the worktree; src/ does not).
    mkdirSync(`${OUT}flagged/`, { recursive: true });
    const flags = Object.fromEntries(
      Object.entries(GATE_RESULTS.flags ?? {}).map(([id, list]) => [
        id,
        list.map((f) => {
          const name = f.file.split('/').pop();
          copyFileSync(`${root}${f.file}`, `${OUT}flagged/${name}`);
          return { file: `flagged/${name}`, why: `${f.why} (${f.file})` };
        }),
      ]),
    );
    const frames = existsSync(`${OUT}frame-check.json`) ? JSON.parse(readFileSync(`${OUT}frame-check.json`, 'utf8')) : null;
    const sheet = {
      title: 'Healm homepage v4',
      generated: new Date().toISOString().slice(0, 16).replace('T', ' '),
      sections: phone.map((p, i) => {
        const d = desktop[i];
        const moments = p.moments.length
          ? [{ title: 'The face scan demo in the scans card', items: p.moments.map((m, k) => ({ label: m.label, phone: m.file, desktop: d.moments[k]?.file })) }]
          : [];
        const gates = GATE_RESULTS.sections?.[p.id] ?? {};
        return {
          n: i + 1,
          id: p.id,
          name: p.name,
          phone: p.files,
          desktop: d.files,
          ...(p.pins.length ? { pins: { points: PIN_POINTS.map((f) => `${f * 100}% through the pin`), phone: p.pins, desktop: d.pins } } : {}),
          moments,
          skills: {
            build: BUILD[p.id] ?? STANDING,
            check: [...GATES, ...(ANIMATED.has(p.id) ? ['review-animations', 'improve-animations'] : [])],
            confirmed: false,
            source: SOURCE,
          },
          gates: Object.entries(gates).map(([gate, verdict]) => `${gate}: ${verdict}`),
          flags: flags[p.id] ?? [],
        };
      }),
      full: data.full,
      notes: [
        ...(GATE_RESULTS.notes ?? []),
        ...Object.entries(data.checks).map(([k, v]) => `Fallback check, ${k}: ${v.pass ? 'passed' : `FAILED (${v.fails.join('; ')})`}`),
        ...problems.map((p) => `Problem: ${p}`),
      ],
      frames: frames && {
        summary: `${frames.view.width} x ${frames.view.height} at ${frames.view.scale}x, ${frames.throttle}x CPU slowdown, ${frames.speed} px/s, worst of ${frames.runs} run(s), ${frames.when}`,
        sections: frames.sections,
      },
    };
    writeFileSync(`${OUT}index.html`, contactSheet(sheet));
    writeFileSync(`${OUT}screens.json`, JSON.stringify({ when: new Date().toISOString(), sizes: SIZES, phone, desktop, ...data, problems }, null, 2));
    log(`wrote ${OUT}index.html`);
  }
  console.log(problems.length ? `screens: ${problems.length} problem(s)\n  ${problems.join('\n  ')}` : 'screens: ok');
} catch (e) {
  console.error(`screens: ${e.stack ?? e.message}`);
  problems.push(e.message);
} finally {
  await site.close();
}
process.exitCode = problems.length ? 1 : 0;
