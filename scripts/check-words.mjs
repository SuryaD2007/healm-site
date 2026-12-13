// Checks the words on every built page (rules: src/lib/words.ts). Run after `npm run build`.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { findPrices } from '../src/lib/prices.ts';
import { checkPage, extractPage } from '../src/lib/words.ts';

const dist = fileURLToPath(new URL('../dist', import.meta.url));
// Tools, not pages.
const skipped = new Set(['styleguide.html', 'share-card.html']);

const pages = existsSync(dist)
  ? readdirSync(dist, { recursive: true, withFileTypes: true })
      .filter((e) => e.isFile() && e.name.endsWith('.html'))
      .map((e) => relative(dist, join(e.parentPath, e.name)).split(sep).join('/'))
      .filter((file) => !skipped.has(file))
      .sort()
  : [];

if (pages.length === 0) {
  console.error('check-words: no built pages in dist/. Run `npm run build` first.');
  process.exit(1);
}

let count = 0;
for (const file of pages) {
  const words = extractPage(readFileSync(join(dist, file), 'utf8'));
  for (const { rule, snippet } of checkPage(file, words)) {
    console.log(`${file}: ${rule}: ${snippet}`);
    count += 1;
  }
  // Prices live in the app and the App Store only (src/lib/prices.ts).
  const prices = new Set([words.text, ...words.attributes].flatMap((t) => findPrices(t).map((p) => p.snippet)));
  for (const snippet of prices) {
    console.log(`${file}: price: ${snippet}`);
    count += 1;
  }
}
// The AI label lives on the home page, so a build without one has not been checked.
if (!pages.includes('index.html')) {
  console.log('index.html: ai-label: the page is missing from dist/');
  count += 1;
}

if (count > 0) {
  console.error(`check-words: ${count} problem(s) on ${pages.length} pages`);
  process.exit(1);
}
console.log(`check-words: ok: ${pages.length} pages`);
