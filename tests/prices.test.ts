// The price guard (src/lib/prices.ts): every price on a built page is one of PRICING.md's (src/lib/pricing.ts) or one
// of the two sourced figures, and no price is typed by hand in the source.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ALLOWED, PRICING_MODULE, checkPriceSources, findPrices, findTypedPrices, isPriceSource, readPriceSources } from '../src/lib/prices.ts';
import { formatUsd, pricedAmounts, pricing } from '../src/lib/pricing.ts';

const root = new URL('../', import.meta.url).pathname;

test('money amounts that are not in PRICING.md, and price wording, are found', () => {
  for (const s of [
    '$8.99/mo',
    '$29 a month',
    '$149/yr',
    '$499',
    '₹499',
    'Pro at $14.99',
    '$59 per review',
    '$1,000',
    '$0.99',
    '7-day free trial',
    '20% off',
    'USD 12',
    'USD 7.99',
    '$ 199',
    '5 per month',
    'Only $2200 here',
    'About $220.50',
    '$399,5',
  ]) {
    assert.ok(findPrices(s).length > 0, `should be found: ${s}`);
  }
});

test('every price in PRICING.md passes, alone and with its own period', () => {
  for (const amount of pricedAmounts()) {
    assert.deepEqual(findPrices(`Only ${amount} here.`), [], amount);
  }
  for (const s of [
    '$7.99/mo',
    '$19.99 a month',
    '$19.99 / month',
    '$199/yr',
    '$199 per year',
    '$39.99 per month',
    '$399 a year',
    '$399 yearly',
    'Cuff Slim, $179, with 1 year of Plus',
    '$249',
    'Cuff Max $399',
    'Founding 1,000: Pro for $99 a year, for as long as you stay subscribed.',
    'Student Pro $9.99 a month',
    'a $49 add-on per review, coming later',
    'Free, $0 a month',
    '$199, or $19.99 a month',
  ]) {
    assert.deepEqual(findPrices(s), [], s);
  }
});

test('the guard follows pricing.ts, not numbers of its own', () => {
  const shown = [
    formatUsd(pricing.plans.pro.monthlyCents),
    formatUsd(pricing.cuff.max.cents),
    formatUsd(pricing.doctorReviewCents),
  ].join(', ');
  assert.deepEqual(findPrices(shown), []);
});

test('a price from PRICING.md with the wrong period is found', () => {
  for (const s of [
    '$399 a month',
    '$399/mo',
    '$19.99 a year',
    '$99 a month',
    '$9.99/yr',
    '$7.99 a year',
    '$49 a month',
    '$179 per year',
    '$249 monthly',
    '$220 a month',
    '$300 every year',
  ]) {
    assert.ok(findPrices(s).length > 0, `should be found: ${s}`);
  }
});

test('sourced statistics and plain numbers pass', () => {
  for (const s of [
    'About $220 at urgent care',
    'paid about $300 with insurance',
    '121 minutes',
    '24/7',
    '1 month of data',
    '100% private',
    'Usage refills every 5 hours',
    'up to 4 family profiles',
    '10 to 14 days',
  ]) {
    assert.deepEqual(findPrices(s), [], s);
  }
});

test('the allowed list holds only the two sourced figures', () => {
  assert.deepEqual([...ALLOWED], ['$220', '$300']);
});

// The source check: never typed by hand.

test('a price typed in the source is found', () => {
  for (const s of [
    "const pro = '$19.99';",
    '<p>Pro, $7.99 a month</p>',
    '<p>From $179</p>',
    '<span>$ 49</span>',
    '<span>&#36;49</span>',
    '<span>&#x24;49</span>',
    '<span>&dollar;49</span>',
    'About $2200',
    'About $220.50',
    "text.replace(/(\\d)/, '$1')",
  ]) {
    assert.ok(findTypedPrices(s).length > 0, `should be found: ${s}`);
  }
});

test('prices from pricing.ts, template literals and the two sourced figures pass in the source', () => {
  for (const s of [
    '<p>Pro, {formatUsd(pricing.plans.pro.monthlyCents)} a month</p>',
    'const label = `${name} ${formatUsd(cents)}`;',
    "{ target: 220, decimals: 0, prefix: '$', spoken: '$220' }",
    'paid about <span class="tabular">$300</span> with insurance',
    "price.replace(/\\$/, '')",
    'const re = /^\\s*$/;',
  ]) {
    assert.deepEqual(findTypedPrices(s), [], s);
  }
});

test('the source check names the file and the line', () => {
  const problems = checkPriceSources([
    { path: 'src/components/home/Membership.astro', text: '---\n---\n<p>$19.99 a month</p>\n' },
    { path: 'src/lib/pricing.ts', text: '// Pro is $19.99 a month\n' },
    { path: 'src/styles/home.css', text: '/* $19.99 */' },
    { path: 'src/content/legal/privacy.html', text: '<p>$19.99</p>' },
    { path: 'docs/COPY.md', text: '$19.99' },
  ]);
  assert.deepEqual(problems, [{ file: 'src/components/home/Membership.astro', line: 3, snippet: '$19.99' }]);
});

test('the source check reads src/**/*.{astro,ts,tsx,mdx}, all but pricing.ts', () => {
  assert.equal(PRICING_MODULE, 'src/lib/pricing.ts');
  for (const p of ['src/pages/index.astro', 'src/lib/prices.ts', 'src/three/HeadScene.tsx', 'src/content/notes/a.mdx']) {
    assert.ok(isPriceSource(p), p);
  }
  for (const p of ['src/lib/pricing.ts', 'src/styles/home.css', 'src/content/legal/privacy.html', 'tests/prices.test.ts', 'scripts/check-words.mjs']) {
    assert.ok(!isPriceSource(p), p);
  }
});

test('no price is typed by hand anywhere in src/', () => {
  const files = readPriceSources(root);
  const paths = files.map((f) => f.path);
  assert.ok(paths.includes('src/pages/index.astro'), 'the scan reads the pages');
  assert.ok(paths.includes('src/three/HeadScene.tsx'), 'the scan reads .tsx');
  assert.ok(!paths.includes('src/lib/pricing.ts'), 'pricing.ts is the one place a price may be written');
  const problems = checkPriceSources(files);
  assert.deepEqual(problems, [], problems.map((p) => `${p.file}:${p.line}: ${p.snippet}`).join('\n'));
});
