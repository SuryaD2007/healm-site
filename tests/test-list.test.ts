// Every tests/*.test.ts must be listed in package.json's test script, or it never runs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';

const root = new URL('../', import.meta.url).pathname;

export function checkTestList(script: string, files: string[]): string[] {
  const listed: string[] = script.match(/tests\/[\w.-]+\.test\.ts/g) ?? [];
  const problems: string[] = [];
  for (const f of files) {
    if (!listed.includes(f)) problems.push(`${f} is not in package.json's test script: add it`);
  }
  for (const f of new Set(listed)) {
    if (!files.includes(f)) problems.push(`${f} is in package.json's test script but does not exist: remove it or create it`);
  }
  for (const f of new Set(listed.filter((x, i) => listed.indexOf(x) !== i))) {
    problems.push(`${f} is listed more than once in package.json's test script: remove the extra`);
  }
  // Only the first command, up to the first &&, || or ;, is node --test; anything after it is another command's.
  const runner = script.split(/&&|\|\||;/)[0]!;
  for (const f of new Set(listed)) {
    if (!runner.includes(f)) {
      problems.push(`${f} is after the node --test command in package.json's test script: move it before the first &&`);
    }
  }
  return problems;
}

const script: string = JSON.parse(readFileSync(`${root}package.json`, 'utf8')).scripts.test;
const real = readdirSync(`${root}tests`).filter((f) => f.endsWith('.test.ts')).map((f) => `tests/${f}`);

test('every tests/*.test.ts file is in the test script, each exists, none twice', () => {
  const problems = checkTestList(script, real);
  assert.deepEqual(problems, [], problems.join('\n'));
  for (const f of script.match(/tests\/[\w.-]+\.test\.ts/g) ?? []) assert.ok(existsSync(`${root}${f}`), `${f} is missing`);
});

test('the check reports a missing, an extra and a doubled file', () => {
  const problems = checkTestList(
    'node --test tests/a.test.ts tests/b.test.ts tests/b.test.ts tests/ghost.test.ts',
    ['tests/a.test.ts', 'tests/b.test.ts', 'tests/c.test.ts'],
  );
  assert.equal(problems.length, 3);
  assert.ok(problems.some((p) => p.startsWith('tests/c.test.ts is not in')));
  assert.ok(problems.some((p) => p.startsWith('tests/ghost.test.ts') && p.includes('does not exist')));
  assert.ok(problems.some((p) => p.startsWith('tests/b.test.ts is listed more than once')));
});

// A merge that "keeps both lists" can leave a test file after "&& node scripts/x.mjs", where it is only an argument
// to the script: listed, yet never run (it happened on homepage v4, December 17, 2026).
test('the check reports a file listed after the node --test command, where it never runs', () => {
  const files = ['tests/a.test.ts', 'tests/b.test.ts', 'tests/c.test.ts'];
  assert.deepEqual(checkTestList('node --test tests/a.test.ts tests/b.test.ts tests/c.test.ts && node scripts/x.mjs', files), []);
  for (const script of [
    'node --test tests/a.test.ts && node scripts/x.mjs tests/b.test.ts tests/c.test.ts',
    'node --test tests/a.test.ts; node --test tests/b.test.ts tests/c.test.ts',
    'node --test tests/a.test.ts || node scripts/x.mjs tests/b.test.ts tests/c.test.ts',
  ]) {
    const problems = checkTestList(script, files);
    assert.equal(problems.length, 2, script);
    assert.ok(problems.every((p) => /tests\/[bc]\.test\.ts is after the node --test command/.test(p)), problems.join('\n'));
  }
});
