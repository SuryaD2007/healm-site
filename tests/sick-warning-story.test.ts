// The Sick Warning story (homepage v4, Task 6; docs/superpowers/plans/2026-12-14-homepage-v4.md): four steps, from a
// quiet change at 1 AM to a doctor video visit, told as you scroll. Checked here:
//   1. The words (src/lib/sick-warning.ts): the four steps in the owner's order, each with one line in wellness words;
//      no "sick", no "abnormal", no condition named as the reader's, no price, no fake proof; example numbers labelled
//      "Example numbers"; an emergency line that says to call 911.
//   2. The story: the section runs through Task 5's pinStory (src/lib/scroll-story.ts) with its own options. Reduce
//      Motion, no WebGL or a low-power phone get no pin and no scrub, only the four steps as a static list; the CSS
//      moves only opacity and transform, only when motion is welcome, and hides nothing outside the pin.
//   3. The built page: the four steps in order, every one visible with no JavaScript, inside a data-future section
//      labelled "Coming 2027", and the words check passes.
//
// No browser here: matchMedia, the window's size, the WebGL probe, requestIdleCallback and ScrollTrigger are stubs,
// as in tests/inside-story.test.ts.
import { afterEach, beforeEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import * as story from '../src/lib/sick-warning.ts';
import { EMERGENCY_LINE, EXAMPLE, LABEL, NIGHT, NOTE, NOTICED_AT, STEPS, STORY_OPTIONS } from '../src/lib/sick-warning.ts';
import { pinStory, type StoryState } from '../src/lib/scroll-story.ts';
import { checkPage, decodeEntities, extractPage } from '../src/lib/words.ts';
import { checkFuture } from '../src/lib/future.ts';
import { findPrices } from '../src/lib/prices.ts';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = (p: string) => readFileSync(root + p, 'utf8');
const COMPONENT = 'src/components/home/SickWarningStory.astro';

/** The owner's four steps, in order (the plan, Task 6). */
const NAMES = ['1 AM', 'Morning', 'A care plan', 'A doctor video visit in one tap'];

/** Words this section never uses: "sick" in any form, a diagnosis, a condition, or a claim that the Cuff finds one. */
const NOT_WELLNESS =
  /\b(?:sick\w*|abnormal\w*|detects?|detecting|diagnos\w*|disease|illness|infections?|conditions?|symptoms?|treat(?:s|ing)?|cures?|flu|virus|covid)\b/i;

/** Every string the module exports, at any depth: every word the section can show or read out. */
function stringsOf(value: unknown, out: string[] = []): string[] {
  if (typeof value === 'string') out.push(value);
  else if (Array.isArray(value)) for (const v of value) stringsOf(v, out);
  else if (value && typeof value === 'object') for (const v of Object.values(value)) stringsOf(v, out);
  return out;
}
const ALL_WORDS = stringsOf({ ...story });

// ---------------------------------------------------------------------------------------------------------------
// 1. The words
// ---------------------------------------------------------------------------------------------------------------
test('the four steps, in the owner order', () => {
  assert.deepEqual(
    STEPS.map((s) => s.name),
    NAMES,
  );
});

test('1 AM: the Cuff notices breathing and resting heart rate drifting from your normal', () => {
  const { line } = STEPS[0]!;
  assert.match(line, /\bthe Cuff notices\b/);
  assert.match(line, /\bbreathing\b/);
  assert.match(line, /\bresting heart rate\b/);
  assert.match(line, /\bdrifting from your normal\b/);
});

test('Morning: a calm alert explains why, with your own numbers', () => {
  const { line } = STEPS[1]!;
  assert.match(line, /^A calm alert\b/);
  assert.match(line, /\bexplains\b[^.]*\bwhy\b/);
  assert.match(line, /\bwith your own numbers\b/);
});

test('a care plan, then a doctor video visit in one tap, from the plan', () => {
  assert.match(STEPS[2]!.line, /\bplan\b/);
  assert.match(STEPS[3]!.line, /\bvideo visit\b/);
  assert.match(STEPS[3]!.line, /\bplan\b/, 'the visit starts from the plan: one tap away');
});

test('each step has one line: one sentence, sentence case, short enough for a phone', () => {
  for (const { name, line, picture } of STEPS) {
    assert.ok(line.trim() === line && line.length > 0, `${name}: a line`);
    assert.equal(line.match(/[.!?](?:\s|$)/g)?.length, 1, `${name}: "${line}" is one sentence`);
    assert.match(line, /^[A-Z0-9]/, `${name}: sentence case`);
    assert.ok(line.length <= 100, `${name}: "${line}" is ${line.length} characters; 100 at most`);
    assert.ok(picture.length > 0, `${name}: its picture is described for a screen reader`);
  }
});

test('every word in the section: wellness words, never "sick" or "abnormal", no condition named as the reader', () => {
  assert.ok(ALL_WORDS.length >= 20, `found ${ALL_WORDS.length} strings: the module holds every word the section shows`);
  // The disclaimer may say what Healm is not: "not diagnosis or treatment".
  for (const s of ALL_WORDS) {
    assert.ok(!NOT_WELLNESS.test(s.replace(/\bnot diagnosis or treatment\b/g, '')), `"${s}" is not wellness wording`);
  }
  // The site's own words check, on every string at once: medical claims, wellness wording, fake proof, retired
  // wording, emoji and competitor names.
  assert.deepEqual(checkPage('index.html', { text: ALL_WORDS.join(' \n '), attributes: [], footerText: null }), []);
});

test('no price anywhere: video visits have no price yet', () => {
  for (const s of ALL_WORDS) {
    assert.deepEqual(findPrices(s), [], `"${s}" shows an amount`);
    assert.ok(!/[$₹€£]|\bfree\b|\bcosts?\b|\bprice/i.test(s), `"${s}" talks about money`);
  }
});

test('no fake users, reviews or counts', () => {
  for (const s of ALL_WORDS) {
    assert.ok(!/\b(?:users?|members?|customers?|reviews?|ratings?|testimonials?|people)\b/i.test(s), `"${s}" reads as proof`);
  }
});

test('the emergency line says to call 911, and that Healm gives information and is not a doctor', () => {
  assert.match(EMERGENCY_LINE, /\bcall 911\b/i);
  assert.match(EMERGENCY_LINE, /\bchest pain\b|\btrouble breathing\b/, 'names when, so nobody waits for an alert');
  assert.match(EMERGENCY_LINE, /\bnot (?:a )?diagnosis or treatment\b/);
  assert.match(EMERGENCY_LINE, /\bis(?:n’t|n't| not) a doctor\b/);
});

test('the section label says Coming 2027: the Cuff and video visits are not launched', () => {
  assert.match(LABEL, /^Coming 2027\b/);
});

test('example numbers: every picture with them is labelled "Example numbers"', () => {
  assert.match(NOTE, /^Example numbers\b/);
  for (const m of [EXAMPLE.breathing, EXAMPLE.heart]) {
    assert.ok(Number.isInteger(m.last) && m.normal.every(Number.isInteger), `${m.name}: whole numbers`);
    assert.ok(m.normal[0] < m.normal[1], `${m.name}: a range`);
    assert.ok(m.last > m.normal[1], `${m.name}: last night is above your normal`);
  }
});

test('the night chart is fixed (never random) and leaves its normal band at 1 AM', () => {
  const component = read(COMPONENT);
  assert.ok(!/Math\.random/.test(component + read('src/lib/sick-warning.ts')), 'drawn from fixed points');
  const hour = NIGHT.hours.indexOf('1 AM');
  assert.ok(hour >= 0, 'the night axis has 1 AM');
  assert.equal(NOTICED_AT, NIGHT.hourAt[hour], 'the change is noticed at 1 AM');
  for (const series of [NIGHT.breathing, NIGHT.heart]) {
    // SVG y grows downward: a reading above the band has a smaller y than the band's top.
    const before = series.filter((_, i) => i < NOTICED_AT);
    const after = series.filter((_, i) => i > NOTICED_AT);
    assert.ok(before.length && after.length);
    assert.ok(before.every((y) => y >= NIGHT.band.top && y <= NIGHT.band.bottom), 'inside your normal until 1 AM');
    assert.ok(after.every((y) => y < NIGHT.band.top), 'above your normal after it');
  }
});

// ---------------------------------------------------------------------------------------------------------------
// 2. The story: pinStory with the section's options
// ---------------------------------------------------------------------------------------------------------------
interface FakeEl {
  dataset: Record<string, string>;
  style: Record<string, string>;
  getBoundingClientRect(): { top: number; bottom: number; left: number; right: number; width: number; height: number };
}
const fakeEl = (): FakeEl => ({
  dataset: {},
  style: {},
  getBoundingClientRect: () => ({ top: 2000, bottom: 2700, left: 0, right: 390, width: 390, height: 700 }),
});
const asEl = (f: FakeEl) => f as unknown as HTMLElement;

type Vars = Parameters<typeof ScrollTrigger.create>[0];
interface FakeTrigger {
  vars: Vars;
  start: number;
  end: number;
  progress: number;
  kill(): void;
}
let triggers: FakeTrigger[] = [];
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
  stubGlobal('scrollBy', () => {});
  if (!saved.has('innerWidth')) saved.set('innerWidth', Object.getOwnPropertyDescriptor(globalThis, 'innerWidth'));
  if (!saved.has('innerHeight')) saved.set('innerHeight', Object.getOwnPropertyDescriptor(globalThis, 'innerHeight'));
  Object.defineProperty(globalThis, 'innerWidth', { get: () => view.width, configurable: true });
  Object.defineProperty(globalThis, 'innerHeight', { get: () => view.height, configurable: true });
  stubGlobal('navigator', { get hardwareConcurrency() { return cores; } });
  // A new document each test: the WebGL probe asks once per document.
  stubGlobal('document', { createElement: () => ({ getContext: () => (webgl ? {} : null) }) });
  mock.method(ScrollTrigger, 'create', (vars: Vars) => {
    const t: FakeTrigger = { vars, start: 1000, end: 1000, progress: 0, kill() {} };
    const end = typeof vars.end === 'function' ? vars.end(t as never) : vars.end;
    t.end = t.start + Number(String(end).replace('+=', ''));
    triggers.push(t);
    return t;
  });
  mock.method(ScrollTrigger, 'refresh', () => {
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

/** The section's story, as SickWarningStory.astro starts it: its pin, its four steps and its options. */
function start() {
  const pin = fakeEl();
  const steps = STEPS.map(() => fakeEl());
  const seen: StoryState[] = [];
  const handle = pinStory(asEl(pin), steps.map(asEl), (s) => seen.push({ ...s }), STORY_OPTIONS);
  return { pin, steps, seen, handle };
}
const states = (steps: FakeEl[]) => steps.map((s) => s.dataset.storyStep ?? '');

test('Reduce Motion: no pin, no scrub, the four steps as a static list', async () => {
  reduced = true;
  const { pin, steps, seen, handle } = start();
  assert.equal(handle.mode, 'static');
  await handle.ready;
  assert.equal(triggers.length, 0, 'no ScrollTrigger: no pin and no scrub');
  assert.equal(pin.dataset.story, 'static');
  assert.deepEqual(states(steps), ['', '', '', ''], 'every step shown');
  assert.deepEqual(seen, [{ progress: 1, step: 3, local: 1 }], 'the final state, once');
  for (const el of [pin, ...steps]) assert.deepEqual(el.style, {}, 'no inline style');
});

test('no WebGL, or a low-power phone: the static list too (CLAUDE.md: plain fades there)', async () => {
  for (const setup of [() => (webgl = false), () => (cores = 2)]) {
    triggers = [];
    webgl = true;
    cores = 8;
    stubGlobal('document', { createElement: () => ({ getContext: () => (webgl ? {} : null) }) });
    setup();
    const { pin, steps, handle } = start();
    await handle.ready;
    assert.equal(handle.mode, 'static');
    assert.equal(triggers.length, 0);
    assert.equal(pin.dataset.story, 'static');
    assert.deepEqual(states(steps), ['', '', '', '']);
  }
});

test('motion welcome: one pin, and each step in turn as the scroll moves', async () => {
  const { pin, steps, handle } = start();
  await handle.ready;
  assert.equal(handle.mode, 'pinned');
  assert.equal(triggers.length, 1);
  assert.equal(triggers[0]!.vars.trigger, pin);
  assert.equal(pin.dataset.story, 'pinned');
  const scroll = (p: number) => {
    triggers[0]!.progress = p;
    (triggers[0]!.vars.onUpdate as (s: unknown) => void)(triggers[0]);
  };
  scroll(0);
  assert.deepEqual(states(steps), ['current', 'next', 'next', 'next'], '1 AM first, from the start of the pin');
  scroll(0.3);
  assert.deepEqual(states(steps), ['past', 'current', 'next', 'next']);
  scroll(0.6);
  assert.deepEqual(states(steps), ['past', 'past', 'current', 'next']);
  scroll(1);
  assert.deepEqual(states(steps), ['past', 'past', 'past', 'current']);
});

test('the component starts its story through pinStory, with these options, and no gsap of its own', () => {
  const component = read(COMPONENT);
  const script = [...component.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]).join('\n');
  assert.match(script, /import \{[^}]*\bpinStory\b[^}]*\} from '@\/lib\/scroll-story'/, "Task 5's pinStory, reused");
  assert.match(script, /pinStory\([^)]*\bSTORY_OPTIONS\b/, 'with the options tested above');
  assert.ok(!/from ['"](?:gsap|lenis)/.test(script) && !/ScrollTrigger/.test(script), 'no pin of its own');
  assert.ok(!/\.style\b/.test(script), 'no inline style: CSS shows each step');
  assert.match(component, /\sdata-sw-pin\b/);
  assert.equal(component.match(/\sdata-sw-step\b/g)?.length, 1, 'one step element, repeated for each step');
});

/** The component's own CSS, without comments. */
const css = () =>
  (read(COMPONENT).match(/<style>([\s\S]*?)<\/style>/)?.[1] ?? '').replace(/\/\*[\s\S]*?\*\//g, '');

/** Each rule's selector and body, with the @media it sits in ('' at the top level). */
function rules(source: string): { media: string; selector: string; body: string }[] {
  const out: { media: string; selector: string; body: string }[] = [];
  const walk = (text: string, media: string) => {
    let i = 0;
    while (i < text.length) {
      const open = text.indexOf('{', i);
      if (open < 0) break;
      const head = text.slice(i, open).trim();
      let depth = 1;
      let j = open + 1;
      for (; j < text.length && depth > 0; j += 1) {
        if (text[j] === '{') depth += 1;
        else if (text[j] === '}') depth -= 1;
      }
      // j is one past the block's closing brace.
      const inner = text.slice(open + 1, j - 1);
      if (head.startsWith('@')) walk(inner, `${media} ${head}`.trim());
      else out.push({ media, selector: head, body: inner });
      i = j;
    }
  };
  walk(source, '');
  return out;
}

test('the CSS: only opacity and transform move, and only when motion is welcome', () => {
  const all = rules(css());
  const moving = all.filter((r) => /\btransition(?:-property)?\s*:/.test(r.body));
  assert.ok(moving.length, 'the steps fade');
  for (const r of moving) {
    assert.match(r.media, /prefers-reduced-motion: no-preference/, `${r.selector}: a transition only when motion is welcome`);
    for (const m of r.body.matchAll(/transition(?:-property)?\s*:\s*([^;}]+)/g)) {
      const props = m[1]!.split(',').map((p) => p.trim().split(/\s+/)[0]);
      assert.deepEqual(props.filter((p) => p !== 'opacity' && p !== 'transform'), [], `${r.selector}: ${m[1]}`);
    }
  }
  assert.ok(!all.some((r) => /\banimation(?:-name)?\s*:/.test(r.body)), 'no CSS animation: the scroll drives every change');
});

test('the CSS hides a step only inside the pin: the static list shows all four', () => {
  for (const r of rules(css())) {
    if (/\bopacity\s*:\s*0\b|\bvisibility\s*:\s*hidden\b|\bdisplay\s*:\s*none\b/.test(r.body)) {
      for (const selector of r.selector.split(',')) {
        assert.match(selector, /\[data-story="pinned"\]/, `${selector.trim()} hides something outside the pin`);
      }
    }
  }
});

test('the CSS keeps the site rules: tokens only, no shadow, no gradient, no raw color', () => {
  const source = css();
  assert.ok(!/box-shadow|text-shadow|drop-shadow|gradient\(/.test(source), 'no shadows, no gradients');
  assert.ok(!/#[0-9a-f]{3,8}\b|\brgba?\(|\bhsla?\(/i.test(source), 'colors come from tokens');
  assert.ok(/font-family\s*:/.test(source), 'the step names set their face');
  assert.ok(!/font-family\s*:(?!\s*var\(--font-(?:display|body)\))/.test(source), 'the two home faces only');
  assert.ok(!/\b(?:red|crimson)\b/.test(source), 'amber, never red, for a flag');
});

// ---------------------------------------------------------------------------------------------------------------
// 3. The built page
// ---------------------------------------------------------------------------------------------------------------
// npm test runs before npm run build in the gate, so dist/ can hold an older page: judge only a build made after
// every source (tests/inside-story.test.ts and tests/copy-sync.test.ts do the same).
const built = `${root}dist/index.html`;
const newest = (dir: string): number =>
  Math.max(
    ...readdirSync(dir, { recursive: true, withFileTypes: true })
      .filter((e) => e.isFile())
      .map((e) => statSync(`${e.parentPath}/${e.name}`).mtimeMs),
  );
const fresh = existsSync(built) && statSync(built).mtimeMs >= newest(`${root}src`);
const skip = !fresh && 'no build newer than the sources (run npm run build)';

/** The section's HTML on the built home page: from its data-home root to the next section's. */
function section(html: string): string {
  const start = html.search(/<[a-z]+[^>]*\sdata-home="SickWarningStory"/);
  assert.ok(start >= 0, 'the Sick Warning story is on the built home page');
  const next = html.slice(start + 1).search(/<[a-z]+[^>]*\sdata-home="/);
  return html.slice(start, next < 0 ? undefined : start + 1 + next);
}
const textOf = (html: string) =>
  decodeEntities(html.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();

test('built: the four steps in order, each a heading with its line, in one ordered list', { skip }, () => {
  const html = section(readFileSync(built, 'utf8'));
  assert.deepEqual(
    [...html.matchAll(/<h3\b[^>]*>([\s\S]*?)<\/h3>/g)].map((m) => textOf(m[1]!)),
    NAMES,
    'each step is a heading, in order',
  );
  const text = textOf(html);
  let from = 0;
  for (const { name, line } of STEPS) {
    const at = text.indexOf(name, from);
    assert.ok(at >= from, `"${name}" comes after the step before it`);
    const after = text.indexOf(line.replace(/\s+/g, ' '), at);
    assert.ok(after > at, `"${line}" follows "${name}"`);
    from = after;
  }
  const list = html.match(/<ol\b[\s\S]*?<\/ol>/)?.[0] ?? '';
  assert.equal(list.match(/<li\b[^>]*\sdata-sw-step\b/g)?.length, 4, 'four steps in an ordered list: they happen in order');
});

test('built: a data-future section, labelled Coming 2027, and the future check passes', { skip }, () => {
  const html = section(readFileSync(built, 'utf8'));
  assert.match(html.slice(0, html.indexOf('>') + 1), /^<section\b[^>]*\sdata-future\b/, 'the section is marked data-future');
  assert.ok(textOf(html).includes(LABEL), `the label "${LABEL}" is visible`);
  assert.deepEqual(checkFuture(html), []);
});

test('built: the example numbers are labelled, and the emergency line says to call 911', { skip }, () => {
  const html = section(readFileSync(built, 'utf8'));
  const text = textOf(html);
  assert.ok(text.includes('Example numbers'), 'the label "Example numbers" is visible');
  for (const m of [EXAMPLE.breathing, EXAMPLE.heart]) assert.ok(text.includes(String(m.last)), `${m.name}: ${m.last}`);
  // Every picture that shows numbers carries the label, under it.
  const figures = [...html.matchAll(/<figure\b[\s\S]*?<\/figure>/g)].map((m) => m[0]);
  assert.equal(figures.length, 4, 'one picture per step');
  for (const f of figures) {
    if (/\d/.test(textOf(f.replace(/<figcaption\b[\s\S]*?<\/figcaption>/, '')))) {
      assert.match(textOf(f.match(/<figcaption\b[\s\S]*?<\/figcaption>/)?.[0] ?? ''), /^Example numbers\b/);
    }
  }
  assert.ok(text.includes(EMERGENCY_LINE), 'the emergency line is visible');
  assert.match(text, /\bcall 911\b/i);
});

test('built: the words check passes, with no "sick", no price and no fake proof', { skip }, () => {
  const html = section(readFileSync(built, 'utf8'));
  const words = extractPage(`<html><body><main>${html}</main></body></html>`);
  assert.deepEqual(checkPage('index.html', { ...words, footerText: null }), []);
  for (const s of [words.text, ...words.attributes]) {
    assert.ok(!/\bsick\w*\b|\babnormal\w*\b/i.test(s), `"${s.slice(0, 80)}" says "sick" or "abnormal"`);
    assert.deepEqual(findPrices(s), []);
  }
});

test('built: with no JavaScript (and under Reduce Motion) every step is visible, as a static list', { skip }, () => {
  const html = section(readFileSync(built, 'utf8'));
  for (const tag of html.match(/<[a-z][^>]*>/g) ?? []) {
    assert.ok(!/\shidden\b|style="[^"]*(?:opacity:\s*0|display:\s*none)|data-story(?:-step)?=/.test(tag), `nothing starts hidden: ${tag}`);
  }
});
