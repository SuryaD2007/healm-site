// The motion pass (homepage v4, Task 22 of docs/superpowers/plans/2026-12-14-homepage-v4.md): every section's heading
// and lines fade and rise once as they enter the view (reveal, src/lib/home-motion.ts), every photo drifts with the
// scroll (parallax), and the numbers count up only where they are facts the page states (the founding 1,000, "10 to
// 14 days", "1 to 2 days"), never prices. Checked here:
//   1. The page pass (src/lib/motion-pass.ts): one reveal for every [data-reveal] in page order, one countUp for each
//      [data-count], and a dispose that undoes them; and the story pass: a story that shows its steps as a list reveals
//      its [data-story-reveal] and counts its [data-story-count], a pinned one counts a step's fact as the step comes
//      into place and never reveals; run on a stand-in kit and a stand-in watch.
//   2. The page script (src/scripts/home-motion-pass.ts): loaded by index.astro, it waits for first paint, loads the
//      pass and the kit lazily (the home page's first-load JavaScript has a budget, scripts/check-bundle.mjs) and does
//      nothing under Reduce Motion.
//   3. The whole home page, rendered for real through Astro: below the first screen every heading, line, list item,
//      question and button of every section fades in, either through the pass or its own section's script, or as a
//      step its story shows; each story reveals its steps when it doesn't pin; only the three facts count, each
//      wrapped on its own wherever the page states it, and no price ever does; every photo is one the strip moves;
//      no CSS hides anything that moves (with JavaScript off every line, number and photo is there).
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { createServer, type ViteDevServer } from 'vite';
import { getViteConfig } from 'astro/config';
import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import { elements } from '../src/lib/future.ts';
import { HOME_SECTIONS } from '../src/lib/home.ts';
import { pricing } from '../src/lib/pricing.ts';
import { decodeEntities } from '../src/lib/words.ts';
import { COUNT, REVEAL, STORY_COUNT, STORY_REVEAL, motionPass, storyPass, type PassKit } from '../src/lib/motion-pass.ts';

const root = new URL('../', import.meta.url).pathname;
const read = (p: string) => (existsSync(root + p) ? readFileSync(root + p, 'utf8') : '');
const stripComments = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
/** The component's own scripts (not a self-closing `<script ... />`, like the page's structured data). */
const scriptOf = (source: string) =>
  stripComments([...source.replace(/^---\r?\n[\s\S]*?\r?\n---/, '').matchAll(/<script\b[^>]*?(?<!\/)>([\s\S]*?)<\/script>/g)].map((m) => m[1]).join('\n'));

/** The facts that count up, as the page writes them: the founding seats (PRICING.md, through pricing.ts) and the two spans of days. */
const FACTS = [pricing.founding.seats.toLocaleString('en-US'), '10 to 14 days', '1 to 2 days'];
const FACT_TEXT = new RegExp(FACTS.map((f) => f.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '\\s+')).join('|'), 'g');

// ---------------------------------------------------------------------------------------------------------------
// 1. The page pass, on a stand-in kit
// ---------------------------------------------------------------------------------------------------------------
test('the pass reveals every [data-reveal] in one call, in page order, and counts each [data-count]', () => {
  const lines = [{ n: 'h2' }, { n: 'lede' }, { n: 'list' }] as unknown as Element[];
  const facts = [{ n: 'seats' }, { n: 'days' }] as unknown as HTMLElement[];
  const page = {
    querySelectorAll: (selector: string) => (selector === REVEAL ? lines : selector === COUNT ? facts : []),
  } as unknown as ParentNode;
  const calls: string[] = [];
  const kit: PassKit = {
    reveal: (els) => {
      calls.push(`reveal ${els.map((e) => (e as unknown as { n: string }).n).join(' ')}`);
      return () => calls.push('undo reveal');
    },
    countUp: (el) => {
      calls.push(`count ${(el as unknown as { n: string }).n}`);
      return () => calls.push(`undo count ${(el as unknown as { n: string }).n}`);
    },
  };
  const dispose = motionPass(page, kit);
  assert.deepEqual(calls, ['reveal h2 lede list', 'count seats', 'count days']);
  dispose();
  dispose();
  assert.deepEqual(calls.slice(3).sort(), ['undo count days', 'undo count seats', 'undo reveal'], 'each undone once');
  assert.equal(REVEAL, '[data-reveal]');
  assert.equal(COUNT, '[data-count]');
});

test('a page with nothing to move calls nothing', () => {
  const calls: string[] = [];
  const kit: PassKit = {
    reveal: () => (calls.push('reveal'), () => {}),
    countUp: () => (calls.push('count'), () => {}),
  };
  motionPass({ querySelectorAll: () => [] } as unknown as ParentNode, kit)();
  assert.deepEqual(calls, []);
});

/** A stand-in story: its mode (data-story), its steps (each with data-story-step and maybe a fact) and what it reveals. */
type Fake = { n: string; dataset: Record<string, string | undefined>; kids: Fake[]; up?: Fake };
const fake = (n: string, dataset: Record<string, string | undefined> = {}, kids: Fake[] = []): Fake & HTMLElement => {
  const el = { n, dataset, kids } as Fake;
  for (const k of kids) k.up = el;
  const all = (e: Fake): Fake[] => e.kids.flatMap((k) => [k, ...all(k)]);
  const is = (e: Fake, s: string) =>
    s === STORY_REVEAL ? 'reveal' in e.dataset : s === STORY_COUNT ? 'count' in e.dataset : s === '[data-story]' ? e.dataset.story !== undefined : false;
  Object.assign(el, {
    querySelectorAll: (s: string) => all(el).filter((e) => s.split(', ').some((one) => (one === '[data-story-step="current"]' ? e.dataset.storyStep === 'current' : is(e, one)))),
    closest: (s: string) => {
      for (let e: Fake | undefined = el; e; e = e.up) if (is(e, s)) return e;
      return null;
    },
  });
  return el as Fake & HTMLElement;
};
const recorder = () => {
  const calls: string[] = [];
  const name = (e: unknown) => (e as Fake).n;
  const kit: PassKit = {
    reveal: (els) => (calls.push(`reveal ${els.map(name).join(' ')}`), () => calls.push(`undo reveal ${els.map(name).join(' ')}`)),
    countUp: (el, o) => (calls.push(`count ${name(el)}${o?.now ? ' now' : ''}`), () => calls.push(`undo count ${name(el)}`)),
  };
  let notify: (el: HTMLElement) => void = () => {};
  let stopped = 0;
  const watch = (changed: (el: HTMLElement) => void) => ((notify = changed), () => stopped++);
  return { calls, kit, watch, set: (el: Fake, key: string, value: string | undefined) => ((el.dataset[key] = value), notify(el as unknown as HTMLElement)), stopped: () => stopped };
};

test('a story that shows its steps as a list reveals them in one call and counts their facts, once', () => {
  const fact = fake('battery', { count: '' });
  const steps = [fake('ring', { reveal: '' }), fake('battery-step', { reveal: '' }, [fact]), fake('sensor', { reveal: '' })];
  const story = fake('story', {}, steps);
  const page = fake('page', {}, [story]);
  const r = recorder();
  const dispose = storyPass(page, r.kit, r.watch);
  assert.deepEqual(r.calls, [], 'nothing until the story decides (pinStory waits for an idle moment)');
  r.set(story, 'story', 'static');
  assert.deepEqual(r.calls, ['reveal ring battery-step sensor', 'count battery']);
  r.set(story, 'story', 'static');
  assert.equal(r.calls.length, 2, 'once');
  dispose();
  assert.equal(r.stopped(), 1, 'stops watching');
  assert.deepEqual(r.calls.slice(2).sort(), ['undo count battery', 'undo reveal ring battery-step sensor']);
});

test('a story already decided when the pass starts is handled at once', () => {
  const story = fake('story', { story: 'static' }, [fake('a', { reveal: '' }), fake('b', { reveal: '' })]);
  const r = recorder();
  storyPass(fake('page', {}, [story]), r.kit, r.watch);
  assert.deepEqual(r.calls, ['reveal a b']);
});

test('a pinned story never reveals: a step\'s fact counts as that step comes into place, the last one stops', () => {
  const fact = fake('days', { count: '' });
  const one = fake('one', { reveal: '' });
  const two = fake('two', { reveal: '' }, [fact]);
  const three = fake('three', { reveal: '' });
  const story = fake('story', {}, [one, two, three]);
  const r = recorder();
  storyPass(fake('page', {}, [story]), r.kit, r.watch);
  r.set(story, 'story', 'pinned');
  r.set(one, 'storyStep', 'current');
  assert.deepEqual(r.calls, [], 'a step with no fact counts nothing');
  r.set(one, 'storyStep', 'past');
  r.set(two, 'storyStep', 'current');
  assert.deepEqual(r.calls, ['count days now'], 'counts the moment its step comes in, wherever the pin holds it');
  r.set(two, 'storyStep', 'past');
  r.set(three, 'storyStep', 'current');
  assert.deepEqual(r.calls, ['count days now', 'undo count days'], 'the next step stops it');
  r.set(three, 'storyStep', 'next');
  r.set(two, 'storyStep', 'current');
  assert.deepEqual(r.calls.at(-1), 'count days now', 'and it counts again on the way back');
  // The pin lets go (a resize to a short window, pinStory's final()): the steps are already all shown.
  r.set(story, 'story', 'static');
  // deepEqual(r.calls, []) above narrows the array's type to never[]; widen it back to read it.
  assert.ok(!(r.calls as string[]).some((c) => c.startsWith('reveal')), 'a story that pinned is never revealed as a list');
});

// ---------------------------------------------------------------------------------------------------------------
// 2. The page script
// ---------------------------------------------------------------------------------------------------------------
const PASS_SCRIPT = 'src/scripts/home-motion-pass.ts';
test('index.astro runs the pass after first paint, loads it and the kit lazily, and not at all under Reduce Motion', () => {
  const index = read('src/pages/index.astro');
  assert.match(scriptOf(index), /^\s*import '@\/scripts\/home-motion-pass';\s*$/, 'the page loads the pass script');
  assert.match(index, /<SiteFooter\s*\/>\s*<script>/, 'after the footer, so <main> keeps only the sections');
  const source = stripComments(read(PASS_SCRIPT));
  assert.ok(source, `${PASS_SCRIPT} exists`);
  assert.match(source, /\bafterPaint\(/, 'waits for first paint');
  assert.match(source, /import\('@\/lib\/motion-pass'\)[\s\S]*\.start\(\)/, 'the pass loads lazily and starts');
  assert.match(source, /if\s*\(\s*!prefersReducedMotion\(\)\s*\)/, 'nothing under Reduce Motion');
  assert.doesNotMatch(source, /from\s+['"](?:gsap|lenis|motion|@\/lib\/(?:home-motion|motion-pass))/, 'no motion library up front');
  assert.doesNotMatch(source, /\.style\b|requestAnimationFrame|setInterval/, 'the kit sets the styles and runs the frames');
  const pass = stripComments(read('src/lib/motion-pass.ts'));
  assert.match(pass, /export async function start\(\)[\s\S]*await import\('\.\/home-motion(?:\.ts)?'\)[\s\S]*\bmotionPass\(document,[\s\S]*\bstoryPass\(document,/, 'start() loads the kit, then runs both passes');
  assert.doesNotMatch(pass, /^import\s(?!type\b)/m, 'the pass itself imports nothing up front');
});

// ---------------------------------------------------------------------------------------------------------------
// 3. The whole home page, rendered for real
// ---------------------------------------------------------------------------------------------------------------
let server: ViteDevServer;
let page = '';
before(async () => {
  const config = await getViteConfig(
    { server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'silent' },
    { root, logLevel: 'silent' },
  )({ mode: 'test', command: 'serve' });
  server = await createServer({ ...config, configFile: false });
  // The page builds absolute links from Astro.site, so the container gets the site's own (astro.config.mjs).
  const container = await AstroContainer.create({ astroConfig: { site: 'https://suryad2007.github.io', base: '/healm-site' } });
  const mod = (await server.ssrLoadModule('/src/pages/index.astro')) as { default: Parameters<AstroContainer['renderToString']>[0] };
  page = await container.renderToString(mod.default);
});
after(async () => {
  await server?.close();
});

/** The page with scripts, styles, templates and comments blanked to spaces, so positions still line up. */
const masked = () => page.replace(/<!--[\s\S]*?-->|<(script|style|template)\b[\s\S]*?<\/\1>/gi, (m) => ' '.repeat(m.length));
const textOf = (html: string) => decodeEntities(html.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
const startTag = (html: string, at: number) => /^<[^>]*>/.exec(html.slice(at))?.[0] ?? '';
const inside = (blocks: { start: number; end: number }[], at: number) => blocks.some((b) => b.start <= at && at < b.end);

/** Any reveal marker: the pass's data-reveal, or a section script's own (data-strip-reveal, data-tracks-reveal...). */
const REVEAL_MARK = /\sdata-(?:[a-z]+-)?reveal(?=[\s=/>])/;
/** A story's step: shown by its story while it pins, revealed by its script when it doesn't. */
const STEP_MARK = /\sdata-(?:inside-step|sw-step|tracks-step|hk-beat)(?=[\s=/>])/;
/** Any count marker: the pass's data-count, or a section script's own (data-tracks-count, data-lineup-count...). */
const COUNT_MARK = /\sdata-(?:[a-z]+-)?count(?=[\s=/>])/;
/** On the first screen: the kit leaves what's already seen alone (no blink), and the hero runs its own first scan. */
const FIRST_SCREEN = new Set(['PromoBar', 'HomeHero']);

const sections = () => {
  const html = masked();
  return elements(html, (t) => /\sdata-home="/.test(t)).map((b) => ({ ...b, id: /\sdata-home="([^"]+)"/.exec(startTag(html, b.start))![1]! }));
};

test('the page renders all twelve sections', () => {
  assert.deepEqual(sections().map((s) => s.id), [...HOME_SECTIONS]);
});

test('below the first screen, every heading, line, list item, question and button fades in', () => {
  const html = masked();
  const revealed = elements(html, (t) => REVEAL_MARK.test(t));
  const steps = elements(html, (t) => STEP_MARK.test(t));
  // Pictures carry their own note, the 3D stages their own fade, the screen-reader-only text never shows.
  const apart = elements(html, (t) => /^<figure\b/.test(t) || /\sclass="[^"]*\bsr-only\b/.test(t) || /\shidden(?=[\s=/>])/.test(t));
  const missing: string[] = [];
  for (const s of sections()) {
    if (FIRST_SCREEN.has(s.id)) continue;
    const blocks = elements(html.slice(s.start, s.end), (t) => /^<(?:h2|h3|p|li|details|form)\b/.test(t) || /^<a\b[^>]*\sclass="[^"]*\bbtn\b/.test(t));
    for (const b of blocks) {
      const at = s.start + b.start;
      if (!textOf(html.slice(at, s.start + b.end)) || inside(apart, at) || inside(revealed, at) || inside(steps, at)) continue;
      missing.push(`${s.id}: ${startTag(html, at).slice(0, 80)} "${textOf(html.slice(at, s.start + b.end)).slice(0, 40)}"`);
    }
  }
  assert.deepEqual(missing, [], 'each fades in through data-reveal (or its section\'s own reveal), or is a story step');
});

test('every section below the first screen has its heading revealed', () => {
  const html = masked();
  const revealed = elements(html, (t) => REVEAL_MARK.test(t));
  for (const s of sections()) {
    if (FIRST_SCREEN.has(s.id)) continue;
    const h2 = elements(html.slice(s.start, s.end), (t) => /^<h2\b/.test(t))[0];
    assert.ok(h2, `${s.id} has a heading`);
    assert.ok(inside(revealed, s.start + h2.start), `${s.id}'s heading fades in`);
  }
});

test('no reveal marker sits inside a pinned story, where the pin already moves things', () => {
  const html = masked();
  const pins = elements(html, (t) => /\sdata-(?:inside|sw|tracks)-pin(?=[\s=/>])/.test(t));
  const inPin = elements(html, (t) => /\sdata-reveal(?=[\s=/>])/.test(t)).filter((b) => inside(pins, b.start));
  assert.deepEqual(inPin.map((b) => startTag(html, b.start)), []);
});

test('each story reveals its steps when it does not pin (Reduce Motion aside, a phone with no room or no 3D)', () => {
  // Inside the Cuff and the warning: the pass does it, from the story's own data-story (src/lib/motion-pass.ts), so
  // every step carries data-story-reveal, its story is the pinStory element around it, and the scripts carry no kit.
  const html = masked();
  for (const [id, step, file] of [
    ['InsideStory', 'inside-step', 'src/components/home/InsideStory.astro'],
    ['SickWarningStory', 'sw-step', 'src/components/home/SickWarningStory.astro'],
  ] as const) {
    const s = sections().find((x) => x.id === id)!;
    const tags = elements(html.slice(s.start, s.end), (t) => new RegExp(`\\sdata-${step}(?=[\\s=/>])`).test(t)).map((b) => startTag(html, s.start + b.start));
    assert.ok(tags.length >= 3, `${id} has its steps`);
    for (const t of tags) assert.match(t, /\sdata-story-reveal(?=[\s=/>])/, `${id}: each step fades in when the story shows them as a list`);
    const script = scriptOf(read(file));
    assert.match(script, /\bpinStory\(\s*pin,\s*steps\b/, `${id}: pinStory runs on the steps' own pin, so data-story sits around them`);
    assert.doesNotMatch(script, /@\/lib\/home-motion|\breveal\(|\bcountUp\(/, `${id}: nothing of the kit in its first-load script`);
  }
  // The tracks and How the Cuff knows keep their own (their scripts load the kit already, for their own pieces).
  const tracks = scriptOf(read('src/components/home/CuffTracks.astro'));
  assert.match(tracks, /\.ready\b[\s\S]*mode\s*!==\s*'static'[\s\S]*\breveal\(\s*steps\b/, 'the tracks reveal their steps once they know they won\'t pin');
  assert.match(scriptOf(read('src/components/home/HowItKnows.astro')), /\breveal\(/, 'How the Cuff knows reveals its beats');
});

test('only the three facts count, each on its own wherever the page states it, and never a price', () => {
  const html = masked();
  // countUp counts every number in its element (src/lib/home-motion.ts), so a counted element holds one fact and no
  // other number: a span around just the fact, or a line whose only number is the fact.
  const counts = elements(html, (t) => COUNT_MARK.test(t)).map((b) => textOf(html.slice(b.start, b.end)));
  assert.ok(counts.length >= FACTS.length, 'each fact counts somewhere');
  const counted: string[] = [];
  for (const c of counts) {
    const facts = c.match(FACT_TEXT) ?? [];
    assert.equal(facts.length, 1, `"${c}" counts, but only the founding seats, "10 to 14 days" or "1 to 2 days" may, one at a time`);
    assert.doesNotMatch(c.replace(FACT_TEXT, ''), /\d/, `"${c}": nothing but the fact counts`);
    assert.doesNotMatch(c, /[$€£¥]|USD|dollar/i, 'never a price');
    counted.push(facts[0]!);
  }
  for (const f of FACTS) assert.ok(counted.includes(f), `"${f}" counts up`);
  // A tooltip (the at-a-glance grid's lines) shows only on hover or focus, long after its tile came into view: it
  // states the fact still, as the line it is.
  const main = elements(html, (t) => /^<main\b/.test(t))[0]!;
  let body = html.slice(main.start, main.end);
  // The screen-reader copy beside each count (next test) states the fact for the ear only, and never moves.
  const apart = (t: string) => /\srole="tooltip"/.test(t) || /\sclass="[^"]*\bsr-only\b/.test(t);
  for (const tip of elements(body, apart).reverse()) body = body.slice(0, tip.start) + body.slice(tip.end);
  const stated = [...textOf(body).matchAll(FACT_TEXT)].length;
  assert.equal(stated, counts.length, 'every time the page states a fact in its flow, it is wrapped to count (and nothing else is)');
});

test('a screen reader hears each counted fact whole, never the 0 it starts from', () => {
  // countUp writes the start (0) as soon as the pass runs, for a fact still below the view (src/lib/home-motion.ts),
  // and a screen reader reads below the view. So each counting element is hidden from it, and a still copy right
  // after it states the fact.
  const html = masked();
  const counts = elements(html, (t) => COUNT_MARK.test(t));
  assert.ok(counts.length >= FACTS.length, 'the facts count');
  for (const c of counts) {
    const tag = startTag(html, c.start);
    const text = textOf(html.slice(c.start, c.end));
    assert.match(tag, /\saria-hidden="true"/, `${tag}: the counting "${text}" is hidden from screen readers`);
    const next = html.slice(c.end);
    const copy = elements(next, () => true)[0];
    assert.ok(copy && /^\s*$/.test(next.slice(0, copy.start)), `"${text}": a copy follows it at once`);
    assert.match(startTag(next, copy.start), /^<span\b[^>]*\sclass="sr-only"/, `"${text}": the copy is screen-reader-only`);
    assert.equal(textOf(next.slice(copy.start, copy.end)), text, `"${text}": the copy states the same fact`);
  }
});

test('the founding seats count in the promo line, with the price beside them left alone', () => {
  const html = masked();
  const promo = sections().find((s) => s.id === 'PromoBar')!;
  const count = elements(html.slice(promo.start, promo.end), (t) => /\sdata-count(?=[\s=/>])/.test(t))[0];
  assert.ok(count, 'the seats are wrapped');
  const tag = startTag(html, promo.start + count.start);
  assert.match(tag, /\sclass="[^"]*\btabular\b/, 'in tabular figures, so the line holds still while it counts');
  assert.equal(textOf(html.slice(promo.start + count.start, promo.start + count.end)), FACTS[0]);
  assert.match(read('src/components/home/PromoBar.astro'), /data-count>\{seats\}</, 'the seats come from PRICING.md, never typed');
});

test('every photo is in the lifestyle strip, which drifts each one with the scroll; nothing else gets parallax', () => {
  const html = masked();
  const strip = sections().find((s) => s.id === 'LifestyleStrip')!;
  const photos = elements(html, (t) => /^<figure\b/.test(t) && /\sdata-kind="photo"/.test(t));
  assert.ok(photos.length > 0);
  for (const p of photos) assert.ok(p.start >= strip.start && p.end <= strip.end, 'a photo outside the strip would need its own parallax');
  const strips = stripComments(read('src/scripts/lifestyle-strip.ts'));
  assert.match(strips, /\bparallax\(/);
  const callers = readdirSync(`${root}src`, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile() && /\.(?:astro|ts|tsx)$/.test(e.name))
    .map((e) => `${e.parentPath}/${e.name}`.slice(root.length))
    .filter((p) => p !== 'src/lib/home-motion.ts' && /\bparallax\(/.test(stripComments(read(p))));
  assert.deepEqual(callers, ['src/scripts/lifestyle-strip.ts']);
});

test('no CSS hides or moves what the motion pass moves: with JavaScript off every line and number is there', () => {
  const files = readdirSync(`${root}src`, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile() && /\.(?:astro|css)$/.test(e.name))
    .map((e) => `${e.parentPath}/${e.name}`.slice(root.length));
  const offenders: string[] = [];
  for (const f of files) {
    const source = read(f);
    const css = f.endsWith('.css') ? source : [...source.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join('\n');
    for (const rule of stripComments(css).matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      if (/\[data-(?:story-)?(?:reveal|count)\b/.test(rule[1]!) && /\b(?:opacity|transform|visibility|display)\s*:/.test(rule[2]!)) offenders.push(`${f}: ${rule[1]!.trim()}`);
    }
  }
  assert.deepEqual(offenders, []);
  assert.doesNotMatch(masked(), /\sdata-(?:story-)?(?:reveal|count)\b[^>]*\sstyle="[^"]*(?:opacity|transform)/, 'no start state written into the HTML');
});
