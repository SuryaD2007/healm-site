// Checks every email address on the built pages is site.ts's contact email. Run after `npm run build`.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkContact } from '../src/lib/contact-check.ts';
import { site } from '../src/lib/site.ts';

const dist = fileURLToPath(new URL('../dist', import.meta.url));

const files = existsSync(dist)
  ? readdirSync(dist, { recursive: true, withFileTypes: true })
      .filter((e) => e.isFile() && e.name.endsWith('.html'))
      .map((e) => relative(dist, join(e.parentPath, e.name)).split(sep).join('/'))
      .sort()
  : [];

if (files.length === 0) {
  console.error('check-contact: no built pages in dist/. Run `npm run build` first.');
  process.exit(1);
}

const pages = files.map((file) => ({ file, html: readFileSync(join(dist, file), 'utf8') }));
const problems = checkContact(pages, site.email);
for (const { file, rule, snippet } of problems) console.log(`${file}: ${rule}: ${snippet}`);

if (problems.length > 0) {
  console.error(`check-contact: ${problems.length} problem(s) on ${pages.length} pages`);
  process.exit(1);
}
console.log(`check-contact: ok: ${pages.length} pages`);
