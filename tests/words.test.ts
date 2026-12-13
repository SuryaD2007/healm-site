// The words rules for the built pages (src/lib/words.ts).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { AI_LABEL, checkPage, decodeEntities, extractPage, type RuleId } from '../src/lib/words.ts';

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

test('index.html must show the AI face label as visible text', () => {
  assert.deepEqual(check(`<p>${AI_LABEL}</p>`, 'index.html'), []);
  assert.deepEqual(rules(`<div aria-label="${AI_LABEL}"></div>`, 'index.html'), ['ai-label']);
  assert.deepEqual(check('<p>Support</p>', 'support.html'), []);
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

test('a price of 0 in structured data is flagged, real prices are not', () => {
  const offer = (price: unknown) => ld(JSON.stringify({ '@type': 'MobileApplication', name: 'Healm', offers: { '@type': 'Offer', price, priceCurrency: 'USD' } }));
  for (const price of ['0', 0, '0.00']) assert.deepEqual(rules(offer(price)), ['free-offer'], String(price));
  for (const price of ['4.99', 10, '10.00', '']) assert.deepEqual(rules(offer(price)), [], String(price));
});

test('CLAUDE.md Words section states the December 12 rules', () => {
  const claude = readFileSync(fileURLToPath(new URL('../CLAUDE.md', import.meta.url)), 'utf8');
  const start = claude.indexOf('## Words');
  const end = claude.indexOf('## Skills');
  assert.ok(start >= 0 && end > start, 'CLAUDE.md must have a Words section before Skills');
  const words = claude.slice(start, end);
  const phrases: Array<[string, string]> = [
    ['No prices on the site', 'rule 1 (no prices on the site)'],
    ['Wellness wording only', 'rule 2 (wellness wording only)'],
    ['Describe only what exists', 'rule 3 (describe only what exists)'],
  ];
  for (const [phrase, rule] of phrases) {
    assert.ok(words.includes(phrase), `CLAUDE.md Words section is missing ${rule}: "${phrase}"`);
  }
});
