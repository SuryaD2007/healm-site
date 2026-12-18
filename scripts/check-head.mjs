// Checks the share and search tags on every built page (rules: src/lib/head-check.ts). Run after `npm run build`.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkSite, sitemapUrls } from '../src/lib/head-check.ts';

const dist = fileURLToPath(new URL('../dist', import.meta.url));
if (!existsSync(dist)) {
  console.error('check-head: no dist/. Run `npm run build` first.');
  process.exit(1);
}

const files = new Set(
  readdirSync(dist, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile())
    .map((e) => relative(dist, join(e.parentPath, e.name)).split(sep).join('/')),
);
const read = (file) => readFileSync(join(dist, file), 'utf8');
const topLevel = [...files].filter((file) => !file.includes('/'));

const pages = new Map(topLevel.filter((file) => file.endsWith('.html')).map((file) => [file, read(file)]));
const sitemap = new Set(
  topLevel.filter((file) => /^sitemap-.*\.xml$/.test(file)).flatMap((file) => sitemapUrls(read(file))),
);
const robots = files.has('robots.txt') ? read('robots.txt') : null;

const { checked, failures } = checkSite(pages, { files, sitemap }, robots);
for (const { page, rule, found } of failures) console.log(`${page}: ${rule}: ${found.replace(/\s+/g, ' ')}`);

if (failures.length > 0) {
  console.error(`check-head: ${failures.length} failure(s) on ${checked} pages`);
  process.exit(1);
}
console.log(`check-head: ok: ${checked} pages`);
