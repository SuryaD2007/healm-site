// Membership and the promo bar (homepage v4, Task 9; docs/superpowers/plans/2026-12-14-homepage-v4.md). Every price
// comes from vendor/healm/PRICING.md through src/lib/pricing.ts (`pricing`, `formatUsd`), never typed, and the only
// action is the waitlist: no buy, checkout, deposit, trial or guarantee, and no pressure (no countdown, seats left,
// scarcity or "offer ends"). Checked here:
//   1. The source: both components read their prices and figures from `pricing` (the 5 hours, the 4 family profiles,
//      the 1,000 founding seats too), type none, and style with tokens only.
//   2. The built page:
//      - the promo bar: the owner's words, with the founding price and its period, and one link, to #waitlist;
//      - four cards in order (Free, Plus, Pro, Max), each price equal to formatUsd of its `pricing` value, with its
//        own period, and no other amount;
//      - "Our pick" on Pro only, in sentence case; "up to 4 family profiles" on Max;
//      - the doctor review add-on under Max, inside a data-future block labelled "coming later";
//      - "Usage refills every 5 hours" and Student Pro, each labelled as coming at launch;
//      - the waitlist as the only button or link; and the words, prices and future checks pass.
//
// The built-page tests need a build newer than every source and PRICING.md, and fail without one: run npm run build
// first. The price checks never skip (tests/no-skip.test.ts).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { formatUsd, pricing } from '../src/lib/pricing.ts';
import { findPrices, findTypedPrices } from '../src/lib/prices.ts';
import { checkFuture, stripFuture } from '../src/lib/future.ts';
import { checkPage, decodeEntities, extractPage } from '../src/lib/words.ts';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = (p: string) => readFileSync(root + p, 'utf8');
const MEMBERSHIP = 'src/components/home/Membership.astro';
const PROMO = 'src/components/home/PromoBar.astro';

/** The owner's promo words (the plan, Task 9), with the founding seats and price from PRICING.md. */
const SEATS = pricing.founding.seats.toLocaleString('en-US');
const PROMO_TEXT = `Founding ${SEATS}: Pro for ${formatUsd(pricing.founding.yearlyCents)} a year, for as long as you stay subscribed. Join the waitlist.`;

/** The four cards, in the owner's order, and the prices each shows: Free and Plus a month, Pro and Max a month or a year. */
const CARDS = [
  { key: 'free', name: 'Free', prices: [`${formatUsd(pricing.plans.free.monthlyCents)} a month`] },
  { key: 'plus', name: 'Plus', prices: [`${formatUsd(pricing.plans.plus.monthlyCents)} a month`] },
  {
    key: 'pro',
    name: 'Pro',
    prices: [`${formatUsd(pricing.plans.pro.monthlyCents)} a month`, `${formatUsd(pricing.plans.pro.yearlyCents!)} a year`],
  },
  {
    key: 'max',
    name: 'Max',
    prices: [`${formatUsd(pricing.plans.max.monthlyCents)} a month`, `${formatUsd(pricing.plans.max.yearlyCents!)} a year`],
  },
] as const;

const DOCTOR_LINE = `Doctor reviews: a ${formatUsd(pricing.doctorReviewCents)} add-on per review, coming later`;
const USAGE_LINE = `Usage refills every ${pricing.usageWindowHours} hours`;
const FAMILY_LINE = `up to ${pricing.familyProfiles} family profiles`;
const STUDENT_PRICE = `${formatUsd(pricing.student.monthlyCents)} a month`;

/** Selling words a waitlist never uses: no taking money, no pressure, no scarcity (CLAUDE.md, rule 6). */
const NO_SALE =
  /\b(?:buy|buying|purchase|checkout|check out|deposits?|pre-?orders?|reserve|trial|guarantee[sd]?|refunds?|cart|order now|subscribe now|hurry|limited|only \d+|left|ends?|ending|expires?|countdown|last chance|today only|act now|spots?|remaining|while (?:stocks?|supplies) last|don['’]t miss)\b/i;
/** Proof the site doesn't have: no user counts, reviews, ratings or "most popular" (CLAUDE.md, Words). */
const NO_PROOF = /\b(?:users?|members?|customers?|reviews?|ratings?|testimonials?|people|popular|loved|trusted)\b/i;

// ---------------------------------------------------------------------------------------------------------------
// 1. The source
// ---------------------------------------------------------------------------------------------------------------
const frontmatter = (astro: string) => /^---\r?\n([\s\S]*?)\r?\n---/.exec(astro)?.[1] ?? '';
const markup = (astro: string) => astro.replace(/^---\r?\n[\s\S]*?\r?\n---/, '').replace(/<style\b[\s\S]*?<\/style>/g, '');
const styles = (astro: string) =>
  [...astro.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join('\n').replace(/\/\*[\s\S]*?\*\//g, '');

test('both components read their prices from src/lib/pricing.ts and type none', () => {
  for (const file of [MEMBERSHIP, PROMO]) {
    const source = read(file);
    assert.match(frontmatter(source), /import \{[^}]*\bformatUsd\b[^}]*\bpricing\b[^}]*\} from '@\/lib\/pricing';|import \{[^}]*\bpricing\b[^}]*\bformatUsd\b[^}]*\} from '@\/lib\/pricing';/, `${file} imports pricing and formatUsd`);
    assert.deepEqual(findTypedPrices(source), [], `${file} types a price`);
  }
});

test('the promo bar takes the founding price and its 1,000 seats from pricing', () => {
  const source = read(PROMO);
  assert.match(source, /formatUsd\(pricing\.founding\.yearlyCents\)/);
  assert.match(source, /pricing\.founding\.seats\b/);
  assert.ok(!/\b1,?000\b/.test(markup(source)), 'the seats are not typed');
});

test('membership takes every price and figure from pricing: plans, doctor review, student, 5 hours, 4 profiles', () => {
  const source = read(MEMBERSHIP);
  for (const field of [
    /pricing\.plans\b/,
    /pricing\.doctorReviewCents\b/,
    /pricing\.student\.monthlyCents\b/,
    /pricing\.usageWindowHours\b/,
    /pricing\.familyProfiles\b/,
  ]) {
    assert.match(source, field, `Membership.astro reads ${field.source.replace(/\\/g, '')}`);
  }
  const words = markup(source);
  assert.ok(!/\b\d+\s+hours\b/i.test(words), 'the usage window is not typed');
  assert.ok(!/\bup to \d+\b/i.test(words), 'the family profiles are not typed');
});

test('the promo link is underlined: it stands out from the line without color (WCAG 1.4.1)', () => {
  const css = styles(read(PROMO));
  const rule = /\.promo-link\s*\{([^}]*)\}/.exec(css)?.[1] ?? '';
  assert.match(rule, /text-decoration(?:-line)?\s*:\s*underline\b/);
});

test('the promo link answers a tap anywhere on the strip, at least 44 px tall', () => {
  const css = styles(read(PROMO));
  const rule = (selector: string) => new RegExp(`(?:^|\\})\\s*${selector.replace('.', '\\.')}\\s*\\{([^}]*)\\}`).exec(css)?.[1] ?? '';
  assert.match(rule('.promo'), /position\s*:\s*relative/, 'the strip holds the stretched target');
  assert.match(rule('.promo'), /min-height\s*:\s*var\(--size-tap\)/, 'the strip is 44 px tall at least');
  assert.ok(!/position\s*:/.test(rule('.promo-line')), 'nothing smaller in between holds it');
  assert.match(rule('.promo-link::after'), /position\s*:\s*absolute[\s\S]*inset\s*:\s*0/);
});

test('the styles use tokens only: no raw color, shadow, gradient or uppercase', () => {
  for (const file of [MEMBERSHIP, PROMO]) {
    const css = styles(read(file));
    assert.ok(!/#[0-9a-f]{3,8}\b|\brgba?\(|\bhsla?\(/i.test(css), `${file}: colors come from tokens`);
    assert.ok(!/box-shadow|text-shadow|drop-shadow|gradient\(|backdrop-filter/.test(css), `${file}: no shadows, gradients or blur`);
    assert.ok(!/text-transform\s*:\s*uppercase|font-variant(?:-caps)?\s*:[^;]*(?:small|all)-caps/i.test(css), `${file}: sentence case`);
    assert.ok(!/font-family\s*:(?!\s*var\(--font-(?:display|body)\))/.test(css), `${file}: the two home faces only`);
    assert.ok(!/\b(?:animation|transition)(?:-[a-z]+)?\s*:/.test(css), `${file}: nothing moves on its own`);
  }
});

// ---------------------------------------------------------------------------------------------------------------
// 2. The built page
// ---------------------------------------------------------------------------------------------------------------
const built = `${root}dist/index.html`;
const newest = (dir: string): number =>
  Math.max(
    ...readdirSync(dir, { recursive: true, withFileTypes: true })
      .filter((e) => e.isFile())
      .map((e) => statSync(`${e.parentPath}/${e.name}`).mtimeMs),
  );
const fresh =
  existsSync(built) &&
  statSync(built).mtimeMs >= Math.max(newest(`${root}src`), statSync(`${root}vendor/healm/PRICING.md`).mtimeMs);
const needBuild = (): void => assert.ok(fresh, 'no build newer than the sources: run npm run build first');
const page = () => readFileSync(built, 'utf8').replace(/<!--[\s\S]*?-->|<(script|style|template)\b[\s\S]*?<\/\1\s*>/gi, ' ');

/** A section's HTML on the built home page: from its data-home root to the next section's. */
function section(html: string, name: string): string {
  const start = html.search(new RegExp(`<[a-z]+[^>]*\\sdata-home="${name}"`));
  assert.ok(start >= 0, `${name} is on the built home page`);
  const next = html.slice(start + 1).search(/<[a-z]+[^>]*\sdata-home="/);
  return html.slice(start, next < 0 ? undefined : start + 1 + next);
}

/** The element that starts at `at`, to its own end tag (nesting of the same tag counted). */
function elementAt(html: string, at: number): string {
  const name = /^<([a-z][\w-]*)/i.exec(html.slice(at))?.[1];
  assert.ok(name, 'an element starts here');
  const tags = new RegExp(`<(/?)${name}\\b[^>]*>`, 'gi');
  tags.lastIndex = at;
  let depth = 0;
  for (let t = tags.exec(html); t; t = tags.exec(html)) {
    depth += t[1] ? -1 : 1;
    if (depth === 0) return html.slice(at, t.index + t[0].length);
  }
  return html.slice(at);
}

/** Every element whose start tag matches `start`, each whole. */
const elementsWhere = (html: string, start: RegExp) =>
  [...html.matchAll(new RegExp(start.source, start.flags.includes('g') ? start.flags : `${start.flags}g`))].map((m) =>
    elementAt(html, m.index),
  );

// Tags that sit inside a run of text: they add no space of their own, so "subscribed.<a>Join" reads "subscribed.Join"
// to a screen reader and in a copy. Every other tag breaks the line.
const INLINE_TAG = /<\/?(?:a|abbr|b|bdi|em|i|small|span|strong|sub|sup|time)\b[^>]*>/gi;

/** What a person sees and hears: the text without tags and without aria-hidden parts, spaces collapsed. */
const textOf = (html: string) =>
  decodeEntities(
    html
      .replace(/<([a-z][\w-]*)\b[^>]*\saria-hidden="true"[^>]*>[\s\S]*?<\/\1>/gi, ' ')
      .replace(INLINE_TAG, '')
      .replace(/<[^>]+>/g, ' '),
  )
    .replace(/[‘’]/g, "'")
    .replace(/\s+/g, ' ')
    .trim();

const amounts = (text: string) => [...text.matchAll(/\$\d[\d,]*(?:\.\d+)?/g)].map((m) => m[0]);

/** The cards, in page order: their data-plan and their whole HTML. */
function cards(html: string): { key: string; html: string }[] {
  return elementsWhere(html, /<[a-z]+\b[^>]*\sdata-plan="[^"]*"/i).map((h) => ({ key: /\sdata-plan="([^"]*)"/.exec(h)![1]!, html: h }));
}

test('built: the promo bar says the owner words, with the founding price a year', () => {
  needBuild();
  const bar = section(page(), 'PromoBar');
  assert.equal(textOf(bar), PROMO_TEXT);
  assert.deepEqual(findPrices(textOf(bar)), [], 'its price is a PRICING.md price with its own period');
  assert.deepEqual(amounts(textOf(bar)), [formatUsd(pricing.founding.yearlyCents)], 'one amount: the founding price');
  assert.match(textOf(bar), /\bfor as long as you stay subscribed\b/, 'PRICING.md: "while they stay subscribed"');
});

test('built: the promo bar has one link, "Join the waitlist", to #waitlist, and no pressure', () => {
  needBuild();
  const bar = section(page(), 'PromoBar');
  const links = elementsWhere(bar, /<a\b/i);
  assert.equal(links.length, 1, 'one link');
  assert.match(links[0]!, /^<a\b[^>]*\shref="#waitlist"/);
  assert.equal(textOf(links[0]!), 'Join the waitlist');
  assert.ok(!/<(?:button|form|input|select|textarea)\b/i.test(bar), 'no button or field');
  assert.ok(!NO_SALE.test(textOf(bar)), `"${textOf(bar).match(NO_SALE)?.[0]}": no countdown, seats left, scarcity or "offer ends"`);
  assert.ok(!/\d{1,2}:\d{2}|\b\d+\s*(?:days?|hours?|minutes?|seats?|spots?)\b/i.test(textOf(bar)), 'no timer or count');
});

test('built: four cards, in order: Free, Plus, Pro, Max, each named in a heading', () => {
  needBuild();
  const plans = cards(section(page(), 'Membership'));
  assert.deepEqual(
    plans.map((c) => c.key),
    CARDS.map((c) => c.key),
  );
  for (const [i, c] of plans.entries()) {
    const names = [...c.html.matchAll(/<h3\b[^>]*>([\s\S]*?)<\/h3>/g)].map((m) => textOf(m[1]!));
    assert.deepEqual(names, [CARDS[i]!.name], `${c.key}: one heading, its name`);
  }
  // In a list, so a screen reader hears "list, 4 items".
  const list = elementsWhere(section(page(), 'Membership'), /<(?:ul|ol)\b[^>]*\sdata-plans\b/i);
  assert.equal(list.length, 1, 'one list of plans');
  assert.equal(cards(list[0]!).length, 4);
});

test('built: each price is formatUsd of its pricing value, with its own period, and no other amount', () => {
  needBuild();
  const plans = cards(section(page(), 'Membership'));
  for (const [i, c] of plans.entries()) {
    const want = CARDS[i]!;
    const text = textOf(stripFuture(c.html));
    for (const p of want.prices) assert.ok(text.includes(p), `${want.name} shows "${p}" (found: "${text}")`);
    assert.deepEqual(
      amounts(text),
      want.prices.map((p) => p.split(' ')[0]),
      `${want.name}: only its own prices, in order`,
    );
    assert.deepEqual(findPrices(textOf(c.html)), [], `${want.name}: every price is a PRICING.md price, with its period`);
  }
  // Plus has no yearly price (PRICING.md: "not offered"), so it shows none.
  assert.equal(pricing.plans.plus.yearlyCents, undefined);
  assert.ok(!/\ba year\b/.test(textOf(plans[1]!.html)), 'Plus: a month only');
  assert.ok(!/\ba year\b/.test(textOf(plans[0]!.html)), 'Free: a month only');
});

test('built: "Our pick" on Pro only, in sentence case', () => {
  needBuild();
  const plans = cards(section(page(), 'Membership'));
  for (const c of plans) {
    const has = textOf(c.html).includes('Our pick');
    assert.equal(has, c.key === 'pro', `${c.key}: ${has ? 'has' : 'has no'} "Our pick"`);
  }
  const pro = plans.find((c) => c.key === 'pro')!.html;
  const badge = elementsWhere(pro, /<[a-z]+\b[^>]*\sdata-pick\b/i);
  assert.equal(badge.length, 1, 'the badge is its own element');
  assert.equal(textOf(badge[0]!), 'Our pick', 'exactly "Our pick", sentence case');
  assert.ok(!/\buppercase\b/i.test(badge[0]!), 'no uppercase class or style');
});

test('built: Max has "up to 4 family profiles", from pricing.familyProfiles', () => {
  needBuild();
  const plans = cards(section(page(), 'Membership'));
  const max = textOf(plans.find((c) => c.key === 'max')!.html);
  assert.match(max, new RegExp(`\\b${FAMILY_LINE}\\b`, 'i'));
  for (const c of plans.filter((p) => p.key !== 'max')) assert.ok(!/family profiles/i.test(textOf(c.html)), `${c.key}: no family profiles`);
});

test('built: the doctor review add-on sits under Max, in a data-future block labelled coming later', () => {
  needBuild();
  const html = section(page(), 'Membership');
  const max = cards(html).find((c) => c.key === 'max')!.html;
  const future = elementsWhere(max, /<[a-z]+\b[^>]*\sdata-future\b/i);
  assert.equal(future.length, 1, 'one data-future block in Max');
  const text = textOf(future[0]!);
  assert.ok(text.includes(DOCTOR_LINE), `"${DOCTOR_LINE}" (found: "${text}")`);
  assert.match(text, /coming 2027|coming later|coming soon/i, 'the visible label');
  // The block is the only place doctor reviews appear, and the future check passes on the whole section.
  assert.ok(!/doctor/i.test(textOf(stripFuture(html))), 'doctor reviews only inside the labelled block');
  assert.deepEqual(checkFuture(html), []);
  assert.deepEqual(checkFuture(section(page(), 'PromoBar')), []);
});

test('built: "Usage refills every 5 hours", from pricing.usageWindowHours, labelled as coming at launch', () => {
  needBuild();
  const text = textOf(section(page(), 'Membership'));
  assert.ok(text.includes(USAGE_LINE), `"${USAGE_LINE}"`);
  // Today's app uses daily limits (docs/FACTS-OPEN.md P44), so the label sits right before the sentence.
  assert.ok(text.includes(`Coming at launch ${USAGE_LINE}`), `"Coming at launch" right before "${USAGE_LINE}"`);
});

test('built: Student Pro a month, labelled as coming at launch', () => {
  needBuild();
  const html = section(page(), 'Membership');
  const student = elementsWhere(html, /<[a-z]+\b[^>]*\sdata-student\b/i);
  assert.equal(student.length, 1, 'one Student Pro line');
  const text = textOf(student[0]!);
  assert.match(text, /\bStudent Pro\b/);
  assert.ok(text.includes(STUDENT_PRICE), `"${STUDENT_PRICE}" (found: "${text}")`);
  assert.match(text, /\bComing at launch\b/);
  assert.deepEqual(findPrices(text), []);
  // Outside the cards: Student Pro is an offer on Pro, not a fifth plan.
  for (const c of cards(html)) assert.ok(!/student/i.test(textOf(c.html)), `${c.key}: no student line in a card`);
});

test('built: the waitlist is the only button or link: no buy, checkout, deposit, trial or guarantee', () => {
  needBuild();
  const html = section(page(), 'Membership');
  const links = elementsWhere(html, /<a\b/i);
  assert.equal(links.length, 1, 'one call to action');
  assert.match(links[0]!, /^<a\b[^>]*\shref="#waitlist"/);
  assert.match(links[0]!, /^<a\b[^>]*\sclass="[^"]*\bbtn-primary\b/, 'the one strong button');
  assert.equal(textOf(links[0]!), 'Join the waitlist');
  assert.ok(!/<(?:button|form|input|select|textarea)\b/i.test(html), 'no button, form or field of its own');
  const text = textOf(stripFuture(html));
  assert.ok(!NO_SALE.test(text), `"${text.match(NO_SALE)?.[0]}": the waitlist only, no pressure`);
  assert.ok(!/\bvideo\b/i.test(textOf(html)), 'video visits have no price: never write one');
});

test('built: the words, prices and future checks pass, with no fake proof', () => {
  needBuild();
  for (const name of ['PromoBar', 'Membership']) {
    const html = section(page(), name);
    const words = extractPage(`<html><body><main>${html}</main></body></html>`);
    assert.deepEqual(checkPage('index.html', { ...words, footerText: null }), [], name);
    for (const s of [words.text, ...words.attributes]) assert.deepEqual(findPrices(s), [], `${name}: "${s.slice(0, 80)}"`);
    const seen = textOf(stripFuture(html));
    assert.ok(!NO_PROOF.test(seen), `${name}: "${seen.match(NO_PROOF)?.[0]}" reads as proof Healm doesn't have`);
    assert.ok(!/\babnormal\b|\byou have\b|\bdiagnos|\btreat|\bcure/i.test(seen), `${name}: wellness wording only`);
  }
});
