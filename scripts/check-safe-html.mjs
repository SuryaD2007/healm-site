// Checks built pages for inline event handlers, javascript: URLs and target=_blank without noopener
// (rules: src/lib/safe-html.ts). Run after `npm run build`.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkSafeHtml } from '../src/lib/safe-html.ts';

export { checkSafeHtml };

const dist = fileURLToPath(new URL('../dist', import.meta.url));
if (!existsSync(dist)) {
  console.error('check-safe-html: no dist/. Run `npm run build` first.');
  process.exit(1);
}

const files = readdirSync(dist, { recursive: true, withFileTypes: true })
  .filter((e) => e.isFile() && e.name.endsWith('.html'))
  .map((e) => relative(dist, join(e.parentPath, e.name)).split(sep).join('/'));

const failures = files.flatMap((file) => checkSafeHtml(file, readFileSync(join(dist, file), 'utf8')));
for (const { page, element, problem } of failures) console.log(`${page}: ${problem}: ${element}`);

if (failures.length > 0) {
  console.error(`check-safe-html: ${failures.length} failure(s) on ${files.length} pages`);
  process.exit(1);
}
console.log(`check-safe-html: ok: ${files.length} pages`);
