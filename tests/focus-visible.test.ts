// Keyboard focus is never hidden: no outline removed without a :focus-visible style.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

type Rule = { selector: string; body: string; line: number };

function rulesOf(css: string, lineOffset = 0): Rule[] {
  const out: Rule[] = [];
  const clean = css.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '));
  const re = /([^{}]+)\{([^{}]*)\}/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(clean))) {
    const cut = m[1].lastIndexOf(';') + 1; // drop statement at-rules (@import, @source...)
    const tail = m[1].slice(cut);
    const selector = tail.trim();
    if (selector.startsWith('@')) continue;
    const start = m.index + cut + tail.length - tail.trimStart().length;
    out.push({ selector, body: m[2], line: lineOffset + clean.slice(0, start).split('\n').length });
  }
  return out;
}

function styleBlocks(file: string, text: string): { css: string; offset: number }[] {
  if (!file.endsWith('.astro')) return [{ css: text, offset: 0 }];
  const blocks: { css: string; offset: number }[] = [];
  const re = /<style[^>]*>([\s\S]*?)<\/style>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const before = text.slice(0, m.index + m[0].indexOf('>') + 1);
    blocks.push({ css: m[1], offset: before.split('\n').length - 1 });
  }
  return blocks;
}

const REMOVES = /(^|[;\s])outline(-width)?\s*:\s*(none|0)(px)?\s*(!important)?\s*(;|$)/;
const SHOWS = /(^|[;\s])(outline\s*:\s*(?!none\b|0(?:px)?\b)[^;\s][^;]*|outline-width\s*:\s*(?!0(?:px)?\b)[^;\s][^;]*|box-shadow\s*:\s*(?!none\b)[^;\s][^;]*)/;
const ELEMENTS = /(^|[\s>+~,(])(a|button|input|select|textarea|summary)\b|\[tabindex/;

const baseOf = (sel: string) =>
  sel.replace(/:global\(([^)]*)\)/g, '$1').replace(/:not\([^)]*\)/g, '').replace(/::?[a-z-]+(\([^)]*\))?/g, '').trim();

function focusProblems(file: string, text: string): string[] {
  const rules = styleBlocks(file, text).flatMap((b) => rulesOf(b.css, b.offset));
  const shown = rules.filter((r) => r.selector.includes(':focus-visible') && SHOWS.test(r.body));
  const problems: string[] = [];
  for (const r of rules) {
    if (!REMOVES.test(r.body)) continue;
    for (const sel of r.selector.split(',').map((s) => s.trim())) {
      const guarded = /:focus:not\(:focus-visible\)/.test(sel);
      const hasFocus = sel.includes(':focus');
      const noPseudo = !hasFocus && ELEMENTS.test(sel);
      if (guarded || !(hasFocus || noPseudo)) continue;
      const base = baseOf(sel);
      // A selector that is itself :focus-visible is more specific than a global one.
      const own = sel.replace(/:not\([^)]*\)/g, '').includes(':focus-visible');
      const ok = shown.some((s) =>
        s.selector.split(',').some((t) => {
          const b = baseOf(t);
          return b === base || (!own && (b === '' || b === '*') && (!hasFocus || base === ''));
        }),
      );
      const seen = problems.some((p) => p.startsWith(`${file}:`) && p.endsWith(`|${base}`));
      if (!ok && !seen) problems.push(`${file}:${r.line} ${sel}|${base}`);
    }
  }
  return problems;
}

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : /\.(css|astro)$/.test(n) ? [p] : [];
  });
}

test('the scan finds style files', () => {
  assert.ok(walk('src').filter((f) => f.endsWith('.css')).length > 0);
});

test('no source style hides keyboard focus', () => {
  const problems = walk('src').flatMap((f) => focusProblems(f, readFileSync(f, 'utf8')));
  assert.deepEqual(problems, []);
});

test('planted: outline none on :focus fails', () => {
  assert.equal(focusProblems('x.css', '.a:focus { outline: none; }').length, 1);
});
test('planted: outline 0 on a button fails', () => {
  assert.equal(focusProblems('x.css', 'button { outline: 0; }').length, 1);
});
test('planted: :focus:not(:focus-visible) passes', () => {
  assert.deepEqual(focusProblems('x.css', ':focus:not(:focus-visible) { outline: none; }'), []);
});
test('planted: removal with a matching :focus-visible rule passes', () => {
  const css = 'a:focus { outline: none; }\na:focus-visible { outline: 2px solid red; }';
  assert.deepEqual(focusProblems('x.css', css), []);
});
test('planted: :focus-visible with outline none fails', () => {
  assert.equal(focusProblems('x.css', 'a:focus-visible { outline: none; }').length, 1);
});
test('planted: a :focus-visible rule that also removes the outline does not excuse', () => {
  assert.equal(focusProblems('x.css', 'a:focus { outline: none; }\na:focus-visible { outline: none; }').length, 1);
});
test('planted: a global :focus-visible does not excuse a specific :focus-visible removal', () => {
  const css = ':focus-visible { outline: 2px solid red; }\n.x:focus-visible { outline: none; }';
  assert.equal(focusProblems('x.css', css).length, 1);
});
test('planted: a global :focus-visible does not excuse a more specific :focus removal', () => {
  assert.equal(focusProblems('x.css', ':focus-visible { outline: 2px solid red; }\n.x:focus { outline: none; }').length, 1);
});
test('planted: a global :focus-visible excuses a bare element removal', () => {
  assert.deepEqual(focusProblems('x.css', ':focus-visible { outline: 2px solid red; }\nbutton { outline: 0; }'), []);
});
test('planted: a :global rule for another element does not excuse', () => {
  const css = '<style>\n:global(.a):focus-visible { outline: 2px solid red; }\n:global(.b):focus { outline: none; }\n</style>';
  assert.equal(focusProblems('x.astro', css).length, 1);
});
test('planted: a :global rule with its own :focus-visible passes', () => {
  const css = '<style>\n:global(.b):focus { outline: none; }\n:global(.b):focus-visible { outline: 2px solid red; }\n</style>';
  assert.deepEqual(focusProblems('x.astro', css), []);
});
test('planted: a rule right after @import is still checked', () => {
  assert.equal(focusProblems('x.css', '@import "x.css";\n.a:focus { outline: none; }').length, 1);
});
test('planted: astro style block is scanned', () => {
  assert.equal(focusProblems('x.astro', '<p/>\n<style>\n.b:focus { outline-width: 0; }\n</style>').length, 1);
});
