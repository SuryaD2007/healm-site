// The hero (homepage v4, Task 4; docs/superpowers/plans/2026-12-14-homepage-v4.md): the owner's headline beside the
// Cuff, its finish and size pickers, and the waitlist button, on the night. Checked here:
//   1. The words: the owner's headline in one constant, the concept label, the button, the option names.
//   2. The pickers: two radio groups that work from the keyboard (src/lib/home-hero.ts pickerStep), with visible
//      focus and 44 px targets, and the script that sends each pick to the live Cuff (setFinish, setSize).
//   3. The picture: Task 16's studio render first (black, Pro), the page's one high-priority image, AVIF first, in
//      its figure with "Concept design"; a swatch cut from each finish's close-up; the 300 ms crossfade; the live 3D
//      only where motion is welcome (the Cuff module, src/scripts/cuff-stage.ts).
//   4. The look: words on flat night at 4.5:1 or more (measured here from the tokens), no scrims, motion in transform
//      and opacity only, the headline and its line fading and rising like the motion kit's reveal.
//   5. The built page: all of the above in the HTML, with nothing hidden without JavaScript.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  CROSSFADE_MS,
  FINISH_NAMES,
  HERO_HEADLINE,
  HERO_LABEL,
  HERO_START,
  LIVE_BOX,
  SIZE_NAMES,
  SWATCH_CROP,
  pickerStep,
  renderKey,
} from '../src/lib/home-hero.ts';
import { FINISHES, SIZES } from '../src/lib/cuff3d/options.ts';
import { renderAlt } from '../src/lib/renders.ts';
import { RISE_PX } from '../src/lib/home-motion.ts';
import { attributesOf, checkPage, decodeEntities, extractPage, findCompetitors } from '../src/lib/words.ts';
import { checkFuture } from '../src/lib/future.ts';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = (p: string) => readFileSync(root + p, 'utf8');

/** The owner's headline (December 14, 2026). */
const HEADLINE = 'Know before you feel it. A doctor in one tap.';
const LABEL = 'Coming 2027. Renders are concept designs.';
const SIZE_KEYS = Object.keys(SIZES) as (keyof typeof SIZES)[];

const component = read('src/components/home/HomeHero.astro');
const front = /^---\r?\n([\s\S]*?)\r?\n---/.exec(component)?.[1] ?? '';
const markup = component.slice(component.indexOf('---', 3) + 3);
const scripts = [...markup.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]!).join('\n');
const withoutComments = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, '');
const css = withoutComments([...markup.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]!).join('\n'));

// ---------------------------------------------------------------------------------------------------------------
// 1. The words
// ---------------------------------------------------------------------------------------------------------------
test('the headline is the owner headline, held in one constant', () => {
  assert.equal(HERO_HEADLINE, HEADLINE);
  assert.equal(HERO_LABEL, LABEL);
  // Written once, in src/lib/home-hero.ts: the component renders it from the constant, never types it again.
  assert.match(front, /\bHERO_HEADLINE\b/, 'the component renders the headline from HERO_HEADLINE');
  for (const sentence of HEADLINE.split(/(?<=\.)\s+/)) {
    assert.ok(!component.includes(sentence), `the component does not type "${sentence}" again`);
  }
});

test('the option names, in the owner order, with black and Pro picked first', () => {
  assert.deepEqual(FINISHES.map((f) => FINISH_NAMES[f]), ['Gold', 'Silver', 'Black']);
  assert.deepEqual(SIZE_KEYS.map((s) => SIZE_NAMES[s]), ['Slim', 'Pro', 'Max']);
  assert.deepEqual(HERO_START, { finish: 'black', size: 'pro' });
  assert.equal(renderKey('gold', 'max'), 'gold-max');
});

// ---------------------------------------------------------------------------------------------------------------
// 2. The pickers: the keyboard
// ---------------------------------------------------------------------------------------------------------------
test('pickerStep: the arrow keys move through a group and wrap, Home and End go to the ends', () => {
  assert.equal(pickerStep('ArrowRight', 0, 3), 1);
  assert.equal(pickerStep('ArrowDown', 1, 3), 2);
  assert.equal(pickerStep('ArrowRight', 2, 3), 0, 'past the last, back to the first');
  assert.equal(pickerStep('ArrowLeft', 0, 3), 2, 'before the first, round to the last');
  assert.equal(pickerStep('ArrowUp', 2, 3), 1);
  assert.equal(pickerStep('Home', 2, 3), 0);
  assert.equal(pickerStep('End', 0, 3), 2);
  for (const key of ['Tab', 'Enter', ' ', 'a', 'Escape']) assert.equal(pickerStep(key, 1, 3), null, `${key} is left to the browser`);
  assert.equal(pickerStep('ArrowRight', -1, 3), 0, 'from nowhere, the first');
  assert.equal(pickerStep('ArrowRight', 0, 0), null, 'an empty group does nothing');
});

test('the script: each pick goes to the live Cuff, and the keys move through the group', () => {
  assert.match(scripts, /\.setFinish\(/, 'a finish pick calls setFinish on the stage');
  assert.match(scripts, /\.setSize\(/, 'a size pick calls setSize on the stage');
  assert.match(scripts, /pickerStep\(/, 'the arrow keys go through pickerStep');
  assert.match(scripts, /addEventListener\(\s*['"]keydown['"]/);
  assert.match(scripts, /addEventListener\(\s*['"]click['"]/);
  assert.match(scripts, /aria-checked/, 'the script keeps aria-checked in step');
  assert.match(scripts, /tabIndex|tabindex/, 'roving tab stop: only the picked option is in the tab order');
});

test('the options: 44 px targets and a visible focus ring on the night', () => {
  const option = cssRule('.hero-option');
  assert.match(option, /min-height\s*:\s*var\(--size-tap\)/);
  assert.match(option, /min-width\s*:\s*var\(--size-tap\)/);
  assert.equal(tokens.get('--size-tap'), '44px');
  const focus = cssRule('.hero-option:focus-visible');
  assert.match(focus, /outline\s*:\s*2px solid var\(--action\)/, 'a 2 px ring in the action color');
  assert.doesNotMatch(css, /outline\s*:\s*(?:none|0)\b/, 'the focus ring is never taken away');
  assert.ok(contrast(night('--action'), night('--night')) >= 3, 'the ring stands out from the night (3:1)');
  assert.ok(contrast(night('--control-border'), night('--night')) >= 3, "an option's edge stands out (3:1)");
});

test('the options: hover only where a pointer hovers, and the pick still shows in high contrast modes', () => {
  // A tap on a phone must not leave an option lit: every :hover rule sits inside @media (hover: hover).
  const ungated = css.replace(/@media\s*\(hover:\s*hover\)\s*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, '');
  assert.doesNotMatch(ungated, /:hover/, 'every hover style is gated behind @media (hover: hover)');
  assert.match(css, /@media\s*\(hover:\s*hover\)/);
  // Forced colors repaint the selection fill and every edge alike, so the picked option keeps a thicker edge.
  const forced = /@media\s*\(forced-colors:\s*active\)\s*\{([\s\S]*?)\n  \}/.exec(css)?.[1] ?? '';
  assert.match(forced, /\.hero-option\[aria-checked="true"\]::before\s*\{[^}]*border-width\s*:\s*3px/);
});

// ---------------------------------------------------------------------------------------------------------------
// 3. The picture and the live Cuff
// ---------------------------------------------------------------------------------------------------------------
test('the live Cuff joins only where motion is welcome, through the Cuff module', () => {
  assert.match(scripts, /import\s+['"]@\/scripts\/cuff-stage['"]/, 'the small element script, never three.js');
  assert.match(scripts, /prefersReducedMotion\(\)/, 'Reduce Motion keeps the studio render');
  assert.doesNotMatch(scripts, /from\s+['"](?:three|gsap|lenis)(?:\/|['"])/, 'nothing heavy in the first-load JavaScript');
  assert.doesNotMatch(scripts, /from\s+['"]@\/lib\/home-motion['"]/, 'the motion kit (gsap) stays out of the first-load JavaScript');
});

test('the crossfade: 300 ms, opacity only', () => {
  assert.equal(CROSSFADE_MS, 300);
  assert.match(scripts, /CROSSFADE_MS/, 'the script waits out the same crossfade');
  assert.match(cssRule('.hero-next'), /transition\s*:\s*opacity 300ms var\(--ease-reveal\)/);
});

test('the renders for the crossfade are encoded exactly as CuffPicture encodes the first one', () => {
  // The same widths and quality give the same files, so the black Pro render the page already has is reused.
  const picture = read('src/components/home/CuffPicture.astro');
  const constant = (source: string, name: string) => new RegExp(`const ${name} = ([^;]+);`).exec(source)?.[1]?.replace(/\s+/g, ' ');
  for (const name of ['WIDTHS', 'QUALITY']) {
    assert.ok(constant(picture, name), `CuffPicture has ${name}`);
    assert.equal(constant(front, name), constant(picture, name), `the hero's ${name} is CuffPicture's`);
  }
});

test('the swatch is cut from inside the close-up, and the live Cuff sits inside the frame', () => {
  const { x, y, size } = SWATCH_CROP;
  assert.ok(x >= 0 && y >= 0 && size > 0 && x + size <= 2400 && y + size <= 3000, 'inside the 2400 x 3000 close-up');
  const { left, top, size: box } = LIVE_BOX;
  assert.ok(left >= 0 && left + box <= 1, 'the live square fits the frame across');
  assert.ok(top >= 0 && top + box * 0.8 <= 1, 'and down (a 4:5 frame)');
});

// ---------------------------------------------------------------------------------------------------------------
// 4. The look: contrast measured from the tokens, no scrims, motion
// ---------------------------------------------------------------------------------------------------------------
/** Custom properties, in the order the hero's ground sets them: tokens.css dark, then home.css, then the night. */
function cssVars(source: string, selector: RegExp): Map<string, string> {
  const found = new Map<string, string>();
  for (const block of withoutComments(source).matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (!selector.test(block[1]!)) continue;
    for (const d of block[2]!.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) found.set(d[1]!, d[2]!.trim());
  }
  return found;
}
const tokens = new Map([
  ...cssVars(read('src/styles/tokens.css'), /(?:^|,)\s*:root\s*(?:,|$)/),
  ...cssVars(read('src/styles/tokens.css'), /\.theme-dark/),
  ...cssVars(read('src/styles/home.css'), /\.home-page\s*$/),
  ...cssVars(read('src/styles/home.css'), /\.home-night\s*$/),
]);
/** A custom property's color on the hero's night, following var() to a hex value. */
function night(name: string, depth = 0): string {
  const v = tokens.get(name);
  assert.ok(v, `${name} is defined for the hero's ground`);
  const ref = /^var\((--[\w-]+)\)$/.exec(v!);
  if (ref) return night(ref[1]!, depth + 1);
  assert.match(v!, /^#[0-9a-f]{6}$/i, `${name} is a hex color (${v})`);
  return v!;
}
function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}
function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
}
/** The declarations of the first rule in the hero's styles whose selector list includes `selector`. */
function cssRule(selector: string): string {
  for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (m[1]!.split(',').map((s) => s.trim()).includes(selector)) return m[2]!;
  }
  assert.fail(`the hero styles have no rule for ${selector}`);
}

test('contrast, measured: every word in the hero is 4.5:1 or more on every ground it can sit on', () => {
  assert.equal(night('--night'), '#0D1F22');
  // The colors words take in the hero: the night's two inks (.home-display and .home-note use them too), whatever
  // the hero's own styles set, and the button's (.btn-primary: --ground on --ink).
  const inks = new Set(['--ink', '--ink-soft']);
  const grounds = new Set(['--night', '--ground']);
  for (const m of css.matchAll(/(?:^|[;{\s])(color|background(?:-color)?)\s*:\s*var\((--[\w-]+)\)/g)) {
    (m[1] === 'color' ? inks : grounds).add(m[2]!);
  }
  const pairs = [...inks].flatMap((ink) => [...grounds].map((ground) => [ink, ground] as const));
  pairs.push(['--ground', '--ink']);
  const measured = pairs.map(([ink, ground]) => ({ ink, ground, ratio: contrast(night(ink), night(ground)) }));
  for (const { ink, ground, ratio } of measured) {
    assert.ok(ratio >= 4.5, `${ink} on ${ground} is ${ratio.toFixed(2)}:1`);
  }
  assert.ok(measured.length >= 5, 'the check reads the hero styles');
});

test('no scrims, shadows, blur or gradients, and the words never sit on the picture', () => {
  assert.doesNotMatch(css, /gradient|box-shadow|text-shadow|drop-shadow|backdrop-filter|blur\(/);
  assert.doesNotMatch(css, /background-image\s*:\s*(?!none)/, 'no picture behind any words');
  const copy = cssRule('.hero-copy');
  assert.doesNotMatch(copy, /position\s*:\s*(?:absolute|fixed)|margin[\w-]*\s*:\s*-/, 'the words keep their own place in the grid');
});

test('motion: transform and opacity only, and none under Reduce Motion', () => {
  const moved = [...css.matchAll(/transition(?:-property)?\s*:\s*([^;}]+)/g)].flatMap((m) =>
    m[1]!.split(',').map((part) => part.trim().split(/\s+/)[0]!),
  );
  assert.ok(moved.length, 'the hero has transitions');
  assert.deepEqual([...new Set(moved)].filter((p) => p !== 'opacity' && p !== 'transform' && p !== 'none'), []);
  for (const m of css.matchAll(/@keyframes\s+[\w-]+\s*\{((?:[^{}]*\{[^{}]*\})*)\s*\}/g)) {
    for (const d of m[1]!.matchAll(/([\w-]+)\s*:/g)) assert.ok(['opacity', 'transform'].includes(d[1]!), `keyframes set ${d[1]}`);
  }
});

test('the headline and the line under it fade and rise, like the motion kit reveal', () => {
  const keyframes = /@keyframes\s+hero-rise\s*\{([\s\S]*?\})\s*\}/.exec(css)?.[1] ?? '';
  assert.match(keyframes, /from\s*\{\s*opacity\s*:\s*0;\s*transform\s*:\s*translate3d\(0,\s*(\d+)px,\s*0\);?\s*\}/);
  const rise = Number(/translate3d\(0,\s*(\d+)px/.exec(keyframes)?.[1]);
  assert.equal(rise, RISE_PX, `the rise is the motion kit's (${RISE_PX} px)`);
  // Only where motion is welcome; the app's reveal curve and time, the second line one stagger later.
  const welcome = /@media \(prefers-reduced-motion: no-preference\)\s*\{([\s\S]*?)\n  \}/.exec(css)?.[1] ?? '';
  assert.match(welcome, /\.hero-title,\s*\.hero-label\s*\{[^}]*animation-name\s*:\s*hero-rise/);
  assert.match(welcome, /animation-duration\s*:\s*var\(--dur-reveal\)/);
  assert.match(welcome, /animation-timing-function\s*:\s*var\(--ease-reveal\)/);
  assert.match(welcome, /\.hero-label\s*\{[^}]*animation-delay\s*:\s*var\(--dur-stagger\)/);
  assert.doesNotMatch(css.replace(welcome, ''), /animation-name\s*:\s*hero-rise/, 'never outside the media query');
});

// ---------------------------------------------------------------------------------------------------------------
// 5. The built page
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
const page = fresh ? readFileSync(built, 'utf8') : '';

/** The hero's HTML on the built home page: from its data-home root to the next section's. */
function heroSection(html: string): string {
  const start = html.search(/<[a-z]+[^>]*\sdata-home="HomeHero"/);
  assert.ok(start >= 0, 'the hero is on the built home page');
  const next = html.slice(start + 1).search(/<[a-z]+[^>]*\sdata-home="/);
  return html.slice(start, next < 0 ? undefined : start + 1 + next);
}
const hero = fresh ? heroSection(page) : '';
const textOf = (html: string) =>
  decodeEntities(html.replace(/<(script|style|template)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
const tags = (html: string, name: string) => [...html.matchAll(new RegExp(`<${name}\\b[^>]*>`, 'g'))].map((m) => m[0]);
/** The element starting at `at` (an index of its start tag), to its own end tag. */
function element(html: string, at: number): string {
  const name = /^<([\w-]+)/.exec(html.slice(at))![1]!;
  const re = new RegExp(`<(/?)${name}\\b[^>]*>`, 'g');
  re.lastIndex = at;
  let depth = 0;
  for (let m = re.exec(html); m; m = re.exec(html)) {
    depth += m[1] ? -1 : 1;
    if (depth === 0) return html.slice(at, m.index + m[0].length);
  }
  return html.slice(at);
}

test('built: the one h1 on the page is the owner headline, in the hero', () => {
  needBuild();
  const h1s = [...page.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/g)];
  assert.equal(h1s.length, 1, 'one h1 on the page');
  assert.ok(hero.includes(h1s[0]![0]), 'and it is the hero');
  assert.equal(textOf(h1s[0]![1]!), HEADLINE);
});

test('built: a labelled data-future hero, with the waitlist button', () => {
  needBuild();
  const rootTag = hero.slice(0, hero.indexOf('>') + 1);
  assert.ok(attributesOf(rootTag).has('data-future'), 'the hero is marked data-future');
  assert.ok(textOf(hero).includes(LABEL), `the label "${LABEL}" is visible`);
  assert.deepEqual(checkFuture(hero), []);
  const links = tags(hero, 'a').filter((t) => attributesOf(t).get('href') === '#waitlist');
  assert.equal(links.length, 1, 'one waitlist button');
  const at = hero.indexOf(links[0]!);
  assert.equal(textOf(element(hero, at)), 'Join the waitlist');
  assert.match(attributesOf(links[0]!).get('class') ?? '', /\bbtn-primary\b/, 'the one primary button');
  assert.match(page, /\sid="waitlist"/, 'the button reaches the waitlist');
});

test('built: two radio groups, Gold Silver Black and Slim Pro Max, black and Pro picked, one tab stop each', () => {
  needBuild();
  const groups = tags(hero, 'div').filter((t) => attributesOf(t).get('role') === 'radiogroup');
  assert.equal(groups.length, 2);
  const expect = [
    { name: 'Finish', options: ['Gold', 'Silver', 'Black'], values: [...FINISHES], picked: 'black' },
    { name: 'Size', options: ['Slim', 'Pro', 'Max'], values: SIZE_KEYS, picked: 'pro' },
  ];
  groups.forEach((tag, i) => {
    const want = expect[i]!;
    assert.equal(attributesOf(tag).get('aria-label'), want.name, 'the group has a name');
    const group = element(hero, hero.indexOf(tag));
    const radios = tags(group, 'button').filter((t) => attributesOf(t).get('role') === 'radio');
    assert.deepEqual(
      radios.map((t) => textOf(element(group, group.indexOf(t)))),
      want.options,
      `${want.name}: the options, in the owner order`,
    );
    for (const [j, t] of radios.entries()) {
      const a = attributesOf(t);
      const picked = want.values[j] === want.picked;
      assert.equal(a.get('type'), 'button');
      assert.equal(a.get('aria-checked'), String(picked), `${want.options[j]}: aria-checked`);
      assert.equal(a.get('tabindex'), picked ? '0' : '-1', `${want.options[j]}: only the picked one is a tab stop`);
      assert.equal(a.get('data-value'), want.values[j]);
    }
  });
});

test('built: each finish shows a round swatch cut from its own close-up', () => {
  needBuild();
  const group = element(hero, hero.search(/<div\b[^>]*role="radiogroup"[^>]*aria-label="Finish"/));
  for (const finish of FINISHES) {
    const at = group.search(new RegExp(`<button\\b[^>]*data-value="${finish}"`));
    const option = element(group, at);
    const imgs = tags(option, 'img');
    assert.equal(imgs.length, 1, `${finish}: one swatch`);
    assert.equal(attributesOf(imgs[0]!).get('alt'), '', 'the swatch is decoration: the name says it');
    const files = [...tags(option, 'source'), ...imgs].flatMap((t) => [attributesOf(t).get('srcset') ?? '', attributesOf(t).get('src') ?? '']).join(' ');
    assert.match(files, new RegExp(`/${finish}-display\\.`), `${finish}: from the ${finish} close-up`);
    for (const other of FINISHES.filter((f) => f !== finish)) assert.doesNotMatch(files, new RegExp(`/${other}-display\\.`));
  }
});

test('built: the first paint is the black Pro studio render, the page LCP image, AVIF first, with its note', () => {
  needBuild();
  const figures = [...hero.matchAll(/<figure\b[^>]*>/g)];
  // One picture in the hero, no lifestyle photo, and one note for the Cuff the reader sees (the owner's gates,
  // December 17: two notes, one under the render and one under the pickers, read as a doubled label). The render and
  // the pickers, whose swatches are cut from the close-ups, share one figure and its one "Concept design" (Task 13's
  // check: every image of the Cuff sits in a noted figure).
  assert.equal(figures.length, 1, 'one figure: the render and the pickers together, no lifestyle photo');
  const figure = element(hero, figures[0]!.index!);
  const a = attributesOf(figures[0]![0]);
  assert.ok(a.has('data-cuff-image'), "Task 13's figure[data-cuff-image]");
  assert.equal(a.get('data-kind'), 'render');
  const captions = [...figure.matchAll(/<figcaption\b[^>]*>([\s\S]*?)<\/figcaption>/g)];
  assert.equal(captions.length, 1, 'one note');
  assert.equal(textOf(captions[0]![1]!), 'Concept design');
  assert.match(figure, /<\/figcaption>\s*<\/figure>$/, 'the note closes the figure, under the Cuff and its pickers');
  assert.equal([...figure.matchAll(/role="radiogroup"/g)].length, 2, 'the pickers are in the figure the note serves');
  const [first] = tags(figure, 'source');
  assert.equal(attributesOf(first!).get('type'), 'image/avif', 'AVIF first');
  assert.match(attributesOf(first!).get('srcset') ?? '', /\/black-pro\.[^ ]*\.avif /, 'the black Pro render');
  const [img] = tags(figure, 'img');
  const i = attributesOf(img!);
  assert.equal(i.get('loading'), 'eager');
  assert.equal(i.get('fetchpriority'), 'high');
  assert.equal(i.get('alt'), renderAlt('black', 'pro'));
  assert.equal(page.match(/\sfetchpriority="high"/g)?.length, 1, 'the only high-priority image on the page');
  const main = page.slice(page.search(/<main\b/));
  assert.equal(main.indexOf(img!), main.search(/<img\b/), 'the first image in the page content');
});

test('built: every finish and size has its render ready for the crossfade', () => {
  needBuild();
  const frame = tags(hero, 'div').find((t) => attributesOf(t).has('data-renders'));
  assert.ok(frame, 'the frame carries the renders');
  const renders = JSON.parse(decodeEntities(attributesOf(frame!).get('data-renders')!)) as Record<string, { avif: string; webp: string; src: string; alt: string }>;
  assert.deepEqual(Object.keys(renders).sort(), FINISHES.flatMap((f) => SIZE_KEYS.map((s) => renderKey(f, s))).sort());
  for (const f of FINISHES) {
    for (const s of SIZE_KEYS) {
      const r = renders[renderKey(f, s)]!;
      assert.match(r.avif, new RegExp(`/${f}-${s}\\.[^ ]*\\.avif \\d+w`), `${f} ${s}: AVIF`);
      assert.match(r.webp, new RegExp(`/${f}-${s}\\.[^ ]*\\.webp \\d+w`), `${f} ${s}: WebP`);
      assert.match(r.src, new RegExp(`/${f}-${s}\\.`), `${f} ${s}: the fallback`);
      assert.equal(r.alt, renderAlt(f, s));
    }
  }
});

test('built: the live Cuff waits in a template, black and Pro, turning, its canvas hidden from screen readers', () => {
  needBuild();
  const template = /<template\b[^>]*data-hero-live[^>]*>([\s\S]*?)<\/template>/.exec(hero)?.[1] ?? '';
  const [stage] = tags(template, 'healm-cuff-stage');
  assert.ok(stage, 'the Cuff module element');
  const a = attributesOf(stage!);
  assert.ok(a.has('data-cuff-stage'));
  assert.deepEqual([a.get('data-finish'), a.get('data-size'), a.get('data-view'), a.get('data-turn')], ['black', 'pro', 'front', 'true']);
  assert.match(template, /\sdata-cuff-canvas\b[^>]*\saria-hidden="true"/);
});

test('built: with no JavaScript the words, the picture and the button are all there and visible', () => {
  needBuild();
  const live = hero.replace(/<template\b[\s\S]*?<\/template>/g, '');
  for (const tag of live.match(/<[a-z][^>]*>/g) ?? []) {
    assert.ok(!/\shidden\b|style="[^"]*(?:opacity:\s*0|display:\s*none|visibility:\s*hidden)/.test(tag), `nothing starts hidden: ${tag}`);
  }
});

test('built: wellness words, no prices, no competitor names', () => {
  needBuild();
  const words = extractPage(`<html><body><main>${hero}</main></body></html>`);
  assert.deepEqual(checkPage('index.html', { ...words, footerText: null }), []);
  assert.deepEqual(findCompetitors(words.text), []);
  assert.doesNotMatch(words.text, /\$\s?\d/, 'no price in the hero');
});
