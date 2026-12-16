// After-build check: every <video> on a built page is muted when it autoplays, plays inline, has a poster, never
// preloads everything, points at files that exist, and has a name or is marked decorative. Run npm run build first.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const DIST = join(import.meta.dirname, '..', 'dist');
const BASE = '/healm-site/'; // astro.config.mjs base: built URLs start with it, files in dist/ do not

type Failure = { page: string; line: number; rule: string };

// Parse the attributes of one start tag into a map (a bare attribute is "").
function attrs(tag: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const m of tag.matchAll(/([^\s"'<>\/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g)) {
    if (m.index === 0) continue; // the tag name
    out.set(m[1].toLowerCase(), m[2] ?? m[3] ?? m[4] ?? '');
  }
  return out;
}

const lineOf = (html: string, at: number) => html.slice(0, at).split('\n').length;

export function checkVideos(page: string, html: string, fileExists: (path: string) => boolean): Failure[] {
  const out: Failure[] = [];
  const plain = html.replace(/<!--[\s\S]*?-->/g, (c) => c.replace(/[^\n]/g, ' '));
  const fileOk = (url: string) => {
    if (/^(data:|blob:)/.test(url)) return true;
    const clean = url.split(/[?#]/)[0];
    return fileExists(clean.startsWith(BASE) ? clean.slice(BASE.length) : clean.replace(/^\//, ''));
  };
  for (const m of plain.matchAll(/<video\b[^>]*>([\s\S]*?)<\/video>|<video\b[^>]*>/gi)) {
    const open = m[0].match(/^<video\b[^>]*>/i)![0];
    const a = attrs(open);
    const fail = (rule: string) => out.push({ page, line: lineOf(plain, m.index!), rule });
    if (a.has('autoplay') && !a.has('muted')) fail('autoplay without muted');
    if (a.has('autoplay') && !a.has('playsinline')) fail('autoplay without playsinline');
    const poster = a.get('poster');
    if (!poster) fail('no poster');
    else if (!fileOk(poster)) fail(`poster file missing: ${poster}`);
    if (a.get('preload') === 'auto' || (a.has('preload') && !['none', 'metadata'].includes(a.get('preload')!))) {
      fail('preload must be none or metadata');
    }
    const urls = [a.get('src'), a.get('data-src')];
    for (const s of (m[1] ?? '').matchAll(/<source\b[^>]*>/gi)) {
      const sa = attrs(s[0]);
      urls.push(sa.get('src'), sa.get('data-src'));
    }
    for (const u of urls) if (u && !fileOk(u)) fail(`media file missing: ${u}`);
    if (a.get('aria-hidden') !== 'true' && !a.get('aria-label') && !a.get('aria-labelledby') && !a.get('title')) {
      fail('no accessible name: add aria-label or aria-hidden="true"');
    }
  }
  return out;
}

const good =
  '<video autoplay muted playsinline preload="none" poster="/p.webp" aria-hidden="true"><source src="/v.mp4"></video>';
const exists = (p: string) => ['p.webp', 'v.mp4'].includes(p);

test('every video on a built page follows the rules', () => {
  assert.ok(existsSync(DIST), 'dist/ missing: run npm run build first');
  const found: Failure[] = [];
  let videos = 0;
  for (const f of readdirSync(DIST).filter((n) => n.endsWith('.html'))) {
    const html = readFileSync(join(DIST, f), 'utf8');
    videos += (html.match(/<video\b/gi) ?? []).length;
    found.push(...checkVideos(f, html, (p) => existsSync(join(DIST, p))));
  }
  assert.ok(videos > 0, 'no <video> found: has the checker lost its way?');
  assert.deepEqual(found.map((x) => `${x.page}:${x.line} ${x.rule}`), []);
});

test('a clean video passes', () => {
  assert.deepEqual(checkVideos('p.html', good, exists), []);
});

test('planted break: autoplay without muted fails', () => {
  const f = checkVideos('p.html', good.replace(' muted', ''), exists);
  assert.deepEqual(f.map((x) => x.rule), ['autoplay without muted']);
  assert.equal(f[0].page, 'p.html');
  assert.equal(f[0].line, 1);
});

test('planted break: a missing poster fails', () => {
  assert.deepEqual(checkVideos('p.html', good.replace(' poster="/p.webp"', ''), exists).map((x) => x.rule), ['no poster']);
  assert.match(checkVideos('p.html', good.replace('/p.webp', '/gone.webp'), exists)[0].rule, /poster file missing/);
});

test('preload auto, a missing media file and no name fail', () => {
  assert.equal(checkVideos('p.html', good.replace('none', 'auto'), exists).length, 1);
  assert.match(checkVideos('p.html', good.replace('/v.mp4', '/x.mp4'), exists)[0].rule, /media file missing/);
  assert.match(checkVideos('p.html', good.replace(' aria-hidden="true"', ''), exists)[0].rule, /accessible name/);
});
