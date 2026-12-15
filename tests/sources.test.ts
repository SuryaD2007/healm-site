// Every footnote source matches the owner-approved docs/SOURCES.md. Offline: nothing is fetched.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { SOURCES } from '../src/lib/sources.ts';

type Src = { name: string; href: string; rest: string };
const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

const sourcesMd = read('docs/SOURCES.md');
// The pages the site builds that can cite a source: the home page and its sections, and investors. Until homepage v4
// the home page's Problem and Compare chapters cited them too; v4 took those chapters off the page.
const home = readdirSync(new URL('../src/components/home/', import.meta.url)).filter((f) => f.endsWith('.astro'));
const pages = ['src/pages/index.astro', ...home.map((f) => `src/components/home/${f}`), 'src/pages/investors.astro']
  .map(read)
  .join('\n');

// Rules, as pure functions that return the problems they find.
const hrefProblems = (s: Record<string, Src>, md: string) =>
  Object.entries(s).filter(([, v]) => !v.href.startsWith('https://') || !md.includes(v.href)).map(([id]) => id);
const textProblems = (s: Record<string, Src>) =>
  Object.entries(s).filter(([, v]) => !v.name.trim() || !v.rest.trim().endsWith('.')).map(([id]) => id);
const unusedIds = (s: Record<string, Src>, src: string) => Object.keys(s).filter((id) => !new RegExp(`SOURCES\\.${id}\\b`).test(src));
const unknownCites = (s: Record<string, Src>, src: string) =>
  [...new Set([...src.matchAll(/SOURCES\.(?!md\b)([A-Za-z0-9_]+)/g)].map((m) => m[1]))].filter((id) => !(id in s));

const good: Src = { name: 'Made Up Institute', href: 'https://example.test/a', rest: ', 2020.' };

test('every source link is https and appears in docs/SOURCES.md', () => {
  assert.deepEqual(hrefProblems(SOURCES, sourcesMd), []);
});
test('rule a fails on a link missing from the list or not https', () => {
  assert.deepEqual(hrefProblems({ good }, 'nothing here'), ['good']);
  assert.deepEqual(hrefProblems({ x: { ...good, href: 'http://example.test/a' } }, 'http://example.test/a'), ['x']);
  assert.deepEqual(hrefProblems({ good }, 'see https://example.test/a'), []);
});

test('every source has a name and a rest ending in a period', () => {
  assert.deepEqual(textProblems(SOURCES), []);
});
test('rule b fails on an empty name or a missing final period', () => {
  assert.deepEqual(textProblems({ a: { ...good, name: ' ' }, b: { ...good, rest: ', 2020' }, c: good }), ['a', 'b']);
});

test('every source is cited on a page', () => {
  assert.deepEqual(unusedIds(SOURCES, pages), []);
});
test('rule c fails on a source no page cites', () => {
  assert.deepEqual(unusedIds({ good }, 'SOURCES.other'), ['good']);
});

test('every cited SOURCES.id exists', () => {
  assert.deepEqual(unknownCites(SOURCES, pages), []);
});
test('rule d fails on a cite with no source', () => {
  assert.deepEqual(unknownCites({ good }, 'SOURCES.good SOURCES.ghost'), ['ghost']);
});
