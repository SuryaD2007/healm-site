// After-build check: every built page sets html lang and one zoomable viewport. Run npm run build first.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const DIST = join(import.meta.dirname, '..', 'dist');

function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(join(dir, e.name)) : e.name.endsWith('.html') ? [join(dir, e.name)] : []);
}

function problems(html: string): string[] {
  const out: string[] = [];
  const htmlTag = /<html\b[^>]*>/i.exec(html)?.[0] ?? '';
  const lang = /\slang\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(htmlTag);
  if (!lang || !(lang[1] ?? lang[2] ?? lang[3] ?? '').trim()) out.push('html has no lang');
  const metas = (html.match(/<meta\b[^>]*>/gi) ?? []).filter((m) => /\bname\s*=\s*["']?viewport["']?/i.test(m));
  if (metas.length !== 1) { out.push(`${metas.length} viewport tags, need exactly 1`); return out; }
  const content = /\bcontent\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(metas[0]);
  const c = (content?.[1] ?? content?.[2] ?? '').toLowerCase();
  if (/user-scalable\s*=\s*(no|0)\b/.test(c)) out.push('viewport blocks zoom (user-scalable)');
  const max = /maximum-scale\s*=\s*([\d.]+)/.exec(c);
  if (max && Number(max[1]) < 5) out.push(`viewport maximum-scale ${max[1]} is below 5`);
  return out;
}

const good = '<!DOCTYPE html><html lang="en"><head><meta name="viewport" content="width=device-width, initial-scale=1"></head><body></body></html>';

test('fixtures: a good page passes and each failure is caught', () => {
  assert.deepEqual(problems(good), []);
  assert.deepEqual(problems(good.replace(' lang="en"', '')), ['html has no lang']);
  assert.deepEqual(problems(good.replace('lang="en"', 'lang=""')), ['html has no lang']);
  assert.match(problems(good.replace(/<meta[^>]*>/, ''))[0], /0 viewport/);
  const m = '<meta name="viewport" content="width=device-width">';
  assert.match(problems(good.replace('</head>', m + '</head>'))[0], /2 viewport/);
  assert.match(problems(good.replace('initial-scale=1', 'user-scalable=no'))[0], /zoom/);
  assert.match(problems(good.replace('initial-scale=1', 'user-scalable=0'))[0], /zoom/);
  assert.match(problems(good.replace('initial-scale=1', 'maximum-scale=1'))[0], /below 5/);
  assert.deepEqual(problems(good.replace('initial-scale=1', 'maximum-scale=5')), []);
});

test('every built page sets lang and a zoomable viewport', () => {
  assert.ok(existsSync(DIST), 'no dist/: run npm run build first');
  const pages = walk(DIST);
  assert.ok(pages.length > 0, 'no built pages');
  for (const p of pages) {
    assert.deepEqual(problems(readFileSync(p, 'utf8')), [], p.slice(DIST.length + 1));
  }
});
