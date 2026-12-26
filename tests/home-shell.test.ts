// The homepage v4 shell (docs/superpowers/plans/2026-12-14-homepage-v4.md, Tasks 2, 13 and 12): the owner's twelve
// sections in the owner's order, of which the live version renders the ones that are built, so no placeholder ships
// (Task 12; all twelve since Tasks 10 and 17); the shared custom properties in src/styles/home.css, one display font and one body font, both
// loaded from this site, and the design rules every later section keeps (no shadows, no gradients, motion only when
// welcome). Each rule is a pure function, run on the real files and on a short string that breaks it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { HELD_SECTIONS, HOME_SECTIONS, OWNER_ORDER } from '../src/lib/home.ts';

const root = new URL('../', import.meta.url).pathname;
const read = (p: string) => readFileSync(root + p, 'utf8');

const index = read('src/pages/index.astro');
const homeCss = existsSync(`${root}src/styles/home.css`) ? read('src/styles/home.css') : '';
const base = read('src/layouts/Base.astro');
const componentFiles = existsSync(`${root}src/components/home`)
  ? readdirSync(`${root}src/components/home`).filter((f) => f.endsWith('.astro')).map((f) => `src/components/home/${f}`)
  : [];
const components = componentFiles.map((f) => [f, read(f)] as const);

const withoutComments = (s: string) => s.replace(/<!--[\s\S]*?-->/g, '').replace(/\{\/\*[\s\S]*?\*\/\}/g, '');
const markupOf = (astro: string) => withoutComments(astro.replace(/^---\r?\n[\s\S]*?\r?\n---/, ''));
const stylesOf = (astro: string) => [...astro.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join('\n');
const cssWithoutComments = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, '');

/** What <main id="main"> renders: its tags in order, and whatever else it holds. */
function mainOf(page: string): { tags: string[]; rest: string } | null {
  const m = /<main\s+id="main"[^>]*>([\s\S]*?)<\/main>/.exec(markupOf(page));
  if (!m) return null;
  const tags = [...m[1].matchAll(/<([A-Za-z][\w.]*)\b[^>]*\/?>/g)].map((t) => t[1]);
  const rest = m[1].replace(/<([A-Za-z][\w.]*)\b[^>]*\/>/g, '').trim();
  return { tags, rest };
}

function orderProblems(page: string, held: readonly string[] = HELD_SECTIONS): string[] {
  const main = mainOf(page);
  if (!main) return ['no <main id="main">'];
  const problems: string[] = [];
  if (JSON.stringify(main.tags) !== JSON.stringify(HOME_SECTIONS)) {
    problems.push(`main renders ${main.tags.join(', ') || 'nothing'}, not ${HOME_SECTIONS.join(', ')}`);
  }
  if (main.rest) problems.push(`main holds more than the sections: ${main.rest.slice(0, 60)}`);
  for (const name of HOME_SECTIONS) {
    if (!new RegExp(`import ${name} from '@/components/home/${name}\\.astro';`).test(page)) {
      problems.push(`${name} is not imported from src/components/home/`);
    }
  }
  for (const m of page.matchAll(/from '@\/components\/(chapters\/\w+|Hero|Faq)\.astro'/g)) {
    problems.push(`the old ${m[1]} is still imported`);
  }
  for (const name of held) {
    if (new RegExp(`from '@/components/home/${name}\\.astro'`).test(page)) problems.push(`${name} is held until after launch, but still imported`);
  }
  return problems;
}

/** The first element of a component's markup must carry data-home="<name>". */
function rootProblems(name: string, astro: string): string[] {
  const first = /<[a-zA-Z][^>]*>/.exec(markupOf(astro).replace(/<(script|style)\b[\s\S]*?<\/\1>/g, ''))?.[0] ?? '';
  return first.includes(`data-home="${name}"`) ? [] : [`${name}: its root element has no data-home="${name}" (found ${first || 'no element'})`];
}

const PROPERTIES = ['--font-display', '--font-body', '--ink', '--paper', '--night', '--accent', ...Array.from({ length: 8 }, (_, i) => `--space-${i + 1}`)];
const propertyProblems = (css: string) =>
  PROPERTIES.filter((p) => !new RegExp(`(?:^|[;{\\s])${p}\\s*:`).test(cssWithoutComments(css))).map((p) => `home.css does not define ${p}`);

/** Every font-family in the home styles is one of the two home faces (or inherits). */
function familyProblems(css: string): string[] {
  return [...cssWithoutComments(css).matchAll(/(?:^|[;{\s])font-family\s*:\s*([^;}]+)/g)]
    .map((m) => m[1].trim())
    .filter((v) => !/^(?:var\(--font-(?:display|body)\)|inherit)$/.test(v))
    .map((v) => `font-family: ${v} (use var(--font-display) or var(--font-body))`);
}

/** The @font-face rules in `source`: each needs font-display: swap and a src on this site that exists in public/. */
function fontFaceProblems(source: string): string[] {
  const problems: string[] = [];
  // A body may hold Base.astro's ${url('...')} template expressions.
  for (const m of source.matchAll(/@font-face\s*\{((?:\$\{[^}]*\}|[^}])*)\}/g)) {
    const body = m[1];
    if (!/font-display\s*:\s*swap/.test(body)) problems.push(`@font-face without font-display: swap: ${body.slice(0, 60)}`);
    for (const u of body.matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/g)) {
      const src = u[1];
      if (/^(?:[a-z]+:)?\/\//i.test(src)) {
        problems.push(`@font-face loads from another server: ${src}`);
        continue;
      }
      const file = /\$\{url\('([^']+)'\)\}/.exec(src)?.[1] ?? src.replace(/^\/healm-site\//, '');
      if (!existsSync(`${root}public/${file}`)) problems.push(`@font-face names a file not in public/: ${file}`);
    }
  }
  return problems;
}

/** No shadows and no gradients (CLAUDE.md, Design rules). */
function decorationProblems(css: string): string[] {
  const clean = cssWithoutComments(css);
  return [...clean.matchAll(/\b(?:box-shadow|text-shadow|drop-shadow|[\w-]*gradient)\s*[:(]/g)]
    .filter((m) => !/^[^:]*:\s*none\b/.test(clean.slice(m.index, m.index + m[0].length + 8)))
    .map((m) => `uses ${m[0].replace(/\s*[:(]$/, '')}`);
}

/** Every CSS animation sits inside @media (prefers-reduced-motion: no-preference); "animation: none" may go anywhere. */
function motionProblems(css: string): string[] {
  const clean = cssWithoutComments(css);
  const problems: string[] = [];
  const stack: boolean[] = [];
  let welcome = 0;
  for (const m of clean.matchAll(/[{}]|(?:^|[;\s])animation(?:-name|-timeline)?\s*:\s*([^;}]+)/g)) {
    if (m[0] === '{') {
      const opener = clean.slice(clean.lastIndexOf('}', m.index) + 1, m.index);
      const ok = /@media[^{]*prefers-reduced-motion\s*:\s*no-preference/.test(opener);
      stack.push(ok);
      if (ok) welcome += 1;
    } else if (m[0] === '}') {
      if (stack.pop()) welcome -= 1;
    } else if (welcome === 0 && !/^none\b/.test(m[1]!.trim())) {
      problems.push(`animation outside prefers-reduced-motion: no-preference: ${m[0].trim().slice(0, 60)}`);
    }
  }
  return problems;
}

/** Links into the home page ("#x", "/healm-site/#x", "/healm-site/index.html#x") whose target id is not on it. */
function fragmentProblems(html: string, base = '/healm-site/'): string[] {
  const page = html.replace(/<!--[\s\S]*?-->|<(script|style|template)\b[\s\S]*?<\/\1>/gi, '');
  const ids = new Set([...page.matchAll(/\sid\s*=\s*["']([^"']+)["']/g)].map((m) => m[1]));
  const home = new RegExp(`^(?:${base.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:index\\.html)?)?#(.+)$`);
  const problems: string[] = [];
  for (const m of page.matchAll(/<a\b[^>]*\shref\s*=\s*["']([^"']*)["']/g)) {
    const id = home.exec(m[1])?.[1];
    if (id && !ids.has(decodeURIComponent(id))) problems.push(`${m[1]} has no target on the page`);
  }
  return [...new Set(problems)];
}

// After npm run build, as main's other after-build tests (no skip: tests/no-skip.test.ts). dist/ must be a homepage
// v4 build (its sections carry data-home).
const built = new URL('../dist/index.html', import.meta.url);
const builtHome = existsSync(built) ? readFileSync(built, 'utf8') : '';
const v4Build = /\sdata-home="/.test(builtHome);
test('every link to a place on the built home page reaches it', () => {
  assert.ok(v4Build, 'no homepage v4 build in dist/: run npm run build first');
  assert.deepEqual(fragmentProblems(builtHome), []);
});
test('fragments: catches a link to a missing section, ignores other pages and scripts', () => {
  const html = '<a href="#waitlist">a</a><a href="/healm-site/#scan">b</a><a href="/healm-site/support.html#x">c</a><script>"<a href=\\"#nope\\">"</script><section id="waitlist"></section>';
  assert.deepEqual(fragmentProblems(html), ['/healm-site/#scan has no target on the page']);
  assert.deepEqual(fragmentProblems('<a href="/healm-site/index.html#top">x</a><div id="top"></div>'), []);
});

// The owner's order, written out so a change to src/lib/home.ts cannot move a section unnoticed: the afternoon's ten
// sections plus the evening's two (Task 13). The lifestyle strip carries the dark hero into the light page; What the
// Cuff tracks follows Sick Warning, the feature it leads with.
const WRITTEN_ORDER = [
  'PromoBar', // promo bar
  'HomeHero', // hero
  'LifestyleStrip', // lifestyle strip
  'InsideStory', // inside story
  'SickWarningStory', // Sick Warning
  'CuffTracks', // What the Cuff tracks
  'WhatHealmDoes', // What Healm does
  'CuffLineup', // lineup
  'Membership', // membership
  'Students', // students
  'HowItKnows', // how the Cuff knows
  'FaqWaitlist', // FAQ and waitlist
];
// The first live version (the plan's "The first live version", the owner, December 16, 2026; Task 12): the sections
// that are not built yet stay out of the page until their tasks land after launch, so no placeholder ships. Task 10
// brought back Built for students and How the Cuff knows, and Task 17 the lifestyle strip after the hero: none is held.
const WRITTEN_HELD: string[] = [];
const WRITTEN_FIRST_LIVE = [
  'PromoBar',
  'HomeHero',
  'LifestyleStrip',
  'InsideStory',
  'SickWarningStory',
  'CuffTracks',
  'WhatHealmDoes',
  'CuffLineup',
  'Membership',
  'Students',
  'HowItKnows',
  'FaqWaitlist',
];
test('the owner order: the lifestyle strip after the hero, What the Cuff tracks after Sick Warning', () => {
  assert.deepEqual([...OWNER_ORDER], WRITTEN_ORDER);
});
test('the first live page is the owner order without the sections held until after launch', () => {
  assert.deepEqual([...HELD_SECTIONS], WRITTEN_HELD);
  assert.deepEqual([...HOME_SECTIONS], WRITTEN_FIRST_LIVE);
  assert.deepEqual(
    [...HOME_SECTIONS],
    OWNER_ORDER.filter((n) => !(HELD_SECTIONS as readonly string[]).includes(n)),
    'each live section keeps its place in the owner order, so a held one comes back where it was',
  );
});

test('index.astro renders the first live sections in the owner order inside <main id="main">, and nothing else', () => {
  assert.deepEqual(orderProblems(index), []);
});
test('order: catches a swapped section, an extra element, an old chapter and a held section', () => {
  const page = (main: string, imports = '') =>
    `---\n${HOME_SECTIONS.map((n) => `import ${n} from '@/components/home/${n}.astro';`).join('\n')}\n${imports}\n---\n<main id="main">${main}</main>`;
  const tags = HOME_SECTIONS.map((n) => `<${n} />`);
  assert.deepEqual(orderProblems(page(tags.join(''))), []);
  assert.equal(orderProblems(page([tags[1], tags[0], ...tags.slice(2)].join(''))).length, 1);
  assert.equal(orderProblems(page(`${tags.join('')}<p>Hi</p>`)).length, 2);
  assert.equal(orderProblems(page(tags.join(''), "import Faq from '@/components/Faq.astro';")).length, 1);
  assert.deepEqual(orderProblems('<div></div>'), ['no <main id="main">']);
  // No section is held now (Tasks 10 and 17 brought the last back), so the rule is tried on a made-up held one.
  const held = "import Press from '@/components/home/Press.astro';";
  assert.deepEqual(orderProblems(page(tags.join(''), held), ['Press']), ['Press is held until after launch, but still imported']);
  assert.equal(orderProblems(page([...tags, '<Press />'].join(''), held), ['Press']).length, 2);
});

/**
 * A component in src/components/home/ is a section (its root carries data-home, and the page renders it), a section
 * held until after launch (HELD_SECTIONS: its file stays for its task), or a part that sections share, such as
 * CuffStage (no data-home anywhere). Any other data-home component the page does not render is a forgotten section.
 */
function partProblems(files: (readonly [string, string])[], held: readonly string[] = HELD_SECTIONS): string[] {
  return files
    .map(([f, s]) => [f.replace(/^.*\/|\.astro$/g, ''), s] as const)
    .filter(([n]) => !HOME_SECTIONS.includes(n as never) && !held.includes(n))
    .filter(([, s]) => /\sdata-home\b/.test(markupOf(s)))
    .map(([n]) => `${n} carries data-home, but the page does not render it`);
}

test('every home section has its component, and its root carries data-home', () => {
  assert.deepEqual(partProblems(components), [], 'a section component in src/components/home/ that the page does not render');
  for (const name of [...HOME_SECTIONS, ...HELD_SECTIONS]) {
    const file = `src/components/home/${name}.astro`;
    assert.ok(existsSync(root + file), `${file} is missing (a held section keeps its file for its task)`);
    assert.deepEqual(rootProblems(name, read(file)), []);
  }
});
test('parts: a shared part and a held section pass, a forgotten section fails', () => {
  assert.deepEqual(partProblems([['src/components/home/CuffStage.astro', '---\n---\n<healm-cuff-stage><figure></figure></healm-cuff-stage>']]), []);
  const press = [['src/components/home/Press.astro', '---\n---\n<section data-home="Press"></section>']] as const;
  assert.deepEqual(partProblems([...press], ['Press']), [], 'a held section (made up: none is held now)');
  assert.equal(partProblems([...press]).length, 1);
});
test('root: catches a missing data-home, and skips the frontmatter, comments and styles', () => {
  assert.equal(rootProblems('Students', '---\nconst a = "<b>";\n---\n<section id="students"></section>').length, 1);
  assert.deepEqual(rootProblems('Students', '---\n---\n<!-- <div> -->\n<style>a{}</style><section data-home="Students"></section>'), []);
});

/**
 * No placeholder ships (Task 12). A section is a placeholder when its own notes say so ("A placeholder until Task 10
 * builds it") or when its root element is empty: nothing inside it but space and comments.
 */
function placeholderProblems(name: string, astro: string): string[] {
  const problems: string[] = [];
  const front = /^---\r?\n([\s\S]*?)\r?\n---/.exec(astro)?.[1] ?? '';
  const notes = [...front.matchAll(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g), ...astro.matchAll(/<!--[\s\S]*?-->/g)].map((m) => m[0]).join('\n');
  if (/\bplaceholder\b/i.test(notes)) problems.push(`${name} says it is a placeholder`);
  const markup = markupOf(astro).replace(/<(script|style)\b[\s\S]*?<\/\1>/g, '').trim();
  const open = /^<([a-zA-Z][\w-]*)\b[^>]*>/.exec(markup);
  if (open) {
    const close = markup.lastIndexOf(`</${open[1]}>`);
    if (!markup.slice(open[0].length, close < 0 ? markup.length : close).trim()) problems.push(`${name} is empty`);
  }
  return problems;
}

test('no placeholder ships: every section on the first live page is built', () => {
  assert.deepEqual(HOME_SECTIONS.flatMap((name) => placeholderProblems(name, read(`src/components/home/${name}.astro`))), []);
});
test('placeholders: catches a section that says it is one and an empty one, passes a built one', () => {
  assert.deepEqual(placeholderProblems('Students', '---\n/** A placeholder until Task 10 builds it. */\n---\n<section data-home="Students"></section>'), [
    'Students says it is a placeholder',
    'Students is empty',
  ]);
  assert.deepEqual(placeholderProblems('Strip', '---\n// Task 17 fills it.\n---\n<section data-home="Strip">\n  <!-- soon -->\n</section>\n<style>.a{}</style>'), ['Strip is empty']);
  assert.deepEqual(placeholderProblems('Strip', '---\n/** The lifestyle strip. A placeholder until Task 17. */\n---\n<section data-home="Strip"><h2>Hi</h2></section>'), ['Strip says it is a placeholder']);
  const form = '---\n---\n<section data-home="Faq"><input placeholder="you@example.com" /><h2>Questions</h2></section>';
  assert.deepEqual(placeholderProblems('Faq', form), [], "a field's placeholder attribute is not a placeholder section");
});

/** The data-home sections a built home page renders, in order. */
const builtSections = (html: string) =>
  [...html.replace(/<!--[\s\S]*?-->|<(script|style|template)\b[\s\S]*?<\/\1>/gi, '').matchAll(/<[a-zA-Z][^>]*\sdata-home="([^"]+)"/g)].map((m) => m[1]);

test('the built home page renders the first live sections in order, and no held one', () => {
  assert.ok(v4Build, 'no homepage v4 build in dist/: run npm run build first');
  assert.deepEqual(builtSections(builtHome), [...HOME_SECTIONS]);
});
test('built sections: reads the data-home roots in order, skipping comments and scripts', () => {
  const html = `<div data-home="PromoBar"></div><!-- <section data-home="Students"> --><script>const t = '<b data-home="X">';</script><section id="h" data-home="HomeHero">`;
  assert.deepEqual(builtSections(html), ['PromoBar', 'HomeHero']);
});

test('home.css defines the shared custom properties', () => {
  assert.deepEqual(propertyProblems(homeCss), []);
});
test('properties: catches a missing one, and a mention in a comment does not count', () => {
  assert.ok(propertyProblems('/* --night: #000; */ .home { --paper: #fff; }').includes('home.css does not define --night'));
});

test('the home page uses one display font and one body font', () => {
  const problems = [homeCss, ...components.map(([, s]) => stylesOf(s))].flatMap(familyProblems);
  assert.deepEqual(problems, []);
  assert.match(cssWithoutComments(homeCss), /--font-display\s*:\s*var\(--font-serif\)/, 'the display face is Instrument Serif (tokens.css --font-serif)');
  assert.match(cssWithoutComments(homeCss), /--font-body\s*:\s*var\(--font-sans\)/, 'the body face is the app body face (tokens.css --font-sans)');
});
test('fonts: catches a third family', () => {
  assert.equal(familyProblems('.a { font-family: "Fraunces", serif; } .b { font-family: var(--font-body); }').length, 1);
});

test('every web font is on this site, with font-display: swap', () => {
  const sources = [base, homeCss, ...components.map(([, s]) => s), ...readdirSync(`${root}src/styles`).map((f) => read(`src/styles/${f}`))];
  assert.deepEqual(sources.flatMap(fontFaceProblems), []);
  assert.ok(sources.some((s) => /@font-face/.test(s)), 'no @font-face found: the check is reading the wrong files');
});
test('font faces: catches a font from another server, a missing file and a missing swap', () => {
  assert.equal(fontFaceProblems('@font-face{src:url("https://fonts.gstatic.com/a.woff2");font-display:swap}').length, 1);
  assert.equal(fontFaceProblems("@font-face{src:url(\"${url('fonts/Nope.woff2')}\");font-display:swap}").length, 1);
  assert.equal(fontFaceProblems("@font-face{src:url(\"${url('fonts/InstrumentSerif-Regular.woff2')}\");font-display:block}").length, 1);
  assert.deepEqual(fontFaceProblems("@font-face{src:url(\"${url('fonts/InstrumentSerif-Regular.woff2')}\");font-display:swap}"), []);
});

test('no shadows or gradients in the home styles', () => {
  const problems = [homeCss, ...components.map(([, s]) => stylesOf(s))].flatMap(decorationProblems);
  assert.deepEqual(problems, []);
});
test('decoration: catches a shadow and a gradient, allows "none"', () => {
  assert.equal(decorationProblems('.a { box-shadow: 0 1px 2px #000; background: linear-gradient(red, blue); }').length, 2);
  assert.deepEqual(decorationProblems('.a { box-shadow: none; } /* no gradient( here */'), []);
});

test('home animations run only when motion is welcome', () => {
  const problems = [homeCss, ...components.map(([, s]) => stylesOf(s))].flatMap(motionProblems);
  assert.deepEqual(problems, []);
});
test('motion: catches an animation outside the media query, allows one inside and "none" anywhere', () => {
  assert.equal(motionProblems('.a { animation: spin 1s; }').length, 1);
  assert.equal(motionProblems('@media (min-width: 1px) { .a { animation-timeline: view(); } }').length, 1);
  assert.deepEqual(
    motionProblems('@media (prefers-reduced-motion: no-preference) { @supports (x: y) { .a { animation: dusk linear both; } } } .b { animation: none; }'),
    [],
  );
});

// The header's button on phones (src/components/SiteHeader.astro): below 900 px the header is the logo and the one
// call to action; the text links wait for 900 px, because the footer has them.

interface StyleRule {
  /** The @media condition the rule sits in, or '' outside one. */
  media: string;
  selectors: string[];
  body: string;
}

/** The rules of a component's style block, each with its @media condition (one level deep). */
function rulesOf(css: string): StyleRule[] {
  const rules: StyleRule[] = [];
  let media = '';
  for (const m of cssWithoutComments(css).matchAll(/@media([^{]*)\{|([^{}]+)\{([^{}]*)\}|\}/g)) {
    if (m[1] !== undefined) media = m[1].trim();
    else if (m[2] !== undefined) rules.push({ media, selectors: m[2].split(',').map((s) => s.trim()), body: m[3] });
    else media = '';
  }
  return rules;
}

/** What hides the header's button on phones, shows the text links there, or leaves the button under 44 px. */
function phoneHeaderProblems(css: string): string[] {
  // What a phone gets: the rules outside a media query, and those in a max-width one.
  const phone = rulesOf(css).filter((r) => !r.media || /max-width/.test(r.media));
  const of = (selector: string) => phone.filter((r) => r.selectors.includes(selector));
  const hidden = /(?:^|[;\s])(?:display\s*:\s*none|visibility\s*:\s*hidden)\b/;
  const problems: string[] = [];
  for (const selector of ['.site-cta', '.site-actions']) {
    if (of(selector).some((r) => hidden.test(r.body))) problems.push(`${selector} is hidden on phones`);
  }
  if (!of('.site-nav').some((r) => !r.media && hidden.test(r.body))) problems.push('.site-nav shows on phones');
  if (!of('.site-cta').some((r) => r.media && /(?:^|[;\s])min-height\s*:\s*var\(--size-tap\)/.test(r.body))) {
    problems.push('the phone rule for .site-cta sets no min-height from --size-tap');
  }
  return problems;
}

test('phones get the button in the header, 44 px high, and not the text links', () => {
  assert.deepEqual(phoneHeaderProblems(stylesOf(read('src/components/SiteHeader.astro'))), []);
});
test('phone header: catches a hidden button, shown links and a missing tap height', () => {
  const nav = '.site-nav { display: none; }';
  const wide = '@media (min-width: 900px) { .site-nav { display: flex; } .site-cta { display: inline-flex; } }';
  const tap = '@media (max-width: 899.98px) { .site-cta { min-height: var(--size-tap); } }';
  assert.deepEqual(phoneHeaderProblems(`${nav} .site-cta { padding: 0; } ${wide} ${tap}`), []);
  assert.deepEqual(phoneHeaderProblems(`${nav} .site-cta { display: none; padding: 0; } ${wide} ${tap}`), ['.site-cta is hidden on phones']);
  assert.deepEqual(
    phoneHeaderProblems(`${nav} ${wide} @media (max-width: 899.98px) { .site-cta { min-height: var(--size-tap); display: none; } }`),
    ['.site-cta is hidden on phones'],
  );
  assert.deepEqual(phoneHeaderProblems(`.site-nav { display: flex; } ${tap}`), ['.site-nav shows on phones']);
  assert.deepEqual(phoneHeaderProblems(`${nav} ${wide}`), ['the phone rule for .site-cta sets no min-height from --size-tap']);
});

/** How many site-cta links a built page with the header holds; null for a page without the header. */
function ctaCount(html: string): number | null {
  const page = html.replace(/<!--[\s\S]*?-->|<(script|style|template)\b[\s\S]*?<\/\1>/gi, '');
  const count = (tag: string, name: string) =>
    [...page.matchAll(new RegExp(`<${tag}\\b[^>]*\\sclass="([^"]*)"`, 'g'))].filter((m) => m[1].split(/\s+/).includes(name)).length;
  return count('header', 'site-header') ? count('a', 'site-cta') : null;
}

test('every built page with the header has exactly one header button', () => {
  assert.ok(v4Build, 'no homepage v4 build in dist/: run npm run build first');
  const pages = readdirSync(`${root}dist`).filter((f) => f.endsWith('.html'));
  const counts = new Map(pages.map((f) => [f, ctaCount(read(`dist/${f}`))] as const).filter(([, n]) => n !== null));
  for (const f of ['index.html', 'press.html', 'support.html', 'privacy.html', 'terms.html']) assert.ok(counts.has(f), `${f} has no header`);
  assert.deepEqual([...counts].filter(([, n]) => n !== 1), []);
});
test('header button count: catches a second or missing link, skips a page without the header', () => {
  const cta = '<a class="btn btn-secondary site-cta" href="#waitlist">x</a>';
  assert.equal(ctaCount(`<header class="site-header">${cta}</header>`), 1);
  assert.equal(ctaCount(`<header class="site-header">${cta}${cta}</header>`), 2);
  assert.equal(ctaCount('<header class="site-header"></header>'), 0);
  assert.equal(ctaCount('<main></main>'), null);
});
