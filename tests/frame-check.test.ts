// The rules of scripts/frame-check.mjs ("60 fps on an iPhone", docs/superpowers/plans/2026-12-14-homepage-v4.md,
// Tasks 12 and 22): which 60 Hz frames the page's main thread loses, when each section was on screen, what passes, the
// per-section report, and the motion rules the scroll checks on the way (one live WebGL renderer, nothing left
// hidden, Reduce Motion fades only). Pure functions in src/lib/frame-check.ts, run here on made-up trace events (µs,
// as Chrome writes them).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  FRAME_US,
  LIMITS,
  busyStretches,
  framesBlocked,
  judgeTrace,
  motionProblems,
  sectionTable,
  sectionVerdict,
  sectionWindows,
  worstRuns,
  type SectionRow,
} from '../src/lib/frame-check.ts';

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

// ---------------------------------------------------------------------------------------------------------------
// A whole trace, judged section by section (Task 22: the numbers per section).
// ---------------------------------------------------------------------------------------------------------------

/** A user-timing mark, a main-thread task and a drawn frame, as Chrome writes them. The page's main thread is 1/1. */
const mark = (name: string, at: number, ph = 'R') => ({ name, cat: 'blink.user_timing', ph, pid: 1, tid: 1, ts: ms(at) });
const run = (at: number, dur: number, o: { name?: string; pid?: number; tid?: number } = {}) => ({
  name: o.name ?? 'RunTask',
  cat: 'disabled-by-default-devtools.timeline',
  ph: 'X',
  pid: o.pid ?? 1,
  tid: o.tid ?? 1,
  ts: ms(at),
  dur: ms(dur),
});
const draw = (at: number) => ({ name: 'DrawFrame', cat: 'disabled-by-default-devtools.timeline.frame', ph: 'I', pid: 1, tid: 7, ts: ms(at) });

/**
 * Section A is on screen 0 to 1000 ms, B 500 to 2000 ms. A has a 40 ms and a 60 ms task of its own; a 30 ms task runs
 * while both are on screen; B has a 20 ms task (Chrome's other name for a task). Work on another thread or in another
 * process is not the page's. Chrome draws a frame every 100 ms.
 */
const TRACE = [
  { name: 'TracingStartedInBrowser', cat: '__metadata', ph: 'M', pid: 1, tid: 1, ts: 0 },
  mark('fc:start', 0),
  mark('fc:in:A', 0),
  run(100, 40),
  run(200, 60),
  mark('fc:in:B', 500),
  run(600, 30),
  mark('fc:out:A', 1000),
  run(1200, 20, { name: 'ThreadControllerImpl::RunTask' }),
  run(1300, 200, { tid: 3 }),
  run(1400, 200, { pid: 2 }),
  { name: 'RunTask', cat: 'toplevel', ph: 'B', pid: 1, tid: 1, ts: ms(1600) },
  mark('fc:end', 2000),
  ...Array.from({ length: 20 }, (_, i) => draw(i * 100)),
];

test('judging a trace: each section over the time it was on screen, a shared task counting for both', () => {
  assert.deepEqual(judgeTrace(TRACE), [
    { id: 'A', ms: 1000, frames: 60, dropped: 6, droppedPercent: 10, longest: 60, long: [60], longCpu: [null], drawnFps: 10, pass: false },
    { id: 'B', ms: 1500, frames: 90, dropped: 2, droppedPercent: 2.2, longest: 30, long: [], longCpu: [], drawnFps: 10, pass: true },
  ]);
});

test('judging a trace: a task inside another is the same task, and each long one carries its time on the CPU', () => {
  // Chrome writes one task twice, a RunTask with a ThreadControllerImpl::RunTask inside it. Its thread time (tdur) is
  // how long the thread was on a CPU: far under the wall time when a busy machine kept it waiting.
  const trace = [
    mark('fc:start', 0),
    mark('fc:in:A', 0),
    { ...run(100, 80), tdur: ms(12) },
    { ...run(100.5, 79, { name: 'ThreadControllerImpl::RunTask' }), tdur: ms(11.6) },
    run(300, 60),
    mark('fc:end', 1000),
  ];
  const [a] = judgeTrace(trace);
  assert.deepEqual(a!.long, [80, 60], 'the task inside is not a second task');
  assert.deepEqual(a!.longCpu, [12, null], 'its time on the CPU where the trace has it');
  assert.equal(a!.longest, 80);
  assert.equal(a!.pass, false, 'still judged by the wall clock, whatever the CPU time');
});

test('judging a trace: marks from another page, or none at all, are not a trace to judge', () => {
  assert.throws(() => judgeTrace(TRACE.filter((e) => e.name !== 'fc:start')), /fc:start/);
  const elsewhere = TRACE.map((e) => (e.name.startsWith('fc:in') ? { ...e, pid: 9 } : e));
  assert.deepEqual(judgeTrace(elsewhere), [], 'section marks from another process are not this page\'s');
});

const row = (id: string, o: Partial<SectionRow> = {}): SectionRow => ({
  id,
  ms: 1000,
  frames: 60,
  dropped: 0,
  droppedPercent: 0,
  longest: 10,
  long: [],
  longCpu: [],
  drawnFps: 30,
  pass: true,
  ...o,
});

test('worst of several runs: each section keeps its worst dropped share, its longest task and its lowest drawn rate', () => {
  const first = [row('A', { dropped: 6, droppedPercent: 10, longest: 60, long: [60], longCpu: [null], drawnFps: 10, pass: false }), row('B', { dropped: 2, droppedPercent: 2.2, frames: 90, longest: 30 })];
  const second = [row('B', { dropped: 4, droppedPercent: 4.4, frames: 90, longest: 20, drawnFps: 8 }), row('A', { dropped: 2, droppedPercent: 3.3, longest: 70, long: [70], longCpu: [9], drawnFps: 12, pass: false }), row('C')];
  assert.deepEqual(worstRuns([first, second]), [
    row('A', { dropped: 6, droppedPercent: 10, longest: 70, long: [60, 70], longCpu: [null, 9], drawnFps: 10, pass: false }),
    row('B', { dropped: 4, droppedPercent: 4.4, frames: 90, longest: 30, drawnFps: 8 }),
    row('C'),
  ]);
  assert.deepEqual(worstRuns([[row('A')], [row('A', { pass: false })]])[0]!.pass, false, 'a section that failed once fails');
  assert.deepEqual(worstRuns([]), []);
});

test('the per-section table: page order, dropped-frame share and longest task for each, and what fails', () => {
  const names = ['PromoBar', 'HomeHero', 'Membership'];
  const table = sectionTable(
    [row('SiteFooter'), row('HomeHero', { dropped: 6, droppedPercent: 10, longest: 60, long: [60, 55], longCpu: [null, 9], pass: false }), row('PromoBar', { dropped: 1, droppedPercent: 1.7, longest: 12.5 }), row('SiteHeader')],
    names,
  );
  assert.equal(table.failed, true);
  assert.deepEqual(table.unseen, ['Membership']);
  const [head, ...lines] = table.lines;
  assert.match(head!, /^section\s+on screen\s+frames\s+dropped\s+longest task\s+Chrome drew\s+result$/);
  assert.deepEqual(
    lines.map((l) => l.split(/\s{2,}/)[0]),
    ['SiteHeader', 'PromoBar', 'HomeHero', 'SiteFooter', 'Membership'],
    'the header, the sections in page order, the footer, then any section never seen',
  );
  assert.match(lines[1]!, /^PromoBar\s+1000 ms\s+60\s+1 \(1\.7%\)\s+12\.5 ms\s+30 fps\s+pass$/);
  // Each long task with its time on the CPU where the trace has it: a task mostly waiting for a CPU is the machine.
  assert.match(lines[2]!, /^HomeHero\s.*\s6 \(10%\)\s+60 ms\s.*FAIL \(tasks over 50 ms: 60 ms, 55 ms \(9 ms on the CPU\)\)$/);
  assert.match(lines[4]!, /^Membership\s+not on screen during the scroll: FAIL$/);

  const fine = sectionTable([row('PromoBar'), row('HomeHero'), row('Membership')], names);
  assert.equal(fine.failed, false);
  assert.deepEqual(fine.unseen, []);
  assert.equal(fine.lines.length, 4);
  assert.equal(sectionTable([row('PromoBar', { pass: false }), row('HomeHero'), row('Membership')], names).failed, true);
});

// ---------------------------------------------------------------------------------------------------------------
// The motion rules the scroll checks on the way (Task 22).
// ---------------------------------------------------------------------------------------------------------------

test('motion rules: at most one live WebGL renderer, and nothing left faded out once the page has been scrolled', () => {
  assert.deepEqual(motionProblems({ liveMax: 1, hidden: [] }), []);
  assert.deepEqual(motionProblems({ liveMax: 0, hidden: [] }), []);
  const two = motionProblems({ liveMax: 2, hidden: [] });
  assert.equal(two.length, 1);
  assert.match(two[0]!, /2 live WebGL renderers at once/);
  const hidden = motionProblems({ liveMax: 1, hidden: ['Membership h2#ms-title', 'FaqWaitlist details'] });
  assert.equal(hidden.length, 1);
  assert.match(hidden[0]!, /still faded out after the scroll: Membership h2#ms-title, FaqWaitlist details/);
});

test('motion rules under Reduce Motion: no pin, no smooth scroll, nothing moved or counted, fades only', () => {
  const calm = { pinned: [], smooth: false, moved: [], counted: [] };
  assert.deepEqual(motionProblems({ liveMax: 1, hidden: [] }, calm), []);
  const busy = motionProblems({ liveMax: 1, hidden: [] }, { pinned: ['CuffTracks'], smooth: true, moved: ['LifestyleStrip img'], counted: ['PromoBar span'] });
  assert.equal(busy.length, 4);
  assert.match(busy.join('\n'), /Reduce Motion: pinned: CuffTracks/);
  assert.match(busy.join('\n'), /Reduce Motion: smooth scroll is on/);
  assert.match(busy.join('\n'), /Reduce Motion: moved with the scroll: LifestyleStrip img/);
  assert.match(busy.join('\n'), /Reduce Motion: counted: PromoBar span/);
});

test('the script judges with these rules, not a copy of them, and checks the motion rules on the way', () => {
  const script = readFileSync(new URL('../scripts/frame-check.mjs', import.meta.url), 'utf8');
  for (const name of ['judgeTrace', 'worstRuns', 'sectionTable', 'motionProblems']) {
    assert.match(script, new RegExp(`import \\{[^}]*\\b${name}\\b[^}]*\\} from '\\.\\./src/lib/frame-check\\.ts'`), `imports ${name}`);
    assert.match(script, new RegExp(`\\b${name}\\(`), `calls ${name}`);
  }
  assert.doesNotMatch(script, /function (judge|worst)\(/, 'no local copy of the rules');
  assert.match(script, /data-cuff-state="live"/, 'counts the live 3D stages');
  // The recorder must not add work of its own to each frame it measures: the live stages are counted as their
  // data-cuff-state changes (a MutationObserver), not by a query on every frame.
  const tick = /const tick = \(\) => \{([\s\S]*?)\n  \};/.exec(script)?.[1] ?? '';
  assert.ok(tick, 'the recorder has a per-frame tick');
  assert.doesNotMatch(tick, /querySelector/, 'no document query on every frame');
  // Nor garbage of its own: a new Set or array every frame adds to the collections it would then measure.
  assert.doesNotMatch(tick, /new (Set|Map|Array)\b|\.(filter|map|slice)\(|\[\.\.\./, 'no allocation on every frame');
  assert.match(script, /attributeFilter: \['data-cuff-state'\]/, 'watches the stages\' state instead');
  // "Left faded out" means stuck: a line or chart still playing its reveal at the first look is looked at again.
  assert.match(script, /const HIDDEN_WALK[\s\S]*?\bfaded\(\)[\s\S]*?await wait\(\d+\)[\s\S]*?\bfaded\(first\)/, 'the walk looks twice at each stop');
  assert.match(script, /prefers-reduced-motion', value: 'reduce'/, 'scrolls again under Reduce Motion');
  assert.doesNotMatch(script, /github\.io|https?:\/\/(?!localhost|127\.0\.0\.1)[\w.-]+\.\w+\//, 'only the local build, never the live site');
});
