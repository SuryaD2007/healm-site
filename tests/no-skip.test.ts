// No test file may skip or focus a test, unless tests/skip-allow.json lists it with a reason (shrink-only).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { findSkips } from '../src/lib/test-focus.ts';

const root = new URL('../', import.meta.url).pathname;
type Entry = { reason: string; allow: Record<string, number> };
const allow: Record<string, Entry> = JSON.parse(readFileSync(`${root}tests/skip-allow.json`, 'utf8'));
const files = readdirSync(`${root}tests`).filter((f) => f.endsWith('.test.ts')).map((f) => `tests/${f}`);

export function checkAllowed(file: string, src: string, entry: Entry | undefined): string[] {
  const problems: string[] = [];
  const counts: Record<string, number> = {};
  const lines: Record<string, number[]> = {};
  for (const x of findSkips(src)) {
    counts[x.pattern] = (counts[x.pattern] ?? 0) + 1;
    (lines[x.pattern] ??= []).push(x.line);
  }
  const listed = entry?.allow ?? {};
  for (const [p, n] of Object.entries(counts)) {
    const ok = listed[p] ?? 0;
    if (n > ok) problems.push(`${file}:${lines[p].join(',')} uses ${p} ${n} time(s), only ${ok} allowed: remove it, or list it in tests/skip-allow.json with a reason`);
  }
  for (const [p, ok] of Object.entries(listed)) {
    const n = counts[p] ?? 0;
    if (n < ok) problems.push(`${file} allows ${ok} of ${p} but has ${n}: lower or remove the entry in tests/skip-allow.json`);
  }
  return problems;
}

test('no test file skips or focuses a test beyond its exact allow-list entry', () => {
  const problems: string[] = [];
  for (const f of files) problems.push(...checkAllowed(f, readFileSync(`${root}${f}`, 'utf8'), allow[f]));
  for (const [f, e] of Object.entries(allow)) {
    if (!existsSync(`${root}${f}`)) problems.push(`${f} is in skip-allow.json but does not exist: remove it`);
    else if (!(e.reason ?? '').trim()) problems.push(`${f} in skip-allow.json needs a reason`);
    else if (!files.includes(f)) problems.push(`${f} in skip-allow.json is not a tests/*.test.ts file: remove it`);
  }
  assert.deepEqual(problems, [], problems.join('\n'));
});

test('the allow check flags an extra, an unlisted and a missing finding', () => {
  const e: Entry = { reason: 'r', allow: { '.skip(': 1 } };
  assert.deepEqual(checkAllowed('f', "t.skip('a');\n", e), []);
  assert.equal(checkAllowed('f', "t.skip('a');\ntest.only('b');\n", e).length, 1);
  assert.equal(checkAllowed('f', "t.skip('a');\nt.skip('b');\n", e).length, 1);
  assert.equal(checkAllowed('f', 'const x = 1;\n', e).length, 1);
  assert.equal(checkAllowed('f', "test.only('a');\n", undefined).length, 1);
});

const dir = `${root}tests/fixtures/no-skip/`;
test('the clean fixture has no findings', () => {
  assert.deepEqual(findSkips(readFileSync(`${dir}clean.ts`, 'utf8')), []);
});

const planted: Record<string, string> = {
  'only-call': '.only(', 'skip-call': '.skip(', 'todo-call': '.todo(', 'describe-only': '.only(',
  chained: '.skip(', 'skip-option': '{ skip: true }', 'skip-option-expr': '{ skip: true }', 'only-option': '{ only: true }',
  'skip-option-var': '{ skip: true }', 'skip-shorthand': '{ skip }', 'skip-shorthand-last': '{ skip }',
  'only-shorthand': '{ only }', 'skip-after-regex': '{ skip: true }', xit: 'xit(', xdescribe: 'xdescribe(', fit: 'fit(', fdescribe: 'fdescribe(',
};
for (const [name, pattern] of Object.entries(planted)) {
  test(`planted fixture ${name} is flagged as ${pattern} on line 2`, () => {
    const found = findSkips(readFileSync(`${dir}${name}.ts`, 'utf8'));
    assert.ok(found.some((x) => x.pattern === pattern && x.line === 2), JSON.stringify(found));
  });
}
