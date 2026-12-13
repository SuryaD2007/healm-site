// Checks that unlaunched features appear only in labelled future blocks (src/lib/future.ts). Run after `npm run build`.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkFuture } from '../src/lib/future.ts';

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
  console.error('check-future: no built pages in dist/. Run `npm run build` first.');
  process.exit(1);
}

let count = 0;
for (const file of pages) {
  for (const { snippet } of checkFuture(readFileSync(join(dist, file), 'utf8'))) {
    console.log(`${file}: future: ${snippet}`);
    count += 1;
  }
}
if (count > 0) {
  console.error(`check-future: ${count} problem(s) on ${pages.length} pages`);
  process.exit(1);
}
console.log(`check-future: ok: ${pages.length} pages`);
