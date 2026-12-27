// The end of the home page and the help around it (homepage v4, Task 11; docs/superpowers/plans/2026-12-14-homepage-v4.md):
//   - the questions (src/lib/faqs.ts, shown by src/components/home/FaqWaitlist.astro) answer what the Cuff is
//     ("Coming 2027"), what Healm is not (not a doctor; call 911), the prices (only from src/lib/pricing.ts, through
//     formatUsd; video visits have no price) and the waitlist (no deposits, no money taken). Anything about the Cuff,
//     video visits or doctor reviews sits in a labelled data-future block. Wellness wording only;
//   - they say what the support page (src/pages/support.astro) says about emergencies, exporting or deleting data
//     and the Settings path;
//   - the existing WaitlistForm sits at #waitlist and sends what it always sent;
//   - a link to one question (#faq-<id>) points inside its answer, so browsers open the row by themselves; the support
//     page links to the waitlist answer that way;
//   - the footer on every page (src/components/SiteFooter.astro) keeps crisis help, the wellness line, and the
//     Privacy and Terms links.
// Each rule is a pure function that returns the problems it finds; each runs on the real files and on a made-up
// sample that breaks it. The built-page tests read dist/ (run npm run build first).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { checkPage, decodeEntities, MEDICAL_CLAIMS } from '../src/lib/words.ts';
import { checkFuture, FUTURE_FEATURES } from '../src/lib/future.ts';
import { findPrices } from '../src/lib/prices.ts';
import { requestBody } from '../src/lib/waitlist.ts';
import { site } from '../src/lib/site.ts';
import { faqItems, faqPage, plainAnswer, pricingFrom } from '../src/lib/faqs.ts';
import type { Faq, FaqPricing } from '../src/lib/faqs.ts';

const root = new URL('../', import.meta.url).pathname;
const read = (p: string) => readFileSync(root + p, 'utf8');

const norm = (s: string): string => s.replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim();
const text = (html: string): string => norm(html.replace(/<[^>]*>/g, ' '));
const missing = (where: string, hay: string, needles: string[]): string[] =>
  needles.filter((n) => !hay.includes(n)).map((n) => `${where}: missing "${n}"`);

// ------------------------------------------------------------------------------------------------
// The prices. FaqWaitlist.astro reads src/lib/pricing.ts (Task 1) through import.meta.glob, which is empty until that
// file exists. The tests read it the same way, so they hold the page as it is built today.
// ------------------------------------------------------------------------------------------------
const pricingFile = new URL('../src/lib/pricing.ts', import.meta.url);
const real = pricingFrom(existsSync(pricingFile) ? { '/src/lib/pricing.ts': await import(pricingFile.href) } : {});

/** Made-up figures in the shape of Task 1's `pricing`: a test can tell a figure read from pricing from a typed one. */
const made = (slim: number, pro: number, max: number, review: number): FaqPricing => ({
  pricing: {
    cuff: { slim: { cents: slim, includes: 'Plus' }, pro: { cents: pro, includes: 'Pro' }, max: { cents: max, includes: 'Max' } },
    doctorReviewCents: review,
  },
  formatUsd: (cents: number) => `$${cents % 100 ? (cents / 100).toFixed(2) : cents / 100}`,
});
const fixture = made(12300, 45600, 78900, 1100);

/** The questions as the page shows them today, and with made-up prices (the page once src/lib/pricing.ts exists). */
const variants: [string, Faq[], FaqPricing | null][] = [
  ['the page', faqItems(real), real],
  ['without prices', faqItems(null), null],
  ['with made-up prices', faqItems(fixture), fixture],
];

const answerOf = (f: Faq | undefined) => (f ? norm(f.parts.map((p) => p.text).join(' ')) : '');
/** Everything a person can read in one question: the question, its labels and its answer. */
const seen = (f: Faq) => norm([f.q, f.future ?? '', ...f.parts.map((p) => `${p.future ?? ''} ${p.text}`)].join(' '));
const allSeen = (items: readonly Faq[]) => items.map(seen).join(' ');

const cuffQuestion = (items: readonly Faq[]) => items.find((f) => /\bcuff\b/i.test(f.q));
const notQuestion = (items: readonly Faq[]) => items.find((f) => /^is healm an? (?:doctor|clinician)\b/i.test(f.q));
const costQuestion = (items: readonly Faq[]) => items.find((f) => /\bcosts?\b|\bprices?\b/i.test(f.q));
const waitlistQuestion = (items: readonly Faq[]) => items.find((f) => /\bwaitlist\b/i.test(f.q));
const emergencyQuestion = (items: readonly Faq[]) => items.find((f) => /\bemergenc(?:y|ies)\b/i.test(f.q));

/** The labels the future check (src/lib/future.ts) accepts on a data-future block other than a roadmap item. */
const FUTURE_LABEL = /coming 2027|coming later|coming soon/i;
const CONCEPT = 'Coming 2027. Renders are concept designs.';

function cuffProblems(items: readonly Faq[]): string[] {
  const f = cuffQuestion(items);
  if (!f) return ['no question asks what the Cuff is'];
  const out: string[] = [];
  if (!/coming 2027/i.test(f.future ?? '')) out.push('the Cuff question is not labelled Coming 2027');
  if (!f.parts.some((p) => norm(p.text) === CONCEPT)) out.push(`the Cuff answer does not end on "${CONCEPT}"`);
  return out;
}

function notProblems(items: readonly Faq[]): string[] {
  const f = notQuestion(items);
  if (!f) return ['no question says what Healm is not'];
  const a = answerOf(f);
  const out: string[] = [];
  if (!/^No\b/.test(a)) out.push('"Is Healm a doctor?" is not answered No');
  if (!/\bHealm is not a doctor\b/i.test(a)) out.push('the answer does not say Healm is not a doctor');
  if (!/\bcall 911\b/i.test(a)) out.push('the answer does not say call 911');
  return out;
}

/** The amounts a pricing source can print in the price answer. */
const amountsOf = (s: FaqPricing): string[] =>
  [s.pricing.cuff.slim.cents, s.pricing.cuff.pro.cents, s.pricing.cuff.max.cents, s.pricing.doctorReviewCents].map(s.formatUsd);

function priceProblems(items: readonly Faq[], prices: FaqPricing | null): string[] {
  const f = costQuestion(items);
  if (!f) return ['no question answers what Healm costs'];
  const out: string[] = [];
  const labelled = (want: string, label: RegExp) => {
    const part = f.parts.find((p) => norm(p.text).includes(want));
    if (!part) out.push(`the price answer is missing "${want}"`);
    else if (!label.test(part.future ?? '')) out.push(`"${want}" is not in a part labelled ${label.source}`);
  };
  if (prices) {
    const { cuff, doctorReviewCents } = prices.pricing;
    for (const [name, c] of [['Slim', cuff.slim], ['Pro', cuff.pro], ['Max', cuff.max]] as const) {
      labelled(`Cuff ${name} ${prices.formatUsd(c.cents)} with 1 year of ${c.includes}`, /^coming 2027$/i);
    }
    labelled(`a ${prices.formatUsd(doctorReviewCents)} add-on`, /^coming later$/i);
    if (!f.parts.some((p) => /\bdoctor reviews\b/i.test(p.text) && p.text.includes(prices.formatUsd(doctorReviewCents)))) {
      out.push('the add-on price is not said of doctor reviews');
    }
  }
  const video = f.parts.find((p) => /\bvideo visits?\b/i.test(p.text));
  if (!video) out.push('the price answer does not say video visits have no price yet');
  else {
    if (!/\bno price yet\b|\bdon't have a price yet\b/i.test(norm(video.text))) out.push('video visits are not said to have no price yet');
    if (/\d/.test(video.text)) out.push(`video visits show a figure: "${video.text}"`);
    if (!/^coming later$/i.test(video.future ?? '')) out.push('video visits are not labelled Coming later');
  }
  // Every amount in any answer is one the pricing gave; with no pricing there is none.
  const allowed = new Set(prices ? amountsOf(prices) : []);
  for (const q of items) {
    for (const m of allSeen([q]).matchAll(/[$₹]\s?\d[\d,]*(?:\.\d+)?/g)) {
      if (!allowed.has(m[0])) out.push(`"${q.q}" shows ${m[0]}, which is not from src/lib/pricing.ts`);
    }
  }
  return out;
}

function waitlistAnswerProblems(items: readonly Faq[]): string[] {
  const f = waitlistQuestion(items);
  if (!f) return ['no question explains the waitlist'];
  const a = answerOf(f);
  const out: string[] = [];
  if (!/\bwaitlist only\b|\bonly a waitlist\b|\bjust a waitlist\b/i.test(a)) out.push('the waitlist answer does not say it is a waitlist only');
  if (!/\b(?:no|don't take|do not take|never take)\s+(?:a\s+)?deposits?\b/i.test(a)) out.push('the waitlist answer does not say there are no deposits');
  if (!/\bnever ask for (?:a card|payment|money)\b|\b(?:don't|do not|never) (?:take|charge) (?:any )?(?:money|payment)\b|\bnothing is charged\b/i.test(a)) {
    out.push('the waitlist answer does not say no money is taken');
  }
  return out;
}

function faqEmergencyProblems(items: readonly Faq[]): string[] {
  return missing('FAQ emergency answer', answerOf(emergencyQuestion(items)), ['911', '988']);
}

/** Cuff, video-visit and doctor-review words only inside a labelled data-future question or part. */
function futureProblems(items: readonly Faq[]): string[] {
  const out: string[] = [];
  for (const f of items) {
    for (const label of [f.future, ...f.parts.map((p) => p.future)]) {
      if (label !== undefined && !FUTURE_LABEL.test(label)) out.push(`"${f.q}": the label "${label}" is not Coming 2027, Coming later or Coming soon`);
    }
    if (f.future !== undefined) continue;
    for (const s of [f.q, ...f.parts.filter((p) => p.future === undefined).map((p) => p.text)]) {
      for (const re of FUTURE_FEATURES) {
        const hit = re.exec(s.replace(/[‘’]/g, "'"));
        if (hit) out.push(`"${f.q}": "${hit[0]}" is outside a labelled data-future block`);
      }
    }
  }
  return out;
}

/** Healm never talks anyone out of the ER (CLAUDE.md, Words). */
const OUT_OF_THE_ER =
  /\b(?:skip|avoid|instead of|no need (?:for|to)|(?:don't|do not|won't|wouldn't) need(?: to)?)\b[^.]{0,30}\b(?:the ER|ER|emergency rooms?|911|urgent care)\b/i;

/** The site's word rules (src/lib/words.ts), the price guard (src/lib/prices.ts) and the ER rule, on what people read. */
function wordsProblems(items: readonly Faq[], prices: FaqPricing | null): string[] {
  const all = allSeen(items);
  const out = checkPage('faq', { text: all, attributes: [], footerText: null }).map((p) => `${p.rule}: ${p.snippet}`);
  let rest = all;
  for (const a of prices ? amountsOf(prices) : []) rest = rest.split(a).join('PRICE');
  out.push(...findPrices(rest).map((p) => `price: ${p.snippet}`));
  const er = OUT_OF_THE_ER.exec(all);
  if (er) out.push(`talks someone out of the ER: "${er[0]}"`);
  return out;
}

/** A `$` followed by a digit in a source file: a price typed by hand. Prices come only from src/lib/pricing.ts. */
const typedPrices = (file: string, source: string): string[] =>
  [...source.matchAll(/[$₹]\s?\d[\d,]*(?:\.\d+)?/g)].map((m) => `${file}: a typed price ${m[0]}`);

// ---- The questions ----------------------------------------------------------------------------------------------

for (const [name, items, prices] of variants) {
  test(`questions (${name}): what the Cuff is, labelled Coming 2027`, () => {
    assert.deepEqual(cuffProblems(items), []);
  });
  test(`questions (${name}): what Healm is not: not a doctor, call 911`, () => {
    assert.deepEqual(notProblems(items), []);
  });
  test(`questions (${name}): the prices, only from pricing; video visits have no price`, () => {
    assert.deepEqual(priceProblems(items, prices), []);
  });
  test(`questions (${name}): the waitlist takes no deposit and no money`, () => {
    assert.deepEqual(waitlistAnswerProblems(items), []);
  });
  test(`questions (${name}): Cuff, video-visit and doctor-review words only in labelled future blocks`, () => {
    assert.deepEqual(futureProblems(items), []);
  });
  test(`questions (${name}): wellness wording, no stray price, never out of the ER`, () => {
    assert.deepEqual(wordsProblems(items, prices), []);
  });
}

test('questions: each has a question, an answer and its own anchor', () => {
  const items = faqItems(real);
  assert.ok(items.length >= 4, `only ${items.length} questions`);
  assert.equal(new Set(items.map((f) => f.q)).size, items.length, 'a question is asked twice');
  assert.equal(new Set(items.map((f) => f.id)).size, items.length, 'two questions share an id');
  for (const f of items) {
    assert.match(f.id, /^[a-z][a-z0-9-]*$/, f.q);
    assert.match(f.q, /\?$/, `"${f.q}" is not a question`);
    assert.ok(f.parts.length > 0 && f.parts.every((p) => p.text.trim()), `"${f.q}" has an empty answer`);
  }
});

test('cuff: catches a missing label and a missing concept line', () => {
  assert.deepEqual(cuffProblems([]), ['no question asks what the Cuff is']);
  const bare: Faq = { id: 'cuff', q: 'What is the Healm Cuff?', parts: [{ text: 'A band.' }] };
  assert.equal(cuffProblems([bare]).length, 2);
});

test('not a doctor: catches an answer without No, the not-a-doctor line or 911', () => {
  const f = (a: string): Faq => ({ id: 'doctor', q: 'Is Healm a doctor?', parts: [{ text: a }] });
  assert.equal(notProblems([f('It reads your health.')]).length, 3);
  assert.deepEqual(notProblems([f('No. Healm gives health information. Healm is not a doctor. Call 911 in an emergency.')]), []);
});

test('prices: the answer prints what pricing gives, through formatUsd, so nothing is typed', () => {
  const other = made(10000, 20000, 30000, 500);
  assert.deepEqual(priceProblems(faqItems(other), other), []);
  const a = answerOf(costQuestion(faqItems(other)));
  assert.ok(a.includes('Cuff Max $300 with 1 year of Max'), a);
  assert.ok(a.includes('a $5 add-on'), a);
});

test('prices: Cuff Max $399 with 1 year of Max and a $49 doctor-review add-on once src/lib/pricing.ts exists, and no figure before', () => {
  const a = answerOf(costQuestion(faqItems(real)));
  if (real) {
    assert.ok(a.includes('Cuff Max $399 with 1 year of Max'), a);
    assert.ok(/doctor reviews[^.]*a \$49 add-on/i.test(a), a);
  } else {
    assert.doesNotMatch(allSeen(faqItems(real)), /[$₹]\s?\d/);
    assert.doesNotMatch(a, /\bcuff\b|\bdoctor reviews?\b/i, 'with no prices, the price answer names no Cuff and no add-on');
  }
});

test('prices: catches a typed amount, a missing Cuff, an unlabelled add-on and a video-visit price', () => {
  const good = faqItems(fixture);
  const cost = costQuestion(good)!;
  const swap = (parts: Faq['parts']): Faq[] => good.map((f) => (f === cost ? { ...f, parts } : f));
  const typed = swap([...cost.parts, { text: 'Plus is $7.99.' }]);
  assert.ok(priceProblems(typed, fixture).some((p) => p.includes('$7.99')));
  const noMax = swap(cost.parts.map((p) => ({ ...p, text: p.text.replace(/,? and Cuff Max [^.]*/, '') })));
  assert.ok(priceProblems(noMax, fixture).some((p) => p.includes('Cuff Max')));
  const bareAddOn = swap(cost.parts.map((p) => (/doctor reviews/i.test(p.text) ? { text: p.text } : p)));
  assert.ok(priceProblems(bareAddOn, fixture).some((p) => p.includes('add-on')));
  const pricedVideo = swap(cost.parts.map((p) => (/video visits/i.test(p.text) ? { ...p, text: 'Video visits: $30 each.' } : p)));
  assert.ok(priceProblems(pricedVideo, fixture).length >= 2);
  assert.deepEqual(priceProblems([], null), ['no question answers what Healm costs']);
});

test('pricingFrom: nothing before src/lib/pricing.ts exists, its values after, and a loud failure when one is missing', () => {
  assert.equal(pricingFrom({}), null);
  const mod = { pricing: fixture.pricing, formatUsd: fixture.formatUsd };
  assert.equal(pricingFrom({ '/src/lib/pricing.ts': mod })?.pricing.cuff.max.cents, 78900);
  assert.equal(pricingFrom({ '/src/lib/pricing.ts': mod })?.formatUsd(4900), '$49');
  const { doctorReviewCents: _, ...noReview } = fixture.pricing;
  assert.throws(() => pricingFrom({ x: { pricing: noReview, formatUsd: fixture.formatUsd } }), /doctorReviewCents/);
  assert.throws(() => pricingFrom({ x: { pricing: fixture.pricing } }), /formatUsd/);
  const noMax = { ...fixture.pricing, cuff: { slim: fixture.pricing.cuff.slim, pro: fixture.pricing.cuff.pro } };
  assert.throws(() => pricingFrom({ x: { pricing: noMax, formatUsd: fixture.formatUsd } }), /cuff\.max/);
  assert.throws(() => pricingFrom({ x: { pricing: { ...fixture.pricing, doctorReviewCents: '49' }, formatUsd: fixture.formatUsd } }), /doctorReviewCents/);
});

test('prices are never typed: no amount in src/lib/faqs.ts or FaqWaitlist.astro', () => {
  const files = ['src/lib/faqs.ts', 'src/components/home/FaqWaitlist.astro'];
  assert.deepEqual(files.flatMap((f) => typedPrices(f, read(f))), []);
  assert.equal(typedPrices('x', "a: 'Cuff Max is $399.'").length, 1);
  assert.deepEqual(typedPrices('x', 'a: `Cuff Max ${formatUsd(cents)}`'), []);
});

test('the page reads its prices from src/lib/pricing.ts, through pricingFrom', () => {
  const astro = read('src/components/home/FaqWaitlist.astro');
  assert.match(astro, /import\.meta\.glob(?:<[^>]*>)?\(\s*'\/src\/lib\/pricing\.ts'\s*,\s*\{\s*eager:\s*true\s*\}\s*\)/);
  assert.match(astro, /\bfaqItems\(\s*pricingFrom\(/);
});

test('waitlist answer: catches a missing deposit line and a missing no-money line', () => {
  const f = (a: string): Faq => ({ id: 'waitlist', q: 'How does the waitlist work?', parts: [{ text: a }] });
  assert.equal(waitlistAnswerProblems([f('Leave your email.')]).length, 3);
  assert.deepEqual(waitlistAnswerProblems([f('It’s a waitlist only. We don’t take deposits, and we never ask for a card.')]), []);
  assert.deepEqual(waitlistAnswerProblems([]), ['no question explains the waitlist']);
});

test('future: catches Cuff words outside a labelled block, and a label the future check would not accept', () => {
  const loose: Faq = { id: 'x', q: 'Do I need the Cuff?', parts: [{ text: 'Book a doctor review in the app.' }] };
  assert.ok(futureProblems([loose]).length >= 2);
  // FutureLabel already refuses this at compile time; the rule catches it at run time too.
  const badLabel = { id: 'x', q: 'What is the Healm Cuff?', future: 'Soon-ish', parts: [{ text: 'A band.' }] } as unknown as Faq;
  assert.equal(futureProblems([badLabel]).length, 1);
  const part: Faq = { id: 'x', q: 'What does it cost?', parts: [{ text: 'Video visits have no price yet.', future: 'Coming later' }] };
  assert.deepEqual(futureProblems([part]), []);
});

test('words: catches a claim, "abnormal", "you have", a stray price and talking someone out of the ER', () => {
  const f = (a: string): Faq => ({ id: 'x', q: 'Why?', parts: [{ text: a }] });
  const found = wordsProblems(
    [f('Healm can diagnose acne.'), f('An abnormal night.'), f('You have the flu.'), f('Plus is 8 a month.'), f('No need to go to the ER for that.')],
    null,
  );
  for (const rule of ['medical-claim', 'wellness-wording', 'price', 'talks someone out of the ER']) {
    assert.ok(found.some((p) => p.startsWith(rule)), `${rule}: ${found.join('; ')}`);
  }
  assert.deepEqual(wordsProblems([f('In an emergency, call 911.')], null), []);
});

test('emergency: the FAQ emergency answer names 911 and 988', () => {
  for (const [name, items] of variants) assert.deepEqual(faqEmergencyProblems(items), [], name);
  const bad: Faq = { id: 'x', q: 'What happens in an emergency?', parts: [{ text: 'Call 911.' }] };
  assert.equal(faqEmergencyProblems([bad]).length, 1);
});

// Structured data has no place for a visible label, and the future check reads JSON-LD too: the FAQPage holds only
// what is launched, word for word as the page shows it.
const ldJson = (data: unknown) => `<html><body><script type="application/ld+json">${JSON.stringify(data)}</script></body></html>`;

test('structured data: one FAQPage of the launched questions and parts, as the page words them', () => {
  for (const [name, items] of variants) {
    const page = faqPage(items) as { '@type': string; mainEntity: { '@type': string; name: string; acceptedAnswer: { text: string } }[] };
    assert.equal(page['@type'], 'FAQPage');
    const launched = items.filter((f) => !f.future);
    assert.deepEqual(page.mainEntity.map((q) => q.name), launched.map((f) => f.q), name);
    for (const [i, f] of launched.entries()) {
      const a = page.mainEntity[i]!.acceptedAnswer.text;
      for (const p of f.parts) {
        if (p.future) assert.ok(!a.includes(p.text), `${name}: ${f.q}: the structured answer holds the unlaunched "${p.text}"`);
        else assert.ok(a.includes(p.text), `${name}: ${f.q}: the structured answer leaves out "${p.text}"`);
      }
    }
    assert.deepEqual(checkFuture(ldJson(page)), [], name);
  }
  // The plain answer, for the v3 component: every part, each unlaunched one after its label.
  const cost = costQuestion(faqItems(fixture))!;
  for (const p of cost.parts) assert.ok(plainAnswer(cost).includes(p.future ? `${p.future}: ${p.text}` : p.text));
});
test('structured data: the future check catches Cuff words in JSON-LD', () => {
  const page = { '@type': 'FAQPage', mainEntity: [{ '@type': 'Question', name: 'What is the Healm Cuff?', acceptedAnswer: { '@type': 'Answer', text: 'A band.' } }] };
  assert.equal(checkFuture(ldJson(page)).length, 1);
});

// ---- The same words as the support page -------------------------------------------------------------------------

const supportRaw = read('src/pages/support.astro');
const supportSource = norm(supportRaw);
const faqWords = allSeen(faqItems(real));

/** The inner text of the first div with class "callout". */
function callout(page: string): string {
  const m = /<div class="callout">([\s\S]*?)<\/div>/.exec(page);
  return m ? text(m[1]) : '';
}

/** The `a` strings of the support page's questions array. */
function supportAnswers(page: string): string[] {
  const m = /const questions = \[([\s\S]*?)\n\];/.exec(page);
  if (!m) return [];
  return [...m[1].matchAll(/\ba:\s*'((?:[^'\\]|\\.)*)'/g)].map((x) => norm(x[1]));
}

/** The text of the "The beta" section, up to the next h2. */
function betaText(page: string): string {
  const start = /<h2\b[^>]*>\s*The beta\s*<\/h2>/.exec(page);
  if (!start) return '';
  const rest = page.slice(start.index + start[0].length);
  const next = rest.search(/<h2\b/);
  return text(next === -1 ? rest : rest.slice(0, next));
}

/** The answer under the "Can I use it in an emergency?" heading. */
function betaEmergencyAnswer(page: string): string {
  const m = /<h3>\s*Can I use it in an emergency\?\s*<\/h3>\s*<p>([\s\S]*?)<\/p>/.exec(page);
  return m ? text(m[1]) : '';
}

function emergencyProblems(support: string): string[] {
  return missing('support callout', callout(support), ['In an emergency, call 911', 'call or text 988']);
}

function betaEmergencyProblems(support: string): string[] {
  return missing('support beta emergency answer', betaEmergencyAnswer(support), ['call 911']);
}

const EXPORT_SENTENCE = norm(
  'Export everything gives you a zip of your file. Delete everything removes your account from Healm’s server and everything from your phone.',
);
function exportDeleteProblems(faq: string, support: string): string[] {
  return [...missing('FAQ', faq, [EXPORT_SENTENCE]), ...missing('support page', text(support), [EXPORT_SENTENCE])];
}

function settingsPathProblems(faq: string, support: string): string[] {
  const re = /open you, then settings/i;
  return [['FAQ', faq], ['support page', support]].filter(([, s]) => !re.test(s!)).map(([w]) => `${w}: no "open You, then Settings"`);
}

function wellnessProblems(page: string): string[] {
  const out: string[] = [];
  const parts = [...supportAnswers(page), betaText(page)];
  if (parts.some((p) => !p)) out.push('could not find the question answers or the beta section');
  for (const p of parts) {
    for (const re of MEDICAL_CLAIMS) {
      for (const m of p.matchAll(new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g'))) {
        out.push(`medical claim "${m[0]}"`);
      }
    }
    if (/\$\s?\d|\bUSD\b|\bINR\b/.test(p)) out.push(`price in "${p.slice(0, 40)}"`);
  }
  return out;
}

test('emergency: the support callout names 911 and 988', () => {
  assert.deepEqual(emergencyProblems(supportRaw), []);
  assert.equal(emergencyProblems('<div class="callout"><p>Be well.</p></div>').length, 2);
  assert.equal(emergencyProblems('<div class="callout"><p>In an emergency, call 911.</p></div>').length, 1);
});

test('beta: the emergency answer says call 911', () => {
  assert.deepEqual(betaEmergencyProblems(supportRaw), []);
  const bad = '<h3>Can I use it in an emergency?</h3><p>No.</p>';
  assert.equal(betaEmergencyProblems(bad).length, 1);
});

test('export and delete: the same sentence in the FAQ and on the support page', () => {
  assert.deepEqual(exportDeleteProblems(faqWords, supportRaw), []);
  assert.equal(exportDeleteProblems('Export everything gives you a zip.', supportRaw).length, 1);
  assert.equal(exportDeleteProblems(faqWords, '<p>Export everything gives you a zip.</p>').length, 1);
});

test('settings path: the FAQ and the support page both say open You, then Settings', () => {
  assert.deepEqual(settingsPathProblems(faqWords, supportSource), []);
  assert.equal(settingsPathProblems('open You, then Settings', 'Go to the menu').length, 1);
  assert.equal(settingsPathProblems('Go to the menu', supportSource).length, 1);
});

test('wellness wording: no medical claims or prices in the support answers', () => {
  assert.deepEqual(wellnessProblems(supportRaw), []);
  const bad = `const questions = [\n  { q: 'x', a: 'Healm can diagnose you. It costs $5.' },\n];\n<h2>The beta</h2><p>Pay 10 USD.</p><h2>Next</h2>`;
  const found = wellnessProblems(bad);
  assert.ok(found.some((p) => p.startsWith('medical claim')), found.join('; '));
  assert.ok(found.filter((p) => p.startsWith('price')).length >= 2, found.join('; '));
});

// ---- The waitlist -----------------------------------------------------------------------------------------------

const withoutFrontmatter = (astro: string) => astro.replace(/^---\r?\n[\s\S]*?\r?\n---/, '').replace(/<!--[\s\S]*?-->/g, '');

/** The element whose id is `id`, from its start tag to its own end tag (same-name tags inside it counted). */
function elementById(html: string, id: string): string {
  const start = new RegExp(`<([a-zA-Z][\\w-]*)\\b[^>]*\\sid="${id}"[^>]*>`).exec(html);
  if (!start) return '';
  const name = start[1]!;
  const tags = new RegExp(`<(/?)${name}\\b[^>]*>`, 'g');
  tags.lastIndex = start.index + start[0].length;
  let depth = 1;
  for (let t = tags.exec(html); t; t = tags.exec(html)) {
    depth += t[1] ? -1 : 1;
    if (depth === 0) return html.slice(start.index, t.index + t[0].length);
  }
  return html.slice(start.index);
}

/** FaqWaitlist.astro renders the existing WaitlistForm, once, inside the element with id="waitlist". */
function placementProblems(astro: string): string[] {
  const out: string[] = [];
  if (!/^import WaitlistForm from '@\/components\/WaitlistForm\.astro';$/m.test(astro)) out.push('the existing WaitlistForm is not imported');
  const markup = withoutFrontmatter(astro);
  const block = elementById(markup, 'waitlist');
  if (!block) out.push('no element has id="waitlist"');
  else if ((block.match(/<WaitlistForm\b/g) ?? []).length !== 1) out.push('#waitlist does not hold the WaitlistForm');
  if ((markup.match(/<WaitlistForm\b/g) ?? []).length !== 1) out.push('the WaitlistForm is not rendered exactly once');
  return out;
}

/** What the waitlist sends: {email, source: "web", website} as JSON, POSTed to site.waitlistUrl, by one fetch. */
function sendingProblems(form: string, script: string): string[] {
  const out: string[] = [];
  const names = [...form.matchAll(/\sname="([^"]+)"/g)].map((m) => m[1]).sort();
  if (JSON.stringify(names) !== '["email","website"]') out.push(`the form's fields are ${names.join(', ') || 'none'}, not email and website`);
  if (!/<healm-waitlist\b[^>]*\sdata-url=\{site\.waitlistUrl\}/.test(form)) out.push('the form does not post to site.waitlistUrl');
  const code = script.replace(/\s+/g, ' ');
  if (!/fetch\(this\.dataset\.url!, \{ method: 'POST', headers: \{ 'Content-Type': 'application\/json' \}, body: requestBody\(email, website\),/.test(code)) {
    out.push('the script does not POST requestBody(email, website) as JSON to the form’s data-url');
  }
  if ((script.match(/\bfetch\(/g) ?? []).length !== 1) out.push('the script does not make exactly one request');
  return out;
}

const faqWaitlist = read('src/components/home/FaqWaitlist.astro');
const waitlistForm = read('src/components/WaitlistForm.astro');
const waitlistScript = read('src/scripts/waitlist.ts');

test('waitlist: the existing WaitlistForm sits at #waitlist', () => {
  assert.deepEqual(placementProblems(faqWaitlist), []);
});
test('placement: catches a form outside #waitlist, a second form and a new form', () => {
  const page = (body: string, imp = "import WaitlistForm from '@/components/WaitlistForm.astro';") => `---\n${imp}\n---\n${body}`;
  assert.deepEqual(placementProblems(page('<section id="waitlist"><div><WaitlistForm /></div></section>')), []);
  assert.equal(placementProblems(page('<section id="waitlist"></section><WaitlistForm />')).length, 1);
  assert.equal(placementProblems(page('<section id="waitlist"><WaitlistForm /></section><WaitlistForm />')).length, 1);
  assert.equal(placementProblems(page('<section id="waitlist"><WaitlistForm /></section>', "import WaitlistForm from './NewForm.astro';")).length, 1);
});

test('waitlist: it sends what it always sent', () => {
  assert.deepEqual(sendingProblems(waitlistForm, waitlistScript), []);
  assert.deepEqual(Object.keys(JSON.parse(requestBody('name@example.com', ''))).sort(), ['email', 'source', 'website']);
});
test('sending: catches a new field, another endpoint and another body', () => {
  const form = '<healm-waitlist data-url={site.waitlistUrl}><input name="email" /><input name="website" /></healm-waitlist>';
  const script = "const res = await fetch(this.dataset.url!, {\n method: 'POST',\n headers: { 'Content-Type': 'application/json' },\n body: requestBody(email, website),\n signal });";
  assert.deepEqual(sendingProblems(form, script), []);
  assert.equal(sendingProblems(form.replace('<input name="website" />', '<input name="website" /><input name="phone" />'), script).length, 1);
  assert.equal(sendingProblems(form.replace('site.waitlistUrl', "'https://example.com'"), script).length, 1);
  assert.equal(sendingProblems(form, script.replace('requestBody(email, website)', 'JSON.stringify({ email })')).length, 1);
  assert.equal(sendingProblems(form, `${script}\nfetch('/track');`).length, 1);
});

// ---- The footer -------------------------------------------------------------------------------------------------

/** The footer keeps crisis help, the wellness line, and links to the privacy policy and the terms. */
function footerProblems(markup: string): string[] {
  const words = norm(decodeEntities(markup.replace(/<[^>]*>/g, ' ')));
  const out: string[] = [];
  if (!/\bcall or text 988\b/i.test(words)) out.push('the footer has no crisis help (call or text 988)');
  if (!/\bnot diagnosis or treatment\b/.test(words)) out.push('the footer has no wellness line (not diagnosis or treatment)');
  if (!/\bin an emergency, call 911\b/i.test(words)) out.push('the footer does not say in an emergency, call 911');
  const links = [...markup.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)].map((m) => ({ attrs: m[1]!, label: text(m[2]!) }));
  for (const [file, label] of [['privacy.html', /\bprivacy\b/i], ['terms.html', /\bterms\b/i]] as const) {
    const href = new RegExp(`\\shref=(?:"[^"]*\\b${file.replace('.', '\\.')}"|\\{url\\('${file.replace('.', '\\.')}'\\)\\})`);
    if (!links.some((l) => href.test(l.attrs) && label.test(l.label))) out.push(`the footer has no ${label.source.replace(/\\b/g, '')} link to ${file}`);
  }
  return out;
}

const footerSource = read('src/components/SiteFooter.astro');

test('footer: crisis help, the wellness line, Privacy and Terms', () => {
  assert.deepEqual(footerProblems(withoutFrontmatter(footerSource).replace(/<style\b[\s\S]*?<\/style>/g, '')), []);
});
test('footer rules: catch a missing 988, a missing wellness line and a missing link', () => {
  const good = '<footer><p>Healm gives health information, not diagnosis or treatment. In an emergency, call 911. If you are thinking about harming yourself, call or text 988.</p><a href="/healm-site/privacy.html">Privacy policy</a><a href={url(\'terms.html\')}>Terms of use</a></footer>';
  assert.deepEqual(footerProblems(good), []);
  assert.equal(footerProblems(good.replace(', call or text 988', '')).length, 1);
  assert.equal(footerProblems(good.replace('not diagnosis or treatment', 'information')).length, 1);
  assert.equal(footerProblems(good.replace(/<a href=\{url\('terms\.html'\)\}>Terms of use<\/a>/, '')).length, 1);
  assert.equal(footerProblems(good.replace('Privacy policy', 'Read this')).length, 1);
});

// ---- The built pages --------------------------------------------------------------------------------------------

const dist = new URL('../dist/', import.meta.url).pathname;
const builtHome = existsSync(`${dist}index.html`) ? readFileSync(`${dist}index.html`, 'utf8') : '';
// The built-page tests need a build that has the questions and fail without one: run npm run build first (no skip,
// tests/no-skip.test.ts).
const faqBuild = /\sdata-home="FaqWaitlist"/.test(builtHome) && /\sid="faq"/.test(builtHome);
const needBuild = (): void => assert.ok(faqBuild, 'no build with the questions in dist/: run npm run build first');
const stripped = (html: string) => html.replace(/<!--[\s\S]*?-->|<(script|style|template)\b[\s\S]*?<\/\1\s*>/gi, ' ');
const escapeAttr = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;');

/** The built #waitlist holds the page's one waitlist form, posting to the waitlist URL, with only its two fields. */
function builtWaitlistProblems(html: string, waitlistUrl: string): string[] {
  const page = stripped(html);
  const out: string[] = [];
  const block = elementById(page, 'waitlist');
  if (!block) return ['no element has id="waitlist"'];
  const forms = page.match(/<healm-waitlist\b[^>]*>/g) ?? [];
  if (forms.length !== 1) out.push(`the page has ${forms.length} waitlist forms`);
  const form = /<healm-waitlist\b[^>]*>/.exec(block)?.[0];
  if (!form) return [...out, '#waitlist holds no waitlist form'];
  const url = /\sdata-url="([^"]*)"/.exec(form)?.[1];
  if (url !== escapeAttr(waitlistUrl) && url !== waitlistUrl) out.push(`the form posts to ${url}, not ${waitlistUrl}`);
  const names = [...block.matchAll(/<input\b[^>]*\sname="([^"]+)"/g)].map((m) => m[1]).sort();
  if (JSON.stringify(names) !== '["email","website"]') out.push(`the form's fields are ${names.join(', ')}`);
  return out;
}

/** The FaqWaitlist section of a built home page: from its data-home root to the end of <main>. */
const faqSection = (html: string) => {
  const at = html.search(/<[a-zA-Z][^>]*\sdata-home="FaqWaitlist"/);
  const end = html.search(/<\/main\s*>/i);
  return at < 0 ? '' : html.slice(at, end < 0 ? html.length : end);
};

test('built: #waitlist holds the one waitlist form, posting to the waitlist URL', () => {
  needBuild();
  assert.deepEqual(builtWaitlistProblems(builtHome, site.waitlistUrl), []);
});
test('built waitlist rules: catch a moved form and a changed endpoint', () => {
  const form = (url: string) => `<healm-waitlist data-url="${url}"><form><input name="email"><input name="website"></form></healm-waitlist>`;
  const u = 'https://x.test/functions/v1/waitlist?a=1&b=2';
  assert.deepEqual(builtWaitlistProblems(`<section id="waitlist"><div>${form(escapeAttr(u))}</div></section>`, u), []);
  assert.equal(builtWaitlistProblems(`<section id="waitlist"></section>${form(u)}`, u).length, 1);
  assert.equal(builtWaitlistProblems(`<section id="waitlist">${form('https://other.test/')}</section>`, u).length, 1);
});

test('built: the questions pass the future check, and every Cuff word is in a labelled block', () => {
  needBuild();
  const section = faqSection(builtHome);
  assert.ok(section, 'no FaqWaitlist section');
  assert.deepEqual(checkFuture(section), []);
  assert.ok(/<details\b[^>]*\sdata-future\b/.test(section), 'the Cuff question is not a data-future block');
});

/**
 * Each question's link target (#faq-<id>) sits inside its own <details>, after the <summary>: browsers open a closed
 * row only when the target is inside it, never when the target is the <details> itself.
 */
function answerLinkProblems(html: string, items: readonly Pick<Faq, 'id' | 'q'>[]): string[] {
  const page = stripped(html);
  const out: string[] = [];
  for (const m of page.matchAll(/<details\b[^>]*\sid="(faq-[^"]*)"/g)) out.push(`#${m[1]} is on the <details>, so a link to it leaves the row closed`);
  const rows = [...page.matchAll(/<details\b[^>]*>([\s\S]*?)<\/details>/g)].map((m) => {
    const [summary = '', ...rest] = m[1]!.split('</summary>');
    return { question: text(decodeEntities(summary)), answer: rest.join('</summary>') };
  });
  for (const f of items) {
    const id = `faq-${f.id}`;
    const count = (page.match(new RegExp(`<[a-zA-Z][^>]*\\sid="${id}"`, 'g')) ?? []).length;
    if (count !== 1) out.push(`${count} elements have the id ${id}`);
    const row = rows.find((r) => r.question.startsWith(norm(f.q)));
    if (!row) out.push(`no row asks "${f.q}"`);
    else if (!elementById(row.answer, id)) out.push(`#${id} is not inside its own answer`);
  }
  return out;
}

/** The support page links once to the home page's waitlist answer, at an id the home page has. */
function waitlistLinkProblems(support: string, home: string): string[] {
  const links = [...stripped(support).matchAll(/<a\b[^>]*\shref="([^"#]*)#(faq-[^"]*)"/g)];
  if (links.length !== 1) return [`${links.length} links to a home page answer`];
  const [, path, id] = links[0]!;
  const out: string[] = [];
  if (!/^\/([\w-]+\/)?$/.test(path!)) out.push(`the link goes to ${path}, not the home page`);
  if (id !== 'faq-waitlist') out.push(`the link goes to #${id}, not #faq-waitlist`);
  if (!elementById(stripped(home), id!)) out.push(`the home page has no #${id}`);
  return out;
}

test('built: a link to a question points inside its own answer, so the row opens', () => {
  needBuild();
  assert.deepEqual(answerLinkProblems(builtHome, faqItems(real, site.appStoreId)), []);
});
test('answer link rules: catch the id on the <details>, in the question, in another row, twice and missing', () => {
  const items = [{ id: 'a', q: 'What’s A?' }, { id: 'b', q: 'And B?' }];
  const row = (q: string, answer: string, on = '') => `<details class="x"${on}><summary><span>${q}</span></summary>${answer}</details>`;
  const b = row('And B?', '<div id="faq-b">B.</div>');
  assert.deepEqual(answerLinkProblems(row('What’s A?', '<div class="y" id="faq-a">A.</div>') + b, items), []);
  const onDetails = answerLinkProblems(row('What’s A?', '<div>A.</div>', ' id="faq-a"') + b, items);
  assert.ok(onDetails.some((p) => p.includes('is on the <details>')), onDetails.join('; '));
  assert.equal(answerLinkProblems(row('What’s A? <i id="faq-a"></i>', '<div>A.</div>') + b, items).length, 1);
  assert.equal(answerLinkProblems(row('What’s A?', '<div>A.</div>') + row('And B?', '<div id="faq-b">B.</div><p id="faq-a"></p>'), items).length, 1);
  assert.equal(answerLinkProblems(`${row('What’s A?', '<div id="faq-a">A.</div>')}${b}<p id="faq-a"></p>`, items).length, 1);
  assert.equal(answerLinkProblems(row('What’s A?', '<div>A.</div>') + b, items).length, 2);
});

test('a linked answer leaves room for its question, and a browser that keeps the row closed still scrolls to it', () => {
  const css = /<style>([\s\S]*)<\/style>/.exec(faqWaitlist)![1]!;
  assert.match(css, /\.home-faq-a \{[^}]*scroll-margin-top: calc\(var\(--space-4xl\) \+ /);
  assert.match(css, /\.home-faq-item:not\(\[open\]\):has\(:target\)::details-content \{[^}]*content-visibility: visible;[^}]*block-size: 0;[^}]*visibility: hidden;/);
});

test('built: the support page links to the waitlist answer on the home page', () => {
  needBuild();
  const support = readFileSync(`${dist}support.html`, 'utf8');
  // Once Healm is on the App Store, that question becomes how to get the app, and the link goes.
  if (site.appStoreId) assert.doesNotMatch(support, /#faq-/);
  else assert.deepEqual(waitlistLinkProblems(support, builtHome), []);
});
test('support link rules: catch no link, another page, another answer and a missing id', () => {
  const home = '<details><summary>Q</summary><div id="faq-waitlist">A</div></details>';
  const link = (href: string) => `<p><a href="${href}">How the waitlist works</a></p>`;
  assert.deepEqual(waitlistLinkProblems(link('/healm-site/#faq-waitlist'), home), []);
  assert.deepEqual(waitlistLinkProblems(link('/#faq-waitlist'), home), []);
  assert.equal(waitlistLinkProblems('<p></p>', home).length, 1);
  assert.equal(waitlistLinkProblems(link('/healm-site/press.html#faq-waitlist'), home).length, 1);
  assert.equal(waitlistLinkProblems(link('/healm-site/#faq-cost'), `${home}<p id="faq-cost"></p>`).length, 1);
  assert.equal(waitlistLinkProblems(link('/healm-site/#faq-waitlist'), '<p></p>').length, 1);
});

test('built: the FAQPage structured data asks the launched questions the page shows', () => {
  needBuild();
  const blocks = [...builtHome.matchAll(/<script\b[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]!));
  const faq = blocks.flat().find((b: { '@type'?: string }) => b['@type'] === 'FAQPage');
  assert.ok(faq, 'no FAQPage');
  const shown = [...faqSection(builtHome).matchAll(/<details\b([^>]*)>\s*<summary\b[^>]*>([\s\S]*?)<\/summary>/g)]
    .filter((m) => !/\sdata-future\b/.test(m[1]!))
    .map((m) => norm(decodeEntities(/<span class="home-faq-q-text"[^>]*>([\s\S]*?)<\/span>/.exec(m[2]!)?.[1] ?? '')));
  assert.ok(shown.length > 0, 'no launched questions on the built page');
  assert.deepEqual(faq.mainEntity.map((q: { name: string }) => norm(q.name)), shown);
});

test('built: every page footer keeps crisis help, the wellness line, Privacy and Terms', () => {
  needBuild();
  const pages = readdirSync(dist).filter((f) => f.endsWith('.html'));
  let footers = 0;
  for (const file of pages) {
    const html = stripped(readFileSync(dist + file, 'utf8'));
    const m = /<footer\b[^>]*class="[^"]*\bsite-footer\b[^"]*"[^>]*>[\s\S]*?<\/footer>/.exec(html);
    if (!m) continue;
    footers += 1;
    assert.deepEqual(footerProblems(m[0]), [], file);
  }
  assert.ok(footers >= 5, `only ${footers} built pages have the footer`);
});
