// After-build check: every built page has no duplicate id, every label for, aria-labelledby,
// aria-describedby and aria-controls names an id that exists, and every same-page link href="#x" has
// an element with id x. Run npm run build first.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const DIST = join(import.meta.dirname, '..', 'dist');

function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(join(dir, e.name)) : e.name.endsWith('.html') ? [join(dir, e.name)] : []);
}

// Drop comments, scripts, styles and templates: ids inside them are not on the page.
const strip = (html: string) =>
  html.replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|style|template)\b[\s\S]*?<\/\1>/gi, '');

// Attribute value, double-quoted, single-quoted or bare.
const attrRe = (name: string) => new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'gi');
const valueOf = (m: RegExpExecArray) => m[1] ?? m[2] ?? m[3] ?? '';

function problems(html: string): string[] {
  const out: string[] = [];
  const doc = strip(html);
  const tags = doc.match(/<[a-zA-Z][^>]*>/g) ?? [];

  const ids: string[] = [];
  for (const t of tags) for (const m of t.matchAll(attrRe('id'))) ids.push(valueOf(m).trim());
  const counts = new Map<string, number>();
  for (const id of ids) counts.set(id, (counts.get(id) ?? 0) + 1);
  const known = new Set(counts.keys());
  for (const [id, n] of counts) {
    if (id && n > 1) out.push(`duplicate id "${id}" (${n} times)`);
  }

  const need = (ref: string, what: string) => {
    if (ref && !known.has(ref)) out.push(`${what} names missing id "${ref}"`);
  };

  for (const t of tags) {
    if (/^<label\b/i.test(t)) {
      for (const m of t.matchAll(attrRe('for'))) need(valueOf(m).trim(), 'label for');
    }
    for (const attr of ['aria-labelledby', 'aria-describedby', 'aria-controls']) {
      for (const m of t.matchAll(attrRe(attr))) {
        for (const ref of valueOf(m).split(/\s+/).filter(Boolean)) need(ref, attr);
      }
    }
    if (/^<a\b/i.test(t)) {
      for (const m of t.matchAll(attrRe('href'))) {
        const href = valueOf(m).trim();
        if (href.startsWith('#') && href.length > 1) need(href.slice(1), 'same-page link href');
      }
    }
  }
  return out;
}

const good = '<!DOCTYPE html><html lang="en"><body><label for="e">Email</label><input id="e">' +
  '<a href="#top">Top</a><h2 id="top" aria-labelledby="t">x</h2><p id="t"></p><div aria-describedby="t a"></div>' +
  '<span id="a"></span><button aria-controls="t">b</button></body></html>';

test('fixtures: a good page passes and each failure is caught', () => {
  assert.deepEqual(problems(good), []);
  assert.deepEqual(problems('<p id="x"></p><p id="x"></p>'), ['duplicate id "x" (2 times)']);
  assert.deepEqual(problems('<label for="nope">L</label>'), ['label for names missing id "nope"']);
  assert.deepEqual(problems('<div aria-labelledby="a b"></div><p id="a"></p>'), ['aria-labelledby names missing id "b"']);
  assert.deepEqual(problems('<div aria-describedby="gone"></div>'), ['aria-describedby names missing id "gone"']);
  assert.deepEqual(problems('<div aria-controls="gone"></div>'), ['aria-controls names missing id "gone"']);
  assert.deepEqual(problems('<a href="#gone">x</a>'), ['same-page link href names missing id "gone"']);
  assert.deepEqual(problems('<a href="#">x</a>'), []);
  assert.deepEqual(problems('<a href="/#gone">x</a>'), []);
  assert.deepEqual(problems('<script>"<p id=x></p><p id=x></p>"</script><!-- <label for="z"> -->'), []);
});

test('every built page has unique ids and resolvable references', () => {
  assert.ok(existsSync(DIST), 'no dist/: run npm run build first');
  const pages = walk(DIST);
  assert.ok(pages.length > 0, 'no built pages');
  for (const p of pages) {
    for (const problem of problems(readFileSync(p, 'utf8'))) {
      assert.fail(`${p.slice(DIST.length + 1)}: ${problem}`);
    }
  }
});
