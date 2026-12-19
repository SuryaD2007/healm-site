// The homepage's motion kit (src/lib/home-motion.ts; docs/superpowers/plans/2026-12-14-homepage-v4.md, Task 14):
// fade and rise, numbers that count up, and parallax, through ScrollTrigger, the site's lenis and FrameLoop.
//
// No browser here. matchMedia, ScrollTrigger.create, requestAnimationFrame, IntersectionObserver, the page's paint
// timing and the elements are stubs, and every frame is stepped by hand, so each test sees exactly what the kit
// writes and when. A fake element records every style property set on it, and anything else set on it at all.
import { afterEach, beforeEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { reveal as easeReveal } from '../src/lib/motion.ts';
import { countUp, MAX_DEPTH, parallax, prefersReducedMotion, reveal, RISE_PX } from '../src/lib/home-motion.ts';

const root = new URL('../', import.meta.url).pathname;
const KIT = 'src/lib/home-motion.ts';

// ------------------------------------------------------------------------------------------------
// The stubs.
// ------------------------------------------------------------------------------------------------

interface FakeText {
  nodeType: 3;
  data: string;
}
interface Fake {
  readonly nodeType: 1;
  readonly style: Record<string, string>;
  readonly childNodes: (Fake | FakeText)[];
  readonly textContent: string;
  readonly top: number;
  readonly height: number;
  getBoundingClientRect(): { top: number; bottom: number; left: number; right: number; width: number; height: number };
}

/** Every style property the kit sets, on any element. */
let styleWrites: { el: Fake; prop: string; value: string }[] = [];
/** Anything else the kit sets or calls on an element: a class, an attribute, a property. Must stay empty. */
let otherWrites: string[] = [];

/** An element holding text and other elements, `top` px down the view (below the first screen unless told). */
function fake(children: (string | Fake)[] = [], at: { top?: number; height?: number } = {}): Fake {
  let self: Fake | undefined;
  const style = new Proxy({} as Record<string, string>, {
    get(t, k) {
      if (k === 'setProperty') return (p: string, v: string) => { styleWrites.push({ el: self!, prop: p, value: v }); t[p] = v; };
      if (k === 'removeProperty') return (p: string) => { styleWrites.push({ el: self!, prop: p, value: '' }); delete t[p]; };
      return typeof k === 'string' ? (t[k] ?? '') : undefined;
    },
    set(t, k, v) {
      styleWrites.push({ el: self!, prop: String(k), value: String(v) });
      t[String(k)] = String(v);
      return true;
    },
  });
  const childNodes = children.map((c): Fake | FakeText => (typeof c === 'string' ? { nodeType: 3, data: c } : c));
  const top = at.top ?? 2000;
  const height = at.height ?? 100;
  const target = {
    nodeType: 1 as const,
    style,
    childNodes,
    top,
    height,
    get textContent(): string {
      return childNodes.map((c) => (c.nodeType === 3 ? c.data : c.textContent)).join('');
    },
    getBoundingClientRect: () => ({ top, bottom: top + height, left: 0, right: 320, width: 320, height }),
    setAttribute: (name: string) => { otherWrites.push(`setAttribute(${name})`); },
    removeAttribute: (name: string) => { otherWrites.push(`removeAttribute(${name})`); },
    toggleAttribute: (name: string) => { otherWrites.push(`toggleAttribute(${name})`); },
    classList: {
      add: () => { otherWrites.push('classList.add'); },
      remove: () => { otherWrites.push('classList.remove'); },
      toggle: () => { otherWrites.push('classList.toggle'); },
    },
  };
  self = new Proxy(target, {
    set(t, k, v) {
      otherWrites.push(`${String(k)} =`);
      return Reflect.set(t, k, v);
    },
  }) as Fake;
  return self;
}
const h = (f: Fake) => f as unknown as HTMLElement;

type Vars = Parameters<typeof ScrollTrigger.create>[0];
interface FakeTrigger {
  vars: Vars;
  killed: boolean;
  start: number;
  end: number;
  /** Where the page is scrolled to. */
  at: number;
  /** Between its start and its end (ScrollTrigger sets it before each onUpdate). */
  isActive: boolean;
  scroll(): number;
  kill(): void;
}
let triggers: FakeTrigger[] = [];
const call = (t: FakeTrigger, name: 'onEnter' | 'onUpdate' | 'onRefresh' | 'onRefreshInit') =>
  (t.vars[name] as ((self: unknown) => void) | undefined)?.(t);
const enter = (t: FakeTrigger) => call(t, 'onEnter');
/** The kit gathers the elements that enter the view in one pass of ScrollTrigger, then plays them. */
const settle = () => new Promise<void>((resolve) => queueMicrotask(resolve));

class FakeObserver {
  disconnected = false;
  callback: (entries: { target: unknown; isIntersecting: boolean }[]) => void;
  constructor(callback: (entries: { target: unknown; isIntersecting: boolean }[]) => void) {
    this.callback = callback;
    observers.push(this);
  }
  /** Everything observed is on screen. */
  observe(target: unknown) { this.callback([{ target, isIntersecting: true }]); }
  unobserve() {}
  disconnect() { this.disconnected = true; }
}
let observers: FakeObserver[] = [];

let now = 0;
let nextFrame = 1;
let frames = new Map<number, (time: number) => void>();
/** Runs n frames of 16 ms. */
function step(n = 1) {
  for (let i = 0; i < n; i++) {
    now += 16;
    const due = [...frames.values()];
    frames.clear();
    for (const cb of due) cb(now);
  }
}
/** Runs frames until no loop asks for another (or 10 s). Returns the text of `el` after each frame. */
function runOut(el?: Fake): string[] {
  const seen: string[] = [];
  for (let i = 0; i < 625 && frames.size; i++) {
    step();
    if (el) seen.push(el.textContent);
  }
  return seen;
}

let reduced = false;
/** The page's paint timing: whether the browser can tell, and whether it has painted. */
let paint = { supported: false, done: false };

const saved = new Map<string, PropertyDescriptor | undefined>();
function stubGlobal(name: string, value: unknown) {
  if (!saved.has(name)) saved.set(name, Object.getOwnPropertyDescriptor(globalThis, name));
  Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
}

beforeEach(() => {
  styleWrites = [];
  otherWrites = [];
  triggers = [];
  observers = [];
  frames = new Map();
  now = 0;
  reduced = false;
  paint = { supported: false, done: false };

  stubGlobal('matchMedia', (query: string) => ({ matches: query === '(prefers-reduced-motion: reduce)' ? reduced : false }));
  stubGlobal('requestAnimationFrame', (cb: (time: number) => void) => {
    const id = nextFrame++;
    frames.set(id, cb);
    return id;
  });
  stubGlobal('cancelAnimationFrame', (id: number) => { frames.delete(id); });
  stubGlobal('IntersectionObserver', FakeObserver);
  stubGlobal('document', {
    visibilityState: 'visible',
    documentElement: {},
    addEventListener() {},
    removeEventListener() {},
  });
  stubGlobal('getComputedStyle', () => ({ getPropertyValue: () => '' }));
  stubGlobal('innerHeight', 800);
  stubGlobal('PerformanceObserver', { get supportedEntryTypes() { return paint.supported ? ['paint'] : []; } });
  stubGlobal('performance', { getEntriesByType: (type: string) => (type === 'paint' && paint.done ? [{ name: 'first-paint' }] : []) });

  mock.method(ScrollTrigger, 'create', (vars: Vars) => {
    const t: FakeTrigger = {
      vars,
      killed: false,
      start: 0,
      end: 0,
      at: 0,
      isActive: true,
      scroll() { return this.at; },
      kill() { this.killed = true; },
    };
    triggers.push(t);
    return t;
  });
});

afterEach(() => {
  mock.restoreAll();
  for (const [name, original] of saved) {
    if (original) Object.defineProperty(globalThis, name, original);
    else delete (globalThis as Record<string, unknown>)[name];
  }
  saved.clear();
});

/** The numbers in a text, with the kit's width-keeping spaces and the separators taken out. */
const numbersIn = (s: string) => (s.replace(/[  ]/g, '').match(/\d[\d,]*(?:\.\d+)?/g) ?? []).map((n) => Number(n.replace(/,/g, '')));

/** A source file's code without its comments. */
function codeOf(file: string): ts.SourceFile {
  return ts.createSourceFile(file, readFileSync(root + file, 'utf8'), ts.ScriptTarget.Latest, true);
}
const withoutComments = (file: string) => ts.createPrinter({ removeComments: true }).printFile(codeOf(file));

// ------------------------------------------------------------------------------------------------
// Reduce Motion.
// ------------------------------------------------------------------------------------------------

test('prefersReducedMotion() follows the reduce setting, and is false without matchMedia', () => {
  reduced = true;
  assert.equal(prefersReducedMotion(), true);
  reduced = false;
  assert.equal(prefersReducedMotion(), false);
  stubGlobal('matchMedia', undefined);
  assert.equal(prefersReducedMotion(), false);
});

test('with reduced motion each function leaves the final state and registers no trigger', () => {
  reduced = true;
  const line = fake(['Know before you feel it.']);
  const fact = fake(['1,000']);
  const range = fake(['10 to 14 days']);
  const photo = fake();
  const disposers = [reveal([h(line)]), countUp(h(fact)), countUp(h(range)), parallax(h(photo), 0.06)];

  assert.equal(triggers.length, 0, 'no ScrollTrigger');
  assert.equal(observers.length, 0, 'no FrameLoop');
  assert.equal(frames.size, 0, 'no frame asked for');
  assert.deepEqual(styleWrites, [], 'nothing hidden, nothing moved');
  assert.deepEqual(otherWrites, []);
  assert.equal(fact.textContent, '1,000');
  assert.equal(range.textContent, '10 to 14 days');

  for (const dispose of disposers) dispose();
  assert.deepEqual(styleWrites, [], 'and dispose() has nothing to undo');
});

// ------------------------------------------------------------------------------------------------
// reveal
// ------------------------------------------------------------------------------------------------

test('reveal: the script sets the start state, faded out and 16 px down, with one trigger per element, once', () => {
  const a = fake(['A first line']);
  const b = fake(['A second line']);
  reveal([h(a), h(b)]);

  assert.equal(RISE_PX, 16);
  for (const el of [a, b]) {
    assert.equal(el.style.opacity, '0');
    // A flat 2D translate while it waits, so a line further down holds no compositor layer of its own for the whole
    // scroll (every layer is work on every frame); it takes one only while it plays (translate3d, below).
    assert.equal(el.style.transform, 'translate(0, 16px)');
  }
  assert.equal(triggers.length, 2);
  triggers.forEach((t, i) => {
    assert.equal(t.vars.trigger, [a, b][i]);
    assert.equal(t.vars.once, true, 'once');
    assert.equal(typeof t.vars.onEnter, 'function');
  });
  assert.equal(frames.size, 0, 'nothing moves before it enters the view');
});

test('reveal: entering the view, it fades and rises on the --ease-reveal curve in 400 ms, then lets go', async () => {
  const a = fake(['A line']);
  reveal([h(a)]);
  enter(triggers[0]);
  await settle();

  step(13); // 208 ms of the app's 400 ms reveal
  const eased = easeReveal((13 * 16) / 400);
  assert.ok(Math.abs(Number(a.style.opacity) - eased) < 0.01, `opacity ${a.style.opacity}, expected about ${eased.toFixed(3)}`);
  const y = Number(/^translate3d\(0, ([\d.]+)px, 0\)$/.exec(a.style.transform)?.[1]);
  assert.ok(Math.abs(y - (1 - eased) * 16) < 0.05, `rise ${a.style.transform}, expected about ${((1 - eased) * 16).toFixed(2)}px`);

  runOut();
  assert.equal(a.style.opacity, '', 'the final state is the page’s own: no inline opacity left');
  assert.equal(a.style.transform, '', 'and no inline transform left');
  assert.equal(frames.size, 0, 'the loop stops');
  assert.ok(observers.length > 0 && observers.every((o) => o.disconnected), 'and lets go of its observer');
});

test('reveal: lines that enter together follow each other by the stagger (the app’s 60 ms unless told)', async () => {
  const [a, b, c] = [fake(['a']), fake(['b']), fake(['c'])];
  reveal([h(a), h(b), h(c)], { stagger: 0.1 });
  triggers.forEach(enter);
  await settle();
  step(5); // 80 ms
  assert.ok(Number(a.style.opacity) > 0, 'the first has started');
  assert.equal(b.style.opacity, '0', 'the second waits 100 ms');
  step(6); // 176 ms
  assert.ok(Number(b.style.opacity) > 0, 'the second has started');
  assert.equal(c.style.opacity, '0', 'the third waits 200 ms');
  runOut();
  for (const el of [a, b, c]) assert.deepEqual([el.style.opacity, el.style.transform], ['', '']);

  const [d, e] = [fake(['d']), fake(['e'])];
  reveal([h(d), h(e)]);
  triggers.slice(-2).forEach(enter);
  await settle();
  step(3); // 48 ms
  assert.equal(e.style.opacity, '0');
  step(2); // 80 ms
  assert.ok(Number(e.style.opacity) > 0, 'the default stagger is 60 ms');
  runOut();

  // A line that enters on its own later doesn't wait for anything.
  const [f, g] = [fake(['f']), fake(['g'])];
  reveal([h(f), h(g)]);
  const [tf, tg] = triggers.slice(-2);
  enter(tf);
  await settle();
  step(10);
  enter(tg);
  await settle();
  step(1);
  assert.ok(Number(g.style.opacity) > 0, 'it starts at once');
});

test('reveal: a line still faded out shows at once when keyboard focus lands in it, with no animation', () => {
  // Tabbing scrolls the focused element only just into view, which can leave it short of its reveal line: focus would
  // sit on something invisible (better-accessibility; review-animations: keyboard actions get no animation).
  const listeners = new Map<string, (e: unknown) => void>();
  stubGlobal('document', {
    visibilityState: 'visible',
    documentElement: {},
    addEventListener(type: string, fn: (e: unknown) => void) { listeners.set(type, fn); },
    removeEventListener(type: string, fn: (e: unknown) => void) { if (listeners.get(type) === fn) listeners.delete(type); },
  });
  const link = fake(['Email us']);
  const a = fake(['A question ', link]);
  const b = fake(['Another question']);
  for (const el of [a, b]) Object.defineProperty(el, 'contains', { value: (n: unknown) => n === el || (el === a && n === link) });
  const off = reveal([h(a), h(b)]);
  const focus = listeners.get('focusin');
  assert.equal(typeof focus, 'function', 'reveal listens for focus');

  focus!({ target: link });
  assert.deepEqual([a.style.opacity, a.style.transform], ['', ''], 'the line holding focus is shown where the page put it');
  assert.equal(triggers[0].killed, true, 'and its trigger is done');
  assert.equal(frames.size, 0, 'at once: focus never waits for a fade');
  assert.equal(b.style.opacity, '0', 'the other line still waits for the scroll');

  focus!({ target: b });
  assert.equal(b.style.opacity, '');
  assert.equal(listeners.has('focusin'), false, 'with nothing left to show it stops listening');
  off();

  const c = fake(['c']);
  reveal([h(c)])();
  assert.equal(listeners.has('focusin'), false, 'and dispose() stops it too');
});

test('reveal and countUp never hide what is already on screen after the first paint (no blink)', () => {
  const onScreen = () => [fake(['A hero line'], { top: 120 }), fake(['1,000'], { top: 300 })] as const;

  paint = { supported: true, done: true };
  const [line, fact] = onScreen();
  reveal([h(line)]);
  countUp(h(fact));
  assert.equal(triggers.length, 0, 'already seen: left as it is');
  assert.deepEqual(styleWrites, []);
  assert.equal(fact.textContent, '1,000');

  paint = { supported: false, done: false };
  const [line2, fact2] = onScreen();
  reveal([h(line2)]);
  countUp(h(fact2));
  assert.equal(triggers.length, 0, 'a browser that can’t tell whether it has painted: left as it is too');
  assert.deepEqual(styleWrites, []);

  // Before the first paint, hiding it can't blink: it plays.
  paint = { supported: true, done: false };
  const [line3, fact3] = onScreen();
  reveal([h(line3)]);
  countUp(h(fact3));
  assert.equal(triggers.length, 2);
  assert.equal(line3.style.opacity, '0');
  assert.notEqual(fact3.textContent, '1,000');

  // Below the first screen it always plays.
  paint = { supported: true, done: true };
  const below = fake(['Further down']);
  reveal([h(below)]);
  assert.equal(below.style.opacity, '0');
});

// ------------------------------------------------------------------------------------------------
// countUp
// ------------------------------------------------------------------------------------------------

for (const text of ['1,000', '10 to 14 days', '1 to 2 days']) {
  test(`countUp counts from 0 and ends on exactly the written "${text}"`, async () => {
    const el = fake([text]);
    countUp(h(el));
    assert.equal(triggers.length, 1);
    assert.equal(triggers[0].vars.trigger, el);
    assert.equal(triggers[0].vars.once, true);
    assert.deepEqual(numbersIn(el.textContent), numbersIn(text).map(() => 0), `the script starts it at 0: "${el.textContent}"`);
    assert.equal(frames.size, 0, 'nothing counts before it enters the view');

    enter(triggers[0]);
    await settle();
    const seen = runOut(el);
    assert.equal(el.textContent, text, 'ends on the written text, exactly');
    const finals = numbersIn(text);
    assert.ok(
      seen.some((s) => numbersIn(s).some((n, i) => n > 0 && n < finals[i])),
      `it counts through the values between: ${[...new Set(seen)].slice(0, 6).join(' | ')}`,
    );
    for (const s of seen) assert.equal(s.length, text.length, `every frame keeps the text's width: "${s}"`);
    for (const s of seen) assert.equal(s.replace(/[\d,  ]/g, ''), text.replace(/[\d,]/g, ''), 'the words and units stay');
    assert.equal(frames.size, 0, 'the loop stops');
  });
}

for (const price of ['$99', '$1,000', '€49', '£9.99']) {
  test(`countUp never counts a price: "${price}" stays untouched`, () => {
    const el = fake([price]);
    countUp(h(el));
    assert.equal(triggers.length, 0, 'nothing to count, so no trigger');
    assert.equal(el.textContent, price);
    assert.deepEqual(styleWrites, []);
    assert.deepEqual(otherWrites, []);
  });
}

test('countUp counts the fact beside a price and leaves the price alone in every frame', async () => {
  const text = 'Founding 1,000: Pro for $99 a year';
  const el = fake([text]);
  countUp(h(el));
  assert.match(el.textContent, /\$99 a year$/, 'the start state keeps the price');
  enter(triggers[0]);
  await settle();
  const seen = runOut(el);
  for (const s of seen) assert.match(s, /: Pro for \$99 a year$/, `the price never moves: "${s}"`);
  assert.equal(el.textContent, text);
});

test('countUp keeps the markup around the number: only the text changes, in place', async () => {
  const number = fake(['1,000']);
  const el = fake(['Founding ', number, ' seats']);
  const nodes = [el.childNodes[0], number.childNodes[0], el.childNodes[2]];
  countUp(h(el));
  enter(triggers[0]);
  await settle();
  step(25);
  assert.match(el.textContent, /^Founding [  \d,]{5} seats$/);
  runOut();
  assert.equal(el.textContent, 'Founding 1,000 seats');
  assert.deepEqual([el.childNodes[0], number.childNodes[0], el.childNodes[2]], nodes, 'the same nodes, the same markup');
  assert.equal(el.childNodes[1], number);
});

test('countUp takes its own duration in seconds, after the app’s 300 ms count-up delay', async () => {
  const el = fake(['1,000']);
  countUp(h(el), { duration: 1 });
  enter(triggers[0]);
  await settle();
  step(15); // 240 ms: still waiting
  assert.deepEqual(numbersIn(el.textContent), [0]);
  step(35); // 800 ms: half-way through its second
  const mid = numbersIn(el.textContent)[0];
  assert.ok(mid > 0 && mid < 1000, `counting: ${el.textContent}`);
  step(35); // 1360 ms: done
  assert.equal(el.textContent, '1,000');
  assert.equal(frames.size, 0);
});

test('countUp leaves text with no number alone', () => {
  const el = fake(['Coming with the Cuff']);
  countUp(h(el));
  assert.equal(triggers.length, 0);
  assert.equal(el.textContent, 'Coming with the Cuff');
});

// A pinned story (What the Cuff tracks, Task 19) stacks its steps in one place, so every step's number enters the view
// at once, as the pin arrives; the story itself knows when a step comes in on the scroll, and counts it then.
test('countUp with now: counts at once, on its FrameLoop, even on screen, with no trigger of its own', () => {
  paint = { supported: true, done: true };
  const el = fake(['10 to 14 days'], { top: 300 });
  const dispose = countUp(h(el), { now: true });
  assert.equal(triggers.length, 0, 'no ScrollTrigger: the caller brings it in');
  assert.equal(observers.length, 1, 'its FrameLoop, which runs only while it is on screen');
  assert.deepEqual(numbersIn(el.textContent), [0, 0], `it starts at 0: "${el.textContent}"`);
  const seen = runOut(el);
  assert.equal(el.textContent, '10 to 14 days', 'ends on the written text, exactly');
  assert.ok(seen.some((s) => numbersIn(s).some((n, i) => n > 0 && n < [10, 14][i]!)), 'it counts through the values between');
  for (const s of seen) assert.equal(s.length, '10 to 14 days'.length, `every frame keeps the text's width: "${s}"`);
  assert.equal(frames.size, 0, 'the loop stops');
  dispose();
  assert.equal(el.textContent, '10 to 14 days');
});

test('countUp with now: again from 0 on each call, dispose() puts back the final text, and Reduce Motion leaves it', () => {
  const el = fake(['1 to 2 days']);
  countUp(h(el), { now: true })();
  assert.equal(el.textContent, '1 to 2 days', 'disposed before a frame: the final text');
  countUp(h(el), { now: true });
  assert.deepEqual(numbersIn(el.textContent), [0, 0], 'a second call counts again from 0');
  runOut();
  assert.equal(el.textContent, '1 to 2 days');

  reduced = true;
  styleWrites = [];
  const still = fake(['1 to 2 days']);
  countUp(h(still), { now: true });
  assert.equal(still.textContent, '1 to 2 days');
  assert.equal(observers.length, 2, 'no FrameLoop under Reduce Motion (the two above only)');
  assert.deepEqual([triggers.length, frames.size, styleWrites.length], [0, 0, 0]);
  // A price never counts, now or later.
  reduced = false;
  const price = fake(['$99']);
  countUp(h(price), { now: true });
  assert.equal(price.textContent, '$99');
  assert.equal(frames.size, 0);
});

// ------------------------------------------------------------------------------------------------
// parallax
// ------------------------------------------------------------------------------------------------

test('parallax clamps depth to 0.06', () => {
  assert.equal(MAX_DEPTH, 0.06);
  for (const [depth, y] of [[0.5, 60], [0.06, 60], [0.03, 30], [-1, -60]] as const) {
    const el = fake();
    parallax(h(el), depth);
    const t = triggers.at(-1)!;
    // Mid-page: it rests where its middle meets the middle of the view, half-way from start to end.
    Object.assign(t, { start: 1000, end: 3000, at: 2000 });
    call(t, 'onRefresh');
    t.at = 3000;
    call(t, 'onUpdate');
    assert.equal(el.style.transform, `translate3d(0, ${y}px, 0)`, `depth ${depth}`);
  }
});

test('parallax moves with the scroll by depth, as a transform, from where it is first seen', () => {
  const el = fake();
  parallax(h(el), 0.04);
  const t = triggers[0];
  assert.equal(t.vars.trigger, el);
  assert.equal(t.vars.start, 'top bottom');
  assert.equal(t.vars.end, 'bottom top');

  Object.assign(t, { start: 1000, end: 3000, at: 1000 });
  call(t, 'onRefresh');
  assert.equal(el.style.transform, 'translate3d(0, -40px, 0)', 'entering: it trails above its place');
  t.at = 2000;
  call(t, 'onUpdate');
  assert.equal(el.style.transform, '', 'in the middle of the view: exactly where the page put it');
  t.at = 2500;
  call(t, 'onUpdate');
  assert.equal(el.style.transform, 'translate3d(0, 20px, 0)', 'leaving: it moves on with the scroll');

  call(t, 'onRefreshInit');
  assert.equal(el.style.transform, '', 'ScrollTrigger measures the element where the page put it');

  // On the first screen it rests where the page loads, so nothing jumps when the script starts.
  const hero = fake([], { top: 300 });
  parallax(h(hero), 0.04);
  const th = triggers[1];
  Object.assign(th, { start: -500, end: 900, at: 0 });
  call(th, 'onRefresh');
  assert.equal(hero.style.transform, '');
  th.at = 500;
  call(th, 'onUpdate');
  assert.equal(hero.style.transform, 'translate3d(0, 20px, 0)');
});

test('parallax: out of its range (off screen), a photo keeps its place as a flat 2D translate, with no layer of its own', () => {
  const el = fake();
  parallax(h(el), 0.04);
  const t = triggers[0];
  Object.assign(t, { start: 1000, end: 3000, at: 2500 });
  call(t, 'onRefresh');
  assert.equal(el.style.transform, 'translate3d(0, 20px, 0)', 'on screen: a layer of its own while it moves');
  Object.assign(t, { at: 3000, isActive: false });
  call(t, 'onUpdate');
  assert.equal(el.style.transform, 'translate(0, 40px)', 'past its end: the same place, flat, for the rest of the page');
  Object.assign(t, { at: 2900, isActive: true });
  call(t, 'onUpdate');
  assert.equal(el.style.transform, 'translate3d(0, 36px, 0)', 'back in view: moving again');
});

test('parallax with no depth does nothing', () => {
  parallax(h(fake()), 0);
  parallax(h(fake()), Number.NaN);
  assert.equal(triggers.length, 0);
  assert.deepEqual(styleWrites, []);
});

// ------------------------------------------------------------------------------------------------
// The rules for all three.
// ------------------------------------------------------------------------------------------------

test('only transform and opacity are ever set', async () => {
  // Every path: set up, enter, every frame, refresh, scroll, and dispose (part-way and after).
  const lines = [fake(['One']), fake(['Two'])];
  const facts = [fake(['1,000']), fake(['10 to 14 days'])];
  const photos = [fake(), fake([], { top: 200 })];
  const early = [reveal(lines.map(h)), countUp(h(facts[0])), parallax(h(photos[0]), 0.04)];
  const late = [countUp(h(facts[1])), parallax(h(photos[1]), 0.06)];
  for (const t of triggers) {
    Object.assign(t, { start: 400, end: 1800, at: 900 });
    call(t, 'onRefreshInit');
    call(t, 'onRefresh');
    enter(t);
    call(t, 'onUpdate');
  }
  await settle();
  step(8);
  for (const dispose of early) dispose();
  runOut();
  for (const dispose of late) dispose();

  const props = new Set(styleWrites.map((w) => w.prop));
  assert.ok(props.has('transform') && props.has('opacity'), 'the check saw the kit’s writes');
  assert.deepEqual([...props].filter((p) => p !== 'transform' && p !== 'opacity'), [], 'no other style property');
  assert.deepEqual(otherWrites, [], 'no class, attribute or other property');
});

test('dispose() removes what was registered and leaves the final state', async () => {
  // reveal, before it enters
  const a = fake(['a']);
  const offA = reveal([h(a)]);
  offA();
  assert.equal(triggers[0].killed, true, 'its trigger is killed');
  assert.deepEqual([a.style.opacity, a.style.transform], ['', ''], 'and the line is shown');

  // reveal, part-way
  const b = fake(['b']);
  const offB = reveal([h(b)]);
  enter(triggers[1]);
  await settle();
  step(5);
  assert.ok(frames.size > 0);
  offB();
  assert.equal(triggers[1].killed, true);
  assert.equal(frames.size, 0, 'its loop is stopped');
  assert.ok(observers.every((o) => o.disconnected), 'and its observer let go');
  assert.deepEqual([b.style.opacity, b.style.transform], ['', '']);

  // reveal, entered but disposed before the batch plays
  const c = fake(['c']);
  const offC = reveal([h(c)]);
  enter(triggers[2]);
  offC();
  await settle();
  step(3);
  assert.equal(frames.size, 0, 'a disposed kit starts nothing');
  assert.deepEqual([c.style.opacity, c.style.transform], ['', '']);

  // countUp, part-way
  const fact = fake(['1,000']);
  const offFact = countUp(h(fact));
  enter(triggers[3]);
  await settle();
  step(30);
  assert.notEqual(fact.textContent, '1,000');
  offFact();
  assert.equal(triggers[3].killed, true);
  assert.equal(frames.size, 0);
  assert.equal(fact.textContent, '1,000', 'the written number is back');

  // parallax, moved
  const photo = fake();
  const offPhoto = parallax(h(photo), 0.05);
  const tp = triggers[4];
  Object.assign(tp, { start: 1000, end: 3000, at: 2600 });
  call(tp, 'onRefresh');
  assert.notEqual(photo.style.transform, '');
  offPhoto();
  assert.equal(tp.killed, true);
  assert.equal(photo.style.transform, '', 'back where the page put it');

  // Twice is fine, and nothing comes back.
  for (const dispose of [offA, offB, offC, offFact, offPhoto]) dispose();
  const writes = styleWrites.length;
  step(5);
  assert.equal(styleWrites.length, writes);
});

test('with JavaScript off nothing is hidden: the HTML is the final state, and only a call to the kit changes it', async () => {
  // The kit can only hide something with an inline style it writes when called: no class, attribute, stylesheet or
  // other style property that CSS could start hidden.
  const code = withoutComments(KIT);
  for (const banned of [
    /\.(classList|className|setAttribute|toggleAttribute|innerHTML|outerHTML|textContent|hidden|cssText|setProperty)\b/,
    /insertRule|adoptedStyleSheets|createElement|attachShadow/,
    /\.style\.(?!transform\b|opacity\b)\w+/,
  ]) assert.doesNotMatch(code, banned, `${KIT} must not use ${banned}`);

  // Importing it does nothing to the page: its top level only imports, declares, exports and registers the plugin.
  for (const statement of codeOf(KIT).statements) {
    if (!ts.isExpressionStatement(statement)) continue;
    assert.equal(statement.getText(), 'gsap.registerPlugin(ScrollTrigger);', `${KIT} runs this on import: ${statement.getText()}`);
  }

  // The final values come from the HTML: a number counts to the text already there, and every element ends as written.
  const line = fake(['A line']);
  const fact = fake(['10 to 14 days']);
  assert.deepEqual(styleWrites, []);
  const off = [reveal([h(line)]), countUp(h(fact))];
  assert.equal(line.style.opacity, '0', 'the script, not CSS, sets the start state');
  triggers.forEach(enter);
  await settle();
  runOut();
  assert.deepEqual([line.style.opacity, line.style.transform, fact.textContent], ['', '', '10 to 14 days']);
  for (const dispose of off) dispose();
});

test('the kit runs on ScrollTrigger, the site’s lenis and FrameLoop, and no other clock or scroll source', () => {
  const code = withoutComments(KIT);
  assert.match(code, /from ["']gsap\/ScrollTrigger["']/);
  assert.match(code, /ScrollTrigger\.create\(/);
  assert.match(code, /new FrameLoop\(/);
  assert.match(code, /from ["']\.\.\/scripts\/smooth\.ts["']/, 'the site’s lenis, kept in step with ScrollTrigger');
  assert.match(code, /startSmoothScroll\(\)/);
  for (const banned of [
    /requestAnimationFrame|setTimeout|setInterval/,
    /addEventListener\(\s*["'](scroll|wheel|resize)/,
    /new Lenis|from ["']lenis["']/,
    /\.animate\(/,
    /gsap\.(to|from|fromTo|set|timeline|quickSetter|quickTo)\(/,
  ]) assert.doesNotMatch(code, banned, `${KIT} must not use ${banned}`);
});
