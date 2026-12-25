// Checks every waitlist form on the built pages posts to site.waitlistUrl, its ready state matches waitlistReady,
// no form with an email input sits outside <healm-waitlist>, and "#waitlist" links have a target. Run after `npm run build`.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkWaitlistForms } from '../src/lib/waitlist-forms-check.ts';
import { site, waitlistReady } from '../src/lib/site.ts';

const dist = fileURLToPath(new URL('../dist', import.meta.url));

const files = existsSync(dist)
  ? readdirSync(dist, { recursive: true, withFileTypes: true })
      .filter((e) => e.isFile() && e.name.endsWith('.html'))
      .map((e) => relative(dist, join(e.parentPath, e.name)).split(sep).join('/'))
      .sort()
  : [];

if (files.length === 0) {
  console.error('check-waitlist-forms: no built pages in dist/. Run `npm run build` first.');
  process.exit(1);
}

const pages = files.map((file) => ({ file, html: readFileSync(join(dist, file), 'utf8') }));
const problems = checkWaitlistForms(pages, site.waitlistUrl, waitlistReady);
for (const { file, rule, reason } of problems) console.log(`${file}: ${rule}: ${reason}`);

if (problems.length > 0) {
  console.error(`check-waitlist-forms: ${problems.length} problem(s) on ${pages.length} pages`);
  process.exit(1);
}
console.log(`check-waitlist-forms: ok: ${pages.length} pages`);
