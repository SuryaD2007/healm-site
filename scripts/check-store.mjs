// Checks that no built page offers an App Store download while site.appStoreId is null (rules: src/lib/store-check.ts).
// Run after `npm run build`.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkStore } from '../src/lib/store-check.ts';
import { site } from '../src/lib/site.ts';

const dist = fileURLToPath(new URL('../dist', import.meta.url));
// Tools, not pages (the same set check-words skips).
const skipped = new Set(['styleguide.html', 'share-card.html']);

const files = existsSync(dist)
  ? readdirSync(dist, { recursive: true, withFileTypes: true })
      .filter((e) => e.isFile() && e.name.endsWith('.html'))
      .map((e) => relative(dist, join(e.parentPath, e.name)).split(sep).join('/'))
      .filter((file) => !skipped.has(file))
      .sort()
  : [];

if (files.length === 0) {
  console.error('check-store: no built pages in dist/. Run `npm run build` first.');
  process.exit(1);
}

const problems = checkStore(
  files.map((file) => ({ file, html: readFileSync(join(dist, file), 'utf8') })),
  site.appStoreId,
);
for (const { file, rule, snippet } of problems) console.log(`${file}: ${rule}: ${snippet}`);
if (problems.length > 0) {
  console.error(`check-store: ${problems.length} problem(s) on ${files.length} pages`);
  process.exit(1);
}
console.log(`check-store: ok: ${files.length} pages`);
