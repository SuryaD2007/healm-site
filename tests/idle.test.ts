// afterPaint (src/lib/idle.ts; homepage v4, Task 12): work that must stay off the first paint (the WebGL probe, the 3D,
// gsap) waits for the page's first contentful paint, then for the browser's next quiet moment. requestIdleCallback
// alone can fire before the first frame: Chrome idles while it waits for the hero image, and a 2 s WebGL probe then held
// first paint back (scripts/page-audit.mjs, 4x CPU, software WebGL: first contentful paint 2.4 s, the probe's task
// 2 s just before it).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { afterPaint } from '../src/lib/idle.ts';

function fakeBrowser(o: { idle?: boolean; paintTiming?: boolean; painted?: boolean; loaded?: boolean }) {
  const log: string[] = [];
  const timers: (() => void)[] = [];
  const idles: (() => void)[] = [];
  const observers: { cb: (list: { getEntriesByName(n: string): unknown[] }) => void; on: boolean }[] = [];
  const onLoad: (() => void)[] = [];
  let painted = o.painted ?? false;
  const entries = () => (painted ? [{ name: 'first-contentful-paint' }] : []);
  class PO {
    static supportedEntryTypes = ['paint', 'largest-contentful-paint'];
    private me: (typeof observers)[number];
    constructor(cb: (typeof observers)[number]['cb']) {
      this.me = { cb, on: false };
      observers.push(this.me);
    }
    observe(opts: { type: string; buffered?: boolean }) {
      assert.equal(opts.type, 'paint');
      this.me.on = true;
      if (opts.buffered && painted) this.me.cb({ getEntriesByName: (n) => entries().filter((e) => e.name === n) });
    }
    disconnect() {
      this.me.on = false;
    }
  }
  const g = {
    setTimeout: (fn: () => void) => timers.push(() => (log.push('timer'), fn())),
    ...(o.idle ? { requestIdleCallback: (fn: () => void) => idles.push(() => (log.push('idle'), fn())) } : {}),
    ...(o.paintTiming === false ? {} : { PerformanceObserver: PO }),
    document: {
      readyState: o.loaded ? 'complete' : 'loading',
      addEventListener: (type: string, fn: () => void) => type === 'load' && onLoad.push(fn),
    },
    addEventListener: (type: string, fn: () => void) => type === 'load' && onLoad.push(fn),
  };
  const run = (q: (() => void)[]) => q.splice(0).forEach((f) => f());
  return {
    g,
    log,
    paint: () => {
      painted = true;
      log.push('paint');
      for (const ob of observers.filter((x) => x.on)) ob.cb({ getEntriesByName: (n) => entries().filter((e) => e.name === n) });
    },
    load: () => (log.push('load'), run(onLoad)),
    timers: () => run(timers),
    idles: () => run(idles),
  };
}

test('waits for the first contentful paint, then the next quiet moment', () => {
  const b = fakeBrowser({ idle: true });
  let ran = false;
  afterPaint(() => (ran = true), b.g);
  b.idles();
  b.timers();
  assert.equal(ran, false, 'nothing before the first paint, even if the browser idles');
  b.paint();
  assert.equal(ran, false);
  b.idles();
  assert.equal(ran, true);
  assert.deepEqual(b.log, ['paint', 'idle']);
});

test('a page that has already painted goes straight to the quiet moment', () => {
  const b = fakeBrowser({ idle: true, painted: true });
  let ran = false;
  afterPaint(() => (ran = true), b.g);
  b.idles();
  assert.equal(ran, true);
});

test('without requestIdleCallback (Safari): a short timer after the paint', () => {
  const b = fakeBrowser({ idle: false });
  let ran = false;
  afterPaint(() => (ran = true), b.g);
  b.timers();
  assert.equal(ran, false);
  b.paint();
  b.timers();
  assert.equal(ran, true);
  assert.deepEqual(b.log, ['paint', 'timer']);
});

test('without paint timing: after the load event', () => {
  const b = fakeBrowser({ idle: true, paintTiming: false });
  let ran = false;
  afterPaint(() => (ran = true), b.g);
  b.idles();
  assert.equal(ran, false);
  b.load();
  b.timers();
  b.idles();
  assert.equal(ran, true);
});
