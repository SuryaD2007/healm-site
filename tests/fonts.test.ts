// After-build check: every web font is local woff2 with font-display swap, every font file exists in dist/, every
// font preload is woff2 with crossorigin, and every @font-face family is used. Run npm run build first.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, existsSync, statSync } from 'node:fs';
import { join, posix } from 'node:path';

const DIST = join(import.meta.dirname, '..', 'dist');
const BASE = (process.env.SITE_BASE ?? '/healm-site').replace(/\/$/, '');

function walk(dir: string, rel = ''): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const r = rel ? `${rel}/${e.name}` : e.name;
    return e.isDirectory() ? walk(join(dir, e.name), r) : [r];
  });
}

function attrs(tag: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of tag.matchAll(/([a-zA-Z_:][-\w:.]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g)) {
    out[m[1].toLowerCase()] = m[2] ?? m[3] ?? m[4] ?? '';
  }
  return out;
}

// The file inside dist/ a url points at; null when it is not a same-site path.
function resolve(page: string, value: string): string | null | 'outside' {
  const clean = value.split('#')[0].split('?')[0];
  if (/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(clean)) return null;
  if (clean.startsWith('/')) {
    let v = clean;
    if (v === BASE || v.startsWith(BASE + '/')) v = v.slice(BASE.length);
    else if (BASE !== '') return 'outside';
    return posix.normalize(decodeURIComponent(v)).replace(/^\/+/, '');
  }
  return posix.normalize(posix.join(posix.dirname(page), decodeURIComponent(clean)));
}

function cssOf(html: string, isCss: boolean): string {
  if (isCss) return html;
  return [...html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => m[1]).join('\n');
}

const unquote = (s: string) => s.trim().replace(/^["']|["']$/g, '');

type Face = { family: string; body: string };

export function fontFaces(css: string): Face[] {
  return [...css.matchAll(/@font-face\s*\{([^}]*)\}/gi)].map((m) => ({
    body: m[1],
    family: unquote(/font-family\s*:\s*([^;]+)/i.exec(m[1])?.[1] ?? ''),
  }));
}

// Problems in one page or css file. `source` is the text; `isCss` says if it is a stylesheet.
export function findProblems(page: string, source: string, isCss: boolean, fileExists: (p: string) => boolean): string[] {
  const out: string[] = [];
  for (const f of fontFaces(cssOf(source, isCss))) {
    const label = `${page}: @font-face "${f.family}"`;
    const display = /font-display\s*:\s*([^;}]+)/i.exec(f.body)?.[1].trim();
    if (display !== 'swap') out.push(`${label}: font-display is ${display ?? 'missing'}, want swap`);
    const urls = [...f.body.matchAll(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^)\s]*))\s*\)/gi)].map((m) => m[1] ?? m[2] ?? m[3] ?? '');
    if (urls.length === 0) out.push(`${label}: no src url`);
    for (const u of urls) {
      if (/^(?:https?:)?\/\//i.test(u)) { out.push(`${label}: remote url ${u}`); continue; }
      if (!/\.woff2$/i.test(u.split('#')[0].split('?')[0])) out.push(`${label}: ${u} is not woff2`);
      const t = resolve(page, u);
      if (t === 'outside') out.push(`${label}: ${u} is outside the base`);
      else if (t !== null && !fileExists(t)) out.push(`${label}: ${u} missing (${t})`);
    }
  }
  if (!isCss) {
    for (const m of source.matchAll(/<link\b([^>]*)>/gi)) {
      const a = attrs(m[1]);
      if (!/\bpreload\b/i.test(a.rel ?? '') || (a.as ?? '').toLowerCase() !== 'font') continue;
      const label = `${page}: preload ${a.href}`;
      if ((a.type ?? '').toLowerCase() !== 'font/woff2') out.push(`${label}: type is ${a.type ?? 'missing'}, want font/woff2`);
      if (!('crossorigin' in a)) out.push(`${label}: no crossorigin`);
      const t = a.href ? resolve(page, a.href) : null;
      if (t === 'outside') out.push(`${label}: outside the base`);
      else if (t === null) out.push(`${label}: not a same-site path`);
      else if (!fileExists(t)) out.push(`${label}: missing (${t})`);
    }
  }
  return out;
}

// Families declared in @font-face that no other rule's font-family or font shorthand names.
export function deadFamilies(css: string): string[] {
  const declared = new Set(fontFaces(css).map((f) => f.family).filter(Boolean));
  const rest = css.replace(/@font-face\s*\{[^}]*\}/gi, '');
  const used = [...rest.matchAll(/(?:^|[;{\s-])(?:font-family|font)\s*:\s*([^;}]+)/gi)].map((m) => m[1]).join(',');
  const usedVars = [...rest.matchAll(/--[\w-]+\s*:\s*([^;}]*)/g)].map((m) => m[1]).join(',');
  const hay = `${used},${usedVars}`;
  return [...declared].filter((fam) => !hay.includes(fam));
}

const exists = (p: string) => existsSync(join(DIST, p)) && statSync(join(DIST, p)).isFile();

test('every web font is local woff2 with font-display swap and exists in dist/', () => {
  assert.ok(existsSync(DIST), 'dist/ missing: run npm run build first');
  const files = walk(DIST).filter((f) => f.endsWith('.html') || f.endsWith('.css'));
  let faces = 0;
  const problems: string[] = [];
  for (const f of files) {
    const text = readFileSync(join(DIST, f), 'utf8');
    const isCss = f.endsWith('.css');
    faces += fontFaces(cssOf(text, isCss)).length;
    problems.push(...findProblems(f, text, isCss, exists));
  }
  assert.ok(faces > 0, 'no @font-face found: the parser is not seeing anything');
  assert.deepEqual(problems, []);
});

test('every @font-face family is used somewhere in the CSS', () => {
  const files = walk(DIST).filter((f) => f.endsWith('.html') || f.endsWith('.css'));
  const all = files.map((f) => cssOf(readFileSync(join(DIST, f), 'utf8'), f.endsWith('.css'))).join('\n');
  assert.deepEqual(deadFamilies(all), []);
});

const GOOD = `<style>@font-face{font-family:"X";src:url("/healm-site/fonts/a.woff2") format("woff2");font-display:swap}</style>`;
const has = (p: string) => p === 'fonts/a.woff2';

test('planted: a good page passes', () => {
  assert.deepEqual(findProblems('i.html', GOOD, false, has), []);
  const link = '<link rel="preload" as="font" type="font/woff2" href="/healm-site/fonts/a.woff2" crossorigin>';
  assert.deepEqual(findProblems('i.html', link + GOOD, false, has), []);
});

test('planted: missing font-display fails', () => {
  const bad = GOOD.replace(';font-display:swap', '');
  assert.equal(findProblems('i.html', bad, false, has).length, 1);
});

test('planted: remote font url fails', () => {
  const bad = GOOD.replace('/healm-site/fonts/a.woff2', 'https://fonts.example.com/a.woff2');
  assert.match(findProblems('i.html', bad, false, has).join(), /remote url/);
});

test('planted: a missing file fails', () => {
  const bad = GOOD.replace('a.woff2', 'gone.woff2');
  assert.match(findProblems('i.html', bad, false, has).join(), /missing/);
});

test('planted: a preload without crossorigin fails', () => {
  const link = '<link rel="preload" as="font" type="font/woff2" href="/healm-site/fonts/a.woff2">';
  assert.match(findProblems('i.html', link + GOOD, false, has).join(), /no crossorigin/);
});

test('planted: a dead font family fails', () => {
  assert.deepEqual(deadFamilies('@font-face{font-family:"X";src:url(a.woff2)}body{font-family:system-ui}'), ['X']);
  assert.deepEqual(deadFamilies('@font-face{font-family:"X";src:url(a.woff2)}h1{font-family:"X",serif}'), []);
});
