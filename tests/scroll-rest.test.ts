// src/lib/scroll-rest.ts: heavy work (the live 3D Cuff taking the page's one renderer, Task 12) waits until the page
// has stopped scrolling for REST_MS, so it never lands in the middle of a scroll (scripts/frame-check.mjs). Run on a
// made-up clock.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { REST_FRAMES, REST_MS, restWatcher } from '../src/lib/scroll-rest.ts';

function fakeClock() {
  let now = 1000;
  const timers: { at: number; fn: () => void }[] = [];
  return {
    clock: { now: () => now, later: (fn: () => void, ms: number) => void timers.push({ at: now + ms, fn }) },
    advance(ms: number) {
      const until = now + ms;
      for (;;) {
        timers.sort((a, b) => a.at - b.at);
        const next = timers[0];
        if (!next || next.at > until) break;
        timers.shift();
        now = next.at;
        next.fn();
      }
      now = until;
    },
  };
}

test('a short rest: long enough to see the scroll has stopped, short enough not to feel late', () => {
  assert.ok(REST_MS >= 100 && REST_MS <= 250, `REST_MS is ${REST_MS}`);
});

test('a page that is not scrolling runs the work at once', () => {
  const { clock } = fakeClock();
  const rest = restWatcher(clock);
  let ran = 0;
  rest.whenRested(() => ran++);
  assert.equal(ran, 1);
});

test('mid-scroll, the work waits until REST_MS after the last scroll, and each scroll pushes it back', () => {
  const t = fakeClock();
  const rest = restWatcher(t.clock);
  let ran = 0;
  rest.scrolled();
  rest.whenRested(() => ran++);
  assert.equal(ran, 0, 'not while scrolling');
  t.advance(REST_MS - 50);
  rest.scrolled();
  t.advance(REST_MS - 1);
  assert.equal(ran, 0, 'a scroll in between moves the rest on');
  t.advance(1);
  assert.equal(ran, 1, 'REST_MS after the last scroll');
  t.advance(1000);
  assert.equal(ran, 1, 'once');
});

test('several waiting pieces of work all run at the rest, in order', () => {
  const t = fakeClock();
  const rest = restWatcher(t.clock);
  const order: string[] = [];
  rest.scrolled();
  rest.whenRested(() => order.push('a'));
  t.advance(20);
  rest.whenRested(() => order.push('b'));
  t.advance(REST_MS);
  assert.deepEqual(order, ['a', 'b']);
});

/**
 * A browser-like clock: animation frames every `period` ms. At each frame, as in a browser, the scroll events for the
 * last frame's scrolling fire first (`each`, the page's scroll steps), then the requestAnimationFrame callbacks.
 */
function frameClock(period: number) {
  let now = 1000;
  const timers: { at: number; fn: () => void }[] = [];
  let frames: (() => void)[] = [];
  let nextFrame = now + period;
  let onFrame = () => {};
  return {
    clock: {
      now: () => now,
      later: (fn: () => void, ms: number) => void timers.push({ at: now + ms, fn }),
      frame: (fn: () => void) => void frames.push(fn),
    },
    each(fn: () => void) {
      onFrame = fn;
    },
    advance(ms: number) {
      const until = now + ms;
      for (;;) {
        timers.sort((a, b) => a.at - b.at);
        const timer = timers[0];
        const at = Math.min(timer?.at ?? Infinity, nextFrame);
        if (at > until) break;
        now = at;
        if (timer && timer.at === at) {
          timers.shift();
          timer.fn();
        } else {
          nextFrame += period;
          onFrame();
          const run = frames;
          frames = [];
          for (const f of run) f();
        }
      }
      now = until;
    },
  };
}

test('a slow frame mid-scroll is not a rest: while every frame scrolls, however far apart, the work waits', () => {
  // A loaded phone (or a throttled trace) drawing 5 frames a second: each frame is 200 ms after the last, longer than
  // REST_MS, but every one scrolls. The page is still scrolling, so the 3D must not wake (Task 12 follow-up: it woke
  // mid-scroll in scripts/frame-check.mjs on a busy machine, a 100 to 600 ms task).
  const t = frameClock(200);
  const rest = restWatcher(t.clock);
  let scrolling = true;
  t.each(() => {
    if (scrolling) rest.scrolled();
  });
  let ran = 0;
  rest.scrolled();
  rest.whenRested(() => ran++);
  t.advance(3000);
  assert.equal(ran, 0, 'not while every frame scrolls');
  scrolling = false;
  t.advance(REST_MS + (REST_FRAMES + 1) * 200);
  assert.equal(ran, 1, 'once the frames go by with no scroll');
});

test('with frames, the work runs REST_MS after the last scroll and REST_FRAMES quiet frames, once', () => {
  const t = frameClock(16);
  const rest = restWatcher(t.clock);
  let scrolling = false;
  t.each(() => {
    if (scrolling) rest.scrolled();
  });
  let ran = 0;
  rest.whenRested(() => ran++);
  assert.equal(ran, 1, 'a page that has not scrolled runs it at once');
  scrolling = true;
  t.advance(500);
  rest.whenRested(() => ran++);
  t.advance(500);
  assert.equal(ran, 1, 'mid-scroll it waits');
  scrolling = false;
  t.advance(REST_MS - 20);
  assert.equal(ran, 1, 'not before REST_MS');
  t.advance(20 + (REST_FRAMES + 1) * 16);
  assert.equal(ran, 2, 'soon after: REST_MS and a few quiet frames');
  t.advance(1000);
  assert.equal(ran, 2, 'once');
});
