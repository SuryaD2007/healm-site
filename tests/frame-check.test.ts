// The rules of scripts/frame-check.mjs ("60 fps on an iPhone", docs/superpowers/plans/2026-12-14-homepage-v4.md,
// Task 12): which 60 Hz frames the page's main thread loses, when each section was on screen, and what passes. Pure
// functions in src/lib/frame-check.ts, run here on made-up trace events (µs, as Chrome writes them).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FRAME_US, LIMITS, busyStretches, framesBlocked, sectionVerdict, sectionWindows } from '../src/lib/frame-check.ts';

const ms = (n: number) => n * 1000;
const task = (at: number, dur: number) => ({ ts: ms(at), dur: ms(dur) });

test('the limits are the plan: under 5% dropped frames, no task over 50 ms, at 60 Hz', () => {
  assert.deepEqual(LIMITS, { droppedPercent: 5, taskMs: 50 });
  assert.ok(Math.abs(FRAME_US - 16666.67) < 0.01);
});

test('busy stretches: back-to-back tasks join, a gap of 1 ms or more splits them', () => {
  assert.deepEqual(busyStretches([task(10, 5), task(15.5, 5), task(30, 2)]), [
    [ms(10), ms(20.5)],
    [ms(30), ms(32)],
  ]);
  assert.deepEqual(busyStretches([task(30, 2), task(10, 5)]), [
    [ms(10), ms(15)],
    [ms(30), ms(32)],
  ], 'in time order whatever the input order');
  assert.deepEqual(busyStretches([task(0, 40), task(10, 5)]), [[0, ms(40)]], 'a task inside another adds nothing');
});

test('frames blocked: a stretch of L ms blocks floor(L / 16.7) frames, counted only inside the window', () => {
  assert.equal(framesBlocked([[0, ms(16)]], 0, ms(1000)), 0, 'a task that fits a frame blocks none');
  assert.equal(framesBlocked([[0, ms(17)]], 0, ms(1000)), 1);
  assert.equal(framesBlocked([[0, ms(40)]], 0, ms(1000)), 2);
  assert.equal(framesBlocked([[0, ms(40)], [ms(100), ms(170)]], 0, ms(1000)), 6);
  assert.equal(framesBlocked([[0, ms(40)]], ms(20), ms(1000)), 1, 'only the 20 ms inside the window');
  assert.equal(framesBlocked([[ms(990), ms(1100)]], 0, ms(1000)), 0);
});

test('section windows: from each fc:in mark to its fc:out, or to the end; repeats and other marks are ignored', () => {
  const marks = [
    { name: 'fc:start', ts: 100 },
    { name: 'fc:in:PromoBar', ts: 110 },
    { name: 'fc:in:HomeHero', ts: 110 },
    { name: 'fc:in:HomeHero', ts: 111 },
    { name: 'something else', ts: 150 },
    { name: 'fc:out:PromoBar', ts: 200 },
    { name: 'fc:in:InsideStory', ts: 300 },
    { name: 'fc:out:HomeHero', ts: 400 },
    { name: 'fc:end', ts: 500 },
    { name: 'fc:in:Late', ts: 600 },
  ];
  assert.deepEqual(sectionWindows(marks), {
    start: 100,
    end: 500,
    list: [
      { id: 'PromoBar', from: 110, to: 200 },
      { id: 'HomeHero', from: 110, to: 400 },
      { id: 'InsideStory', from: 300, to: 500 },
    ],
  });
  assert.throws(() => sectionWindows([{ name: 'fc:in:A', ts: 1 }]), /start or end/);
});

test('verdict: passes under 5% dropped and no task over 50 ms; a section with no frames fails', () => {
  assert.equal(sectionVerdict({ frames: 100, dropped: 4, longest: 50 }), true);
  assert.equal(sectionVerdict({ frames: 100, dropped: 5, longest: 10 }), false, '5% is not under 5%');
  assert.equal(sectionVerdict({ frames: 100, dropped: 0, longest: 50.1 }), false);
  assert.equal(sectionVerdict({ frames: 0, dropped: 0, longest: 0 }), false);
});
