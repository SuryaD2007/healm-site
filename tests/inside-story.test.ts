// The inside story (homepage v4, Task 5; docs/superpowers/plans/2026-12-14-homepage-v4.md): the Cuff opens as you
// scroll and its four parts are named in turn. Checked here:
//   1. The words: the four labels in the owner's order and in plain words, each with a one-line caption in wellness
//      words (src/lib/inside-story.ts).
//   2. pinStory (src/lib/scroll-story.ts), which Tasks 6, 10 and 18 reuse: Reduce Motion, no WebGL, a low-power
//      phone or a short window get no pin, the final state and all steps at once; otherwise one pin through gsap
//      ScrollTrigger, shorter on phones, that reports its progress and shows each step in turn.
//   3. The opened still: the Cuff module (Task 3) has a still of the Cuff opened, and a stage's still follows open(t).
//   4. The built page: the four labels in order, all visible with no JavaScript, inside a labelled data-future
//      section, with the opened still.
//
// No browser here: matchMedia, the window's size, the WebGL probe, requestIdleCallback and ScrollTrigger are stubs.
import { afterEach, beforeEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { INSIDE_PARTS, OPEN_BY, STORY_LEAD, markedPart, openAt } from '../src/lib/inside-story.ts';
import { buildCuff } from '../src/lib/cuff3d/model.ts';
import { pinLength, pinStory, stepAt, storyMode, type StoryState } from '../src/lib/scroll-story.ts';
import { STILLS, stillFor } from '../src/lib/cuff3d/options.ts';
import { startCuffStage, type ClientDeps } from '../src/lib/cuff3d/client.ts';
import { MEDICAL_CLAIMS, NON_WELLNESS, checkPage, decodeEntities, extractPage } from '../src/lib/words.ts';
import { checkFuture } from '../src/lib/future.ts';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = (p: string) => readFileSync(root + p, 'utf8');

const NAMES = ['Heart and oxygen sensor', 'Temperature sensor', 'Main chip', 'Battery'];

// ---------------------------------------------------------------------------------------------------------------
// 1. The words
// ---------------------------------------------------------------------------------------------------------------
test('the four labels, in the owner order and in plain words', () => {
  assert.deepEqual(
    INSIDE_PARTS.map((p) => p.name),
    NAMES,
  );
});

/** Words a wellness caption never uses: a diagnosis, a condition, or a claim that the Cuff finds one. */
const NOT_WELLNESS = /\b(?:detects?|detecting|diagnos\w*|abnormal\w*|sick|disease|illness|conditions?|symptoms?|treat\w*|cures?|medical)\b/i;

test('each label has a one-line caption in wellness words', () => {
  for (const { name, caption } of INSIDE_PARTS) {
    assert.ok(caption.trim() === caption && caption.length > 0, `${name}: a caption`);
    assert.ok(!/\n/.test(caption), `${name}: one line`);
    assert.ok(caption.length <= 60, `${name}: "${caption}" is ${caption.length} characters; one short line is 60 at most`);
    assert.equal(caption.match(/[.!?](?:\s|$)/g)?.length, 1, `${name}: one sentence, ending with a full stop`);
    assert.match(caption, /^[A-Z0-9]/, `${name}: sentence case`);
    assert.ok(!NOT_WELLNESS.test(caption), `${name}: "${caption}" is not wellness wording`);
    for (const re of [...MEDICAL_CLAIMS, ...NON_WELLNESS]) {
      re.lastIndex = 0;
      assert.ok(!re.test(caption), `${name}: "${caption}" matches ${re}`);
    }
  }
});

test('each label names a part of the model, so the live Cuff can point at it', () => {
  const model = buildCuff({ finish: 'gold', size: 'pro' });
  for (const { name, mesh } of INSIDE_PARTS) {
    assert.ok(model.root.getObjectByName(mesh), `"${name}": the model has a mesh named "${mesh}"`);
  }
  model.dispose();
});

test('the marker: on the named part only while pinned, the live Cuff is drawing, and a label is in view', () => {
  assert.equal(markedPart(-1, true, true), null, 'the lead: the Cuff is still opening');
  assert.equal(markedPart(0, true, true), 'sensor');
  assert.equal(markedPart(2, true, true), 'chip');
  assert.equal(markedPart(3, true, true), 'battery');
  assert.equal(markedPart(2, false, true), null, 'no pin: all four labels at once, so no one part is marked');
  assert.equal(markedPart(2, true, false), null, 'the still is showing: there is nothing to measure');
  assert.equal(markedPart(9, true, true), null);
});

test('the Cuff is open before the first label comes, and the story ends on all four', () => {
  assert.equal(openAt(0), 0);
  assert.equal(openAt(1), 1);
  for (let p = 0; p < 1; p += 0.05) assert.ok(openAt(p + 0.05) >= openAt(p), 'opens as you scroll down, never closes');
  // The lid is off (the model lifts it by 0.45) when the first label shows, and the parts are fully apart by the next.
  assert.ok(openAt(STORY_LEAD) >= 0.45, `open(${openAt(STORY_LEAD)}) when the first label comes`);
  assert.ok(OPEN_BY <= STORY_LEAD + (1 - STORY_LEAD) / INSIDE_PARTS.length, 'fully open by the second label');
  assert.equal(openAt(OPEN_BY), 1);
});

// ---------------------------------------------------------------------------------------------------------------
// 2. pinStory: the stubs
// ---------------------------------------------------------------------------------------------------------------
interface FakeEl {
  dataset: Record<string, string>;
  style: Record<string, string>;
  /** Every write to dataset or style: "story=pinned", "storyStep=next", "-storyStep" for a delete. */
  writes: string[];
  rect: { top: number; bottom: number };
  getBoundingClientRect(): { top: number; bottom: number; left: number; right: number; width: number; height: number };
}
function fakeEl(): FakeEl {
  const writes: string[] = [];
  const record = (t: Record<string, string>) =>
    new Proxy(t, {
      set(o, k, v) {
        writes.push(`${String(k)}=${String(v)}`);
        o[String(k)] = String(v);
        return true;
      },
      deleteProperty(o, k) {
        if (String(k) in o) writes.push(`-${String(k)}`);
        delete o[String(k)];
        return true;
      },
    });
  const el: FakeEl = {
    dataset: record({}),
    style: record({}),
    writes,
    rect: { top: 2000, bottom: 2700 },
    getBoundingClientRect: () => ({ ...el.rect, left: 0, right: 390, width: 390, height: el.rect.bottom - el.rect.top }),
  };
  return el;
}
const asEl = (f: FakeEl) => f as unknown as HTMLElement;

type Vars = Parameters<typeof ScrollTrigger.create>[0];
interface FakeTrigger {
  vars: Vars;
  killed: boolean;
  start: number;
  end: number;
  progress: number;
  kill(): void;
}
let triggers: FakeTrigger[] = [];
let refreshed = 0;
let scrolledBy: number[] = [];

let reduced = false;
let webgl = true;
let cores = 8;
let view = { width: 390, height: 664 };

const saved = new Map<string, PropertyDescriptor | undefined>();
function stubGlobal(name: string, value: unknown) {
  if (!saved.has(name)) saved.set(name, Object.getOwnPropertyDescriptor(globalThis, name));
  Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
}

beforeEach(() => {
  triggers = [];
  refreshed = 0;
  scrolledBy = [];
  reduced = false;
  webgl = true;
  cores = 8;
  view = { width: 390, height: 664 };

  stubGlobal('matchMedia', (query: string) => ({ matches: query === '(prefers-reduced-motion: reduce)' ? reduced : false }));
  stubGlobal('requestIdleCallback', (fn: () => void) => {
    fn();
    return 1;
  });
  // A page that has painted: afterPaint (src/lib/idle.ts) waits for the first contentful paint before the idle wait.
  stubGlobal(
    'PerformanceObserver',
    class {
      static supportedEntryTypes = ['paint'];
      cb: (list: { getEntriesByName(n: string): unknown[] }) => void;
      constructor(cb: (list: { getEntriesByName(n: string): unknown[] }) => void) {
        this.cb = cb;
      }
      observe() {
        this.cb({ getEntriesByName: () => [{ name: 'first-contentful-paint' }] });
      }
      disconnect() {}
    },
  );
  stubGlobal('scrollBy', (_x: number, y: number) => scrolledBy.push(y));
  Object.defineProperty(globalThis, 'innerWidth', { get: () => view.width, configurable: true });
  Object.defineProperty(globalThis, 'innerHeight', { get: () => view.height, configurable: true });
  if (!saved.has('innerWidth')) saved.set('innerWidth', undefined);
  if (!saved.has('innerHeight')) saved.set('innerHeight', undefined);
  stubGlobal('navigator', { get hardwareConcurrency() { return cores; } });
  // A new document each test: the WebGL probe asks once per document.
  stubGlobal('document', {
    createElement: () => ({
      getContext: () => (webgl ? { getExtension: () => ({ loseContext() {} }) } : null),
    }),
  });

  mock.method(ScrollTrigger, 'create', (vars: Vars) => {
    const t: FakeTrigger = { vars, killed: false, start: 1000, end: 1000, progress: 0, kill() { this.killed = true; } };
    const end = typeof vars.end === 'function' ? vars.end(t as never) : vars.end;
    t.end = t.start + Number(String(end).replace('+=', ''));
    triggers.push(t);
    return t;
  });
  mock.method(ScrollTrigger, 'refresh', () => {
    refreshed += 1;
    for (const t of triggers) (t.vars.onRefresh as ((s: unknown) => void) | undefined)?.(t);
  });
  mock.method(ScrollTrigger, 'sort', () => []);
});

afterEach(() => {
  mock.restoreAll();
  for (const [name, original] of saved) {
    if (original) Object.defineProperty(globalThis, name, original);
    else delete (globalThis as Record<string, unknown>)[name];
  }
  saved.clear();
});

/** Moves the fake page so the trigger reports `p`, as ScrollTrigger does on a scroll. */
function scrollTo(t: FakeTrigger, p: number) {
  t.progress = p;
  (t.vars.onUpdate as (s: unknown) => void)(t);
}

function story(n = 4, options: Parameters<typeof pinStory>[3] = {}) {
  const section = fakeEl();
  const steps = Array.from({ length: n }, () => fakeEl());
  const seen: StoryState[] = [];
  const handle = pinStory(asEl(section), steps.map(asEl), (s) => seen.push({ ...s }), options);
  return { section, steps, seen, handle };
}
const states = (steps: FakeEl[]) => steps.map((s) => s.dataset.storyStep ?? '');

// ---------------------------------------------------------------------------------------------------------------
// 2. pinStory: no pin where motion isn't welcome or the 3D can't run
// ---------------------------------------------------------------------------------------------------------------
test('storyMode: a pin only with motion, a tall enough window and, when asked, the live 3D', () => {
  const ok = { reducedMotion: false, webgl: true, lowPower: false, height: 664 };
  assert.equal(storyMode(ok, true), 'pinned');
  assert.equal(storyMode({ ...ok, reducedMotion: true }, true), 'static', 'Reduce Motion: no pin');
  assert.equal(storyMode({ ...ok, reducedMotion: true }, false), 'static', 'Reduce Motion: no pin, 3D or not');
  assert.equal(storyMode({ ...ok, webgl: false }, true), 'static', 'no WebGL: no pin');
  assert.equal(storyMode({ ...ok, lowPower: true }, true), 'static', 'a low-power phone keeps the still: no pin');
  assert.equal(storyMode({ ...ok, webgl: false }, false), 'pinned', 'WebGL matters only to a story with 3D');
  assert.equal(storyMode({ ...ok, height: 420 }, false), 'static', 'a phone on its side has no room for a pin');
  assert.equal(storyMode({ ...ok, height: 550 }, true), 'pinned', 'the smallest phone page (about 550 px) pins');
});

test('Reduce Motion: no pin, no ScrollTrigger, the final state and every step at once', async () => {
  reduced = true;
  const { section, steps, seen, handle } = story(4, { needs3d: true, lead: STORY_LEAD });
  assert.equal(handle.mode, 'static');
  await handle.ready;
  assert.equal(triggers.length, 0, 'no ScrollTrigger: no pin and no scrub');
  assert.equal(refreshed, 0);
  assert.equal(section.dataset.story, 'static');
  assert.deepEqual(states(steps), ['', '', '', ''], 'no step is hidden');
  assert.deepEqual(seen, [{ progress: 1, step: 3, local: 1 }], 'one call, with the final state: the Cuff opened');
  for (const el of [section, ...steps]) assert.deepEqual(el.style, {}, 'no inline style');
});

test('no WebGL, or a low-power phone: no pin, the opened still and all four labels', async () => {
  for (const setup of [() => (webgl = false), () => (cores = 2)]) {
    triggers = [];
    webgl = true;
    cores = 8;
    stubGlobal('document', { createElement: () => ({ getContext: () => (webgl ? {} : null) }) });
    setup();
    const { section, steps, seen, handle } = story(4, { needs3d: true });
    await handle.ready;
    assert.equal(handle.mode, 'static');
    assert.equal(triggers.length, 0);
    assert.equal(section.dataset.story, 'static');
    assert.deepEqual(states(steps), ['', '', '', '']);
    assert.deepEqual(seen.at(-1), { progress: 1, step: 3, local: 1 });
  }
});

// ---------------------------------------------------------------------------------------------------------------
// 2. pinStory: the pin
// ---------------------------------------------------------------------------------------------------------------
test('the pin: one ScrollTrigger pins the section from the top of the view, and lenis smooths the scroll', async () => {
  const { section, handle } = story(4, { needs3d: true, lead: STORY_LEAD });
  assert.equal(handle.mode, 'pinned');
  await handle.ready;
  assert.equal(triggers.length, 1);
  const { vars } = triggers[0]!;
  assert.equal(vars.trigger, section);
  assert.equal(vars.pin, true);
  assert.equal(vars.start, 'top top');
  assert.equal(typeof vars.end, 'function', 'measured again on every refresh (a turned phone)');
  assert.equal(vars.invalidateOnRefresh, true);
  assert.equal(section.dataset.story, 'pinned');
  assert.ok(refreshed >= 1, 'measured once the pin is in place');
  const source = read('src/lib/scroll-story.ts');
  assert.match(source, /import\(['"]gsap\/ScrollTrigger['"]\)/, 'gsap loads lazily, so it stays out of the first-load JavaScript');
  assert.match(source, /startSmoothScroll\(\)/, 'the site lenis smooths the scroll with a mouse or trackpad');
});

test('the pin is shorter on a phone, and fits the smallest phone page', () => {
  const phone = pinLength(4, STORY_LEAD, 375, 550);
  const tall = pinLength(4, STORY_LEAD, 390, 750);
  const wide = pinLength(4, STORY_LEAD, 1440, 900);
  assert.ok(phone / 550 < wide / 900, 'fewer screens of scrolling on a phone');
  assert.ok(phone / 550 <= 2.5 && tall / 750 <= 2.5, `a phone pin is ${(phone / 550).toFixed(2)} screens`);
  assert.ok(phone / 4 >= 0.3 * 550, 'each step still holds for a third of a screen');
  assert.ok(wide / 900 <= 3.5, `a desktop pin is ${(wide / 900).toFixed(2)} screens`);
  assert.equal(pinLength(4, 0, 1440, 900) < wide, true, 'the lead adds to the pin, it does not squeeze the steps');
});

test('stepAt: the lead, then each step in turn, the last one held to the end', () => {
  assert.deepEqual(stepAt(0, 4, 0.2), { step: -1, local: 0 });
  assert.deepEqual(stepAt(0.1, 4, 0.2), { step: -1, local: 0.5 });
  assert.deepEqual(stepAt(0.2, 4, 0.2), { step: 0, local: 0 });
  assert.deepEqual(stepAt(0.5, 4, 0.2), { step: 1, local: 0.5 });
  assert.deepEqual(stepAt(1, 4, 0.2), { step: 3, local: 1 });
  assert.deepEqual(stepAt(0, 3), { step: 0, local: 0 }, 'no lead: the first step is there from the start');
  assert.deepEqual(stepAt(Number.NaN, 3), { step: 0, local: 0 });
  let last = -2;
  for (let p = 0; p <= 1; p += 0.01) {
    const { step } = stepAt(p, 4, 0.2);
    assert.ok(step === last || step === last + 1 || last === -2, 'one step at a time, never skipping back');
    last = step;
  }
});

test('each step in turn: past, current and next, and the progress for open(t)', async () => {
  const { steps, seen, handle } = story(4, { needs3d: true, lead: 0.2 });
  await handle.ready;
  const t = triggers[0]!;
  assert.deepEqual(states(steps), ['next', 'next', 'next', 'next'], 'before the first step');
  scrollTo(t, 0.1);
  assert.deepEqual(states(steps), ['next', 'next', 'next', 'next']);
  scrollTo(t, 0.25);
  assert.deepEqual(states(steps), ['current', 'next', 'next', 'next']);
  scrollTo(t, 0.5);
  assert.deepEqual(states(steps), ['past', 'current', 'next', 'next']);
  scrollTo(t, 1);
  assert.deepEqual(states(steps), ['past', 'past', 'past', 'current']);
  scrollTo(t, 0.3);
  assert.deepEqual(states(steps), ['current', 'next', 'next', 'next'], 'scrolling back up hides them again');
  assert.deepEqual(seen.slice(-3).map((s) => s.progress), [0.5, 1, 0.3], 'every scroll reports its progress');
  assert.equal(seen.at(-1)!.step, 0);

  // Writes only when the step changes, never on every frame.
  const before = steps.reduce((n, s) => n + s.writes.length, 0);
  scrollTo(t, 0.31);
  scrollTo(t, 0.32);
  assert.equal(steps.reduce((n, s) => n + s.writes.length, 0), before);
});

test('the pin sets no inline style: CSS fades the steps, transform and opacity only', async () => {
  const { section, steps, handle } = story(4, { lead: 0.2 });
  await handle.ready;
  for (const p of [0, 0.3, 0.6, 1]) scrollTo(triggers[0]!, p);
  for (const el of [section, ...steps]) assert.deepEqual(el.style, {});
  const css = (read('src/components/home/InsideStory.astro').match(/<style>([\s\S]*?)<\/style>/)?.[1] ?? '')
    .replace(/\/\*[\s\S]*?\*\//g, '');
  const moved = [...css.matchAll(/transition(?:-property)?\s*:\s*([^;}]+)/g)].flatMap((m) =>
    m[1]!.split(',').map((part) => part.trim().split(/\s+/)[0]!),
  );
  assert.ok(moved.length, 'the steps fade');
  assert.deepEqual([...new Set(moved)].filter((p) => p !== 'opacity' && p !== 'transform'), []);
  assert.match(css, /@media \(prefers-reduced-motion: no-preference\)/, 'the fades run only when motion is welcome');
});

test('dispose: the trigger goes and the story is left in its final state', async () => {
  const { section, steps, seen, handle } = story(3, { lead: 0.2 });
  await handle.ready;
  scrollTo(triggers[0]!, 0.3);
  handle.dispose();
  assert.equal(triggers[0]!.killed, true);
  assert.deepEqual(states(steps), ['', '', '']);
  assert.equal(section.dataset.story, 'static');
  assert.deepEqual(seen.at(-1), { progress: 1, step: 2, local: 1 });
});

test('a visitor already below the story when the pin starts keeps their place', async () => {
  const { section, handle } = story(4, { lead: 0.2 });
  section.rect = { top: -3000, bottom: -2200 };
  await handle.ready;
  const t = triggers[0]!;
  assert.deepEqual(scrolledBy, [t.end - t.start], 'the page moves down by the room the pin adds above');
  const second = story(4, { lead: 0.2 });
  await second.handle.ready;
  assert.equal(scrolledBy.length, 1, 'a visitor above the story is not moved');
});

test('a visitor below a story whose list is taller than its pin keeps their place too', async () => {
  // What the Cuff tracks (Task 18) and the Sick Warning story: without the pin each step is a row with its picture,
  // far taller than the one screen the pin holds, so the page above the visitor shrinks as well as gaining the pin.
  const { section, handle } = story(14, {});
  const tall = { top: -3000, bottom: -600, left: 0, right: 390, width: 390, height: 2400 };
  const pinnedHeight = 664;
  section.getBoundingClientRect = () =>
    section.dataset.story === 'pinned' ? { ...tall, bottom: tall.top + pinnedHeight, height: pinnedHeight } : tall;
  await handle.ready;
  const t = triggers[0]!;
  assert.deepEqual(scrolledBy, [t.end - t.start + (pinnedHeight - tall.height)], 'moved by the pin, less what the section lost');
});

// ---------------------------------------------------------------------------------------------------------------
// 3. The opened still
// ---------------------------------------------------------------------------------------------------------------
test('the Cuff module has an opened still, and stillFor picks it for an opened front view', () => {
  const opened = STILLS.filter((s) => 'open' in s && s.open === 1);
  assert.equal(opened.length, 1, 'one opened still');
  const [still] = opened;
  assert.equal(still!.view, 'front');
  assert.ok(existsSync(`${root}src/assets/cuff/still-${still!.key}.png`), `src/assets/cuff/still-${still!.key}.png`);
  assert.equal(stillFor('gold', 'pro', 'front', 1), still!.key);
  assert.equal(stillFor('silver', 'max', 'front', 1), still!.key, 'the one opened still, whatever the finish');
  assert.equal(stillFor('gold', 'pro', 'front', 0), 'gold', 'closed: the front still, as before');
  assert.equal(stillFor('gold', 'pro', 'front'), 'gold');
  assert.equal(stillFor('gold', 'pro', 'inside', 1), 'gold-inside', 'only the front view opens');
});

test('a stage swaps its still as it opens and closes, once each way', async () => {
  const shown: string[] = [];
  const deps: ClientDeps = {
    reducedMotion: () => false,
    webgl: () => false,
    lowPower: () => false,
    observe: () => () => {},
    idle: () => {},
    rest: (fn) => fn(),
    loadStage: () => Promise.reject(new Error('not here')),
    showStill: (key) => shown.push(key),
  };
  const el = { dataset: {} as Record<string, string> } as unknown as HTMLElement;
  const control = startCuffStage(el, { finish: 'gold', size: 'pro', view: 'front', turn: false }, deps);
  control.open(1);
  control.open(0.8);
  control.open(0.6);
  assert.deepEqual(shown, [stillFor('gold', 'pro', 'front', 1)], 'the opened still, once');
  control.open(0.2);
  control.open(0);
  assert.deepEqual(shown, [stillFor('gold', 'pro', 'front', 1), 'gold'], 'back to the closed still, once');
  control.dispose();
});

test('a Cuff stage survives the pin moving it: it is disposed only when it stays out of the page', () => {
  // ScrollTrigger wraps a pinned section in its spacer, which takes the stage out of the page and puts it back in
  // the same task. Disposing at once would drop the live Cuff and resolve its `ready` with null.
  const element = read('src/scripts/cuff-stage.ts');
  const disconnected = element.match(/disconnectedCallback\(\)\s*\{([\s\S]*?)\n  \}/)?.[1] ?? '';
  assert.match(disconnected, /queueMicrotask\(/, 'waits a microtask before deciding');
  assert.match(disconnected, /if \(this\.isConnected\) return;/, 'a moved stage keeps its live Cuff');
  assert.match(disconnected, /this\.control\?\.dispose\(\)/, 'a removed stage is still disposed');
});

test('the inside story stage starts opened, so with no JavaScript it shows the opened still', () => {
  const component = read('src/components/home/InsideStory.astro');
  assert.match(component, /<CuffStage\b[^>]*\sopen\b/, 'the stage is opened');
  assert.match(component, /pinStory\(/, 'the story is pinned through pinStory');
  assert.match(component, /needs3d:\s*true/, 'no WebGL: no pin');
  assert.match(component, /\bopen(?:\?\.)?\(openAt\(/, 'the scroll drives open(t)');
  assert.match(component, /markedPart\(/, 'the named part is marked on the live Cuff');
  assert.match(component, /\.anchor\(/, "through the Cuff module's anchor()");
  const stage = read('src/components/home/CuffStage.astro');
  assert.match(stage, /data-open=/, 'the stage tells its script it starts opened');
});

// ---------------------------------------------------------------------------------------------------------------
// 4. The built page
// ---------------------------------------------------------------------------------------------------------------
// The built-page tests need a build newer than every source and fail without one: run npm run build first (no skip,
// tests/no-skip.test.ts).
const built = `${root}dist/index.html`;
const newest = (dir: string): number =>
  Math.max(
    ...readdirSync(dir, { recursive: true, withFileTypes: true })
      .filter((e) => e.isFile())
      .map((e) => statSync(`${e.parentPath}/${e.name}`).mtimeMs),
  );
const fresh = existsSync(built) && statSync(built).mtimeMs >= newest(`${root}src`);
const needBuild = (): void => assert.ok(fresh, 'no build newer than the sources: run npm run build first');

/** The inside story's HTML on the built home page: from its data-home root to the next section's. */
function insideSection(html: string): string {
  const start = html.search(/<[a-z]+[^>]*\sdata-home="InsideStory"/);
  assert.ok(start >= 0, 'the inside story is on the built home page');
  const next = html.slice(start + 1).search(/<[a-z]+[^>]*\sdata-home="/);
  return html.slice(start, next < 0 ? undefined : start + 1 + next);
}
const textOf = (html: string) =>
  decodeEntities(html.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();

test('built: the four labels in order, each with its caption', () => {
  needBuild();
  const html = insideSection(readFileSync(built, 'utf8'));
  // As it reads on screen: the counted fact's screen-reader copy (tests/motion-pass.test.ts) is left out, and its
  // inline span joins the words around it.
  const text = textOf(html.replace(/<span\b[^>]*\sclass="sr-only"[^>]*>[^<]*<\/span>/g, '').replace(/<\/?span\b[^>]*>/g, ''));
  let from = 0;
  for (const { name, caption } of INSIDE_PARTS) {
    const at = text.indexOf(name, from);
    assert.ok(at >= from, `"${name}" comes after the one before it`);
    const after = text.indexOf(caption.replace(/\s+/g, ' '), at);
    assert.ok(after > at, `"${caption}" follows "${name}"`);
    from = after;
  }
  assert.deepEqual(
    [...html.matchAll(/<h3\b[^>]*>([\s\S]*?)<\/h3>/g)].map((m) => textOf(m[1]!)),
    NAMES,
    'each label is a heading, so the parts are a list a screen reader can jump through',
  );
});

test('built: with no JavaScript every label is visible and the still is the opened one', () => {
  needBuild();
  const html = insideSection(readFileSync(built, 'utf8'));
  for (const tag of html.match(/<[a-z][^>]*>/g) ?? []) {
    assert.ok(!/\shidden\b|style="[^"]*opacity:\s*0|data-story-step=/.test(tag), `nothing starts hidden: ${tag}`);
  }
  const opened = STILLS.find((s) => 'open' in s)!.key;
  assert.match(html, new RegExp(`<img\\b[^>]*\\sdata-key="${opened}"`), 'the opened still');
  assert.match(html, /data-open="1"/);
});

test('built: a labelled data-future section, wellness words, no competitor names', () => {
  needBuild();
  const page = readFileSync(built, 'utf8');
  const html = insideSection(page);
  assert.match(html.slice(0, html.indexOf('>') + 1), /\sdata-future\b/, 'the section is marked data-future');
  assert.ok(textOf(html).includes('Coming 2027. Renders are concept designs.'), 'the concept label, in the owner words');
  assert.ok(textOf(html).includes('Concept design'), 'the still carries its note');
  assert.deepEqual(checkFuture(html), []);
  const words = extractPage(`<html><body><main>${html}</main></body></html>`);
  assert.deepEqual(checkPage('index.html', { ...words, footerText: null }), []);
});
