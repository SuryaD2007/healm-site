// Built for students and How the Cuff knows (homepage v4, Task 10; docs/superpowers/plans/2026-12-14-homepage-v4.md).
// Checked here:
//   1. Built for students (src/lib/students.ts, src/components/home/Students.astro): "UT Austin first" and "Founding
//      members shape the product"; nothing that reads as UT Austin endorsing or partnering with Healm, and no logo;
//      no fake stats, testimonials or user counts; the student plan labelled "Coming at launch", its price only from
//      src/lib/pricing.ts.
//   2. How the Cuff knows (src/lib/how-it-knows.ts): three beats in our own words (a green light shines into the
//      skin; every heartbeat is timed; breathing is read from the small gaps between beats), wellness words only,
//      labelled "Coming 2027. Renders are concept designs.", and drawings drawn from fixed numbers.
//   3. Its story: Task 5's pinStory with the section's options. Reduce Motion, no WebGL or a low-power phone get no pin
//      and no scrub: the three beats as three static, labelled panels. The CSS moves only opacity and transform, only
//      when motion is welcome, and hides nothing outside the pin.
//   4. The built page: both sections after Membership, every beat visible with no JavaScript, the future label in view,
//      and the words, prices and future checks pass.
//
// No browser here: matchMedia, the window's size, the WebGL probe, requestIdleCallback and ScrollTrigger are stubs,
// as in tests/sick-warning-story.test.ts.
import { afterEach, beforeEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import * as studentWords from '../src/lib/students.ts';
import { INDEPENDENT, LEDE as STUDENT_LEDE, PLAN_TAG, POINTS, TITLE as STUDENT_TITLE, planLine } from '../src/lib/students.ts';
import * as knowsWords from '../src/lib/how-it-knows.ts';
import { BEATS, BREATH, FOOTNOTE, LABEL, NOTE, PULSE, STORY_OPTIONS, TITLE as KNOWS_TITLE, VIEW } from '../src/lib/how-it-knows.ts';
import { STORY_OPTIONS as STORY_OPTIONS_SCRIPT } from '../src/lib/how-it-knows-story.ts';
import { pinStory, type StoryState } from '../src/lib/scroll-story.ts';
import { formatUsd, pricing } from '../src/lib/pricing.ts';
import { checkPage, decodeEntities, extractPage } from '../src/lib/words.ts';
import { checkFuture } from '../src/lib/future.ts';
import { findPrices, findTypedPrices } from '../src/lib/prices.ts';
import { HOME_SECTIONS } from '../src/lib/home.ts';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = (p: string) => readFileSync(root + p, 'utf8');
const STUDENTS = 'src/components/home/Students.astro';
const KNOWS = 'src/components/home/HowItKnows.astro';

/** Every string a module exports, at any depth: every word its section can show or read out. */
function stringsOf(value: unknown, out: string[] = []): string[] {
  if (typeof value === 'string') out.push(value);
  else if (Array.isArray(value)) for (const v of value) stringsOf(v, out);
  else if (value && typeof value === 'object') for (const v of Object.values(value)) stringsOf(v, out);
  return out;
}
const STUDENT_PRICE = formatUsd(pricing.student.monthlyCents);
const STUDENT_WORDS = [...stringsOf({ ...studentWords }), planLine(STUDENT_PRICE)];
const KNOWS_WORDS = stringsOf({ ...knowsWords });

/** The site's own words check on a set of strings: medical claims, wellness wording, fake proof, emoji, competitors. */
const wordsProblems = (words: string[]) => checkPage('index.html', { text: words.join(' \n '), attributes: [], footerText: null });

/** Wording that would say or hint that UT Austin backs, partners with or speaks for Healm. */
const ENDORSEMENT =
  /\b(?:partner\w*|endors\w*|official\w*|approved by|affiliat\w*|sponsor\w*|backed by|in collaboration|collaborat\w*|accredit\w*|certified|licensed|longhorns?|hook ['’]em|supported by|in association|on behalf of)\b/i;
/** Fake proof: user counts, stats, reviews, testimonials, ratings, quotes from students. */
const PROOF =
  /\b(?:users?|customers?|reviews?|ratings?|rated|testimonials?|stars?|downloads?|thousands|hundreds|millions?|loved|trusted|join (?:the )?\d)\b|\d+\s*(?:%|percent)|[“”"]/i;
/** Words How the Cuff knows never uses: a diagnosis, a condition, or a claim that the Cuff finds one. */
const NOT_WELLNESS =
  /\b(?:sick\w*|abnormal\w*|detects?|detecting|diagnos\w*|disease|illness|conditions?|symptoms?|treat(?:s|ing)?|cures?|arrhythmi\w*|afib|atrial|apnea|medical[- ]grade|clinical\w*|accura\w*|precis\w*|exact\w*)\b/i;

// ---------------------------------------------------------------------------------------------------------------
// 1. Built for students
// ---------------------------------------------------------------------------------------------------------------
test('students: a title, a lede, and the owner two points, in order', () => {
  assert.equal(STUDENT_TITLE, 'Built for students');
  assert.ok(STUDENT_LEDE.length > 0);
  assert.deepEqual(
    POINTS.map((p) => p.name),
    ['UT Austin first', 'Founding members shape the product'],
  );
  for (const { name, line } of POINTS) {
    assert.equal(line.match(/[.!?](?:\s|$)/g)?.length, 1, `${name}: "${line}" is one sentence`);
    assert.match(line, /^[A-Z]/, `${name}: sentence case`);
    assert.ok(line.length <= 120, `${name}: "${line}" is ${line.length} characters; 120 at most`);
  }
});

test('students: nothing implies UT Austin endorses, partners with or speaks for Healm', () => {
  for (const s of STUDENT_WORDS) assert.ok(!ENDORSEMENT.test(s), `"${s}" reads as an endorsement or a partnership`);
  // Healm says plainly that it is its own: no university runs it.
  assert.match(INDEPENDENT, /\bindependent\b/);
  assert.match(INDEPENDENT, /\bno university\b/);
  // UT Austin is named only as where Healm starts, never as the one speaking.
  const named = STUDENT_WORDS.filter((s) => /\bUT Austin\b|\bUniversity of Texas\b/.test(s));
  assert.ok(named.length >= 1 && named.length <= 2, 'UT Austin is named once or twice, not leaned on');
  assert.ok(!STUDENT_WORDS.some((s) => /\bUniversity of Texas\b|\bUT['’]s\b|\bUT Austin['’]s\b/.test(s)), 'no full name, no possessive: nothing of theirs');
});

test('students: no fake stats, testimonials or user counts, and the words check passes', () => {
  for (const s of STUDENT_WORDS) assert.ok(!PROOF.test(s), `"${s}" reads as proof`);
  // The only number in the section is the student plan's price.
  for (const s of STUDENT_WORDS.filter((x) => x !== planLine(STUDENT_PRICE))) assert.ok(!/\d/.test(s), `"${s}" has a number`);
  assert.deepEqual(wordsProblems(STUDENT_WORDS), []);
  // Students is about the app: the Cuff is not launched, and this section has no future label.
  for (const s of STUDENT_WORDS) assert.ok(!/\bcuffs?\b/i.test(s), `"${s}" names the Cuff outside a future block`);
});

test('students: the student plan is labelled "Coming at launch", in Membership words, its price from pricing.ts', () => {
  assert.equal(PLAN_TAG, 'Coming at launch');
  assert.equal(planLine(STUDENT_PRICE), `Student Pro: Pro for students, at ${STUDENT_PRICE} a month.`);
  const membership = read('src/components/home/Membership.astro');
  assert.match(membership, /Student Pro: Pro for students, at \{formatUsd\(pricing\.student\.monthlyCents\)\} a month\./, 'the same words as Membership');
  const component = read(STUDENTS);
  assert.match(component, /import \{[^}]*\bformatUsd\b[^}]*\bpricing\b[^}]*\} from '@\/lib\/pricing'/);
  assert.match(component, /planLine\(formatUsd\(pricing\.student\.monthlyCents\)\)/, 'the price is pricing.ts\'s, never typed');
  assert.match(component, /\{PLAN_TAG\}/, 'the plan carries its label');
  for (const file of [STUDENTS, 'src/lib/students.ts']) assert.deepEqual(findTypedPrices(read(file)), [], `${file} types a price`);
});

test('students: no logo, no picture of anything', () => {
  const markup = read(STUDENTS).replace(/^---[\s\S]*?\n---/, '');
  assert.ok(!/<(?:img|svg|picture|Picture|Image|object|embed|iframe)\b/.test(markup), 'no image of any kind: no logo');
  assert.ok(!/\b(?:logo|seal|crest|wordmark)\b/i.test(markup.replace(/<!--[\s\S]*?-->|\/\*[\s\S]*?\*\//g, '')), 'no logo by name');
  assert.ok(!/background(?:-image)?\s*:[^;]*url\(/.test(markup), 'no background picture');
});

// ---------------------------------------------------------------------------------------------------------------
// 2. How the Cuff knows: the words
// ---------------------------------------------------------------------------------------------------------------
test('how it knows: the three beats, in order, in our own words', () => {
  assert.equal(KNOWS_TITLE, 'How the Cuff knows');
  assert.equal(BEATS.length, 3);
  const [light, timed, breath] = BEATS;
  assert.match(light!.name, /^A green light shines into the skin$/);
  assert.match(timed!.name, /^Every heartbeat is timed$/);
  assert.match(breath!.name, /^Breathing is read from the small gaps between beats$/);
  assert.match(light!.line, /\blight\b/);
  assert.match(timed!.line, /\bbeat\b|\bpulse\b/);
  assert.match(breath!.line, /\bbreathe? in\b/);
  assert.match(breath!.line, /\bbreathe? out\b/);
  assert.match(breath!.line, /\bgaps?\b/);
});

test('how it knows: each beat has one line, one sentence, short enough for a phone, and a described picture', () => {
  for (const { name, line, picture } of BEATS) {
    assert.ok(line.trim() === line && line.length > 0, `${name}: a line`);
    assert.equal(line.match(/[.!?](?:\s|$)/g)?.length, 1, `${name}: "${line}" is one sentence`);
    assert.match(line, /^[A-Z]/, `${name}: sentence case`);
    assert.ok(line.length <= 110, `${name}: "${line}" is ${line.length} characters; 110 at most`);
    assert.match(picture, /^Illustration: /, `${name}: its picture says it is an illustration, for a screen reader too`);
  }
});

test('how it knows: wellness words only, no condition, no diagnosis, no claim of precision', () => {
  assert.ok(KNOWS_WORDS.length >= 12, `found ${KNOWS_WORDS.length} strings: the module holds every word the section shows`);
  for (const s of KNOWS_WORDS) {
    // The footnote may say what Healm is not: "not a diagnosis".
    assert.ok(!NOT_WELLNESS.test(s.replace(/\bnot a diagnosis\b/g, '')), `"${s}" is not wellness wording`);
  }
  assert.match(FOOTNOTE, /\bwellness information\b/);
  assert.match(FOOTNOTE, /\bnot a diagnosis\b/);
  assert.deepEqual(wordsProblems(KNOWS_WORDS), []);
});

test('how it knows: no price, no fake proof, and the labels as the owner wrote them', () => {
  for (const s of KNOWS_WORDS) {
    assert.deepEqual(findPrices(s), [], `"${s}" shows an amount`);
    assert.ok(!/[$₹€£]|\bprice|\bcosts?\b/i.test(s), `"${s}" talks about money`);
    assert.ok(!PROOF.test(s.replace(/[“”"]/g, '')), `"${s}" reads as proof`);
  }
  assert.equal(LABEL, 'Coming 2027. Renders are concept designs.');
  assert.match(NOTE, /^Illustration\b/, 'every drawing is labelled as one');
  for (const file of [KNOWS, 'src/lib/how-it-knows.ts']) assert.deepEqual(findTypedPrices(read(file)), [], `${file} types a price`);
});

test('how it knows: the drawings are fixed (never random), inside their frame', () => {
  assert.ok(!/Math\.random/.test(read(KNOWS) + read('src/lib/how-it-knows.ts')), 'drawn from fixed numbers');
  const inside = (x: number, y: number) => x >= 0 && x <= VIEW.width && y >= 0 && y <= VIEW.height;
  for (const p of PULSE.peaks) assert.ok(inside(p.x, p.y), `pulse peak ${p.x},${p.y} sits in the frame`);
  for (const x of BREATH.beats) assert.ok(inside(x, 0), `beat at ${x} sits in the frame`);
  for (const d of BREATH.dots) assert.ok(inside(d.x, d.y), `gap dot ${d.x},${d.y} sits in the frame`);
  for (const path of [PULSE.path, BREATH.path]) assert.match(path, /^M[\d. ,CLS-]+$/, 'a plain path');
});

test('how it knows: every heartbeat is timed, a steady beat apart', () => {
  assert.ok(PULSE.peaks.length >= 3, 'a few beats to time');
  const gaps = PULSE.peaks.slice(1).map((p, i) => p.x - PULSE.peaks[i]!.x);
  assert.ok(gaps.every((g) => g > 0), 'left to right');
  assert.ok(Math.max(...gaps) - Math.min(...gaps) < 1, 'one beat after another, evenly: the timing marks fall on each peak');
  assert.ok(PULSE.span[0] < PULSE.span[1] && PULSE.span[1] - PULSE.span[0] === gaps[0], 'the bracket spans one beat to the next');
});

test('how it knows: the gaps between beats rise and fall with each breath', () => {
  const gaps = BREATH.beats.slice(1).map((x, i) => x - BREATH.beats[i]!);
  assert.equal(gaps.length, BREATH.dots.length, 'one dot for each gap');
  assert.ok(gaps.every((g) => g > 0), 'left to right');
  // Not all the same: they wave, a little, as a real pulse does with breathing (within a fifth either way).
  const mean = gaps.reduce((a, b) => a + b, 0) / gaps.length;
  assert.ok(Math.max(...gaps) > mean * 1.08 && Math.min(...gaps) < mean * 0.92, 'the gaps change with the breath');
  assert.ok(Math.max(...gaps) < mean * 1.2 && Math.min(...gaps) > mean * 0.8, 'by a touch, not a leap');
  // Two whole breaths: the gaps turn from longer to shorter and back, twice.
  let turns = 0;
  for (let i = 1; i < gaps.length - 1; i += 1) {
    if ((gaps[i]! - gaps[i - 1]!) * (gaps[i + 1]! - gaps[i]!) < 0) turns += 1;
  }
  assert.ok(turns >= 3, `the gaps rise and fall (${turns} turns)`);
  // Each dot sits over its gap, lower for a longer gap: the dots trace the breath.
  BREATH.dots.forEach((d, i) => {
    assert.ok(d.x > BREATH.beats[i]! && d.x < BREATH.beats[i + 1]!, `dot ${i} is over its gap`);
  });
  gaps.forEach((a, i) =>
    gaps.forEach((b, j) => {
      if (a > b + 0.5) assert.ok(BREATH.dots[i]!.y > BREATH.dots[j]!.y, `gap ${i} is longer than gap ${j}: its dot sits lower`);
    }),
  );
});

// ---------------------------------------------------------------------------------------------------------------
// 3. How the Cuff knows: the story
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

/** The section's story, as HowItKnows.astro starts it: its pin, its three beats and its options. */
function start() {
  const pin = fakeEl();
  const beats = BEATS.map(() => fakeEl());
  const seen: StoryState[] = [];
  const handle = pinStory(asEl(pin), beats.map(asEl), (s) => seen.push({ ...s }), STORY_OPTIONS);
  return { pin, beats, seen, handle };
}
const states = (beats: FakeEl[]) => beats.map((s) => s.dataset.storyStep ?? '');

test('Reduce Motion: no pin, no scrub, the three beats as three static panels', async () => {
  reduced = true;
  const { pin, beats, seen, handle } = start();
  assert.equal(handle.mode, 'static');
  await handle.ready;
  assert.equal(triggers.length, 0, 'no ScrollTrigger: no pin and no scrub');
  assert.equal(pin.dataset.story, 'static');
  assert.deepEqual(states(beats), ['', '', ''], 'every beat shown');
  assert.deepEqual(seen, [{ progress: 1, step: 2, local: 1 }], 'the final state, once');
  for (const el of [pin, ...beats]) assert.deepEqual(el.style, {}, 'no inline style');
});

test('no WebGL, or a low-power phone: the three static panels too (CLAUDE.md: plain fades there)', async () => {
  for (const setup of [() => (webgl = false), () => (cores = 2)]) {
    triggers = [];
    webgl = true;
    cores = 8;
    stubGlobal('document', { createElement: () => ({ getContext: () => (webgl ? {} : null) }) });
    setup();
    const { pin, beats, handle } = start();
    await handle.ready;
    assert.equal(handle.mode, 'static');
    assert.equal(triggers.length, 0);
    assert.equal(pin.dataset.story, 'static');
    assert.deepEqual(states(beats), ['', '', '']);
  }
});

test('a short window (a phone on its side): no pin', async () => {
  view = { width: 740, height: 360 };
  const { handle, beats } = start();
  await handle.ready;
  assert.equal(handle.mode, 'static');
  assert.equal(triggers.length, 0);
  assert.deepEqual(states(beats), ['', '', '']);
});

test('motion welcome: one pin, and each beat in turn as the scroll moves', async () => {
  const { pin, beats, handle } = start();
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
  assert.deepEqual(states(beats), ['current', 'next', 'next'], 'the light first, from the start of the pin');
  scroll(0.5);
  assert.deepEqual(states(beats), ['past', 'current', 'next']);
  scroll(1);
  assert.deepEqual(states(beats), ['past', 'past', 'current']);
});

/** A component's client script. */
const scriptOf = (file: string) =>
  [...read(file).matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]).join('\n');

test('the component starts its story through pinStory, with these options, and its motion through the motion kit', () => {
  const script = scriptOf(KNOWS);
  assert.match(script, /import \{[^}]*\bpinStory\b[^}]*\} from '@\/lib\/scroll-story'/, "Task 5's pinStory, reused");
  assert.match(script, /pinStory\([^)]*\bSTORY_OPTIONS\b/, 'with the options tested above');
  // The drawings' geometry is worked out when how-it-knows.ts loads, so a browser import of it would ship that work in
  // the first-load JavaScript (scripts/check-bundle.mjs's budget). The options come from their own small module.
  assert.match(script, /import \{ STORY_OPTIONS \} from '@\/lib\/how-it-knows-story'/);
  assert.doesNotMatch(script, /from '@\/lib\/how-it-knows'/, 'the drawings stay on the server');
  assert.equal(STORY_OPTIONS, STORY_OPTIONS_SCRIPT, 'the options the test checks are the ones the page uses');
  assert.ok(!/from ['"](?:gsap|lenis)/.test(script) && !/ScrollTrigger/.test(script), 'no pin of its own');
  assert.ok(!/\.style\b/.test(script), 'no inline style here: the CSS shows each beat, the motion kit fades the rest');
  assert.match(script, /import\('@\/lib\/home-motion'\)/, 'the motion kit (src/lib/home-motion.ts), loaded after first paint');
  assert.match(script, /prefersReducedMotion\(\)/, 'and only where motion is welcome');
  assert.ok(!/requestAnimationFrame|setInterval/.test(script), 'no loop of its own: FrameLoop runs every frame');
  const component = read(KNOWS);
  assert.match(component, /\sdata-hk-pin\b/);
  assert.equal(component.match(/\sdata-hk-beat\b/g)?.length, 1, 'one beat element, repeated for each beat');
});

test('Students has no script or animation of its own: only the page\'s motion pass fades its lines in', () => {
  assert.equal(scriptOf(STUDENTS).trim(), '');
  assert.ok(!/\b(?:transition|animation)\s*:/.test(read(STUDENTS)));
});

/** A component's own CSS, without comments. */
const cssOf = (file: string) =>
  (read(file).match(/<style>([\s\S]*?)<\/style>/)?.[1] ?? '').replace(/\/\*[\s\S]*?\*\//g, '');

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
  const all = rules(cssOf(KNOWS));
  const moving = all.filter((r) => /\btransition(?:-property)?\s*:/.test(r.body));
  assert.ok(moving.length, 'the beats fade');
  for (const r of moving) {
    assert.match(r.media, /prefers-reduced-motion: no-preference/, `${r.selector}: a transition only when motion is welcome`);
    for (const m of r.body.matchAll(/transition(?:-property)?\s*:\s*([^;}]+)/g)) {
      const props = m[1]!.split(/,(?![^(]*\))/).map((p) => p.trim().split(/\s+/)[0]);
      assert.deepEqual(props.filter((p) => p !== 'opacity' && p !== 'transform'), [], `${r.selector}: ${m[1]}`);
    }
  }
  assert.ok(!all.some((r) => /\banimation(?:-name)?\s*:/.test(r.body)), 'no CSS animation: the scroll drives every change');
});

test('the CSS hides a beat, or part of its drawing, only inside the pin: the static panels show all three', () => {
  for (const r of rules(cssOf(KNOWS))) {
    if (/\bopacity\s*:\s*0\b|\bvisibility\s*:\s*hidden\b|\bdisplay\s*:\s*none\b|\bscale[XY]?\(0\)/.test(r.body)) {
      for (const selector of r.selector.split(',')) {
        assert.match(selector, /\[data-story="pinned"\]/, `${selector.trim()} hides something outside the pin`);
      }
    }
  }
});

test('the pinned drawing on a phone may be up to 4:5, as in the other pinned stories, so no blank band sits over it', () => {
  const phone = rules(cssOf(KNOWS)).filter(
    (r) => /max-width: 899px/.test(r.media) && /\.hk-pin\[data-story="pinned"\] \.hk-panel/.test(r.selector),
  );
  const height = phone.map((r) => r.body.match(/\bheight\s*:\s*([^;]+)/)?.[1]?.trim()).find(Boolean) ?? '';
  // SickWarningStory.astro gives its phone pin the same cap: the site's one picture shape, 4:5.
  assert.match(height, /^min\(125cqw, 100cqh - /, `the phone panel's height is ${height || 'not set'}`);
});

test('the CSS keeps the site rules: tokens only, no shadow, no gradient, no raw color, mint only on night', () => {
  for (const file of [STUDENTS, KNOWS]) {
    const source = cssOf(file);
    assert.ok(!/box-shadow|text-shadow|drop-shadow|gradient\(|backdrop-filter|filter\s*:/.test(source), `${file}: no shadows, gradients or blur`);
    assert.ok(!/#[0-9a-f]{3,8}\b|\brgba?\(|\bhsla?\(/i.test(source), `${file}: colors come from tokens`);
    assert.ok(!/font-family\s*:(?!\s*var\(--font-(?:display|body)\))/.test(source), `${file}: the two home faces only`);
    assert.ok(!/\b(?:red|crimson|green)\b/.test(source), `${file}: no named colors`);
    assert.ok(!/text-transform\s*:\s*uppercase|font-variant\s*:\s*all-small-caps/.test(source), `${file}: sentence case`);
  }
  assert.ok(!/--accent/.test(cssOf(STUDENTS)), 'Students sits on paper: no mint there');
  assert.ok(/--accent/.test(cssOf(KNOWS)), 'the light and the timing marks are mint: what the Cuff reads');
  // Mint stays inside the night panels (home-night): every rule that uses it is under the panel.
  for (const r of rules(cssOf(KNOWS)).filter((x) => /--accent/.test(x.body))) {
    for (const selector of r.selector.split(',')) assert.match(selector, /\.hk-(?:panel|art|light|tick|led|mark)/, `${selector.trim()}: mint on night only`);
  }
});

// ---------------------------------------------------------------------------------------------------------------
// 4. The built page
// ---------------------------------------------------------------------------------------------------------------
test('both sections are live, after Membership and before the questions', () => {
  const at = (n: string) => HOME_SECTIONS.indexOf(n as never);
  assert.ok(at('Students') > at('Membership') && at('HowItKnows') === at('Students') + 1 && at('FaqWaitlist') === at('HowItKnows') + 1);
});

// npm test runs before npm run build in the gate, so dist/ can hold an older page: judge only a build made after
// every source (tests/sick-warning-story.test.ts and tests/copy-sync.test.ts do the same).
const built = `${root}dist/index.html`;
const newest = (dir: string): number =>
  Math.max(
    ...readdirSync(dir, { recursive: true, withFileTypes: true })
      .filter((e) => e.isFile())
      .map((e) => statSync(`${e.parentPath}/${e.name}`).mtimeMs),
  );
const fresh = existsSync(built) && statSync(built).mtimeMs >= newest(`${root}src`);
const skip = !fresh && 'no build newer than the sources (run npm run build)';

/** A section's HTML on the built home page: from its data-home root to the next section's. */
function section(html: string, name: string): string {
  const start = html.search(new RegExp(`<[a-z]+[^>]*\\sdata-home="${name}"`));
  assert.ok(start >= 0, `${name} is on the built home page`);
  const next = html.slice(start + 1).search(/<[a-z]+[^>]*\sdata-home="/);
  return html.slice(start, next < 0 ? undefined : start + 1 + next);
}
const textOf = (html: string) =>
  decodeEntities(html.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
const wordsOn = (html: string) => {
  const words = extractPage(`<html><body><main>${html}</main></body></html>`);
  return checkPage('index.html', { ...words, footerText: null });
};

test('built: Built for students says both things, with the student plan labelled and priced from pricing.ts', { skip }, () => {
  const html = section(readFileSync(built, 'utf8'), 'Students');
  const text = textOf(html);
  assert.ok(text.includes('UT Austin first'));
  assert.ok(text.includes('Founding members shape the product'));
  assert.ok(text.includes(INDEPENDENT));
  assert.ok(text.includes(`${PLAN_TAG} ${planLine(STUDENT_PRICE)}`), 'the plan, with its label in front');
  assert.ok(!/<(?:img|svg|picture|object|embed|iframe)\b/i.test(html), 'no logo, no picture');
  assert.ok(!ENDORSEMENT.test(text));
  assert.deepEqual(checkFuture(html), []);
  assert.deepEqual(wordsOn(html), []);
  assert.deepEqual(findPrices(text), [], "every amount is one of PRICING.md's, with its own period");
  assert.deepEqual(text.match(/\$\d[\d.,]*/g), [STUDENT_PRICE], 'one price: the student plan, from pricing.ts');
});

test('built: How the Cuff knows has its three beats in order, each a heading in one ordered list', { skip }, () => {
  const html = section(readFileSync(built, 'utf8'), 'HowItKnows');
  assert.deepEqual(
    [...html.matchAll(/<h3\b[^>]*>([\s\S]*?)<\/h3>/g)].map((m) => textOf(m[1]!)),
    BEATS.map((b) => b.name),
  );
  const text = textOf(html);
  let from = 0;
  for (const { name, line } of BEATS) {
    const at = text.indexOf(name, from);
    assert.ok(at >= from, `"${name}" comes after the beat before it`);
    const after = text.indexOf(line, at);
    assert.ok(after > at, `"${line}" follows "${name}"`);
    from = after;
  }
  const list = html.match(/<ol\b[\s\S]*?<\/ol>/)?.[0] ?? '';
  assert.equal(list.match(/<li\b[^>]*\sdata-hk-beat\b/g)?.length, 3, 'three beats in an ordered list');
  const figures = [...html.matchAll(/<figure\b[\s\S]*?<\/figure>/g)].map((m) => m[0]);
  assert.equal(figures.length, 3, 'one drawing per beat');
  for (const f of figures) {
    assert.match(f, /role="img" aria-label="Illustration: /, 'each drawing is described');
    assert.equal(textOf(f.match(/<figcaption\b[\s\S]*?<\/figcaption>/)?.[0] ?? ''), NOTE, 'and labelled under it');
    assert.ok(!/<text\b/.test(f), 'no words inside a drawing');
  }
});

test('built: How the Cuff knows is a data-future block with "Coming 2027. Renders are concept designs." in view', { skip }, () => {
  const html = section(readFileSync(built, 'utf8'), 'HowItKnows');
  assert.match(html.slice(0, html.indexOf('>') + 1), /^<section\b[^>]*\sdata-future\b/, 'the section is marked data-future');
  assert.ok(textOf(html).includes(LABEL), `the label "${LABEL}" is visible`);
  assert.deepEqual(checkFuture(html), []);
  assert.deepEqual(wordsOn(html), []);
  assert.deepEqual(findPrices(textOf(html)), []);
  assert.ok(textOf(html).includes(FOOTNOTE));
});

test('built: with no JavaScript (and under Reduce Motion) every beat and every part of its drawing is visible', { skip }, () => {
  for (const name of ['Students', 'HowItKnows']) {
    const html = section(readFileSync(built, 'utf8'), name);
    for (const tag of html.match(/<[a-z][^>]*>/g) ?? []) {
      assert.ok(
        !/\shidden\b|style="[^"]*(?:opacity:\s*0|display:\s*none|scale[XY]?\(0\))|data-story(?:-step)?=/.test(tag),
        `${name}: nothing starts hidden: ${tag}`,
      );
    }
  }
});
