// After-build check: dist/ ships only allowed file types (no source maps, dotfiles, source files),
// no file is oversized, and privacy.html (the App Store link) is still built. Run npm run build first.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, statSync, existsSync } from 'node:fs';
import { join, extname, basename } from 'node:path';

const DIST = join(import.meta.dirname, '..', 'dist');

// Extensions dist/ really contains today.
const ALLOWED = new Set([
  'html', 'css', 'js', 'svg', 'webp', 'avif', 'png', 'jpg', 'mp4', 'webm', 'woff2', 'xml', 'txt', 'zip', 'wav',
]);
const SOURCE = new Set(['ts', 'tsx', 'astro', 'md', 'mdx']);
// Today's largest file is the press kit zip, 3.96 MB; 6 MB leaves headroom.
const MAX_BYTES = 6 * 1024 * 1024;

type Entry = { path: string; size: number };

function walk(dir: string, rel = ''): Entry[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const r = rel ? `${rel}/${e.name}` : e.name;
    return e.isDirectory() ? walk(join(dir, e.name), r) : [{ path: r, size: statSync(join(dir, e.name)).size }];
  });
}

function problems(files: Entry[]): string[] {
  const out: string[] = [];
  for (const f of files) {
    const name = basename(f.path);
    const ext = extname(name).slice(1).toLowerCase();
    if (name.startsWith('.')) out.push(`${f.path}: name starts with a dot`);
    if (ext === 'map') out.push(`${f.path}: source map`);
    else if (SOURCE.has(ext)) out.push(`${f.path}: source file`);
    else if (!ALLOWED.has(ext)) out.push(`${f.path}: extension "${ext}" is not allowed`);
    if (f.size > MAX_BYTES) out.push(`${f.path}: ${f.size} bytes is over the ${MAX_BYTES} limit`);
  }
  return out;
}

test('dist/ ships only allowed files', () => {
  assert.ok(existsSync(DIST), 'dist/ missing: run npm run build first');
  assert.deepEqual(problems(walk(DIST)), []);
});

test('privacy.html is still built (src/content/legal/privacy.html)', () => {
  assert.ok(existsSync(join(DIST, 'privacy.html')));
});

test('each rule fails on a planted bad file', () => {
  const bad = (path: string, size = 10) => problems([{ path, size }]);
  assert.match(bad('_astro/a.js.map')[0], /a\.js\.map/);
  assert.match(bad('.DS_Store')[0], /\.DS_Store/);
  assert.match(bad('x/.env')[0], /\.env/);
  for (const e of ['ts', 'tsx', 'astro', 'md', 'mdx']) assert.match(bad(`src/f.${e}`)[0], /source file/);
  assert.match(bad('a/b.exe')[0], /b\.exe/);
  assert.match(bad('noext')[0], /noext/);
  assert.match(bad('big.png', MAX_BYTES + 1)[0], /big\.png/);
  assert.deepEqual(bad('ok.png'), []);
});
