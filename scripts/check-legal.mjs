// Checks privacy, terms and support stay at their addresses with their safety lines, and that privacy and terms
// show a real "Last updated" date that is not in the future (today = the local calendar date). Run after `npm run build`.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkLegal, localToday } from '../src/lib/legal.ts';

const dist = fileURLToPath(new URL('../dist', import.meta.url));
if (!existsSync(dist)) {
  console.error('check-legal: no dist/. Run `npm run build` first.');
  process.exit(1);
}
const pages = new Map();
for (const e of readdirSync(dist, { recursive: true, withFileTypes: true })) {
  if (!e.isFile() || !e.name.endsWith('.html')) continue;
  const p = join(e.parentPath, e.name);
  pages.set(relative(dist, p).split(sep).join('/'), readFileSync(p, 'utf8'));
}
const problems = checkLegal(pages, localToday());
for (const p of problems) console.log(p);
if (problems.length > 0) process.exit(1);
console.log('check-legal: ok');
