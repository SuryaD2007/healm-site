// The page-weight budget (scripts/check-page-weight.mjs): the real build passes, and a planted fixture
// with an over-budget image, a page with no budget and a stale budget entry fails each way.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const root = new URL('../', import.meta.url).pathname;
const script = `${root}scripts/check-page-weight.mjs`;
const run = (...args: string[]) => spawnSync(process.execPath, [script, ...args], { encoding: 'utf8' });

test('the built site is within its page-weight budget', () => {
  assert.ok(existsSync(`${root}dist`), 'no dist/: run `npm run build` first');
  const r = run();
  assert.equal(r.status, 0, r.stdout + r.stderr);
});

function fixture(imageBytes: number, budget: Record<string, unknown>) {
  const dir = mkdtempSync(join(tmpdir(), 'page-weight-'));
  const dist = join(dir, 'dist');
  mkdirSync(dist);
  const html = (img: string) => `<html><body><img src="${img}" width="1" height="1" loading="lazy"></body></html>`;
  writeFileSync(join(dist, 'a.html'), html('/a.png'));
  writeFileSync(join(dist, 'b.html'), html('/b.png'));
  writeFileSync(join(dist, 'a.png'), Buffer.alloc(imageBytes));
  writeFileSync(join(dist, 'b.png'), Buffer.alloc(10));
  const file = join(dir, 'budget.json');
  writeFileSync(file, JSON.stringify({ pages: budget }));
  return { dir, dist, file };
}
const limits = (lazy: number) => ({ budget: { page: 1000, assets: 1000, eager: 1000, lazy, media: 1000 } });

test('a fixture within budget passes', () => {
  const f = fixture(500, { 'a.html': limits(1000), 'b.html': limits(1000) });
  const r = run(f.dist, f.file);
  rmSync(f.dir, { recursive: true });
  assert.equal(r.status, 0, r.stdout + r.stderr);
});

test('an over-budget image fails, naming page, bucket, bytes and budget', () => {
  const f = fixture(5000, { 'a.html': limits(1000), 'b.html': limits(1000) });
  const r = run(f.dist, f.file);
  rmSync(f.dir, { recursive: true });
  assert.notEqual(r.status, 0);
  assert.match(r.stdout, /a\.html: lazy is 5000 bytes, budget 1000/);
});

test('a page with no budget fails', () => {
  const f = fixture(500, { 'a.html': limits(1000) });
  const r = run(f.dist, f.file);
  rmSync(f.dir, { recursive: true });
  assert.notEqual(r.status, 0);
  assert.match(r.stdout, /b\.html: no budget/);
});

test('a stale budget entry fails', () => {
  const f = fixture(500, { 'a.html': limits(1000), 'b.html': limits(1000), 'gone.html': limits(1000) });
  const r = run(f.dist, f.file);
  rmSync(f.dir, { recursive: true });
  assert.notEqual(r.status, 0);
  assert.match(r.stdout, /gone\.html: budget names a page that no longer exists/);
});
