// After-build check: every local asset a built page points at exists in dist/. Run npm run build first.
// Overlap: tests/icons.test.ts checks icon and apple-touch-icon files exist, tests/video-tags.test.ts checks video
// poster and src/source files (top-level pages only), and scripts/check-dist.mjs checks every href/src. This test
// still covers them in one check over all pages, subfolders included, for every asset attribute, including
// srcset and css url().
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, existsSync, statSync } from 'node:fs';
import { join, posix } from 'node:path';

const DIST = join(import.meta.dirname, '..', 'dist');
// Same rule as scripts/check-dist.mjs.
const BASE = (process.env.SITE_BASE ?? '/healm-site').replace(/\/$/, '');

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

// The path inside dist/ a reference points at; null when external or only a fragment;
// { outside: true } for a root path that misses the base (it would 404 on the live site).
export function resolveRef(page: string, value: string): string | null | { outside: true } {
  if (SKIP.test(value)) return null;
  const clean = value.split('#')[0].split('?')[0];
  if (!clean) return null;
  if (clean.startsWith('/')) {
    let v = clean;
    if (v === BASE || v.startsWith(BASE + '/')) v = v.slice(BASE.length);
    else if (BASE !== '') return { outside: true };
    return posix.normalize(decodeURIComponent(v)).replace(/^\/+/, '');
  }
  return posix.normalize(posix.join(posix.dirname(page), decodeURIComponent(clean)));
}

export function findMissing(page: string, html: string, fileExists: (p: string) => boolean): string[] {
  const out: string[] = [];
  for (const ref of collect(html)) {
    const target = resolveRef(page, ref.value);
    if (target === null) continue;
    if (typeof target === 'object') out.push(`${page}: ${ref.attr} -> ${ref.value} (root path outside the base)`);
    else if (!fileExists(target)) out.push(`${page}: ${ref.attr} -> ${ref.value} (missing ${target})`);
  }
  return out;
}

function countLocal(html: string, page: string): number {
  return collect(html).filter((r) => resolveRef(page, r.value) !== null).length;
}

test('every local asset a built page references exists in dist/', () => {
  assert.ok(existsSync(DIST), 'dist/ missing: run npm run build first');
  const pages = walk(DIST).filter((f) => f.endsWith('.html'));
  assert.ok(pages.length > 0, 'no HTML pages found in dist/');
  let count = 0;
  const missing: string[] = [];
  for (const page of pages) {
    const html = readFileSync(join(DIST, page), 'utf8');
    count += countLocal(html, page);
    missing.push(...findMissing(page, html, (p) => existsSync(join(DIST, p)) && statSync(join(DIST, p)).isFile()));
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
    <link rel="stylesheet" href="/healm-site/s.css"><link rel="canonical" href="/nope">
    <div style="background:url('bg%20x.png')"></div>
    <style>.a{background:url(f.woff2)}</style>`;
  const paths = collect(html)
    .map((r) => resolveRef('dir/page.html', r.value))
    .filter((p): p is string => typeof p === 'string');
  assert.deepEqual(paths, [
    'dir/a.png', 'dir/b-1x.webp', 'dir/c-2x.webp', 'dir/d.webp', 'e.avif', 'dir/img/p.jpg', 's.css', 'dir/bg x.png', 'dir/f.woff2',
  ]);
});

test('a root path without the base is reported as outside the base', () => {
  assert.deepEqual(findMissing('index.html', '<link rel="stylesheet" href="/s.css">', () => true), [
    'index.html: link href -> /s.css (root path outside the base)',
  ]);
});

test('a missing asset is reported with page, attribute and path', () => {
  assert.deepEqual(findMissing('privacy.html', '<img src="gone.png"><img src="ok.png">', (p) => p === 'ok.png'), [
    'privacy.html: img src -> gone.png (missing gone.png)',
  ]);
});
