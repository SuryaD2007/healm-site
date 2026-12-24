// What Healm does (homepage v4, Task 7 of docs/superpowers/plans/2026-12-14-homepage-v4.md): a carousel of the
// plan's cards, in its order, each with an app screen in a phone, under CSS scroll-snap with previous and next
// buttons and the left and right arrow keys. It never moves on its own. Cards for what the app doesn't do today are
// labelled data-future blocks with a concept screen, never a made-up real screen. The scans card's phone sits in
// <div data-slot="face-scan">, where Task 21 puts the face scan demo.
//
// The component's markup is checked on every run; the built page (dist/index.html) too, which needs a build with this
// section: run npm run build first (no skip, tests/no-skip.test.ts).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { checkFuture } from '../src/lib/future.ts';
import { checkPage, extractPage } from '../src/lib/words.ts';

const root = new URL('../', import.meta.url).pathname;
const read = (p: string) => (existsSync(root + p) ? readFileSync(root + p, 'utf8') : '');

/**
 * The plan's cards, in its order. The plan says "six cards" but names five: "Skin, hair and food scans" is one card
 * (Task 7's last step, Task 21 and ruling 3 all call it "the scans card"); counting its commas gives six.
 */
const CARDS = ['Ask Healm', 'Sick Warning', 'Your morning read', 'Skin, hair and food scans', 'Exam mode for students'];
/**
 * Not in the app today, so data-future with a visible "coming" label. Sick Warning comes with the Cuff; Exam mode is
 * not in the app as far as this repo can tell (the worker could not read the app repo).
 */
const FUTURE: Record<string, RegExp> = {
  'Sick Warning': /coming 2027|coming with the cuff in 2027/i,
  'Exam mode for students': /coming soon|coming later|coming 2027/i,
};
const SCANS = 'Skin, hair and food scans';

const component = read('src/components/home/WhatHealmDoes.astro');
const frontmatter = /^---\r?\n([\s\S]*?)\r?\n---/.exec(component)?.[1] ?? '';
const markup = component.replace(/^---\r?\n[\s\S]*?\r?\n---/, '').replace(/<!--[\s\S]*?-->/g, '').replace(/\{\/\*[\s\S]*?\*\/\}/g, '');
const css = [...component.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join('\n');
const html = markup.replace(/<(script|style)\b[\s\S]*?<\/\1>/g, '');

// ---------------------------------------------------------------------------------------------------------------
// A small tag walker: works on the component's markup (Astro components are tags too) and on the built page.
// ---------------------------------------------------------------------------------------------------------------
const TAG = /<(\/?)([a-zA-Z][\w.-]*)\b((?:[^<>"'{}]|"[^"]*"|'[^']*'|\{[^{}]*\})*?)(\/?)>/g;
const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);

interface El {
  name: string;
  start: number;
  end: number;
  tag: string;
}

/** Every element whose start tag passes `wanted`, from its start tag to its own end tag. */
function elements(page: string, wanted: (tag: string) => boolean): El[] {
  const found: El[] = [];
  const open: { name: string; start: number; tag: string }[] = [];
  for (const m of page.matchAll(TAG)) {
    const [tag, slash, name, , self] = m;
    if (!slash) {
      if (self || VOID.has(name!.toLowerCase())) {
        if (wanted(tag)) found.push({ name: name!, start: m.index, end: m.index + tag.length, tag });
      } else {
        open.push({ name: name!, start: m.index, tag });
      }
      continue;
    }
    const at = open.map((e) => e.name).lastIndexOf(name!);
    if (at < 0) continue;
    for (const e of open.splice(at)) if (wanted(e.tag)) found.push({ ...e, end: m.index + tag.length });
  }
  return found.sort((a, b) => a.start - b.start);
}

const attr = (tag: string, name: string): string | undefined => {
  const m = new RegExp(`\\s${name}(?:\\s*=\\s*(?:"([^"]*)"|'([^']*)'|\\{([^{}]*)\\}|([^\\s>]+)))?(?=[\\s/>])`).exec(tag);
  return m ? (m[1] ?? m[2] ?? m[3] ?? m[4] ?? '') : undefined;
};
const has = (tag: string, name: string) => attr(tag, name) !== undefined;
const textOf = (s: string) => s.replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();

interface Card {
  title: string;
  tag: string;
  body: string;
}

function cards(page: string): Card[] {
  return elements(page, (t) => has(t, 'data-slide')).map((e) => {
    const body = page.slice(e.start, e.end);
    const h = /<h3\b[^>]*>([\s\S]*?)<\/h3>/.exec(body);
    return { title: h ? textOf(h[1]!) : '', tag: e.tag, body };
  });
}

/** The visible label of a data-future card: its element marked data-future-label. */
function labelOf(card: Card): string {
  const label = elements(card.body, (t) => has(t, 'data-future-label'))[0];
  return label ? textOf(card.body.slice(label.start, label.end)) : '';
}

const PHONE = /<PhoneFrame\b|<FaceScanDemo\b|<div\b[^>]*\bclass="[^"]*\bphone\b/;
/** The phone itself: PhoneFrame in the component, <div class="phone"> on the built page. */
const isPhone = (t: string) => /^<PhoneFrame\b/.test(t) || /^<div\b[^>]*\sclass="(?:[^"]*\s)?phone(?:\s[^"]*)?"/.test(t);
const SCREEN = /<ScreenPicture\b|<picture\b/;

// ---------------------------------------------------------------------------------------------------------------
// The rules, each a function of the page (the component's markup or the built page), returning its problems.
// ---------------------------------------------------------------------------------------------------------------
function orderProblems(page: string): string[] {
  const titles = cards(page).map((c) => c.title);
  return JSON.stringify(titles) === JSON.stringify(CARDS) ? [] : [`the cards are ${titles.join(' | ') || 'none'}, want ${CARDS.join(' | ')}`];
}

function phoneProblems(page: string): string[] {
  const problems: string[] = [];
  for (const c of cards(page)) {
    if (!PHONE.test(c.body)) problems.push(`${c.title}: no phone`);
    if (c.title in FUTURE) {
      // No real screen exists: a concept screen, said so in words people see and in the phone's label.
      if (SCREEN.test(c.body)) problems.push(`${c.title}: shows a real app screen for something the app doesn't do`);
      const frame = elements(c.body, isPhone)[0];
      const outside = frame ? c.body.slice(0, frame.start) + c.body.slice(frame.end) : c.body;
      if (!/Concept screen/.test(textOf(outside))) problems.push(`${c.title}: no visible "Concept screen" note beside its phone`);
      const label = frame ? (attr(frame.tag, 'label') ?? attr(frame.tag, 'aria-label') ?? '') : '';
      if (!/^Concept screen/.test(label)) problems.push(`${c.title}: the phone's label doesn't start "Concept screen" (${label})`);
    } else if (c.title !== SCANS && !SCREEN.test(c.body)) {
      problems.push(`${c.title}: no app screen in its phone`);
    }
  }
  return problems;
}

function futureProblems(page: string): string[] {
  const problems: string[] = [];
  for (const c of cards(page)) {
    const want = FUTURE[c.title];
    if (!want) {
      if (has(c.tag, 'data-future')) problems.push(`${c.title} is in the app today, so it is not data-future`);
      continue;
    }
    if (!has(c.tag, 'data-future')) problems.push(`${c.title}: not data-future`);
    const label = labelOf(c);
    if (!want.test(label)) problems.push(`${c.title}: its label "${label}" doesn't match ${want}`);
    for (const p of checkFuture(c.body)) if (/label/.test(p.snippet)) problems.push(`${c.title}: ${p.snippet}`);
  }
  return problems;
}

function regionProblems(page: string): string[] {
  const problems: string[] = [];
  const regions = elements(page, (t) => attr(t, 'aria-roledescription') === 'carousel');
  if (regions.length !== 1) return [`want one element with aria-roledescription="carousel", found ${regions.length}`];
  const region = regions[0]!;
  if (attr(region.tag, 'role') !== 'region') problems.push('the carousel is not role="region"');
  const labelledby = attr(region.tag, 'aria-labelledby');
  if (labelledby) {
    if (!new RegExp(`\\sid="${labelledby}"`).test(page)) problems.push(`aria-labelledby="${labelledby}" names no element`);
  } else if (!attr(region.tag, 'aria-label')) {
    problems.push('the carousel has no accessible name');
  }
  const inside = page.slice(region.start, region.end);
  const all = cards(page);
  if (cards(inside).length !== all.length) problems.push('a card sits outside the carousel region');
  all.forEach((c, i) => {
    if (attr(c.tag, 'role') !== 'group') problems.push(`${c.title}: not role="group"`);
    if (attr(c.tag, 'aria-roledescription') !== 'slide') problems.push(`${c.title}: not aria-roledescription="slide"`);
    const label = attr(c.tag, 'aria-label') ?? '';
    if (!label.includes(`${i + 1} of ${all.length}`) || !label.includes(c.title)) {
      problems.push(`${c.title}: its label "${label}" doesn't say "${i + 1} of ${all.length}" and its name`);
    }
  });
  return problems;
}

function buttonProblems(page: string): string[] {
  const problems: string[] = [];
  const track = elements(page, (t) => has(t, 'data-carousel-track'))[0];
  if (!track) return ['no data-carousel-track'];
  const trackId = attr(track.tag, 'id');
  if (!trackId) problems.push('the track has no id for the buttons to control');
  if (attr(track.tag, 'tabindex') !== '0') problems.push('the track is not focusable (tabindex="0"), so keys cannot reach it');
  for (const which of ['prev', 'next']) {
    const button = elements(page, (t) => has(t, `data-carousel-${which}`))[0];
    if (!button) {
      problems.push(`no data-carousel-${which} button`);
      continue;
    }
    if (button.name !== 'button' || attr(button.tag, 'type') !== 'button') problems.push(`${which}: not a <button type="button">`);
    if (!attr(button.tag, 'aria-label')) problems.push(`${which}: no aria-label`);
    if (attr(button.tag, 'aria-controls') !== trackId) problems.push(`${which}: aria-controls is not the track`);
    if (!/\bbtn-icon\b/.test(attr(button.tag, 'class') ?? '')) problems.push(`${which}: not a .btn-icon (the 44 px target)`);
  }
  return problems;
}

/** `frontmatter`: the component's imports, so `src={scanScreen}` counts as the scan screen it imports. */
function slotProblems(page: string, frontmatter = ''): string[] {
  const slots = elements(page, (t) => attr(t, 'data-slot') === 'face-scan');
  if (slots.length !== 1) return [`want one data-slot="face-scan", found ${slots.length}`];
  const slot = slots[0]!;
  if (slot.name !== 'div') return [`data-slot="face-scan" is a <${slot.name}>, want a <div>`];
  const scans = elements(page, (t) => has(t, 'data-slide')).find((e) => /<h3\b[^>]*>\s*Skin, hair and food scans\s*<\/h3>/.test(page.slice(e.start, e.end)));
  if (!scans || slot.start < scans.start || slot.end > scans.end) return ['data-slot="face-scan" is not inside the scans card'];
  const inner = page.slice(slot.start, slot.end);
  if (!PHONE.test(inner)) return ['data-slot="face-scan" holds no phone'];
  const named = [...inner.matchAll(/\ssrc=\{(\w+)\}/g)].some((m) => new RegExp(`import ${m[1]} from '[^']*/scan-screen\\.png'`).test(frontmatter));
  if (!named && !/scan-screen|<FaceScanDemo\b/.test(inner)) return ['data-slot="face-scan" holds neither the scan screen still nor the face scan demo'];
  return [];
}

// ---------------------------------------------------------------------------------------------------------------
// The component.
// ---------------------------------------------------------------------------------------------------------------
test('the cards are the plan\'s, in its order', () => {
  assert.deepEqual(orderProblems(html), []);
});
test('every card has a phone: an app screen, or a concept screen labelled as one for what isn\'t in the app', () => {
  assert.deepEqual(phoneProblems(html), []);
});
test('Sick Warning and Exam mode are data-future and labelled coming; the cards in the app today are not', () => {
  assert.deepEqual(futureProblems(html), []);
});
test('it is announced as a carousel region, and each card as a numbered, named slide', () => {
  assert.deepEqual(regionProblems(html), []);
});
test('previous and next are 44 px buttons that control a focusable track', () => {
  assert.deepEqual(buttonProblems(html), []);
  // .btn-icon is the 44 px square (global.css, from HealmSize.tapTarget).
  assert.match(read('src/styles/global.css'), /\.btn-icon\s*\{[^}]*width:\s*var\(--size-tap\);[^}]*height:\s*var\(--size-tap\)/);
  assert.match(read('src/styles/tokens.css'), /--size-tap:\s*44px;/);
});
test('the track snaps card by card (CSS scroll-snap)', () => {
  assert.match(css, /scroll-snap-type:\s*x\s+mandatory/);
  assert.match(css, /scroll-snap-align:\s*start/);
});
test('the scans card\'s phone sits in <div data-slot="face-scan">, holding the scan screen still', () => {
  assert.deepEqual(slotProblems(html, frontmatter), []);
});
test('the buttons are hidden until the script runs, so a page without JavaScript shows none that do nothing', () => {
  const controls = elements(html, (t) => has(t, 'data-carousel-controls'))[0];
  assert.ok(controls, 'no data-carousel-controls');
  assert.ok(has(controls.tag, 'hidden'), 'the controls are not hidden before the script runs');
  assert.match(css, /\[hidden\]\s*\{\s*display:\s*none;?\s*\}/, 'a display rule on the controls must not override [hidden]');
  assert.match(markup, /<script>\s*import '@\/scripts\/carousel';\s*<\/script>/);
});

// ---------------------------------------------------------------------------------------------------------------
// The rules catch what they are for.
// ---------------------------------------------------------------------------------------------------------------
const sample = (cardsHtml: string, region = 'role="region" aria-roledescription="carousel" aria-label="What Healm does"') =>
  `<div ${region}><div data-carousel-controls hidden><button type="button" class="btn-icon" data-carousel-prev aria-label="Previous" aria-controls="t"></button><button type="button" class="btn-icon" data-carousel-next aria-label="Next" aria-controls="t"></button></div><div id="t" tabindex="0" data-carousel-track>${cardsHtml}</div></div>`;
const card = (n: number, title: string, inner: string, future = '') =>
  `<div data-slide role="group" aria-roledescription="slide" aria-label="${n} of 5: ${title}"${future}>${inner}<h3>${title}</h3></div>`;
const real = '<div class="phone"><picture><img src="a.png" alt=""></picture></div>';
const concept = '<div class="phone" role="img" aria-label="Concept screen: a morning note"><div>x</div></div><p>Concept screen.</p>';
const good = sample(
  card(1, 'Ask Healm', real) +
    card(2, 'Sick Warning', `<p data-future-label>Coming 2027</p>${concept}`, ' data-future') +
    card(3, 'Your morning read', real) +
    card(4, 'Skin, hair and food scans', `<div data-slot="face-scan"><div class="phone"><picture><img src="scan-screen.webp" alt=""></picture></div></div>`) +
    card(5, 'Exam mode for students', `<p data-future-label>Coming soon</p>${concept}`, ' data-future'),
);

test('rules: a good sample passes them all', () => {
  assert.deepEqual([...orderProblems(good), ...phoneProblems(good), ...futureProblems(good), ...regionProblems(good), ...buttonProblems(good), ...slotProblems(good)], []);
});
test('rules: catch swapped cards, a missing phone and a real screen for a future card', () => {
  assert.equal(orderProblems(good.replace('<h3>Ask Healm</h3>', '<h3>Ask</h3>')).length, 1);
  const swapped = good.replace('<h3>Sick Warning</h3>', '<h3>@</h3>').replace('<h3>Your morning read</h3>', '<h3>Sick Warning</h3>').replace('<h3>@</h3>', '<h3>Your morning read</h3>');
  assert.equal(orderProblems(swapped).length, 1);
  assert.ok(phoneProblems(good.replace(real, '<p>x</p>')).some((p) => /Ask Healm: no phone/.test(p)));
  assert.ok(phoneProblems(good.replace(concept, real)).some((p) => /real app screen/.test(p)));
  assert.ok(phoneProblems(good.replace(concept, concept.replace('<p>Concept screen.</p>', ''))).some((p) => /no visible "Concept screen"/.test(p)));
});
test('rules: catch a future card without data-future or its label, and a card in the app marked future', () => {
  assert.ok(futureProblems(good.replace(' data-future>', '>')).some((p) => /not data-future/.test(p)));
  assert.ok(futureProblems(good.replace('Coming 2027', 'Soon')).some((p) => /Sick Warning: its label/.test(p)));
  assert.ok(futureProblems(good.replace('aria-label="1 of 5: Ask Healm"', 'aria-label="1 of 5: Ask Healm" data-future')).some((p) => /in the app today/.test(p)));
});
test('rules: catch a region without its role, name or slide labels, and buttons that are not 44 px buttons', () => {
  assert.ok(regionProblems(sample('', 'aria-roledescription="carousel"')).some((p) => /role="region"/.test(p)));
  assert.ok(regionProblems(good.replace('aria-label="What Healm does"', '')).some((p) => /no accessible name/.test(p)));
  assert.ok(regionProblems(good.replace('aria-label="3 of 5: Your morning read"', 'aria-label="Sleep"')).length > 0);
  assert.ok(buttonProblems(good.replace('class="btn-icon" data-carousel-next', 'class="chip" data-carousel-next')).some((p) => /next: not a .btn-icon/.test(p)));
  assert.ok(buttonProblems(good.replace('tabindex="0" ', '')).some((p) => /not focusable/.test(p)));
});
test('rules: catch a face-scan slot outside the scans card, or missing', () => {
  assert.ok(slotProblems(good.replace('data-slot="face-scan"', '')).length > 0);
  const moved = good.replace('<div data-slot="face-scan">', '<div>').replace(real, `<div data-slot="face-scan">${real}</div>`);
  assert.ok(slotProblems(moved).some((p) => /not inside the scans card/.test(p)));
});

// ---------------------------------------------------------------------------------------------------------------
// The script: keys and buttons move one card, stop at the ends, and nothing moves on its own.
// ---------------------------------------------------------------------------------------------------------------
/** Five 304 px cards, 16 px apart, behind 16 px of padding, in a 375 px track: it can scroll 1241 px. */
function fakeTrack(scrollLeft = 0) {
  const calls: { left: number; behavior: string }[] = [];
  const track = {
    scrollLeft,
    scrollWidth: 1616,
    clientWidth: 375,
    scrollTo(o: { left: number; behavior: string }) {
      calls.push(o);
      this.scrollLeft = o.left;
    },
  };
  const slides = [16, 336, 656, 976, 1296].map((offsetLeft) => ({ offsetLeft }));
  return { track, slides, calls };
}

test('carousel: the right arrow and Next move one card on, the left arrow and Previous one card back', async () => {
  const { Carousel, actionForKey } = await import('../src/lib/carousel.ts');
  const { track, slides, calls } = fakeTrack();
  const c = new Carousel(track, slides, () => true);
  assert.equal(actionForKey({ key: 'ArrowRight' }), 'next');
  assert.equal(actionForKey({ key: 'ArrowLeft' }), 'prev');
  assert.equal(c.go('next'), 1);
  assert.equal(c.go('next'), 2);
  assert.equal(c.go('prev'), 1);
  assert.deepEqual(calls.map((o) => o.left), [320, 640, 320]);
  assert.ok(calls.every((o) => o.behavior === 'smooth'));
});
test('carousel: other keys, and arrows with a modifier (the browser\'s back and forward), are left alone', async () => {
  const { actionForKey } = await import('../src/lib/carousel.ts');
  for (const key of ['ArrowUp', 'ArrowDown', 'Tab', 'Enter', ' ', 'a']) assert.equal(actionForKey({ key }), null, key);
  assert.equal(actionForKey({ key: 'ArrowLeft', altKey: true }), null);
  assert.equal(actionForKey({ key: 'ArrowRight', metaKey: true }), null);
  assert.equal(actionForKey({ key: 'ArrowRight', ctrlKey: true }), null);
});
test('carousel: it stops at the ends, and the last card is reached even when it cannot reach the left edge', async () => {
  const { Carousel } = await import('../src/lib/carousel.ts');
  const { track, slides, calls } = fakeTrack();
  const c = new Carousel(track, slides, () => true);
  assert.equal(c.go('prev'), null, 'nothing before the first card');
  for (let i = 0; i < 4; i++) c.go('next');
  assert.equal(track.scrollLeft, 1241, 'the last card at the end of the scroll');
  assert.equal(c.go('next'), null, 'nothing after the last card');
  assert.equal(calls.length, 4);
});
test('carousel: the buttons show the ends with aria-disabled, and keep focus (never the disabled attribute)', async () => {
  const { Carousel } = await import('../src/lib/carousel.ts');
  const button = () => {
    const attrs = new Map<string, string>();
    return { attrs, setAttribute: (k: string, v: string) => void attrs.set(k, v) };
  };
  const prev = button();
  const next = button();
  const { track, slides } = fakeTrack();
  const c = new Carousel(track, slides, () => true);
  c.sync(prev, next);
  assert.deepEqual([prev.attrs.get('aria-disabled'), next.attrs.get('aria-disabled')], ['true', 'false']);
  c.go('next');
  c.sync(prev, next);
  assert.deepEqual([prev.attrs.get('aria-disabled'), next.attrs.get('aria-disabled')], ['false', 'false']);
  track.scrollLeft = 1240.5; // a sub-pixel short of the end still counts as the end
  c.sync(prev, next);
  assert.deepEqual([prev.attrs.get('aria-disabled'), next.attrs.get('aria-disabled')], ['false', 'true']);
  assert.ok(![...prev.attrs.keys(), ...next.attrs.keys()].includes('disabled'));
});
test('carousel: after a swipe it moves on from the card in view', async () => {
  const { Carousel } = await import('../src/lib/carousel.ts');
  const { track, slides } = fakeTrack(640);
  const c = new Carousel(track, slides, () => true);
  assert.equal(c.current(), 2);
  assert.equal(c.go('next'), 3);
  c.release(); // a touch or a wheel on the track
  track.scrollLeft = 330; // the swipe left it between cards, nearest the second
  assert.equal(c.current(), 1);
  assert.equal(c.go('prev'), 0);
  assert.equal(c.go('next'), 1);
});
test('carousel: two quick presses during a smooth scroll move two cards, then it counts from where it arrived', async () => {
  const { Carousel } = await import('../src/lib/carousel.ts');
  const { track, slides, calls } = fakeTrack();
  track.scrollTo = (o) => void calls.push(o); // smooth: the track hasn't moved yet
  const c = new Carousel(track, slides, () => true);
  assert.equal(c.go('next'), 1);
  assert.equal(c.go('next'), 2);
  assert.deepEqual(calls.map((o) => o.left), [320, 640]);
  track.scrollLeft = 400; // on its way
  c.settle();
  assert.equal(c.go('prev'), 1, 'still counts from the card it was sent to');
  track.scrollLeft = 320; // arrived
  c.settle();
  track.scrollLeft = 960; // and then a swipe with no touch event (a scrollbar drag)
  assert.equal(c.go('next'), 4);
});
test('carousel: under Reduce Motion it jumps to the card instead of scrolling smoothly', async () => {
  const { Carousel } = await import('../src/lib/carousel.ts');
  const { track, slides, calls } = fakeTrack();
  new Carousel(track, slides, () => false).go('next');
  assert.equal(calls[0]?.behavior, 'auto');
});

/** The code of a file without its comments. */
const code = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1');
const AUTO = /\bset(?:Interval|Timeout)\s*\(|\brequestAnimationFrame\b|\bFrameLoop\b|\bautoplay\b|\.play\s*\(|\bgsap\b|@keyframes|\banimation(?:-name)?\s*:/;

test('it never auto-advances: no timer, autoplay, frame loop or animation in the carousel\'s code', () => {
  const files = ['src/components/home/WhatHealmDoes.astro', 'src/scripts/carousel.ts', 'src/lib/carousel.ts'];
  for (const f of files) {
    const source = read(f);
    assert.ok(source, `${f} is missing`);
    assert.doesNotMatch(code(source), AUTO, f);
  }
  assert.match(code('setInterval(go, 5000)'), AUTO);
  assert.doesNotMatch(code('// no setInterval here\nconst a = 1;'), AUTO);
});
test('the script wires the arrow keys and both buttons to the carousel, and follows the scroll for the ends', () => {
  const script = code(read('src/scripts/carousel.ts'));
  assert.match(script, /addEventListener\(\s*'keydown'/);
  assert.match(script, /actionForKey\(/);
  assert.match(script, /preventDefault\(\)/);
  assert.match(script, /\[data-carousel-prev\]/);
  assert.match(script, /\[data-carousel-next\]/);
  assert.match(script, /addEventListener\(\s*'scroll'/);
  assert.match(script, /\.settle\(\)/);
  assert.match(script, /\.release\(\)/);
  assert.match(script, /prefersReducedMotion\(\)/);
  assert.match(script, /customElements\.define\(\s*'healm-carousel'/);
  assert.match(html, /<healm-carousel\b/);
});

// ---------------------------------------------------------------------------------------------------------------
// The built page, once there is a build with this section.
// ---------------------------------------------------------------------------------------------------------------
const built = read('dist/index.html');
const section = (() => {
  const s = elements(built, (t) => attr(t, 'data-home') === 'WhatHealmDoes')[0];
  return s ? built.slice(s.start, s.end) : '';
})();
const builtSection = /\sdata-slide[\s=>]/.test(section);
const needBuild = (): void => assert.ok(builtSection, 'no build of this section in dist/: run npm run build first');

test('built: the cards, phones, labels, region, buttons and slot are on the home page', () => {
  needBuild();
  const page = section.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, '');
  assert.deepEqual([...orderProblems(page), ...phoneProblems(page), ...futureProblems(page), ...regionProblems(page), ...buttonProblems(page), ...slotProblems(page)], []);
});
test('built: every image in the section is lazy, AVIF and WebP first, and the custom element is defined', () => {
  needBuild();
  const imgs = [...section.matchAll(/<img\b[^>]*>/g)].map((m) => m[0]);
  assert.ok(imgs.length >= 3);
  for (const img of imgs) {
    assert.match(img, /\sloading="lazy"/, img);
    assert.match(img, /\salt=/, img);
  }
  assert.equal((section.match(/<source type="image\/avif"/g) ?? []).length, imgs.length);
  assert.equal((section.match(/<source type="image\/webp"/g) ?? []).length, imgs.length);
});
test('built: the section passes the future check and the words rules, and shows no price', () => {
  needBuild();
  assert.deepEqual(checkFuture(section), []);
  const words = extractPage(section);
  assert.deepEqual(checkPage('index.html', { ...words, footerText: null }), []);
  assert.doesNotMatch(words.text, /\$\s?\d/);
});
