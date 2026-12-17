// Checks the words on every built page (rules: src/lib/words.ts), and that every price comes from PRICING.md
// (src/lib/prices.ts): on the built pages, and as typed in src/. Run after `npm run build`.
// CHECK_WORDS_DIST points it at a stand-in dist/ (tests/face-scan-demo.test.ts runs it on a built page without its
// AI face label); the typed-price rule still reads this repo's src/.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkPriceSources, findPrices, readPriceSources } from '../src/lib/prices.ts';
import { checkPage, extractPage, findCompetitors } from '../src/lib/words.ts';

const root = fileURLToPath(new URL('..', import.meta.url));
const dist = process.env.CHECK_WORDS_DIST
  ? resolve(process.env.CHECK_WORDS_DIST)
  : fileURLToPath(new URL('../dist', import.meta.url));
// Tools, not pages: they get only the competitor rule, which holds on every built page.
const tools = new Set(['styleguide.html', 'share-card.html']);

const all = existsSync(dist)
  ? readdirSync(dist, { recursive: true, withFileTypes: true })
      .filter((e) => e.isFile() && e.name.endsWith('.html'))
      .map((e) => relative(dist, join(e.parentPath, e.name)).split(sep).join('/'))
      .sort()
  : [];
const pages = all.filter((file) => !tools.has(file));

if (pages.length === 0) {
  console.error('check-words: no built pages in dist/. Run `npm run build` first.');
  process.exit(1);
}

let count = 0;
for (const file of all) {
  const words = extractPage(readFileSync(join(dist, file), 'utf8'));
  if (tools.has(file)) {
    // Never name a competitor anywhere on the public site (the owner, December 14, 2026).
    const named = new Set([words.text, ...words.attributes].flatMap((t) => findCompetitors(t).map((p) => p.snippet)));
    for (const snippet of named) {
      console.log(`${file}: competitor: ${snippet}`);
      count += 1;
    }
    continue;
  }
  for (const { rule, snippet } of checkPage(file, words)) {
    console.log(`${file}: ${rule}: ${snippet}`);
    count += 1;
  }
  // Every price is one of PRICING.md's (src/lib/pricing.ts) or one of the two sourced figures (src/lib/prices.ts).
  const prices = new Set([words.text, ...words.attributes].flatMap((t) => findPrices(t).map((p) => p.snippet)));
  for (const snippet of prices) {
    console.log(`${file}: price: ${snippet}`);
    count += 1;
  }
}
// Never typed by hand: a price in src/ is written only in src/lib/pricing.ts, which reads PRICING.md.
for (const { file, line, snippet } of checkPriceSources(readPriceSources(root))) {
  console.log(`${file}:${line}: typed price: ${snippet} (use formatUsd(pricing...) from src/lib/pricing.ts)`);
  count += 1;
}
// A build without the home page has not been checked.
if (!pages.includes('index.html')) {
  console.log('index.html: missing: the home page is missing from dist/');
  count += 1;
}

if (count > 0) {
  console.error(`check-words: ${count} problem(s) on ${all.length} pages`);
  process.exit(1);
}
console.log(`check-words: ok: ${all.length} pages`);
