// The words rules for the built pages (src/lib/words.ts).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { BLOCK_LABELS, ITEM_LABELS } from '../src/lib/future.ts';
import { AI_LABEL, checkPage, decodeEntities, extractPage, findCompetitors, type RuleId } from '../src/lib/words.ts';

const check = (html: string, file = 'page.html') => checkPage(file, extractPage(html));
const rules = (html: string, file?: string): RuleId[] => check(html, file).map((p) => p.rule);
const fails = (rule: RuleId, sentences: string[]) => {
  for (const s of sentences) assert.ok(rules(`<p>${s}</p>`).includes(rule), `should be ${rule}: ${s}`);
};
const passes = (sentences: string[]) => {
  for (const s of sentences) assert.deepEqual(check(`<p>${s}</p>`), [], s);
};

test('affirmative medical claims are flagged', () => {
  fails('medical-claim', [
    'Healm diagnoses skin problems.',
    'It diagnoses your skin in seconds.',
    'The app that cures acne.',
    'Healm treats your eczema.',
    'Clinically proven.',
    'FDA approved and FDA-cleared.',
    'It replaces your doctor.',
    'Meet your AI doctor.',
    'A doctor in your pocket.',
    'Healm is your doctor.',
    'Not just a tracker: it diagnoses your rash.',
    'It doesn’t just diagnose your skin.',
    'No. Healm cures it.',
    'No waiting, Healm diagnoses you.',
  ]);
});

test('negated and honest forms pass, with either apostrophe', () => {
  passes([
    'Healm gives health information, not diagnosis or treatment.',
    'It doesn’t diagnose, treat, or prescribe.',
    "It doesn't diagnose, treat, or prescribe.",
    'It does not diagnose, treat, or prescribe, and it is not a substitute for a clinician.',
    'It isn’t a substitute for a clinician.',
    'Results are not a diagnosis.',
    'Healm does not diagnose, treat or cure.',
    'Healm is not a doctor.',
    'It never replaces your doctor and is not FDA approved.',
    'Is Healm a doctor?',
    'For emergencies or anything serious, see a doctor or call 911.',
    'Video visits with a licensed clinician, through a telehealth partner.',
    'Should I see a doctor for this sore throat? Most sore throats get better on their own.',
    'Keep your Apple ID secure. An accurate, curated record.',
    'The medicine and the FDA label Healm looked up for it.',
  ]);
});

test('fake social proof is flagged', () => {
  fails('social-proof', [
    '★★★★★',
    '☆',
    'Rated by thousands.',
    'Top-rated.',
    '5 stars on day one.',
    'A five-star app.',
    '2,000 reviews',
    'Read the reviews',
    'Testimonials',
    'Users love Healm.',
    'The #1 health app.',
    'Trusted by students.',
    '10,000+ users',
    '50k downloads',
    'Thousands of members',
    '500+ people',
    '12,000 people use Healm.',
    'Join thousands already scanning.',
  ]);
});

test('reviews and numbers that are not social proof pass', () => {
  passes([
    'Longer only if a request is flagged for a safety review.',
    'These terms were reviewed by a lawyer.',
    '38% of those young AI users said so.',
    'A survey of 1,309 people found it.',
    'Healm keeps your last 20 face and hair scans on your phone.',
    'Integrated with Apple Health.',
  ]);
});

test('emoji are flagged; copyright marks and punctuation are not', () => {
  fails('emoji', ['Scan today ✨', 'Hi \u{1F600}', '\u{1F1FA}\u{1F1F8}', 'Great &#x1F525;']);
  passes(['© 2026 Healm. Apple® and Healm™ — “quoted”, 5 h 40 m, 100%.']);
});

test('entities are decoded and spaces collapsed before the rules run', () => {
  assert.equal(decodeEntities('it&#39;s &rsquo; &#x41; &copy; &unknown;'), "it's ’ A © &unknown;");
  assert.equal(extractPage('<p>a&nbsp;&nbsp;b\n  c</p>').text, 'a b c');
  assert.deepEqual(rules('<p>FDA&nbsp;approved</p>'), ['medical-claim']);
  assert.deepEqual(rules('<p>&#9733;</p>'), ['social-proof', 'emoji']);
  assert.deepEqual(rules('<p>It doesn&#39;t diagnose, treat, or prescribe. Not&nbsp;a cure.</p>'), []);
  assert.deepEqual(rules('<p>It diagn<em>oses</em> your skin.</p>'), ['medical-claim']);
});

test('scripts, styles, JSON-LD and comments are not page text', () => {
  const html = `<!-- cures --><style>.a::after { content: "★" }</style><script>"<!--"; const rated = 1;</script>
    <script type="application/ld+json">{"a":"FDA approved"}</script><p data-note="testimonial">Hello</p>`;
  assert.equal(extractPage(html).text, 'Hello');
  assert.deepEqual(check(html), []);
});

test('descriptions, titles, alt and aria-label are checked too', () => {
  for (const html of [
    '<meta name="description" content="Your AI doctor">',
    '<meta property="og:description" content="Your AI doctor">',
    '<meta name="twitter:title" content="Your AI doctor">',
    '<img src="a.png" alt="Your AI doctor">',
    '<div aria-label="Your AI doctor"></div>',
    "<abbr title='Your > AI doctor'>x</abbr>",
  ]) {
    assert.deepEqual(rules(html), ['medical-claim'], html);
  }
  assert.deepEqual(check('<meta name="description" content="Not a diagnosis"><img alt="The scan ring">'), []);
});

test('a snippet carries the match and about 40 characters around it', () => {
  const [problem] = check(`<p>${'a '.repeat(60)}FDA approved${' b'.repeat(60)}</p>`);
  assert.match(problem!.snippet, /a FDA approved b/);
  assert.ok(problem!.snippet.length <= 'FDA approved'.length + 80);
});

const footer = (line: string) => `<footer class="site-footer theme-dark"><p>${line}</p></footer>`;
const SAFETY = 'Healm gives health information, not diagnosis or treatment. In an emergency, call 911. If you are thinking about harming yourself, call or text 988.';

test('the site footer must carry the safety line itself', () => {
  assert.deepEqual(check(`<main></main>${footer(SAFETY)}`), []);
  // The body saying it does not count.
  assert.deepEqual(rules(`<p>${SAFETY}</p>${footer('© Healm')}`), ['safety-line', 'safety-line', 'safety-line']);
  assert.deepEqual(rules(footer('Information, not diagnosis or treatment.')), ['safety-line', 'safety-line']);
  assert.deepEqual(rules(footer('Healm gives health information, not diagnosis or treatment. In an emergency, call 911.')), ['safety-line']);
  // Pages without the site footer are not asked for it.
  assert.deepEqual(check('<footer class="card-foot">x</footer>'), []);
});

// The AI face (public/media/ai-face.*, its poster ai-face-first.png) carries its label wherever it is shown. Until
// homepage v4 it lived only on index.html, so the rule asked index.html alone; now it follows the face to any page.
const FACE =
  '<video poster="/healm-site/_astro/ai-face-first.Ab12_x.webp"><source data-src="/healm-site/media/ai-face.webm" type="video/webm"></video>';

test('any page that shows the AI face must show its label as visible text', () => {
  for (const file of ['index.html', 'press.html', 'support.html']) {
    assert.deepEqual(check(`${FACE}<p>${AI_LABEL}</p>`, file), [], file);
    assert.deepEqual(rules(FACE, file), ['ai-label'], file);
    assert.deepEqual(rules(`${FACE}<div aria-label="${AI_LABEL}"></div>`, file), ['ai-label'], file);
  }
  for (const face of [
    '<img src="/healm-site/_astro/ai-face-first.Ab12_x.webp" alt="">',
    '<picture><source srcset="/_astro/ai-face-first.a1.avif 1x, /_astro/ai-face-first.a2.avif 2x"></picture>',
    '<video src="media/ai-face.mp4"></video>',
    '<div style="background-image: url(\'/healm-site/media/ai-face.webm\')"></div>',
  ]) {
    assert.deepEqual(rules(face), ['ai-label'], face);
  }
});

test('a page without the AI face is not asked for its label', () => {
  assert.deepEqual(check('<p>Support</p>', 'support.html'), []);
  // The v4 home page shows no AI face.
  assert.deepEqual(check('<main id="main"><h1>Know before you feel it.</h1></main>', 'index.html'), []);
  assert.deepEqual(check('<img src="/_astro/scan-screen-clear.b2.webp" alt="The scan screen"><a href="/ai-faces.html">x</a>'), []);
});

const ld = (json: string) => `<script type="application/ld+json">${json}</script>`;

test('JSON-LD names, descriptions and answers are read', () => {
  const page = ld(
    JSON.stringify({
      '@context': 'https://schema.org',
      '@graph': [
        { '@type': 'MobileApplication', name: 'Healm', description: 'Scans your skin.', url: 'https://example.com/a', offers: { price: '0', priceCurrency: 'USD' } },
        { '@type': 'FAQPage', mainEntity: [{ '@type': 'Question', name: 'Is it free?', acceptedAnswer: { '@type': 'Answer', text: 'Yes, to start.' } }] },
      ],
    }),
  );
  const { attributes } = extractPage(page);
  for (const s of ['Healm', 'Scans your skin.', 'Is it free?', 'Yes, to start.']) assert.ok(attributes.includes(s), s);
  assert.ok(!attributes.some((a) => a.includes('http') || a === '0' || a === 'USD' || a === 'FAQPage'));
});

test('a medical claim in JSON-LD is flagged', () => {
  const html = ld('{"@type":"Answer","text":"Healm diagnoses your skin"}');
  assert.ok(rules(html).includes('medical-claim'));
});

test('invalid JSON-LD does not throw', () => {
  assert.deepEqual(extractPage(ld('{ nope')).attributes, ['invalid JSON-LD']);
});

test('a comment opener inside a JSON-LD string does not swallow the page', () => {
  const html = `${ld('{"description":"a <!-- b"}')}<p>Healm diagnoses your skin.</p>`;
  assert.ok(extractPage(html).attributes.includes('a <!-- b'));
  assert.ok(rules(html).includes('medical-claim'));
});

test('non-wellness wording is flagged', () => {
  fails('wellness-wording', [
    'This looks abnormal.',
    'An abnormality in your skin.',
    'You have a condition.',
    'You have eczema.',
    'you have an infection',
    'You have the flu.',
    'You’re sick.',
    'You are sick.',
    'You may have rosacea.',
    'You might have a deficiency.',
    'Your results are dangerous.',
    'Your results are worrying.',
    'ABNORMAL readings',
  ]);
});

test('wellness wording passes, and negated forms pass', () => {
  passes([
    'See a doctor today if it’s hard to swallow, you have a high fever, or it isn’t getting better.',
    'Only add information and photos that are yours, or that you have the right to share.',
    'Most sore throats get better on their own.',
    'A quick health question can cost a clinic visit.',
    'outside the report’s range',
    'Nothing here is not abnormal.',
    'You have a question? Ask.',
  ]);
});

test('wording the December 12 audit removed is flagged', () => {
  fails('retired-wording', [
    'Healm is not your doctor yet.',
    'Finding out you’re fine is expensive.',
    'A lot of time and money to find out you’re fine.',
    'Book a licensed doctor online, and get prescriptions delivered.',
    'A doctor who comes to your home.',
    'Coming to the App Store. Free to use.',
  ]);
  fails('retired-wording', ['Free to use']);
  assert.deepEqual(rules('<meta name="description" content="Free to use">'), ['retired-wording']);
  passes(['Healm is not a doctor.', 'Free while in beta.', 'Healm is free to use in this version.', 'If you can’t breathe, call 911.']);
});

// The owner, December 14, 2026: never name Whoop, Oura or any competitor on the public site.
const NAMES = ['Whoop', 'Oura', 'Ultrahuman', 'RingConn', 'Galaxy Ring', 'Fitbit', 'Garmin', 'Amazfit', 'Polar', 'Withings'];

test('every competitor name is flagged, in any case', () => {
  for (const name of NAMES) {
    for (const s of [`Better than ${name}.`, `${name.toUpperCase()} users`, `a ${name.toLowerCase()}-style band`, `${name}’s app`]) {
      assert.deepEqual(rules(`<p>${s}</p>`), ['competitor'], s);
    }
  }
  assert.deepEqual(rules('<p>Galaxy&nbsp;Ring</p>'), ['competitor']);
  assert.deepEqual(rules('<p>Galaxy\n  Ring</p>'), ['competitor']);
});

test('a competitor name in a description, alt text or JSON-LD is flagged', () => {
  for (const html of [
    '<meta name="description" content="Like an Oura ring">',
    '<img src="a.png" alt="A Whoop band">',
    '<button aria-label="Compare with Garmin"></button>',
    ld('{"@type":"Answer","text":"Unlike Fitbit, it reads your skin."}'),
  ]) {
    assert.deepEqual(rules(html), ['competitor'], html);
  }
});

test('competitor matching is whole-word', () => {
  passes(['Whoops, try again.', 'Polaroid photos.', 'Bipolar is not a word we use here.', 'A galaxy of rings.', 'Ringconnect']);
});

test('Apple Health and the App Store badge are not competitors', () => {
  passes(['Healm reads Apple Health each morning.', 'Integrated with Apple Health.', 'Works with Apple Watch.']);
  assert.deepEqual(check('<a href="#"><img src="/healm-site/badges/app-store-black.svg" alt="Download on the App Store" height="50"></a>'), []);
});

test('the competitor rule is exported for pages the other rules skip', () => {
  assert.deepEqual(findCompetitors('Healm, not Oura or WHOOP.').map((p) => p.rule), ['competitor', 'competitor']);
  assert.deepEqual(findCompetitors('Apple Health'), []);
});

test('a price of 0 in structured data is flagged, real prices are not', () => {
  const offer = (price: unknown) => ld(JSON.stringify({ '@type': 'MobileApplication', name: 'Healm', offers: { '@type': 'Offer', price, priceCurrency: 'USD' } }));
  for (const price of ['0', 0, '0.00']) assert.deepEqual(rules(offer(price)), ['free-offer'], String(price));
  for (const price of ['4.99', 10, '10.00', '']) assert.deepEqual(rules(offer(price)), [], String(price));
});

test('CLAUDE.md Words section states the December 12 rules, with prices as of December 14', () => {
  const claude = readFileSync(fileURLToPath(new URL('../CLAUDE.md', import.meta.url)), 'utf8');
  const start = claude.indexOf('## Words');
  const end = claude.indexOf('## Skills');
  assert.ok(start >= 0 && end > start, 'CLAUDE.md must have a Words section before Skills');
  const words = claude.slice(start, end);
  const phrases: Array<[string, string]> = [
    // The owner approved showing prices on December 14, 2026, only from PRICING.md (src/lib/pricing.ts).
    ['Prices only from PRICING.md', 'rule 1 (prices only from PRICING.md)'],
    ['never type a price', 'rule 1 (never type a price)'],
    ['Video visits have no price yet: never write one', 'rule 1 (no video visit price)'],
    ['Waitlist only: no deposits, no checkout', 'rule 1 (waitlist only)'],
    ['Wellness wording only', 'rule 2 (wellness wording only)'],
    ['Describe only what exists', 'rule 3 (describe only what exists)'],
  ];
  for (const [phrase, rule] of phrases) {
    assert.ok(words.includes(phrase), `CLAUDE.md Words section is missing ${rule}: "${phrase}"`);
  }
});

// The labels CLAUDE.md tells workers to use for unlaunched features must be the ones the future check accepts
// (src/lib/future.ts). A passage's labels are its double-quoted strings.
const quotedLabels = (passage: string) => [...passage.matchAll(/"([^"]+)"/g)].map((m) => m[1]!.toLowerCase());

/** Problems with the labels a CLAUDE.md passage names: labels the check accepts but it lacks, and labels the check refuses. */
function labelProblems(passage: string, name: string): string[] {
  const named = new Set(quotedLabels(passage));
  const accepted = new Set([...ITEM_LABELS, ...BLOCK_LABELS]);
  const problems: string[] = [];
  for (const label of accepted) if (!named.has(label)) problems.push(`${name} does not name the label "${label}"`);
  // "Coming next" and "Later" are roadmap labels, so they are in ITEM_LABELS already.
  for (const label of named) if (!accepted.has(label)) problems.push(`${name} names "${label}", which src/lib/future.ts does not accept`);
  return problems;
}

/** The "Describe only what exists" rule: its bullet, up to the next bullet or heading. */
const existsRule = (claude: string) => {
  const from = claude.indexOf('- **Describe only what exists.**');
  assert.ok(from >= 0, 'CLAUDE.md must have the "Describe only what exists" rule');
  const rest = claude.slice(from + 1);
  const next = rest.search(/\n(?:- |#|\n)/);
  return rest.slice(0, next < 0 ? undefined : next);
};

/** The never-do line about the Cuff, doctor booking, video visits and home visits. */
const neverLine = (claude: string) => {
  const line = claude.split('\n').find((l) => l.startsWith('- Never describe the Cuff, doctor booking, video visits or home visits'));
  assert.ok(line, 'CLAUDE.md must have the never-do line about the Cuff, doctor booking, video visits and home visits');
  return line;
};

test('CLAUDE.md names exactly the labels the future check accepts', () => {
  const claude = readFileSync(fileURLToPath(new URL('../CLAUDE.md', import.meta.url)), 'utf8');
  assert.deepEqual(labelProblems(existsRule(claude), 'the "Describe only what exists" rule'), []);
  assert.deepEqual(labelProblems(neverLine(claude), 'the never-do line about unlaunched features'), []);
});

test('the label check fails a passage that misses a label or names one the check refuses', () => {
  const complete = [...ITEM_LABELS, ...BLOCK_LABELS].map((l) => `"${l[0]!.toUpperCase()}${l.slice(1)}"`).join(', ');
  assert.deepEqual(labelProblems(`Labels: ${complete}.`, 'passage'), []);
  const missing = `Labels: ${complete.replace('"Coming later"', '')}.`;
  assert.deepEqual(labelProblems(missing, 'passage'), ['passage does not name the label "coming later"']);
  const invented = labelProblems(`Labels: ${complete}, "Coming eventually".`, 'passage');
  assert.deepEqual(invented, ['passage names "coming eventually", which src/lib/future.ts does not accept']);
});
