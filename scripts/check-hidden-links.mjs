// Checks that no public page links to a noindex page (rules: src/lib/hidden-links.ts). Run after `npm run build`.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkHiddenLinks, hiddenPages } from '../src/lib/hidden-links.ts';

// Known links to a hidden page, left for the owner to decide: 'page -> href'. Empty today.
const KNOWN = [];

const dist = fileURLToPath(new URL('../dist', import.meta.url));
if (!existsSync(dist)) {
  console.error('check-hidden-links: no dist/. Run `npm run build` first.');
  process.exit(1);
}

const pages = new Map(
  readdirSync(dist, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile() && e.name.endsWith('.html'))
    .map((e) => relative(dist, join(e.parentPath, e.name)).split(sep).join('/'))
    .map((file) => [file, readFileSync(join(dist, file), 'utf8')]),
);

const failures = checkHiddenLinks(pages).filter((f) => !KNOWN.includes(`${f.page} -> ${f.href}`));
for (const { page, href, hidden } of failures) console.log(`${page}: links to "${href}", which reaches ${hidden}`);

if (failures.length > 0) {
  console.error(`check-hidden-links: ${failures.length} failure(s) on ${pages.size} pages`);
  process.exit(1);
}
console.log(`check-hidden-links: ok: ${pages.size} pages, ${hiddenPages(pages).size} hidden`);
