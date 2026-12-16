// Checks built pages for leftover placeholder text (rules: src/lib/placeholders.ts). Run after `npm run build`.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { applyAllowList, checkPlaceholders } from '../src/lib/placeholders.ts';

const dist = fileURLToPath(new URL('../dist', import.meta.url));
if (!existsSync(dist)) {
  console.error('check-placeholders: no dist/. Run `npm run build` first.');
  process.exit(1);
}

const files = readdirSync(dist, { recursive: true, withFileTypes: true })
  .filter((e) => e.isFile() && e.name.endsWith('.html'))
  .map((e) => relative(dist, join(e.parentPath, e.name)).split(sep).join('/'));

const all = files.flatMap((file) => checkPlaceholders(file, readFileSync(join(dist, file), 'utf8')));
const failures = applyAllowList(all);
for (const { page, text, problem } of failures) console.log(`${page}: ${problem}: ${text}`);

if (failures.length > 0) {
  console.error(`check-placeholders: ${failures.length} failure(s) on ${files.length} pages`);
  process.exit(1);
}
console.log(`check-placeholders: ok: ${files.length} pages`);
