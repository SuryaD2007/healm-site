// No test file may skip or focus a test, unless tests/skip-allow.json lists it with a reason (shrink-only).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { findSkips } from '../src/lib/test-focus.ts';

const root = new URL('../', import.meta.url).pathname;
const allow: Record<string, string> = JSON.parse(readFileSync(`${root}tests/skip-allow.json`, 'utf8'));
const files = readdirSync(`${root}tests`).filter((f) => f.endsWith('.test.ts')).map((f) => `tests/${f}`);

test('no test file skips or focuses a test without a listed reason', () => {
  const problems: string[] = [];
  for (const f of files) {
    const found = findSkips(readFileSync(`${root}${f}`, 'utf8'));
    if (found.length && !(allow[f] ?? '').trim()) {
      for (const x of found) problems.push(`${f}:${x.line} uses ${x.pattern}: remove it, or list the file in tests/skip-allow.json with a reason`);
    }
  }
  for (const [f, reason] of Object.entries(allow)) {
    if (!existsSync(`${root}${f}`)) problems.push(`${f} is in skip-allow.json but does not exist: remove it`);
    else if (!reason.trim()) problems.push(`${f} in skip-allow.json needs a reason`);
    else if (!findSkips(readFileSync(`${root}${f}`, 'utf8')).length) problems.push(`${f} is in skip-allow.json but has no skip or focus left: remove it`);
  }
  assert.deepEqual(problems, [], problems.join('\n'));
});

const dir = `${root}tests/fixtures/no-skip/`;
test('the clean fixture has no findings', () => {
  assert.deepEqual(findSkips(readFileSync(`${dir}clean.ts`, 'utf8')), []);
});

const planted: Record<string, string> = {
  'only-call': '.only(', 'skip-call': '.skip(', 'todo-call': '.todo(', 'describe-only': '.only(',
  chained: '.skip(', 'skip-option': '{ skip: true }', 'only-option': '{ only: true }',
  xit: 'xit(', xdescribe: 'xdescribe(', fit: 'fit(', fdescribe: 'fdescribe(',
};
for (const [name, pattern] of Object.entries(planted)) {
  test(`planted fixture ${name} is flagged as ${pattern} on line 2`, () => {
    const found = findSkips(readFileSync(`${dir}${name}.ts`, 'utf8'));
    assert.ok(found.some((x) => x.pattern === pattern && x.line === 2), JSON.stringify(found));
  });
}
