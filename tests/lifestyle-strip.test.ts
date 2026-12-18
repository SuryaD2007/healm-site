// The lifestyle strip (homepage v4, Task 17 of docs/superpowers/plans/2026-12-14-homepage-v4.md): the nine lifestyle
// photos (Task 15's stripCrops()) right after the hero, where the dark hero hands over to the light page. Grouped by
// finish (gold, silver, black; Slim, Pro, Max within each), each a CuffPicture with its "Concept design.
// AI-generated image." note, lazy. One line above it says "Coming with the Cuff in 2027", inside the data-future
// section. On a phone it is a sideways scroll-snap strip (the page itself never scrolls sideways); from 900 px a calm
// grid, a row per finish. It never moves on its own. Each figure fades in once and its image drifts with the scroll
// (parallax, 0.04): reveal the figure, parallax the image, never both on one element. Under Reduce Motion: no
// parallax, no snap, every photo shown.
//
// The component is rendered with Astro's container (as tests/photos.test.ts renders CuffPicture) and its source read
// for the CSS; its script only loads src/scripts/lifestyle-strip.ts after first paint (the home page's first-load
// JavaScript has a budget, scripts/check-bundle.mjs), and that module is read for the motion. The built page
// (dist/index.html) is checked too once a build newer than src/ is there (npm test runs before npm run build in the
// gate, and a fresh clone has no dist/).
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { createServer, type ViteDevServer } from 'vite';
import { getViteConfig } from 'astro/config';
import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import { FINISHES, SIZES, type Finish, type Size } from '../src/lib/cuff3d/options.ts';
import { CUFF_NOTES } from '../src/lib/cuff-images.ts';
import { checkFuture, elements } from '../src/lib/future.ts';
import { checkPage, extractPage } from '../src/lib/words.ts';
import { HOME_SECTIONS } from '../src/lib/home.ts';
import { PHOTOS, photoAlt } from '../src/lib/photos.ts';

const root = new URL('../', import.meta.url).pathname;
const read = (p: string) => (existsSync(root + p) ? readFileSync(root + p, 'utf8') : '');

const component = read('src/components/home/LifestyleStrip.astro');
const frontmatter = /^---\r?\n([\s\S]*?)\r?\n---/.exec(component)?.[1] ?? '';
const body = component.replace(/^---\r?\n[\s\S]*?\r?\n---/, '');
const stripComments = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
const css = stripComments([...body.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join('\n'));
/** The component's own script: what the page runs up front. */
const inline = stripComments([...body.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]).join('\n'));
/** The strip's script, loaded after first paint: the tab stop and the motion. */
const lazySource = read('src/scripts/lifestyle-strip.ts');
const script = stripComments(lazySource);

/** The kept crops in the strip's order: gold, silver, black; Slim, Pro, Max within each. */
const SIZE_KEYS = Object.keys(SIZES) as Size[];
const ORDER = FINISHES.flatMap((f) => SIZE_KEYS.map((s) => [f, s] as const)).filter(([f, s]) => PHOTOS.some((p) => p.verdict.kept && p.finish === f && p.size === s));

// ---------------------------------------------------------------------------------------------------------------
// Small readers for rendered HTML.
// ---------------------------------------------------------------------------------------------------------------
const attr = (tag: string, name: string): string | undefined => {
  const m = new RegExp(`\\s${name}(?:\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+)))?(?=[\\s/>])`).exec(tag);
  return m ? (m[1] ?? m[2] ?? m[3] ?? '') : undefined;
};
const has = (tag: string, name: string) => attr(tag, name) !== undefined;
const startTag = (html: string, at: number) => /^<[^>]*>/.exec(html.slice(at))?.[0] ?? '';
const textOf = (s: string) => extractPage(s).text.replace(/\s+/g, ' ').trim();

interface Photo {
  figure: string;
  img: string;
  caption: string;
  html: string;
}

/** Every figure[data-cuff-image] in `html`, with its img and its caption's text. */
function photos(html: string): Photo[] {
  return elements(html, (t) => /^<figure\b/i.test(t) && has(t, 'data-cuff-image')).map((b) => {
    const inner = html.slice(b.start, b.end);
    return {
      figure: startTag(html, b.start),
      img: /<img\b[^>]*>/.exec(inner)?.[0] ?? '',
      caption: textOf(/<figcaption\b[^>]*>([\s\S]*?)<\/figcaption>/.exec(inner)?.[1] ?? ''),
      html: inner,
    };
  });
}

/** The strip's finish groups: each element marked data-finish, with the photos inside it. */
function groups(html: string): { finish: string; tag: string; photos: Photo[] }[] {
  return elements(html, (t) => has(t, 'data-finish')).map((b) => {
    const tag = startTag(html, b.start);
    return { finish: attr(tag, 'data-finish') ?? '', tag, photos: photos(html.slice(b.start, b.end)) };
  });
}

// ---------------------------------------------------------------------------------------------------------------
// The rules, each a function of rendered HTML (the component, or its section on the built page).
// ---------------------------------------------------------------------------------------------------------------
function photoProblems(html: string): string[] {
  const problems: string[] = [];
  const all = photos(html);
  const want = ORDER.map(([f, s]) => photoAlt(f, s));
  const alts = all.map((p) => attr(p.img, 'alt') ?? '');
  if (JSON.stringify(alts) !== JSON.stringify(want)) problems.push(`the photos are ${alts.join(' | ') || 'none'}, want ${want.join(' | ')}`);
  for (const p of all) {
    const alt = attr(p.img, 'alt') ?? '(no alt)';
    if (attr(p.figure, 'data-kind') !== 'photo') problems.push(`${alt}: not data-kind="photo"`);
    if (!p.caption.includes(CUFF_NOTES.photo)) problems.push(`${alt}: its caption "${p.caption}" lacks "${CUFF_NOTES.photo}"`);
    if (attr(p.img, 'loading') !== 'lazy') problems.push(`${alt}: not loading="lazy"`);
    if (has(p.img, 'fetchpriority')) problems.push(`${alt}: asks for high priority`);
    if (!/<source\b[^>]*type="image\/avif"/.test(p.html)) problems.push(`${alt}: no AVIF (not a CuffPicture)`);
  }
  return problems;
}

function groupProblems(html: string): string[] {
  const problems: string[] = [];
  const found = groups(html);
  const finishes = found.map((g) => g.finish);
  const want = FINISHES.filter((f) => ORDER.some(([of]) => of === f));
  if (JSON.stringify(finishes) !== JSON.stringify(want)) problems.push(`the groups are ${finishes.join(', ') || 'none'}, want ${want.join(', ')}`);
  for (const g of found) {
    const alts = g.photos.map((p) => attr(p.img, 'alt') ?? '');
    const mine = ORDER.filter(([f]) => f === g.finish).map(([f, s]) => photoAlt(f, s));
    if (JSON.stringify(alts) !== JSON.stringify(mine)) problems.push(`the ${g.finish} group holds ${alts.join(' | ') || 'nothing'}`);
    if (attr(g.tag, 'role') !== 'group' || !attr(g.tag, 'aria-label')) problems.push(`the ${g.finish} group is not a named role="group"`);
  }
  return problems;
}

/** The scroller: a focusable, named region holding every photo, after the words. */
function trackProblems(html: string): string[] {
  const tracks = elements(html, (t) => has(t, 'data-strip-track'));
  if (tracks.length !== 1) return [`want one data-strip-track, found ${tracks.length}`];
  const track = tracks[0]!;
  const tag = startTag(html, track.start);
  const problems: string[] = [];
  if (attr(tag, 'tabindex') !== '0') problems.push('the strip is not keyboard reachable (tabindex="0")');
  if (attr(tag, 'role') !== 'region') problems.push('the strip is not role="region"');
  if (!attr(tag, 'aria-label')?.trim()) problems.push('the strip has no accessible name (aria-label)');
  if (photos(html.slice(track.start, track.end)).length !== photos(html).length) problems.push('a photo sits outside the strip');
  return problems;
}

/** The section: its root, the future label above the strip, and no Cuff word outside it. */
function copyProblems(html: string): string[] {
  const problems: string[] = [];
  const sections = elements(html, (t) => attr(t, 'data-home') === 'LifestyleStrip');
  if (sections.length !== 1) return [`want one data-home="LifestyleStrip", found ${sections.length}`];
  const section = sections[0]!;
  const tag = startTag(html, section.start);
  if (!/^<section\b/.test(tag)) problems.push('the root is not a <section>');
  if (attr(tag, 'id') !== 'lifestyle') problems.push('the root is not id="lifestyle"');
  if (!has(tag, 'data-future')) problems.push('the section is not data-future');
  if (attr(tag, 'aria-labelledby') !== 'lifestyle-title') problems.push('the section is not labelled by lifestyle-title');
  const classes = (attr(tag, 'class') ?? '').split(/\s+/);
  for (const c of ['home-section', 'strip', 'theme-light']) if (!classes.includes(c)) problems.push(`the root lacks .${c}`);
  const inner = html.slice(section.start, section.end);
  const track = elements(inner, (t) => has(t, 'data-strip-track'))[0];
  const above = track ? inner.slice(0, track.start) : inner;
  const lines = [...above.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/g)].map((m) => textOf(m[1]!));
  if (!lines.some((l) => /Coming with the Cuff in 2027/.test(l))) problems.push('no line above the strip says "Coming with the Cuff in 2027"');
  if (!/<h2\b[^>]*\sid="lifestyle-title"/.test(above)) problems.push('no h2#lifestyle-title above the strip');
  for (const p of checkFuture(html)) problems.push(`future: ${p.snippet}`);
  return problems;
}

// ---------------------------------------------------------------------------------------------------------------
// The component, rendered.
// ---------------------------------------------------------------------------------------------------------------
let server: ViteDevServer;
let container: AstroContainer;
let rendered = '';
before(async () => {
  const config = await getViteConfig(
    { server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'silent' },
    { root, logLevel: 'silent' },
  )({ mode: 'test', command: 'serve' });
  server = await createServer({ ...config, configFile: false });
  container = await AstroContainer.create();
  const mod = (await server.ssrLoadModule('/src/components/home/LifestyleStrip.astro')) as { default: Parameters<AstroContainer['renderToString']>[0] };
  rendered = await container.renderToString(mod.default);
});
after(async () => {
  await server?.close();
});

test('nine photos from stripCrops(), gold then silver then black, Slim then Pro then Max, each with its own alt', () => {
  assert.equal(ORDER.length, 9, 'Task 15 kept all nine crops');
  assert.match(frontmatter, /import \{[^}]*\bstripCrops\b[^}]*\} from '@\/lib\/photos'/, 'the photos come from stripCrops()');
  assert.match(frontmatter, /import CuffPicture from '\.\/CuffPicture\.astro'|import CuffPicture from '@\/components\/home\/CuffPicture\.astro'/);
  assert.match(body, /<CuffPicture\b[^>]*\skind="photo"/, 'each is a CuffPicture photo');
  assert.doesNotMatch(body, /<CuffPicture\b[^>]*\seager\b/, 'no photo loads eagerly');
  assert.equal(photos(rendered).length, 9);
  assert.deepEqual(photoProblems(rendered), []);
});

test('the photos are grouped by finish, each group a named role="group"', () => {
  assert.deepEqual(groupProblems(rendered), []);
});

test('each photo carries its note, "Concept design. AI-generated image.", and its finish and size', () => {
  const names: Record<string, string> = { gold: 'Gold', silver: 'Silver', black: 'Black', slim: 'Slim', pro: 'Pro', max: 'Max' };
  assert.equal(photos(rendered).length, ORDER.length);
  photos(rendered).forEach((p, i) => {
    const [f, s] = ORDER[i]!;
    assert.match(p.caption, new RegExp(`^${names[f]}, ${names[s]}\\. ${CUFF_NOTES.photo.replace(/\./g, '\\.')}$`), p.caption);
  });
});

test('one line above the strip says "Coming with the Cuff in 2027", inside the data-future section, on the light ground', () => {
  assert.deepEqual(copyProblems(rendered), []);
  // Wellness words only: no medical claims, made-up proof, emoji or prices of our own.
  assert.deepEqual(checkPage('LifestyleStrip', { ...extractPage(rendered), footerText: null }), []);
});

test('the strip is a focusable, named region holding every photo, after the words', () => {
  assert.deepEqual(trackProblems(rendered), []);
});

// ---------------------------------------------------------------------------------------------------------------
// The CSS: a scroll-snap strip on phones, a calm grid from 900 px, nothing hidden, Reduce Motion.
// ---------------------------------------------------------------------------------------------------------------
/** The rules inside `@media <query>` blocks (one level of nesting), and the CSS outside every @media. */
function mediaBlocks(source: string): { query: string; inner: string }[] {
  const out: { query: string; inner: string }[] = [];
  const re = /@media\s*([^{]+)\{/g;
  for (let m = re.exec(source); m; m = re.exec(source)) {
    let depth = 1;
    let i = re.lastIndex;
    for (; i < source.length && depth; i++) depth += source[i] === '{' ? 1 : source[i] === '}' ? -1 : 0;
    out.push({ query: m[1]!.trim(), inner: source.slice(re.lastIndex, i - 1) });
  }
  return out;
}
const outsideMedia = (source: string) => {
  let out = source;
  for (const b of mediaBlocks(source)) out = out.replace(b.inner, '');
  return out;
};
/** The declarations of every rule whose selector names `cls`. */
const declarations = (source: string, cls: string) =>
  [...source.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter((m) => new RegExp(`\\.${cls}(?![\\w-])`).test(m[1]!)).map((m) => m[2]!).join(';');

const wide = mediaBlocks(css).filter((b) => /min-width:\s*900px/.test(b.query)).map((b) => b.inner).join('\n');
const reduce = mediaBlocks(css).filter((b) => /prefers-reduced-motion:\s*reduce/.test(b.query)).map((b) => b.inner).join('\n');
const moving = mediaBlocks(css).filter((b) => /prefers-reduced-motion:\s*no-preference/.test(b.query)).map((b) => b.inner).join('\n');
const phone = outsideMedia(css);

test('on a phone the strip scrolls sideways and snaps photo by photo; the page itself does not', () => {
  const track = declarations(phone, 'strip-track');
  assert.match(track, /overflow-x:\s*auto/, 'the strip scrolls sideways');
  assert.match(track, /scroll-snap-type:\s*x mandatory/, 'and snaps');
  assert.match(track, /overscroll-behavior-x:\s*contain/, 'a swipe at its end does not turn into the browser\'s back');
  assert.match(phone, /scroll-snap-align:\s*start/, 'each photo is a snap point');
  assert.match(phone, /width:\s*min\(80vw,/, 'a photo is 80% of the view wide, so the next one peeks');
  assert.match(track, /scroll-padding-inline:/, 'snapped photos line up with the page column');
  assert.doesNotMatch(css, /\b100vw\b/, 'nothing is as wide as the view plus its scrollbar');
});

test('from 900 px it is a calm grid: no sideways scroll, three across, a row per finish', () => {
  assert.ok(wide, 'a @media (min-width: 900px) block');
  const track = declarations(wide, 'strip-track');
  assert.match(track, /overflow(?:-x)?:\s*visible/, 'no sideways scroll on desktop');
  assert.match(track, /scroll-snap-type:\s*none/, 'nothing to snap');
  assert.match(declarations(wide, 'strip-group'), /grid-template-columns:\s*repeat\(3,/, 'three across');
});

test('the strip is keyboard reachable with a visible focus ring', () => {
  assert.match(css, /\.strip-track:focus-visible\s*\{[^}]*outline-offset/, 'the focus ring shows inside the strip, not clipped');
});

test('every photo is visible without JavaScript and under Reduce Motion: no CSS hides one', () => {
  assert.doesNotMatch(css, /opacity:\s*0(?![.\d])|visibility:\s*hidden|display:\s*none/, 'CSS never hides a photo; only the reveal script fades one in');
});

test('Reduce Motion: no snap and no smooth scroll, and the image keeps its whole frame', () => {
  assert.match(declarations(reduce, 'strip-track'), /scroll-snap-type:\s*none/, 'no snap animation under Reduce Motion');
  assert.doesNotMatch(css, /scroll-behavior:\s*smooth/, 'never a smooth scroll of its own');
  // The room the parallax needs (the image a little larger than its frame) only where the image moves.
  assert.match(moving, /scale:\s*1\.\d+/, 'the image is scaled for its drift only where motion is welcome');
  assert.doesNotMatch(outsideMedia(css), /\bscale:/, 'never scaled under Reduce Motion');
});

test('motion is transform and opacity only, with no CSS animation or transition of its own', () => {
  assert.doesNotMatch(css, /\banimation(?:-name)?\s*:|@keyframes|\btransition\s*:/, 'no CSS animation in the strip');
  assert.doesNotMatch(css, /box-shadow|text-shadow|drop-shadow|gradient\(|backdrop-filter/, 'no shadows, gradients or glass');
});

// ---------------------------------------------------------------------------------------------------------------
// The script: never auto-scrolls; reveal the figure, parallax the image (0.04); nothing under Reduce Motion.
// ---------------------------------------------------------------------------------------------------------------
test('the strip adds almost nothing to first-load JavaScript: one import() of its script after first paint', () => {
  const staticImports = [...inline.matchAll(/^\s*import\s+[^'"]*?from\s+'([^']+)'/gm)].map((m) => m[1]);
  assert.deepEqual(staticImports, ['@/lib/idle'], 'up front it needs only the after-paint helper');
  assert.match(inline, /\bidle\(\s*\(\)\s*=>[\s\S]*import\(\s*'@\/scripts\/lifestyle-strip'\s*\)/, 'the strip\'s script loads after first paint');
  assert.ok(lazySource, 'src/scripts/lifestyle-strip.ts');
  assert.doesNotMatch(script, /^\s*import\s[^(]*from\s+'(?:@\/lib\/home-motion|gsap|lenis|three)[^']*'/m, 'the motion kit is never a static import');
});

test('the tab stop is there only while the strip scrolls sideways (railFocus)', () => {
  assert.match(script, /import\s*\{[^}]*\brailFocus\b[^}]*\}\s*from\s*'@\/lib\/cuff-lineup'/);
  assert.match(script, /\brailFocus\(\s*track\b/);
  assert.match(script, /querySelectorAll(?:<\w+>)?\(\s*'\[data-strip\]'\s*\)/, 'it finds each strip');
});

test('it never auto-scrolls: no scroll calls, timers, autoplay or frame loops of its own', () => {
  assert.ok(inline, 'a script');
  assert.ok(script, 'src/scripts/lifestyle-strip.ts');
  for (const source of [component, lazySource]) {
    assert.doesNotMatch(
      source,
      /\bscrollTo\b|\bscrollBy\b|\bscrollLeft\b|\bscrollIntoView\b|\bsetInterval\b|\bsetTimeout\b|\bautoplay\b|requestAnimationFrame|new FrameLoop\b|\.play\(/,
    );
  }
});

test('each figure fades in once and its image drifts with the scroll at 0.04; never both on one element', () => {
  assert.match(script, /import\(\s*'@\/lib\/home-motion'\s*\)/, 'the motion kit loads after first paint, through home-motion.ts');
  assert.match(script, /\bparallax\(\s*(\w+)\s*,\s*0\.04\s*\)/, 'parallax(…, 0.04)');
  const target = /\bparallax\(\s*(\w+)\s*,\s*0\.04\s*\)/.exec(script)![1]!;
  assert.match(script, new RegExp(`\\b${target}\\b[^;\\n]*querySelector(?:<\\w+>)?\\(\\s*'img'\\s*\\)`), 'the parallax moves the img inside its figure');
  assert.match(script, /\breveal\(/, 'the figures are revealed');
  assert.match(script, /querySelectorAll(?:<\w+>)?\(\s*'\[data-cuff-image\]'\s*\)/, 'the reveal takes the figures');
  assert.doesNotMatch(script, /reveal\([^)]*img/, 'the reveal never takes an image');
});

test('under Reduce Motion the script loads no motion at all', () => {
  assert.match(script, /prefersReducedMotion\(\)/, 'it asks first');
  const guard = script.indexOf('prefersReducedMotion()');
  const load = script.indexOf("import('@/lib/home-motion')");
  assert.ok(guard >= 0 && load > guard, 'the motion kit loads only after the Reduce Motion check');
});

// ---------------------------------------------------------------------------------------------------------------
// The rules catch what they should.
// ---------------------------------------------------------------------------------------------------------------
const figure = (f: Finish, s: Size, o: { lazy?: boolean; note?: string } = {}) =>
  `<figure class="cuff-picture" data-cuff-image data-kind="photo"><picture><source type="image/avif" srcset="a.avif 480w" />` +
  `<img src="a.jpg" alt="${photoAlt(f, s)}"${o.lazy === false ? '' : ' loading="lazy"'} /></picture>` +
  `<figcaption>${o.note ?? CUFF_NOTES.photo}</figcaption></figure>`;
const group = (f: Finish, inner?: string) =>
  `<div role="group" aria-label="${f}" data-finish="${f}">${inner ?? ORDER.filter(([of]) => of === f).map(([, s]) => figure(f, s)).join('')}</div>`;
const good =
  '<section id="lifestyle" class="home-section strip theme-light" data-home="LifestyleStrip" data-future aria-labelledby="lifestyle-title">' +
  '<div><h2 id="lifestyle-title">From first coffee to last set.</h2><p>The Healm Cuff in gold.</p><p>Coming with the Cuff in 2027.</p></div>' +
  `<div role="region" aria-label="Photos" tabindex="0" data-strip-track>${FINISHES.map((f) => group(f)).join('')}</div></section>`;

test('rules: a good sample passes them all', () => {
  assert.deepEqual([...photoProblems(good), ...groupProblems(good), ...trackProblems(good), ...copyProblems(good)], []);
});
test('rules: catch a missing or swapped photo, an eager one and a missing note', () => {
  assert.ok(photoProblems(good.replace(figure('black', 'max'), '')).some((p) => /the photos are/.test(p)));
  const swapped = good.replace(figure('gold', 'slim') + figure('gold', 'pro'), figure('gold', 'pro') + figure('gold', 'slim'));
  assert.ok(photoProblems(swapped).some((p) => /the photos are/.test(p)));
  assert.ok(photoProblems(good.replace(figure('silver', 'pro'), figure('silver', 'pro', { lazy: false }))).some((p) => /not loading="lazy"/.test(p)));
  assert.ok(photoProblems(good.replace(figure('gold', 'max'), figure('gold', 'max', { note: 'Concept design' }))).some((p) => /lacks/.test(p)));
});
test('rules: catch a photo in the wrong group, an unnamed group and a group out of order', () => {
  const moved = good.replace(figure('black', 'slim'), '').replace(figure('silver', 'max'), figure('silver', 'max') + figure('black', 'slim'));
  assert.ok(groupProblems(moved).some((p) => /the silver group holds/.test(p)));
  assert.ok(groupProblems(good.replace('role="group" aria-label="gold"', '')).some((p) => /not a named role="group"/.test(p)));
  assert.ok(groupProblems(good.replace(group('gold') + group('silver'), group('silver') + group('gold'))).some((p) => /the groups are/.test(p)));
});
test('rules: catch a strip that cannot be focused or named, and a photo outside it', () => {
  assert.ok(trackProblems(good.replace('tabindex="0" ', '')).some((p) => /keyboard reachable/.test(p)));
  assert.ok(trackProblems(good.replace('aria-label="Photos" ', '')).some((p) => /accessible name/.test(p)));
  assert.ok(trackProblems(good.replace('<div role="region"', `${figure('gold', 'slim')}<div role="region"`)).some((p) => /outside the strip/.test(p)));
});
test('rules: catch a missing future label, a section that is not data-future and a dark ground', () => {
  assert.ok(copyProblems(good.replace('<p>Coming with the Cuff in 2027.</p>', '')).some((p) => /Coming with the Cuff in 2027/.test(p)));
  assert.ok(copyProblems(good.replace(' data-future ', ' ')).some((p) => /not data-future/.test(p)));
  assert.ok(copyProblems(good.replace('<p>Coming with the Cuff in 2027.</p>', '')).some((p) => /^future:/.test(p)), 'the Cuff named outside a labelled block');
  assert.ok(copyProblems(good.replace(' theme-light"', '"')).some((p) => /\.theme-light/.test(p)));
});

// ---------------------------------------------------------------------------------------------------------------
// On the page: right after the hero, in the owner's order.
// ---------------------------------------------------------------------------------------------------------------
test('the strip is on the page right after the hero (src/lib/home.ts and index.astro)', () => {
  assert.equal(HOME_SECTIONS[HOME_SECTIONS.indexOf('HomeHero') + 1], 'LifestyleStrip');
  const index = read('src/pages/index.astro');
  assert.match(index, /import LifestyleStrip from '@\/components\/home\/LifestyleStrip\.astro';/);
  assert.match(index, /<HomeHero\s*\/>\s*<LifestyleStrip\s*\/>/, 'rendered right after the hero');
});

const built = new URL('../dist/index.html', import.meta.url);
const builtHome = existsSync(built) ? readFileSync(built, 'utf8') : '';
const newest = (dir: string): number =>
  Math.max(...readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => statSync(`${e.parentPath}/${e.name}`).mtimeMs));
const freshBuild = /\sdata-home="/.test(builtHome) && statSync(built).mtimeMs >= newest(`${root}src`);
test('the built page: the strip right after the hero, its nine lazy photos and its label', { skip: !freshBuild && 'no homepage v4 build newer than src/ (run npm run build)' }, () => {
  const order = [...builtHome.replace(/<!--[\s\S]*?-->|<(script|style|template)\b[\s\S]*?<\/\1>/gi, '').matchAll(/<[a-zA-Z][^>]*\sdata-home="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(order[order.indexOf('HomeHero') + 1], 'LifestyleStrip');
  const section = elements(builtHome, (t) => attr(t, 'data-home') === 'LifestyleStrip')[0];
  assert.ok(section, 'the section is on the page');
  const html = builtHome.slice(section.start, section.end);
  assert.deepEqual([...photoProblems(html), ...groupProblems(html), ...trackProblems(html), ...copyProblems(html)], []);
});
