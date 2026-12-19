// The face scan demo in the scans card (homepage v4, Task 21 of docs/superpowers/plans/2026-12-14-homepage-v4.md):
// src/components/home/FaceScanDemo.astro puts the app's scan screen (its circle painted out), the AI-generated face
// video (Task 20: public/media/ai-face-scan.{webm,mp4}) and the app's ring drawn in code (ScanRing) into the scans
// card's phone, and src/scripts/face-scan-demo.ts runs it:
//   - the ring follows the video's own time (requestVideoFrameCallback, else currentTime in the FrameLoop), through
//     Task 20's ringAt and litTicks, never a timer of its own; "Scan complete" from TIMING.complete to the loop;
//   - the video is fetched only as the card nears the view, and plays only while it is in view in a visible tab;
//   - a pause button (the loop is 10 s; the site asks for one on any loop past 5 s);
//   - Reduce Motion and JavaScript off: the finished still (the poster, the ring full, "Scan complete"); Reduce Motion
//     adds a play button and never plays by itself;
//   - the built homepage counts as showing the AI face, so the words check needs its label "AI-generated face for
//     demo" (scripts/check-words.mjs fails without it).
// Review Focus item 7: a visitor who never scrolls to it downloads none of its video.
//
// The controller is tested with stand-in video, sources and view; the component's markup on every run; the built
// homepage from a build newer than the sources, which the built tests need: run npm run build first (no skip).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FACE_SCAN_VIDEO, TIMING, litTicks, ringAt } from '../src/lib/face-scan.ts';
import { AI_LABEL, checkPage, extractPage } from '../src/lib/words.ts';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = (p: string) => (existsSync(root + p) ? readFileSync(root + p, 'utf8') : '');

/** The client script, imported when a test needs it, so a missing file fails each test that needs it by name. */
const demo = () => import('../src/scripts/face-scan-demo.ts');

// ---------------------------------------------------------------------------------------------------------------
// Stand-ins for the video, its sources and the view.
// ---------------------------------------------------------------------------------------------------------------
type Frame = { ticks: number[]; complete: boolean; fade: boolean; reset: boolean; pulse: boolean };

function fakeVideo(o: { refuse?: string } = {}) {
  const calls: string[] = [];
  const video = {
    paused: true,
    preload: 'none',
    currentTime: 0,
    load() {
      calls.push('load');
    },
    play() {
      calls.push('play');
      if (o.refuse) return Promise.reject(Object.assign(new Error('refused'), { name: o.refuse }));
      this.paused = false;
      return Promise.resolve();
    },
    pause() {
      calls.push('pause');
      this.paused = true;
    },
  };
  return { video, calls };
}

function fakeSource(src: string, type: string) {
  const attrs = new Map<string, string>([['data-src', src], ['type', type]]);
  const set: string[] = [];
  return {
    attrs,
    set,
    getAttribute: (name: string) => attrs.get(name) ?? null,
    setAttribute(name: string, value: string) {
      set.push(name);
      attrs.set(name, value);
    },
  };
}

function fakeView() {
  const log = { frames: [] as Frame[], buttons: [] as string[], live: 0, shown: 0 };
  const view = {
    ring: (f: Frame) => void log.frames.push({ ...f, ticks: [...f.ticks] }),
    button: (offers: string) => void log.buttons.push(offers),
    live: () => void (log.live += 1),
    shown: () => void (log.shown += 1),
  };
  return { view, log };
}

const WEBM = '/healm-site/media/ai-face-scan.webm';
const MP4 = '/healm-site/media/ai-face-scan.mp4';

async function setup(o: { reduced?: boolean; refuse?: string; pageVisible?: boolean } = {}) {
  const { FaceScanController } = await demo();
  const { video, calls } = fakeVideo({ refuse: o.refuse });
  const sources = [fakeSource(WEBM, 'video/webm'), fakeSource(MP4, 'video/mp4')];
  const { view, log } = fakeView();
  const c = new FaceScanController({ video, sources, view, reduced: o.reduced ?? false, pageVisible: o.pageVisible ?? true });
  return { c, video, calls, sources, log };
}
const lastFrame = (log: { frames: Frame[] }) => log.frames.at(-1);
const lastButton = (log: { buttons: string[] }) => log.buttons.at(-1);
const settle = () => new Promise((r) => setImmediate(r));
/** Every video frame of one loop, at 24 fps. */
const FRAMES = Array.from({ length: FACE_SCAN_VIDEO.frames }, (_, n) => n / FACE_SCAN_VIDEO.fps);

// ---------------------------------------------------------------------------------------------------------------
// The lazy load (Review Focus 7).
// ---------------------------------------------------------------------------------------------------------------
test('lazy: no video request until the card nears the view, then WebM first and MP4, once', async () => {
  const { c, video, calls, sources } = await setup();
  c.setInView(false);
  c.setPageVisible(true);
  c.setNear(false);
  assert.equal(calls.length, 0, 'nothing loads or plays before the card nears the view');
  assert.equal(video.preload, 'none');
  for (const s of sources) assert.equal(s.getAttribute('src'), null, `${s.getAttribute('type')} got a src before the card neared the view`);

  c.setNear(true);
  assert.equal(sources[0]!.getAttribute('src'), WEBM, 'the WebM source gets its file');
  assert.equal(sources[1]!.getAttribute('src'), MP4, 'the MP4 source gets its file');
  assert.equal(calls.filter((x) => x === 'load').length, 1);
  assert.notEqual(video.preload, 'none', 'once near, the browser may buffer it');
  assert.ok(!calls.includes('play'), 'near is not in view: it buffers but does not play');

  c.setNear(false);
  c.setNear(true);
  assert.equal(calls.filter((x) => x === 'load').length, 1, 'it loads once');
});

test('lazy: the near watch uses a root margin, so it starts loading before the card is on screen', async () => {
  const { NEAR_MARGIN } = await demo();
  for (const margin of Object.values(NEAR_MARGIN)) {
    assert.match(margin, /^\d+(?:px|%)(?: \d+(?:px|%)){0,3}$/, `"${margin}" is a rootMargin`);
    assert.ok(margin.split(' ').some((v) => parseFloat(v) > 0), `"${margin}" reaches past the view`);
  }
  const script = code(read('src/scripts/face-scan-demo.ts'));
  assert.match(script, /new IntersectionObserver\([\s\S]*?rootMargin: NEAR_MARGIN\.block/, 'the page-scroll watch uses NEAR_MARGIN.block');
  assert.match(script, /new IntersectionObserver\([\s\S]*?rootMargin: NEAR_MARGIN\.inline/, 'the carousel watch uses NEAR_MARGIN.inline');
});

// ---------------------------------------------------------------------------------------------------------------
// Playing only while in view, and the pause button.
// ---------------------------------------------------------------------------------------------------------------
test('it plays only while in view in a visible tab, and pauses off screen and in a hidden tab', async () => {
  const { c, video, calls } = await setup();
  c.setNear(true);
  c.setInView(true);
  assert.equal(video.paused, false, 'in view: it plays');
  c.setInView(false);
  assert.equal(video.paused, true, 'off screen: it pauses');
  c.setInView(true);
  assert.equal(video.paused, false);
  c.setPageVisible(false);
  assert.equal(video.paused, true, 'hidden tab: it pauses');
  c.setPageVisible(true);
  assert.equal(video.paused, false);
  assert.deepEqual(calls.filter((x) => x !== 'load'), ['play', 'pause', 'play', 'pause', 'play']);
});

test('in view before the near watch fires: it still loads first, then plays', async () => {
  const { c, video, calls } = await setup();
  c.setInView(true);
  assert.deepEqual(calls, ['load', 'play']);
  assert.equal(video.paused, false);
});

test('the pause button pauses it and keeps it paused; play resumes it; its name says which', async () => {
  const { LABEL } = await demo();
  assert.match(LABEL.pause, /^Pause\b/);
  assert.match(LABEL.play, /^Play\b/);
  const { c, video, log } = await setup();
  assert.equal(lastButton(log), 'pause', 'the button offers pause from the start');
  c.setNear(true);
  c.setInView(true);
  c.toggle();
  assert.equal(video.paused, true);
  assert.equal(lastButton(log), 'play');
  c.setInView(false);
  c.setInView(true);
  c.setPageVisible(false);
  c.setPageVisible(true);
  assert.equal(video.paused, true, 'paused by the visitor: scrolling back or a tab switch never restarts it');
  c.toggle();
  assert.equal(video.paused, false);
  assert.equal(lastButton(log), 'pause');
});

test('paused before it ever played: it never downloads the video until play is pressed', async () => {
  const { c, calls } = await setup();
  c.toggle();
  c.setNear(true);
  c.setInView(true);
  assert.deepEqual(calls, []);
  c.toggle();
  assert.deepEqual(calls, ['load', 'play']);
});

test('autoplay refused (Low Power Mode): it stays on the still, with play offered', async () => {
  const { c, log } = await setup({ refuse: 'NotAllowedError' });
  c.setNear(true);
  c.setInView(true);
  await settle();
  assert.equal(lastButton(log), 'play');
  assert.equal(log.live, 0, 'the code ring takes over only once the video plays');
});

test('a play cut short by a pause (AbortError) is not the visitor pausing', async () => {
  const { c, log } = await setup({ refuse: 'AbortError' });
  c.setNear(true);
  c.setInView(true);
  await settle();
  assert.equal(lastButton(log), 'pause');
});

// ---------------------------------------------------------------------------------------------------------------
// Reduce Motion.
// ---------------------------------------------------------------------------------------------------------------
test('Reduce Motion: the poster with the ring full and "Scan complete", a play button, and no video by itself', async () => {
  const { c, calls, log } = await setup({ reduced: true });
  const f = lastFrame(log);
  assert.ok(f, 'the ring is drawn at once');
  assert.equal(f.ticks.length, 60, 'the ring is full');
  assert.equal(f.complete, true, '"Scan complete" shows');
  assert.equal(f.pulse, false, 'nothing moves');
  assert.equal(lastButton(log), 'play', 'a play button');
  c.setNear(true);
  c.setInView(true);
  assert.deepEqual(calls, [], 'no autoplay and no download');
  assert.equal(log.shown, 0, 'the poster stays');
  c.toggle();
  assert.deepEqual(calls, ['load', 'play'], 'the visitor may press play');
  assert.equal(lastButton(log), 'pause');
});

test('Reduce Motion, played by the visitor: the ring follows the video (as the progress stroke), with no pulse', async () => {
  const { c, log } = await setup({ reduced: true });
  c.toggle();
  c.playing();
  for (const t of FRAMES) c.frame(t);
  assert.ok(log.frames.every((f) => !f.pulse), 'no pulse under Reduce Motion');
  const after = log.frames.slice(1);
  assert.ok(after.some((f) => f.reset), 'the full still ring clears as the video starts');
  assert.deepEqual(lastFrame(log)!.ticks, litTicks(FRAMES.at(-1)!));
});

// ---------------------------------------------------------------------------------------------------------------
// The ring, synced to the video's own time.
// ---------------------------------------------------------------------------------------------------------------
test('the ring is ringAt and litTicks of the video time, frame by frame; "Scan complete" from 7 s to the loop', async () => {
  const { c, log } = await setup();
  c.setInView(true);
  c.frame(3); // not live yet: the still holds until the video plays
  assert.equal(log.frames.length, 0);
  c.playing();
  assert.equal(log.live, 1);
  assert.equal(log.shown, 1);
  for (const t of FRAMES) {
    c.frame(t);
    const f = lastFrame(log)!;
    assert.deepEqual(f.ticks, litTicks(t), `ticks at ${t.toFixed(3)} s`);
    assert.equal(f.complete, ringAt(t).complete, `complete at ${t.toFixed(3)} s`);
    assert.equal(f.complete, t >= TIMING.complete, `"Scan complete" at ${t.toFixed(3)} s`);
  }
});

test('the loop clears the ring as the video restarts: it fades out, resets once, and fills again', async () => {
  const { CLEAR_SECONDS } = await demo();
  assert.ok(CLEAR_SECONDS > 0 && CLEAR_SECONDS < TIMING.left[0], 'the clear is done before the left side starts');
  const { c, log } = await setup();
  c.playing();
  for (const t of FRAMES) c.frame(t);
  assert.equal(lastFrame(log)!.ticks.length, 60);
  const start = log.frames.length;
  for (const t of FRAMES) c.frame(t); // the second loop
  const second = log.frames.slice(start);
  const first = second[0]!;
  assert.equal(first.fade, true, 'the ring fades out as the video starts over');
  assert.equal(first.complete, false, '"Scan complete" gives way to the instruction');
  assert.equal(second.filter((f) => f.reset).length, 1, 'one reset a loop');
  const resetAt = FRAMES[second.findIndex((f) => f.reset)]!;
  assert.ok(resetAt >= CLEAR_SECONDS && resetAt <= TIMING.left[0], `reset at ${resetAt} s`);
  assert.ok(second.filter((f) => f.fade).every((f) => f.ticks.length === 0));
  for (let i = second.findIndex((f) => f.reset); i < second.length; i++) {
    assert.deepEqual(second[i]!.ticks, litTicks(FRAMES[i]!), `second loop at ${FRAMES[i]} s`);
  }
});

test('a loop restart that skips the fade window still clears the ring at once', async () => {
  const { c, log } = await setup();
  c.playing();
  c.frame(8);
  c.frame(1.5); // a stall: the first frame after the loop lands after the left side has started
  const f = lastFrame(log)!;
  assert.equal(f.reset, true);
  assert.equal(f.fade, false);
  assert.deepEqual(f.ticks, litTicks(1.5));
});

test('one pulse a loop, as the scan completes at 7 s; none on the still or under Reduce Motion', async () => {
  const { c, log } = await setup();
  c.playing();
  for (const t of [...FRAMES, ...FRAMES]) c.frame(t);
  const pulses = log.frames.map((f, i) => (f.pulse ? i : -1)).filter((i) => i >= 0);
  assert.equal(pulses.length, 2, 'once each loop');
  for (const i of pulses) {
    const t = FRAMES[i % FRAMES.length]!;
    assert.ok(t >= TIMING.complete && t < TIMING.complete + 1 / FACE_SCAN_VIDEO.fps + 1e-9, `the pulse lands at ${t} s`);
  }
});

test("the clock is the video's: requestVideoFrameCallback's mediaTime, else currentTime read in the FrameLoop", async () => {
  const { followVideo } = await demo();
  // With requestVideoFrameCallback: each presented frame's mediaTime, and it asks for the next frame each time.
  const times: number[] = [];
  let pending: ((now: number, meta: { mediaTime: number }) => void) | null = null;
  let asked = 0;
  const vfc = {
    paused: false,
    currentTime: 99,
    requestVideoFrameCallback(cb: (now: number, meta: { mediaTime: number }) => void) {
      asked += 1;
      pending = cb;
      return asked;
    },
    addEventListener() {},
  };
  let loops = 0;
  followVideo(vfc, (t) => times.push(t), () => {
    loops += 1;
    return { start() {} };
  });
  for (const mediaTime of [0.5, 0.541, 0.583]) pending!(1000, { mediaTime });
  assert.deepEqual(times, [0.5, 0.541, 0.583], 'the frame times, not currentTime or a clock');
  assert.equal(asked, 4);
  assert.equal(loops, 0, 'no frame loop when the video reports its frames');

  // Without it: a FrameLoop that reads currentTime, started when the video plays, stopping when it pauses.
  const listeners = new Map<string, () => void>();
  const plain = { paused: true, currentTime: 0, addEventListener: (type: string, fn: () => void) => void listeners.set(type, fn) };
  const read: number[] = [];
  let tick = null as (() => boolean | void) | null;
  let started = 0;
  followVideo(plain, (t) => read.push(t), (fn) => {
    tick = fn;
    return { start: () => void (started += 1) };
  });
  assert.ok(tick, 'a FrameLoop is made');
  plain.paused = false;
  listeners.get('playing')!();
  assert.equal(started, 1, 'it starts when the video plays');
  plain.currentTime = 4.2;
  assert.equal(tick!(), true);
  plain.paused = true;
  plain.currentTime = 4.25;
  assert.equal(tick!(), false, 'it stops with the video');
  assert.deepEqual(read, [4.2, 4.25]);
});

/** The code of a file without its comments. */
const code = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1');

test("no lag: the lit ticks are always the first N clockwise from the left side's first tick, drawn at once by setProgress", async () => {
  const { RING_START_TICK } = await demo();
  assert.equal(RING_START_TICK, litTicks(TIMING.complete)[0], 'the left side\'s first tick (its bottom end)');
  for (let n = 0; n <= TIMING.loop * 480; n++) {
    const t = n / 480;
    const lit = litTicks(t);
    assert.deepEqual(lit, lit.map((_, k) => (RING_START_TICK + k) % 60), `at ${t} s the lit ticks are not one clockwise run`);
  }
  // ScanRing's setProgress fills ticks clockwise from its tick 0, at once (no pacer that falls behind on a slow
  // frame): turned so its tick 0 sits on RING_START_TICK, it draws exactly litTicks at the video's time.
  const astroCss = [...read('src/components/home/FaceScanDemo.astro').matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join('\n');
  assert.match(astroCss, new RegExp(`\\.ring-svg:not\\(\\.fs-static-ring\\)\\)\\s*\\{\\s*transform:\\s*rotate\\(${RING_START_TICK * 6}deg\\)`));
  const script = code(read('src/scripts/face-scan-demo.ts'));
  assert.match(script, /\.setProgress\(/);
  assert.doesNotMatch(script, /\.queue\(/, 'ScanRing.queue paces ticks on its own clock, which lags the video below 15 fps');
});

test('never a timer: no setTimeout, setInterval or clock in the client script; its loops go through FrameLoop', () => {
  const script = code(read('src/scripts/face-scan-demo.ts'));
  assert.ok(script, 'src/scripts/face-scan-demo.ts is missing');
  assert.doesNotMatch(script, /\bset(?:Timeout|Interval)\s*\(|\bDate\.now\b|\bperformance\.now\b|\brequestAnimationFrame\b/);
  assert.match(script, /\brequestVideoFrameCallback\b/);
  assert.match(script, /\bnew FrameLoop\(/);
  assert.match(script, /\bprefersReducedMotion\(\)/);
});

test('motion is transform and opacity only: the transitions, and the pulse', () => {
  const astro = read('src/components/home/FaceScanDemo.astro');
  assert.ok(astro, 'src/components/home/FaceScanDemo.astro is missing');
  const css = [...astro.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join('\n').replace(/\/\*[\s\S]*?\*\//g, '');
  const transitions = [...css.matchAll(/(?:^|[;{\s])transition(?:-property)?\s*:\s*([^;}]+)/g)].map((m) => m[1]!);
  assert.ok(transitions.length > 0, 'the fades are CSS transitions');
  for (const t of transitions) {
    for (const part of t.split(',')) {
      const prop = part.trim().split(/\s+/)[0];
      assert.ok(prop === 'opacity' || prop === 'transform', `transition on ${prop}`);
    }
  }
  assert.doesNotMatch(css, /(?:^|[;{\s])animation(?:-name)?\s*:/, 'no CSS animation: the one pulse is the script\'s');
  const script = code(read('src/scripts/face-scan-demo.ts'));
  const keyframes = [...script.matchAll(/\.animate\(\s*\[([\s\S]*?)\]/g)].map((m) => m[1]!);
  assert.equal(keyframes.length, 1, 'one animate() call: the pulse');
  for (const k of keyframes) for (const p of k.matchAll(/(\w+)\s*:/g)) assert.ok(['transform', 'offset', 'easing'].includes(p[1]!), `the pulse animates ${p[1]}`);
});

// ---------------------------------------------------------------------------------------------------------------
// The component's markup.
// ---------------------------------------------------------------------------------------------------------------
const astro = read('src/components/home/FaceScanDemo.astro');
const frontmatter = /^---\r?\n([\s\S]*?)\r?\n---/.exec(astro)?.[1] ?? '';
const markup = astro.replace(/^---\r?\n[\s\S]*?\r?\n---/, '').replace(/<!--[\s\S]*?-->/g, '').replace(/\{\/\*[\s\S]*?\*\/\}/g, '');
const html = markup.replace(/<(script|style)\b[\s\S]*?<\/\1>/g, '');
const tagsOf = (s: string, name: string) => [...s.matchAll(new RegExp(`<${name}\\b(?:[^<>"'{}]|"[^"]*"|'[^']*'|\\{[^{}]*\\})*>`, 'g'))].map((m) => m[0]);
const attr = (tag: string, name: string): string | undefined => {
  const m = new RegExp(`\\s${name}(?:\\s*=\\s*(?:"([^"]*)"|'([^']*)'|\\{([^{}]*)\\}|([^\\s>]+)))?(?=[\\s/>])`).exec(tag);
  return m ? (m[1] ?? m[2] ?? m[3] ?? m[4] ?? '') : undefined;
};
const between = (s: string, open: RegExp, close: string) => {
  const a = s.search(open);
  if (a < 0) return '';
  const b = s.indexOf(close, a);
  return b < 0 ? '' : s.slice(a, b + close.length);
};

test('FaceScanDemo: the app\'s scan screen with its circle painted out, the video in the circle, the ring drawn in code', () => {
  assert.ok(astro, 'src/components/home/FaceScanDemo.astro is missing');
  assert.match(frontmatter, /import \w+ from '@\/assets\/chapters\/scan-screen-clear\.png';/, 'the screen is scan-screen-clear.png');
  assert.match(frontmatter, /import PhoneFrame from '@\/components\/PhoneFrame\.astro';/);
  assert.match(frontmatter, /import ScanRing from '@\/components\/ScanRing\.astro';/);
  const poster = FACE_SCAN_VIDEO.poster.replace(/^src\//, '@/');
  assert.ok(frontmatter.includes(`'${poster}'`), `the poster is ${FACE_SCAN_VIDEO.poster}`);
  const phone = between(html, /<PhoneFrame\b/, '</PhoneFrame>');
  assert.ok(phone, 'a PhoneFrame');
  const ring = between(phone, /<ScanRing\b/, '</ScanRing>');
  assert.ok(ring, 'the ScanRing is on the phone\'s screen');
  assert.equal(tagsOf(ring, 'video').length, 1, 'the video sits in the ring\'s circle');
});

test('FaceScanDemo: its script is not first-load JavaScript; import() fetches it as the carousel nears the view', () => {
  const scripts = [...markup.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => code(m[1]!));
  assert.equal(scripts.length, 1);
  const loader = scripts[0]!;
  assert.doesNotMatch(loader, /^\s*import\s/m, 'a static import puts the demo in the eager JavaScript (scripts/check-bundle.mjs)');
  assert.match(loader, /\bimport\('@\/scripts\/face-scan-demo'\)/);
  assert.match(loader, /new IntersectionObserver\([\s\S]*rootMargin:/, 'loaded by an IntersectionObserver with a root margin');
});

test('FaceScanDemo: the video is preload="none" with no src and no autoplay, its poster the picture\'s fallback; WebM first, then MP4', () => {
  const [video, ...more] = tagsOf(html, 'video');
  assert.ok(video, 'a <video>');
  assert.equal(more.length, 0);
  assert.equal(attr(video, 'preload'), 'none');
  for (const a of ['muted', 'playsinline', 'loop']) assert.notEqual(attr(video, a), undefined, `<video ${a}>`);
  for (const a of ['src', 'autoplay', 'controls']) assert.equal(attr(video, a), undefined, `<video ${a}> would fetch or show too much`);
  // main's tests/video-tags.test.ts: every video has a poster. It is the still's own JPEG fallback, nothing new.
  assert.equal(attr(video, 'poster'), 'posterFallback.src', 'the poster is the picture\'s fallback still');
  const sources = tagsOf(between(html, /<video\b/, '</video>'), 'source');
  assert.equal(sources.length, 2);
  for (const s of sources) assert.equal(attr(s, 'src'), undefined, 'a <source src> is fetched with the page');
  assert.match(attr(sources[0]!, 'type') ?? '', /^video\/webm/, 'WebM first');
  assert.match(attr(sources[1]!, 'type') ?? '', /^video\/mp4/, 'then MP4');
  assert.match(attr(sources[0]!, 'data-src') ?? '', /FACE_SCAN_VIDEO\.webm/);
  assert.match(attr(sources[1]!, 'data-src') ?? '', /FACE_SCAN_VIDEO\.mp4/);
});

test('FaceScanDemo: the label "AI-generated face for demo" is on the screen, and in the phone\'s name', () => {
  const phone = between(html, /<PhoneFrame\b/, '</PhoneFrame>');
  assert.ok(phone.includes(AI_LABEL), `"${AI_LABEL}" is on the phone's screen`);
  const label = attr(tagsOf(html, 'PhoneFrame')[0] ?? '', 'label') ?? '';
  assert.match(label, /AI-generated face for demo/, 'VoiceOver hears it too');
});

test('FaceScanDemo: a pause button, 44 px, hidden until the script runs, named pause', () => {
  const [button] = tagsOf(html, 'PauseButton');
  assert.ok(button, 'a PauseButton (src/components/PauseButton.astro: a .btn-icon, hidden until the script shows it)');
  assert.match(attr(button, 'label') ?? '', /LABEL\.pause/);
  assert.match(frontmatter, /import \{[^}]*\bLABEL\b[^}]*\} from '@\/scripts\/face-scan-demo';/);
  const pause = read('src/components/PauseButton.astro');
  assert.match(pause, /<button type="button"[^>]*class:list=\{\['btn-icon is-bordered demo-pause'[^>]*\shidden>/);
  assert.match(read('src/styles/tokens.css'), /--size-tap:\s*44px;/);
  assert.match(read('src/styles/global.css'), /\.btn-icon\s*\{[^}]*width:\s*var\(--size-tap\);\s*height:\s*var\(--size-tap\)/);
  assert.ok(!between(html, /<PhoneFrame\b/, '</PhoneFrame>').includes('<PauseButton'), 'not inside the phone: its role="img" would hide the button');
});

test('FaceScanDemo: with JavaScript off, and under Reduce Motion, it starts as the finished still', () => {
  const [rootTag] = tagsOf(html, 'healm-face-scan');
  assert.ok(rootTag, 'the root is <healm-face-scan>');
  assert.notEqual(attr(rootTag, 'data-complete'), undefined, 'it starts complete');
  assert.match(html, />\s*Scan complete\s*</, '"Scan complete" is in the markup');
  const ring = between(html, /<ScanRing\b/, '</ScanRing>');
  const still = tagsOf(ring, 'svg').find((t) => /fs-static-ring/.test(attr(t, 'class') ?? ''));
  assert.ok(still, 'a full ring drawn at build time, for no JavaScript');
  assert.match(frontmatter, /\b60\b|RING\.ticks/, 'its 60 ticks');
});

test('WhatHealmDoes: the scans card\'s face-scan slot holds the face scan demo, not the old still', () => {
  const whd = read('src/components/home/WhatHealmDoes.astro');
  assert.match(whd, /import FaceScanDemo from '@\/components\/home\/FaceScanDemo\.astro';/);
  const whdMarkup = whd.replace(/^---\r?\n[\s\S]*?\r?\n---/, '').replace(/<!--[\s\S]*?-->/g, '');
  const slot = /<div\b[^>]*data-slot="face-scan"[^>]*>([\s\S]*?)<\/div>\s*<\/div>/.exec(whdMarkup)?.[1] ?? '';
  assert.match(slot, /<FaceScanDemo\b/);
  assert.doesNotMatch(slot, /<ScreenPicture\b/);
  assert.doesNotMatch(whd, /scan-screen\.png'/, 'the old scan screen still is gone from the card');
});

test('the old face loop stays for the old chapters, and nothing on the new homepage loads it', () => {
  for (const f of ['public/media/ai-face.webm', 'public/media/ai-face.mp4', 'src/assets/chapters/ai-face-first.png']) {
    assert.ok(existsSync(root + f), `${f} stays (tests/media.test.ts, tests/v3.test.ts)`);
  }
  for (const f of ['src/components/home/FaceScanDemo.astro', 'src/components/home/WhatHealmDoes.astro', 'src/scripts/face-scan-demo.ts']) {
    assert.doesNotMatch(read(f), /ai-face\.(?:webm|mp4)|ai-face-first|scan-video|lib\/v3/, f);
  }
});

// ---------------------------------------------------------------------------------------------------------------
// The words check: a page that shows the AI face needs its label.
// ---------------------------------------------------------------------------------------------------------------
/** The demo as a built page shows it, cut down: the sources wait in data-src, the label is on the screen. */
const sample = (label = AI_LABEL) => `<!doctype html><html><body><main id="main"><healm-face-scan data-complete>
  <div class="phone" role="img" aria-label="Healm’s face scan screen, with an AI-generated face for demo."><div class="phone-screen">
  <p class="fs-ai">${label}</p><video muted loop playsinline preload="none" aria-hidden="true">
  <source data-src="/healm-site/media/ai-face-scan.webm" type="video/webm"><source data-src="/healm-site/media/ai-face-scan.mp4" type="video/mp4">
  </video><p class="fs-line"><span>Move your head slowly in a circle.</span><span>Scan complete</span></p></div></div>
  </healm-face-scan></main></body></html>`;

test('words: a page with the demo counts as showing the AI face, and passes only with the label', () => {
  const page = extractPage(sample());
  assert.equal(page.aiFace, true, 'data-src="…/ai-face-scan.webm" is the AI face');
  assert.deepEqual(checkPage('index.html', page).filter((p) => p.rule === 'ai-label'), []);
  const unlabelled = extractPage(sample('A face for demo'));
  assert.equal(unlabelled.aiFace, true);
  assert.equal(checkPage('index.html', unlabelled).filter((p) => p.rule === 'ai-label').length, 1);
});

const checkWords = fileURLToPath(new URL('../scripts/check-words.mjs', import.meta.url));
function runCheckWords(dist: string): { code: number; out: string } {
  try {
    const out = execFileSync(process.execPath, [checkWords], { env: { ...process.env, CHECK_WORDS_DIST: dist }, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    return { code: 0, out };
  } catch (e) {
    const failed = e as { status: number | null; stdout: string; stderr: string };
    return { code: failed.status ?? -1, out: `${failed.stdout}${failed.stderr}` };
  }
}
/** A stand-in dist/ with one page, removed after the test. */
function standInDist(t: { after: (fn: () => void) => void }, index: string): string {
  const at = mkdtempSync(join(tmpdir(), 'healm-words-'));
  t.after(() => rmSync(at, { recursive: true, force: true }));
  writeFileSync(join(at, 'index.html'), index);
  return at;
}

test('scripts/check-words.mjs: passes a page with the demo and its label, fails it without the label', (t) => {
  const pass = runCheckWords(standInDist(t, sample()));
  assert.equal(pass.code, 0, pass.out);
  assert.match(pass.out, /check-words: ok: 1 pages/);
  const fail = runCheckWords(standInDist(t, sample('A face for demo')));
  assert.equal(fail.code, 1, fail.out);
  assert.match(fail.out, /index\.html: ai-label: the page shows the AI face but its visible text is missing "AI-generated face for demo"/);
});

// ---------------------------------------------------------------------------------------------------------------
// The built homepage, when a build newer than the sources is there.
// ---------------------------------------------------------------------------------------------------------------
const builtPath = `${root}dist/index.html`;
const newest = (dir: string): number =>
  Math.max(...readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => statSync(`${e.parentPath}/${e.name}`).mtimeMs));
const fresh = existsSync(builtPath) && statSync(builtPath).mtimeMs >= newest(`${root}src`);
const needBuild = (): void => assert.ok(fresh, 'no build newer than the sources: run npm run build first');
const built = fresh ? readFileSync(builtPath, 'utf8') : '';
const builtDemo = between(built, /<healm-face-scan\b/, '</healm-face-scan>');

test('built: the scans card shows the face scan demo, with the new video and not the old loop', () => {
  needBuild();
  assert.ok(builtDemo, 'no <healm-face-scan> on the built homepage');
  const slot = built.search(/data-slot="face-scan"/);
  assert.ok(slot >= 0 && built.indexOf('<healm-face-scan', slot) > slot, 'the demo is in the face-scan slot');
  const sources = tagsOf(builtDemo, 'source').filter((s) => attr(s, 'data-src'));
  assert.deepEqual(sources.map((s) => attr(s, 'data-src')!.replace(/^.*\//, '')), ['ai-face-scan.webm', 'ai-face-scan.mp4']);
  assert.doesNotMatch(built, /ai-face\.(?:webm|mp4)|ai-face-first/, 'the old face loop is off the homepage');
  assert.match(builtDemo, /scan-screen-clear\.[\w-]+\.(?:avif|webp|png)/, 'the scan screen with its circle painted out');
});

test('built: a visitor who never scrolls to it downloads none of its video', () => {
  needBuild();
  const [video] = tagsOf(builtDemo, 'video');
  assert.ok(video);
  assert.equal(attr(video, 'preload'), 'none');
  for (const a of ['src', 'autoplay']) assert.equal(attr(video, a), undefined, `<video ${a}>`);
  assert.match(attr(video, 'poster') ?? '', /ai-face-scan-poster\.[\w-]+\.jpg$/, 'the poster is the still\'s JPEG, not a video file');
  for (const s of tagsOf(builtDemo, 'source')) {
    if (attr(s, 'data-src')) assert.equal(attr(s, 'src'), undefined, 'a video source with a src');
  }
  assert.doesNotMatch(built, /<link\b[^>]*ai-face-scan/, 'no preload link for the video or its poster');
  for (const img of tagsOf(builtDemo, 'img')) assert.equal(attr(img, 'loading'), 'lazy', 'the screen and the poster load lazily');
});

test('built: JavaScript off shows the poster, the full ring, "Scan complete" and the label; the button waits', () => {
  needBuild();
  const still = between(builtDemo, /<svg\b[^>]*fs-static-ring/, '</svg>');
  assert.equal(tagsOf(still, 'rect').length, 60, 'the full ring: 60 ticks');
  assert.match(builtDemo, /ai-face-scan-poster\.[\w-]+\.(?:avif|webp|jpg|png)/, 'the poster');
  const words = extractPage(builtDemo);
  assert.ok(words.text.includes('Scan complete'));
  assert.ok(words.text.includes(AI_LABEL));
  const [button] = tagsOf(builtDemo, 'button');
  assert.ok(button, 'the pause button');
  assert.notEqual(attr(button, 'hidden'), undefined, 'hidden until the script runs: no button that does nothing');
  assert.equal(attr(button, 'type'), 'button');
  assert.match(builtDemo, /<span class="sr-only"[^>]*data-label[^>]*>Pause the face scan video<\/span>/);
});

test('built: the homepage counts as showing the AI face, and the words check needs its label', () => {
  needBuild();
  const page = extractPage(built);
  assert.equal(page.aiFace, true);
  assert.deepEqual(checkPage('index.html', page).filter((p) => p.rule === 'ai-label'), []);
  const without = extractPage(built.split(AI_LABEL).join('A face for demo'));
  assert.equal(without.aiFace, true);
  assert.equal(checkPage('index.html', without).filter((p) => p.rule === 'ai-label').length, 1);
});

test('built: scripts/check-words.mjs passes the built homepage with the label and fails it without', (t) => {
  needBuild();
  const pass = runCheckWords(standInDist(t, built));
  assert.equal(pass.code, 0, pass.out);
  const fail = runCheckWords(standInDist(t, built.replace(new RegExp(`>\\s*${AI_LABEL}\\s*<`, 'g'), '><')));
  assert.equal(fail.code, 1, fail.out);
  assert.match(fail.out, /index\.html: ai-label:/);
});
