// src/lib/scroll-rest.ts: heavy work (the live 3D Cuff taking the page's one renderer, Task 12) waits until the page
// has stopped scrolling for REST_MS, so it never lands in the middle of a scroll (scripts/frame-check.mjs). Run on a
// made-up clock.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { REST_MS, restWatcher } from '../src/lib/scroll-rest.ts';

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
