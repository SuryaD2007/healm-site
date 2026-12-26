// Supply chain: every package in package-lock.json comes from the npm registry over https with a sha512 hash, and
// package.json asks only for registry versions (src/lib/lockfile-check.ts). Offline: it reads the two files only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { checkLockfile, checkSpecs } from '../src/lib/lockfile-check.ts';

const root = new URL('../', import.meta.url).pathname;
const readJson = (f: string) => JSON.parse(readFileSync(`${root}${f}`, 'utf8'));

const good = { version: '1.0.0', resolved: 'https://registry.npmjs.org/a/-/a-1.0.0.tgz', integrity: 'sha512-AAAA' };
const lock = (entry: object, path = 'node_modules/bad') => ({
  lockfileVersion: 3,
  packages: { '': { name: 'site' }, 'node_modules/a': good, [path]: entry },
});
/** Exactly one problem, and it names the offender. */
const failsNaming = (problems: string[], name: string, says: RegExp) => {
  assert.equal(problems.length, 1, `${name}: ${problems.join('\n')}`);
  assert.ok(problems[0]!.startsWith(`${name}: `), problems[0]);
  assert.match(problems[0]!, says);
};

test('the real package-lock.json: every entry is from the npm registry with a sha512 hash', () => {
  const problems = checkLockfile(readJson('package-lock.json'));
  assert.deepEqual(problems, [], problems.join('\n'));
});
test('the real package.json: every dependency and override is a registry version', () => {
  const problems = checkSpecs(readJson('package.json'));
  assert.deepEqual(problems, [], problems.join('\n'));
});

test('a good lockfile passes', () => {
  assert.deepEqual(checkLockfile(lock(good)), []);
});
test('another lockfileVersion, or no packages, fails', () => {
  failsNaming(checkLockfile({ ...lock(good), lockfileVersion: 2 }), 'package-lock.json', /lockfileVersion is 2/);
  failsNaming(checkLockfile({ lockfileVersion: 3 }), 'package-lock.json', /no packages/);
  failsNaming(checkLockfile({ lockfileVersion: 3, packages: { '': {} } }), 'package-lock.json', /no packages/);
});
test('a resolved off the https registry, or missing, fails naming the package', () => {
  for (const resolved of [
    'git+ssh://git@github.com/u/bad.git#abc',
    'http://registry.npmjs.org/bad/-/bad-1.0.0.tgz',
    'https://registry.npmjs.org.evil.example/bad.tgz',
  ]) {
    failsNaming(checkLockfile(lock({ ...good, resolved })), 'node_modules/bad', /resolved is/);
  }
  const { resolved: _, ...missing } = good;
  failsNaming(checkLockfile(lock(missing)), 'node_modules/bad', /no resolved/);
});
test('a missing or sha1 integrity fails naming the package', () => {
  const { integrity: _, ...missing } = good;
  failsNaming(checkLockfile(lock(missing)), 'node_modules/bad', /no integrity/);
  failsNaming(checkLockfile(lock({ ...good, integrity: 'sha1-AAAA' })), 'node_modules/bad', /integrity is/);
});
test('only inBundle: true and link: true entries are exempt', () => {
  assert.deepEqual(checkLockfile(lock({ version: '1.0.0', inBundle: true }, 'node_modules/a/node_modules/b')), []);
  assert.deepEqual(checkLockfile(lock({ resolved: 'packages/b', link: true })), []);
  for (const extra of [{ optional: true }, { dev: true }, { peer: true }, { inBundle: false }]) {
    assert.equal(checkLockfile(lock({ version: '1.0.0', ...extra })).length, 2, JSON.stringify(extra));
  }
});

test('registry versions, ranges, tags and npm: aliases pass', () => {
  assert.deepEqual(checkSpecs({
    dependencies: { a: '1.0.0', b: '^1.2.0 || >=3 <4', c: 'latest', d: 'npm:@scope/other@1.0.0' },
    devDependencies: { e: '~2.0.0' },
  }), []);
  assert.deepEqual(checkSpecs({}), []);
});
test('a spec that is not a registry version fails naming the dependency', () => {
  for (const spec of [
    'github:u/bad', 'file:../bad', 'http://x.example/bad.tgz', 'https://x.example/bad.tgz', 'git://x.example/bad.git',
    'git+ssh://git@github.com/u/bad.git', 'git+https://github.com/u/bad.git', 'git@github.com:u/bad.git',
    'u/bad', 'u/bad#main', '../bad', 'bad-1.0.0.tgz',
  ]) {
    failsNaming(checkSpecs({ dependencies: { a: '1.0.0', bad: spec } }), 'dependencies > bad', /not a registry version/);
    failsNaming(checkSpecs({ devDependencies: { bad: spec } }), 'devDependencies > bad', /not a registry version/);
    failsNaming(checkSpecs({ overrides: { bad: spec } }), 'overrides > bad', /not a registry version/);
  }
});
test('a $name override passes only when name is a top-level dependency', () => {
  assert.deepEqual(checkSpecs({ dependencies: { a: '1.0.0' }, overrides: { a: '$a' } }), []);
  assert.deepEqual(checkSpecs({ devDependencies: { a: '1.0.0' }, overrides: { b: { a: '$a' } } }), []);
  failsNaming(checkSpecs({ dependencies: { a: '1.0.0' }, overrides: { b: '$b' } }), 'overrides > b', /no top-level/);
  failsNaming(checkSpecs({ overrides: { b: '$toString' } }), 'overrides > b', /no top-level/);
  failsNaming(checkSpecs({ dependencies: { a: '$a' } }), 'dependencies > a', /not a registry version/);
});
test('nested overrides are walked', () => {
  const overrides = { a: { '.': '1.0.0', b: { c: 'github:u/c' } } };
  failsNaming(checkSpecs({ overrides }), 'overrides > a > b > c', /not a registry version/);
});
