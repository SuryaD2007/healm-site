// Every built page: one h1, no skipped heading levels, no empty headings, and a skip link
// that is the first focusable element and reaches <main>. Reads dist/ (run npm run build first).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';

const strip = (html: string) =>
  html.replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|style|template)\b[\s\S]*?<\/\1>/gi, '');
const bodyOf = (html: string) => /<body\b[^>]*>([\s\S]*)<\/body>/i.exec(strip(html))?.[1] ?? '';

function headings(html: string): { level: number; text: string }[] {
  const out: { level: number; text: string }[] = [];
  for (const m of bodyOf(html).matchAll(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/gi)) {
    out.push({ level: Number(m[1]), text: m[2].replace(/<[^>]*>/g, '').replace(/&nbsp;|\s/g, '') });
  }
  return out;
}

function checkHeadings(html: string): string[] {
  const hs = headings(html);
  const fails: string[] = [];
  const h1s = hs.filter((h) => h.level === 1).length;
  if (h1s !== 1) fails.push(`expected one h1, found ${h1s}`);
  let prev = 0;
  for (const h of hs) {
    if (h.text === '') fails.push(`empty h${h.level}`);
    if (prev && h.level > prev + 1) fails.push(`h${prev} followed by h${h.level}`);
    prev = h.level;
  }
  return fails;
}

function checkSkipLink(html: string): string[] {
  const body = bodyOf(html);
  const first = /<(a|button|input|select|textarea|summary)\b[^>]*>|<[a-z0-9]+\b[^>]*\btabindex="(?!-)[^"]*"[^>]*>/i.exec(body);
  if (!first || first[1]?.toLowerCase() !== 'a') return ['the first focusable element is not an <a>'];
  const href = /\bhref="#([^"]+)"/.exec(first[0])?.[1];
  if (!href) return ['the first focusable <a> is not a "#id" link'];
  const id = href.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  if (new RegExp(`<main\\b[^>]*\\bid="${id}"`, 'i').test(body)) return [];
  const at = new RegExp(`\\bid="${id}"`).exec(body);
  const mainOpen = body.search(/<main\b/i);
  const mainClose = body.search(/<\/main>/i);
  if (at && mainOpen >= 0 && at.index > mainOpen && at.index < mainClose) return [];
  return [`skip link target #${href} is not on or inside <main>`];
}

const ok = '<a href="#main">Skip to content</a><main id="main"><h1>Hi</h1><h2>A</h2><h3>B</h3><h2>C</h2></main>';
const page = (body: string) => `<html><head><title>x</title></head><body>${body}</body></html>`;

test('a clean page passes both checks', () => {
  assert.deepEqual(checkHeadings(page(ok)), []);
  assert.deepEqual(checkSkipLink(page(ok)), []);
});
test('two h1s or none fail', () => {
  assert.equal(checkHeadings(page('<h1>a</h1><h1>b</h1>')).length, 1);
  assert.equal(checkHeadings(page('<h2>a</h2>')).length, 1);
});
test('a skipped level fails, going back up is fine', () => {
  assert.equal(checkHeadings(page('<h1>a</h1><h2>b</h2><h4>c</h4>')).length, 1);
  assert.deepEqual(checkHeadings(page('<h1>a</h1><h2>b</h2><h3>c</h3><h2>d</h2>')), []);
});
test('an empty heading fails, tags and spaces stripped', () => {
  assert.equal(checkHeadings(page('<h1>a</h1><h2> <span></span> </h2>')).length, 1);
  assert.deepEqual(checkHeadings(page('<h1>a <em>b</em></h1>')), []);
});
test('headings in scripts and comments are ignored', () => {
  assert.deepEqual(checkHeadings(page('<h1>a</h1><!-- <h1>b</h1> --><script>"<h1>x</h1>"</script>')), []);
});
test('skip link: not first, wrong target, or target outside main fail', () => {
  assert.equal(checkSkipLink(page('<button>x</button><a href="#main">s</a><main id="main"></main>')).length, 1);
  assert.equal(checkSkipLink(page('<a href="#nope">s</a><main id="main"></main>')).length, 1);
  assert.equal(checkSkipLink(page('<a href="#x">s</a><div id="x"></div><main id="main"></main>')).length, 1);
  assert.equal(checkSkipLink(page('<a href="/x">s</a><main id="main"></main>')).length, 1);
});
test('skip link may target an id inside main', () => {
  assert.deepEqual(checkSkipLink(page('<a href="#c">s</a><main><div id="c"></div></main>')), []);
});

const dist = new URL('../dist/', import.meta.url);
const files = existsSync(dist) ? readdirSync(dist).filter((f) => f.endsWith('.html')) : [];

test('dist has been built', () => {
  assert.ok(files.length > 0, 'run npm run build first');
});
for (const f of files) {
  test(`${f}: headings and skip link`, () => {
    const html = readFileSync(new URL(f, dist), 'utf8');
    assert.deepEqual([...checkHeadings(html), ...checkSkipLink(html)], []);
  });
}
