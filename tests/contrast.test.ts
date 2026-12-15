// WCAG 2.x contrast for the site's text colors, read from src/styles/tokens.css. Offline, no dependencies.
// Colors come from the app: never edit a value to make this pass. A failing pair goes in KNOWN_LOW for the
// owner to fix in the app first.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

type Kind = 'text' | 'large' | 'mark';
// text: ordinary text, 4.5. large: display type (hero, section, numerals), 3. mark: non-text, 3.
const NEED: Record<Kind, number> = { text: 4.5, large: 3, mark: 3 };

// [foreground token, background token, kind, where it is used]
const PAIRS: [string, string, Kind, string][] = [
  ['ink', 'ground', 'text', 'body text'],
  ['ink', 'ground', 'large', 'hero and section headings'],
  ['ink2', 'ground', 'text', 'ledes, captions, placeholders'],
  ['ink', 'surface', 'text', 'text on cards'],
  ['ink2', 'surface', 'text', 'captions on cards, disabled-looking buttons'],
  ['ink', 'selection', 'text', 'selected chip'],
  ['ink', 'signal-tint', 'text', 'triage callout'],
  ['ground', 'ink', 'text', 'primary button label'],
  ['action', 'ground', 'text', 'links and tappable text'],
  ['action', 'surface', 'text', 'links on cards'],
  ['signal', 'ground', 'large', 'flag marks and headings in amber'],
  ['signal', 'signal-tint', 'mark', 'flag mark on the triage callout'],
  ['control-border', 'ground', 'mark', 'edges of fields and chips'],
  ['skin-calm', 'ground', 'mark', 'face map: calm'],
  ['skin-watch', 'ground', 'mark', 'face map: worth watching'],
  ['skin-flare', 'ground', 'mark', 'face map: flared'],
];
// Same in both appearances.
const ALWAYS: [string, string, Kind, string][] = [
  ['scan-tick-filled', 'camera-backdrop', 'mark', 'scanned ring tick'],
];

// Pairs below their threshold today, as `theme|fg|bg|kind` -> measured ratio (floored to 2 decimals).
// Owner: fix these in the app first, then tokens.css, then delete the entry here.
const KNOWN_LOW: Record<string, number> = {};

type Rgb = [number, number, number];
const css = readFileSync(fileURLToPath(new URL('../src/styles/tokens.css', import.meta.url)), 'utf8');

function block(start: string): string {
  const at = css.indexOf(start);
  assert.ok(at >= 0, `tokens.css: block not found: ${start}`);
  const open = css.indexOf('{', at);
  return css.slice(open + 1, css.indexOf('}', open));
}

function parseColor(raw: string, name: string): Rgb {
  const v = raw.trim();
  let m = /^#([0-9a-f]{6})$/i.exec(v);
  if (m) return [0, 2, 4].map((i) => parseInt(m![1].slice(i, i + 2), 16)) as Rgb;
  m = /^#([0-9a-f]{3})$/i.exec(v);
  if (m) return [0, 1, 2].map((i) => parseInt(m![1][i] + m![1][i], 16)) as Rgb;
  m = /^rgb\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)\s*\)$/i.exec(v);
  if (m) return [+m[1], +m[2], +m[3]];
  throw new Error(`tokens.css: cannot parse color --${name}: "${v}" (supported: #rgb, #rrggbb, rgb(r g b))`);
}

function vars(body: string): Record<string, Rgb> {
  const out: Record<string, Rgb> = {};
  for (const m of body.matchAll(/--([a-z0-9-]+)\s*:\s*([^;]+);/gi)) {
    const val = m[2].replace(/\/\*[\s\S]*?\*\//g, '').trim();
    // Translucent colors (rgb(... / a)) are not opaque text colors: skipped on purpose.
    if (/^(#|rgb\()/i.test(val) && !val.includes('/')) out[m[1]] = parseColor(val, m[1]);
    else if (/^(#|rgb\()/i.test(val)) continue;
  }
  return out;
}

const dark = vars(block(':root,\n.theme-dark'));
const light = vars(block('.theme-light,'));
const autoLight = vars(block('.theme-auto {'));
const autoDark = vars(block('.theme-auto:not([data-theme="light"])'));
const always = vars(block('The camera colors') );
const themes: Record<string, Record<string, Rgb>> = { dark, light };

const lin = (c: number) => { const s = c / 255; return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
const lum = ([r, g, b]: Rgb) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
const ratio = (a: Rgb, b: Rgb) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
const floor2 = (n: number) => Math.floor(n * 100) / 100; // so 4.499 never shows as 4.50

test('every theme defines every color the pairs use', () => {
  for (const [name, t] of Object.entries(themes)) {
    for (const [fg, bg] of PAIRS) {
      assert.ok(t[fg], `${name}: --${fg} missing or unparsable`);
      assert.ok(t[bg], `${name}: --${bg} missing or unparsable`);
    }
  }
  assert.ok(always['scan-tick-filled'] && always['camera-backdrop'], 'camera colors missing');
});

test('the auto theme has the same colors as light and dark', () => {
  assert.deepEqual(autoLight, light);
  assert.deepEqual(autoDark, dark);
});

test('contrast meets WCAG AA; known-low pairs may not get worse and must leave the list when fixed', () => {
  const rows: string[] = [];
  const seen = new Set<string>();
  const run = (theme: string, map: Record<string, Rgb>, fg: string, bg: string, kind: Kind, use: string) => {
    const key = `${theme}|${fg}|${bg}|${kind}`;
    seen.add(key);
    const got = ratio(map[fg], map[bg]);
    const g = floor2(got);
    const need = NEED[kind];
    rows.push(`${theme.padEnd(6)} ${fg} on ${bg} [${kind} ${need}] ${g.toFixed(2)} ${got >= need ? 'ok' : 'LOW'} (${use})`);
    const known = KNOWN_LOW[key];
    if (known === undefined) {
      assert.ok(got >= need, `${key} is ${g.toFixed(2)}, needs ${need} (${use}). Fix in the app first, or list it in KNOWN_LOW.`);
    } else {
      assert.ok(got < need, `${key} now passes (${g.toFixed(2)}): remove it from KNOWN_LOW.`);
      assert.ok(g >= known, `${key} got worse: ${g.toFixed(2)} < recorded ${known.toFixed(2)}.`);
    }
  };
  for (const theme of ['dark', 'light']) for (const [fg, bg, kind, use] of PAIRS) run(theme, themes[theme], fg, bg, kind, use);
  for (const [fg, bg, kind, use] of ALWAYS) run('always', always, fg, bg, kind, use);
  for (const key of Object.keys(KNOWN_LOW)) assert.ok(seen.has(key), `KNOWN_LOW entry matches no pair: ${key}`);
  if (process.env.CONTRAST_TABLE) console.log(rows.join('\n'));
});
