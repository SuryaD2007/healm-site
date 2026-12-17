// After-build: indexable pages have one title (10 to 60) and one description (50 to 160), unique across pages.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { readHead } from '../src/lib/head-check.ts';
import { hiddenPages } from '../src/lib/hidden-links.ts';

export const TITLE = { min: 10, max: 60 };
export const DESCRIPTION = { min: 50, max: 160 };

/** Problems with titles and descriptions across the pages (file name to html). Hidden pages and 404 are skipped. */
export function checkTitles(pages: ReadonlyMap<string, string>): string[] {
  const hidden = hiddenPages(pages);
  const problems: string[] = [];
  const titles = new Map<string, string[]>();
  const descriptions = new Map<string, string[]>();
  for (const [file, html] of pages) {
    if (file === '404.html' || hidden.has(file)) continue;
    const head = readHead(html);
    const descs = head.metas
      .filter((m) => m.get('name')?.toLowerCase() === 'description')
      .map((m) => (m.get('content') ?? '').trim());
    if (head.titles.length !== 1) problems.push(`${file}: want one <title>, found ${head.titles.length}`);
    else {
      const t = head.titles[0]!;
      const n = [...t].length;
      if (n < TITLE.min || n > TITLE.max) problems.push(`${file}: title is ${n} characters, want ${TITLE.min} to ${TITLE.max}`);
      titles.set(t, [...(titles.get(t) ?? []), file]);
    }
    if (descs.length !== 1) problems.push(`${file}: want one meta description, found ${descs.length}`);
    else {
      const d = descs[0]!;
      const n = [...d].length;
      if (n < DESCRIPTION.min || n > DESCRIPTION.max) {
        problems.push(`${file}: description is ${n} characters, want ${DESCRIPTION.min} to ${DESCRIPTION.max}`);
      }
      descriptions.set(d, [...(descriptions.get(d) ?? []), file]);
    }
  }
  for (const [text, files] of titles) if (files.length > 1) problems.push(`same title on ${files.join(', ')}: ${text}`);
  for (const [text, files] of descriptions) {
    if (files.length > 1) problems.push(`same description on ${files.join(', ')}: ${text}`);
  }
  return problems;
}

const T = 'Healm, a calm daily scan';
const D = 'Healm scans your skin, hair and body and coaches you through the day, gently.';
const page = (t: string | null, d: string | null, extra = '') =>
  `<html lang="en"><head>${t === null ? '' : `<title>${t}</title>`}${
    d === null ? '' : `<meta name="description" content="${d}">`
  }${extra}</head><body></body></html>`;
const run = (entries: [string, string][]) => checkTitles(new Map(entries));

test('planted: a good page passes', () => assert.deepEqual(run([['index.html', page(T, D)]]), []));
test('planted: a short or long title fails', () => {
  assert.match(run([['a.html', page('Short', D)]]).join(), /title is 5/);
  assert.match(run([['a.html', page('x'.repeat(61), D)]]).join(), /title is 61/);
});
test('planted: a missing or doubled title fails', () => {
  assert.match(run([['a.html', page(null, D)]]).join(), /one <title>/);
  assert.match(run([['a.html', page(T, D, '<title>Another one here</title>')]]).join(), /one <title>/);
});
test('planted: a short, long, missing or doubled description fails', () => {
  assert.match(run([['a.html', page(T, 'Too short')]]).join(), /description is 9/);
  assert.match(run([['a.html', page(T, 'x'.repeat(161))]]).join(), /description is 161/);
  assert.match(run([['a.html', page(T, null)]]).join(), /one meta description/);
  assert.match(run([['a.html', page(T, D, `<meta name="description" content="${D}">`)]]).join(), /one meta description/);
});
test('planted: a shared title or description fails', () => {
  assert.match(run([['a.html', page(T, D)], ['b.html', page(T, D + ' Also.')]]).join(), /same title on a.html, b.html/);
  assert.match(run([['a.html', page(T, D)], ['b.html', page('Other title here', D)]]).join(), /same description/);
});
test('planted: noindex and 404 pages are skipped', () => {
  const hidden = page('x', 'y', '<meta name="robots" content="noindex">');
  assert.deepEqual(run([['a.html', page(T, D)], ['p.html', hidden], ['404.html', page('x', 'y')]]), []);
});

const DIST = join(import.meta.dirname, '..', 'dist');

test('every indexable built page has a unique title and description of a good length', () => {
  assert.ok(existsSync(DIST), 'run npm run build first');
  const pages = new Map<string, string>();
  for (const e of readdirSync(DIST, { recursive: true, withFileTypes: true })) {
    if (!e.isFile() || !e.name.endsWith('.html')) continue;
    const full = join(e.parentPath, e.name);
    pages.set(relative(DIST, full).split(sep).join('/'), readFileSync(full, 'utf8'));
  }
  assert.ok(pages.size > 0, 'no built pages');
  assert.deepEqual(checkTitles(pages), []);
});
