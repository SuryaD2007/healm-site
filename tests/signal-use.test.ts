// The signal and skin marker colors (--signal, --skin-calm, --skin-watch, --skin-flare) pass contrast only as
// large type or non-text marks (3:1). Light signal on white is 4.42, under the 4.5 that ordinary text needs, so
// these colors must never color ordinary text. Offline, no dependencies. Read-only: never change a color to pass.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const SRC = join(root, 'src');

// A `color:` declaration (not border-color, fill, stroke, background-color, caret-color...) whose value uses a
// signal or skin marker token, either the plain custom property or the Tailwind theme alias (--color-*).
// --signal-tint and --color-signal-tint are the callout background, not a marker, so they do not match.
const DECL = /(?<![-\w])color\s*:\s*([^;}]*)/g;
const MARKER = /var\(\s*--(?:color-)?(signal|skin-[\w-]+)\s*\)/;

// A Tailwind v4 utility that sets the text color to a marker: text-signal or text-skin-<name>, with an optional
// variant prefix (hover:, md:, dark:...) and an optional /opacity suffix. text-signal-tint is not matched.
const TW_TEXT = /(?<![\w-])((?:[\w-]+:)*text-(?:signal|skin-[\w-]+?)(?:\/[\w.[\]%-]+)?)(?![\w-])/g;

// Only these may stay. Each entry names a file and selector (or, for a Tailwind class, the class token) that
// colors text with a marker, why that is safe, and why the text is large (at least 24 px, or 18.66 px bold).
// A stale entry (no longer matching) fails the test. Empty today: the only current use is an svg icon.
export type Allowed = { file: string; selector: string; reason: string; largeType: string };
const ALLOWED: Allowed[] = [];

export type Hit = { file: string; selector: string; value: string };

// A selector "targets only svg or an icon" when every comma-separated part ends in an svg or icon element.
function onlyIcons(selector: string): boolean {
  const parts = selector.split(',').map((s) => s.trim()).filter(Boolean);
  return parts.length > 0 && parts.every((p) => {
    const last = p.split(/[\s>+~]+/).pop() ?? '';
    return /^svg\b/i.test(last) || /icon/i.test(last);
  });
}

// Finds every marker-colored `color:` declaration in one CSS file's text, with the selector that encloses it.
export function findMarkerText(file: string, text: string): Hit[] {
  const found: Hit[] = [];
  for (const m of text.matchAll(DECL)) {
    const value = m[1];
    if (!MARKER.test(value)) continue;
    const i = m.index ?? 0;
    const open = text.lastIndexOf('{', i);
    const start = Math.max(text.lastIndexOf('}', open), text.lastIndexOf(';', open));
    const selector = (open < 0 ? '' : text.slice(start + 1, open)).replace(/\s+/g, ' ').trim();
    found.push({ file, selector: selector || '(no selector)', value: value.trim() });
  }
  return found;
}

// Finds Tailwind utilities that set a marker text color in one .astro file. The selector is the class token,
// so an ALLOWED entry names the file and token.
export function findTailwindText(file: string, text: string): Hit[] {
  const found: Hit[] = [];
  for (const m of text.matchAll(TW_TEXT)) {
    const token = m[1];
    found.push({ file, selector: `class ${token}`, value: token });
  }
  return found;
}

// Returns the problems: a marker color on ordinary text, or a stale ALLOWED entry.
export function checkMarkerUse(hits: Hit[], allowed: Allowed[]): string[] {
  const problems: string[] = [];
  const used = new Set<number>();
  for (const h of hits) {
    if (!h.selector.startsWith('class ') && onlyIcons(h.selector)) continue;
    const idx = allowed.findIndex((a) => a.file === h.file && a.selector === h.selector);
    if (idx >= 0) {
      used.add(idx);
      continue;
    }
    problems.push(`${h.file}: "${h.selector}" sets text to a marker color (${h.value}). The signal and skin colors fail contrast for text (4.42 on white). Use them only on an svg or icon, or list it in ALLOWED with a reason and a largeType note.`);
  }
  allowed.forEach((a, i) => {
    if (!used.has(i)) problems.push(`ALLOWED entry no longer matches: ${a.file} "${a.selector}". Remove it.`);
  });
  return problems;
}

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (name.endsWith('.css') || name.endsWith('.astro')) out.push(p);
  }
  return out;
}

test('signal and skin marker colors never color ordinary text', () => {
  const hits = walk(SRC).flatMap((f) => {
    const rel = relative(root, f);
    const text = readFileSync(f, 'utf8');
    return f.endsWith('.astro') ? [...findMarkerText(rel, text), ...findTailwindText(rel, text)] : findMarkerText(rel, text);
  });
  const problems = checkMarkerUse(hits, ALLOWED);
  assert.deepEqual(problems, [], problems.join('\n'));
});

test('the check fails a marker color on a paragraph', () => {
  const css = 'p { color: var(--signal) }';
  const problems = checkMarkerUse(findMarkerText('planted.css', css), []);
  assert.equal(problems.length, 1);
  assert.ok(problems[0].includes('"p"'));
});

test('the check fails a Tailwind theme alias on a paragraph', () => {
  const css = 'p { color: var(--color-skin-flare) }';
  const problems = checkMarkerUse(findMarkerText('planted.css', css), []);
  assert.equal(problems.length, 1);
  assert.ok(problems[0].includes('"p"'));
});

test('the check passes a marker color on an svg', () => {
  const css = 'svg { color: var(--signal) }';
  assert.deepEqual(checkMarkerUse(findMarkerText('planted.css', css), []), []);
});

test('the check flags a Tailwind text class but not a tint background', () => {
  const flagged = checkMarkerUse(findTailwindText('planted.astro', '<p class="mt-2 text-signal">'), []);
  assert.equal(flagged.length, 1);
  assert.ok(flagged[0].includes('class text-signal'));
  assert.deepEqual(checkMarkerUse(findTailwindText('planted.astro', '<p class="bg-signal-tint">'), []), []);
  assert.equal(checkMarkerUse(findTailwindText('planted.astro', '<p class="md:hover:text-skin-watch/60">'), []).length, 1);
});

test('the check ignores border, fill and background colors, and flags a stale ALLOWED entry', () => {
  const css = '.field { border-color: var(--signal); } .x { background: var(--skin-calm); fill: var(--signal); }';
  assert.deepEqual(checkMarkerUse(findMarkerText('planted.css', css), []), []);
  const stale = checkMarkerUse([], [{ file: 'src/x.css', selector: 'h1', reason: 'test', largeType: 'test 32 px' }]);
  assert.equal(stale.length, 1);
  assert.ok(stale[0].includes('no longer matches'));
});
