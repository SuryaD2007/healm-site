// Checks that every footnote mark on every built page points at its own matching source
// (rules: src/lib/footnotes.ts). Run after `npm run build`.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkFootnotes, checkSources, countMarks } from '../src/lib/footnotes.ts';
import { SOURCES } from '../src/lib/sources.ts';

const dist = fileURLToPath(new URL('../dist', import.meta.url));
const skipped = new Set(['styleguide.html', 'share-card.html']);

const pages = existsSync(dist)
  ? readdirSync(dist, { recursive: true, withFileTypes: true })
      .filter((e) => e.isFile() && e.name.endsWith('.html'))
      .map((e) => relative(dist, join(e.parentPath, e.name)).split(sep).join('/'))
      .filter((file) => !skipped.has(file))
      .sort()
  : [];

if (pages.length === 0) {
  console.error('check-footnotes: no built pages in dist/. Run `npm run build` first.');
  process.exit(1);
}

// The pages that carry sourced numbers, so a build where they lost their marks (or the counter broke) fails. Until
// homepage v4 that was the home page (its Problem and Compare chapters); now every source is on investors.html.
const MARKED = ['investors.html'];

let count = 0;
let marks = 0;
for (const { rule, snippet } of checkSources(SOURCES)) {
  console.log(`sources.ts: ${rule}: ${snippet}`);
  count += 1;
}
const sources = Object.values(SOURCES);
for (const file of pages) {
  const html = readFileSync(join(dist, file), 'utf8');
  const n = countMarks(html);
  marks += n;
  if (MARKED.includes(file) && n === 0) {
    console.log(`${file}: no-marks: the page has no footnote marks`);
    count += 1;
  }
  for (const { rule, snippet } of checkFootnotes(html, sources)) {
    console.log(`${file}: ${rule}: ${snippet}`);
    count += 1;
  }
}
for (const file of MARKED.filter((f) => !pages.includes(f))) {
  console.log(`${file}: no-marks: the page is missing from dist/`);
  count += 1;
}

if (count > 0) {
  console.error(`check-footnotes: ${count} problem(s) on ${pages.length} pages`);
  process.exit(1);
}
console.log(`check-footnotes: ok: ${pages.length} pages, ${marks} marks`);
