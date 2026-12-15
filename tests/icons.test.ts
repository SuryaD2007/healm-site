// After-build check: every built page links a favicon and an apple-touch-icon, both served by the site
// itself, and the PNG favicon is 32x32 and the apple-touch-icon 180x180. Run npm run build first.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, existsSync, statSync } from 'node:fs';
import { join } from 'node:path';

const DIST = join(import.meta.dirname, '..', 'dist');
const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(join(dir, e.name)) : e.name.endsWith('.html') ? [join(dir, e.name)] : []);
}

function attr(tag: string, name: string): string | undefined {
  const m = new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i').exec(tag);
  return m ? (m[1] ?? m[2] ?? m[3] ?? '') : undefined;
}

// The PNG's width and height from its IHDR chunk, or undefined if the file is not a PNG.
function pngSize(buf: Buffer): { width: number; height: number } | undefined {
  if (buf.length < 24 || !buf.subarray(0, 8).equals(PNG_SIG) || buf.subarray(12, 16).toString('latin1') !== 'IHDR') return undefined;
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

// Problems with one page's icon links. `readFile` returns a site-relative href's bytes, or undefined if it is not in dist/.
function problems(html: string, readFile: (href: string) => Buffer | undefined): string[] {
  const out: string[] = [];
  const links = (html.match(/<link\b[^>]*>/gi) ?? []).map((l) => ({ tag: l, rel: (attr(l, 'rel') ?? '').toLowerCase().trim(), href: attr(l, 'href') ?? '' }));
  const icons = links.filter((l) => l.rel.split(/\s+/).includes('icon'));
  const touch = links.filter((l) => l.rel.split(/\s+/).includes('apple-touch-icon'));
  if (icons.length === 0) out.push('no <link rel="icon">');
  if (touch.length === 0) out.push('no <link rel="apple-touch-icon">');
  for (const l of [...icons, ...touch]) {
    if (/^(?:[a-z][a-z0-9+.-]*:)?\/\//i.test(l.href) || /^(?:data|blob):/i.test(l.href)) {
      out.push(`icon href is an outside URL: ${l.href}`);
      continue;
    }
    if (!readFile(l.href)) out.push(`icon file missing from dist/: ${l.href}`);
  }
  // The PNG favicon must be 32x32; the apple-touch-icon 180x180. Checked on the first PNG link of each kind.
  const favicon = icons.find((l) => /\.png$/i.test(l.href) && readFile(l.href));
  if (favicon) {
    const s = pngSize(readFile(favicon.href)!);
    if (!s || s.width !== 32 || s.height !== 32) out.push(`favicon ${favicon.href} is ${s ? `${s.width}x${s.height}` : 'not a PNG'}, need 32x32`);
  }
  const apple = touch.find((l) => readFile(l.href));
  if (apple) {
    const s = pngSize(readFile(apple.href)!);
    if (!s || s.width !== 180 || s.height !== 180) out.push(`apple-touch-icon ${apple.href} is ${s ? `${s.width}x${s.height}` : 'not a PNG'}, need 180x180`);
  }
  return out;
}

// Reads a site-relative href as a file in dist/. The site may be served from a base path (astro.config's
// base, /healm-site on GitHub Pages): try the path as it is, then with its first segment removed.
function readDist(href: string): Buffer | undefined {
  const path = href.split(/[?#]/)[0].replace(/^\//, '');
  const candidates = [path, path.split('/').slice(1).join('/')];
  for (const rel of candidates) {
    if (!rel) continue;
    const file = join(DIST, rel);
    if (existsSync(file) && statSync(file).isFile()) return readFileSync(file);
  }
  return undefined;
}

const page = (head: string) => `<!DOCTYPE html><html lang="en"><head>${head}</head><body></body></html>`;
const png = (w: number, h: number) => {
  const b = Buffer.alloc(24);
  PNG_SIG.copy(b, 0);
  b.write('IHDR', 12, 'latin1');
  b.writeUInt32BE(w, 16);
  b.writeUInt32BE(h, 20);
  return b;
};
const files: Record<string, Buffer> = { '/icon.svg': Buffer.from('<svg/>'), '/fav.png': png(32, 32), '/touch.png': png(180, 180) };
const read = (href: string) => files[href];
const good = page('<link rel="icon" href="/icon.svg" type="image/svg+xml"><link rel="icon" href="/fav.png" sizes="32x32"><link rel="apple-touch-icon" href="/touch.png">');

test('fixtures: a good page passes and each failure is caught', () => {
  assert.deepEqual(problems(good, read), []);
  assert.deepEqual(problems(page('<link rel="apple-touch-icon" href="/touch.png">'), read), ['no <link rel="icon">']);
  assert.deepEqual(problems(page('<link rel="icon" href="/fav.png">'), read), ['no <link rel="apple-touch-icon">']);
  assert.match(problems(page('<link rel="icon" href="/gone.png"><link rel="apple-touch-icon" href="/touch.png">'), read)[0], /missing from dist/);
  assert.match(problems(page('<link rel="icon" href="https://cdn.example.com/fav.png"><link rel="apple-touch-icon" href="/touch.png">'), read)[0], /outside URL/);
  assert.match(problems(page('<link rel="icon" href="/fav.png"><link rel="apple-touch-icon" href="/fav.png">'), read)[0], /apple-touch-icon \/fav\.png is 32x32, need 180x180/);
  assert.match(problems(page('<link rel="icon" href="/touch.png"><link rel="apple-touch-icon" href="/touch.png">'), read)[0], /favicon \/touch\.png is 180x180, need 32x32/);
});

test('every built page links a local favicon and apple-touch-icon of the right size', () => {
  assert.ok(existsSync(DIST), 'no dist/: run npm run build first');
  const pages = walk(DIST);
  assert.ok(pages.length > 0, 'no built pages');
  for (const p of pages) {
    const found = problems(readFileSync(p, 'utf8'), readDist);
    assert.deepEqual(found, [], p.slice(DIST.length + 1));
  }
});
