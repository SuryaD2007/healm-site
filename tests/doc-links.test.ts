// scripts/check-doc-links.sh runs under npm test: its self-test, then the real check on docs/, CLAUDE.md and README.md.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';

const root = new URL('../', import.meta.url).pathname;

function run(args: string[]) {
  const r = spawnSync('sh', ['scripts/check-doc-links.sh', ...args], { cwd: root, encoding: 'utf8' });
  const shown = `exit ${r.status}${r.error ? `, ${r.error.message}` : ''}\nstdout:\n${r.stdout}\nstderr:\n${r.stderr}`;
  return { status: r.status, shown };
}

test('check-doc-links.sh --self-test passes on its fixtures', () => {
  const r = run(['--self-test']);
  assert.equal(r.status, 0, r.shown);
});

test('every relative link in docs/, CLAUDE.md and README.md resolves', () => {
  const r = run([]);
  assert.equal(r.status, 0, r.shown);
});
