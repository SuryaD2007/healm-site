// After-build check: every local asset a built page points at exists in dist/. Run npm run build first.
// Other after-build tests check tags and sizes; none checks that the referenced files exist.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, existsSync, statSync } from 'node:fs';
import { join, posix } from 'node:path';

const DIST = join(import.meta.dirname, '..', 'dist');
const BASE = '/healm-site/';

type Ref = { attr: string; value: string };

function walk(dir: string, rel = ''): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const r = rel ? `${rel}/${e.name}` : e.name;
    return e.isDirectory() ? walk(join(dir, e.name), r) : [r];
  });
}

function attrs(tag: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of tag.matchAll(/([a-zA-Z_:][-\w:.]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g)) {
    out[m[1].toLowerCase()] = m[2] ?? m[3] ?? m[4] ?? '';
  }
  return out;
}

function urlsIn(css: string): string[] {
  return [...css.matchAll(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^)\s]*))\s*\)/gi)].map((m) => m[1] ?? m[2] ?? m[3] ?? '');
}

function srcsetUrls(srcset: string): string[] {
  // A data: URL holds a comma: glue a piece back onto the previous one while that has no descriptor yet.
  const parts: string[] = [];
  for (const piece of srcset.split(',')) {
    const last = parts[parts.length - 1];
    if (last !== undefined && /^\s*data:/i.test(last) && !/\s/.test(last.trim())) parts[parts.length - 1] = `${last},${piece}`;
    else parts.push(piece);
  }
  return parts.map((p) => p.trim().split(/\s+/)[0]).filter(Boolean);
}

export function collect(html: string): Ref[] {
  const refs: Ref[] = [];
  const add = (attr: string, value: string | undefined) => {
    if (value !== undefined && value.trim() !== '') refs.push({ attr, value: value.trim() });
  };
  for (const m of html.matchAll(/<([a-zA-Z][\w-]*)\b([^>]*)>/g)) {
    const tag = m[1].toLowerCase();
    const a = attrs(m[2]);
    if (tag === 'img' || tag === 'source') {
      add(`${tag} src`, a.src);
      if (a.srcset) for (const u of srcsetUrls(a.srcset)) add(`${tag} srcset`, u);
    }
    if (tag === 'video' || tag === 'audio') {
      add(`${tag} src`, a.src);
      if (tag === 'video') add('video poster', a.poster);
    }
    if (tag === 'link' && a.rel) {
      const rels = a.rel.toLowerCase().split(/\s+/);
      if (rels.some((r) => ['stylesheet', 'icon', 'apple-touch-icon', 'manifest', 'preload'].includes(r))) {
        add('link href', a.href);
      }
    }
    if (tag === 'script') add('script src', a.src);
    if (a.style) for (const u of urlsIn(a.style)) add('style url()', u);
  }
  for (const m of html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)) {
    for (const u of urlsIn(m[1])) add('<style> url()', u);
  }
  return refs;
}

const SKIP = /^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i;

// The path inside dist/ a reference points at, or null when it is external or only a fragment.
export function resolveRef(page: string, value: string): string | null {
  if (SKIP.test(value)) return null;
  const clean = value.split('#')[0].split('?')[0];
  if (!clean) return null;
  if (clean.startsWith('/')) {
    return posix.normalize(clean.startsWith(BASE) ? clean.slice(BASE.length) : clean.slice(1));
  }
  return posix.normalize(posix.join(posix.dirname(page), clean));
}

test('every local asset a built page references exists in dist/', () => {
  assert.ok(existsSync(DIST), 'dist/ missing: run npm run build first');
  const pages = walk(DIST).filter((f) => f.endsWith('.html'));
  assert.ok(pages.length > 0, 'no HTML pages found in dist/');
  let count = 0;
  const missing: string[] = [];
  for (const page of pages) {
    for (const ref of collect(readFileSync(join(DIST, page), 'utf8'))) {
      const target = resolveRef(page, ref.value);
      if (target === null) continue;
      count++;
      const full = join(DIST, target);
      if (!existsSync(full) || !statSync(full).isFile()) {
        missing.push(`${page}: ${ref.attr} -> ${ref.value} (missing ${target})`);
      }
    }
  }
  assert.ok(count > 0, 'no local references found: the parser is not seeing anything');
  assert.deepEqual(missing, []);
});

test('the parser reads srcset, relative paths, queries and skips external and data URLs', () => {
  const html = `
    <img src="a.png" srcset="  b-1x.webp   1x ,c-2x.webp 2x,  d.webp  480w">
    <source srcset="/healm-site/e.avif?v=3 1x">
    <video poster="img/p.jpg"><source src="https://cdn.example.com/x.mp4"></video>
    <img src="data:image/png;base64,AAAA,BBBB" srcset="data:image/gif;base64,R0lG 1x">
    <a href="x.png"></a>
    <link rel="stylesheet" href="/s.css"><link rel="canonical" href="/nope">
    <div style="background:url('bg.png')"></div>
    <style>.a{background:url(f.woff2)}</style>`;
  const paths = collect(html)
    .map((r) => resolveRef('dir/page.html', r.value))
    .filter((p): p is string => p !== null);
  assert.deepEqual(paths, [
    'dir/a.png', 'dir/b-1x.webp', 'dir/c-2x.webp', 'dir/d.webp', 'e.avif', 'dir/img/p.jpg', 's.css', 'dir/bg.png', 'dir/f.woff2',
  ]);
});

test('a missing asset is reported with page, attribute and path', () => {
  const refs = collect('<img src="gone.png">');
  assert.equal(refs[0].attr, 'img src');
  assert.equal(resolveRef('privacy.html', refs[0].value), 'gone.png');
});
