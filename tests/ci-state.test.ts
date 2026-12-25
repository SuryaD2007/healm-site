// npm test must pass on a fresh CI checkout, not only on a Mac that has built before. The deploy (deploy.yml) runs
// npm ci, then npm test, with no dist/, no ignored files and only ubuntu-latest's own tools. Run 50499128707
// (December 19, 2026) failed 77 tests that way: 75 read dist/, and 2 call ffmpeg and ffprobe, which the runner lacks.
// So: npm runs `pretest` (scripts/ensure-build.mjs) before npm test, which builds when dist/ is missing or older than
// a source, and every system tool a test calls is either on the runner or installed by deploy.yml before npm test.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readdirSync, readFileSync, rmSync, utimesSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { BUILD_SOURCES, buildIsFresh } from '../src/lib/build-fresh.ts';

const root = new URL('../', import.meta.url).pathname;
const pkg = JSON.parse(readFileSync(`${root}package.json`, 'utf8'));
const workflow = readFileSync(`${root}.github/workflows/deploy.yml`, 'utf8');

test('npm test builds first when dist/ is missing or stale (pretest runs scripts/ensure-build.mjs)', () => {
  assert.equal(pkg.scripts.pretest, 'node scripts/ensure-build.mjs');
  assert.ok(existsSync(`${root}scripts/ensure-build.mjs`));
});

test('the freshness sources cover every source an after-build test compares dist/ against', () => {
  for (const s of ['src', 'public', 'docs/COPY.md', 'vendor', 'astro.config.mjs', 'package.json']) {
    assert.ok(BUILD_SOURCES.includes(s), `${s} is not in BUILD_SOURCES`);
  }
});

test('planted: no build, a build newer than the sources, and a source changed after the build', () => {
  const dir = mkdtempSync(join(tmpdir(), 'healm-fresh-'));
  try {
    mkdirSync(join(dir, 'src/pages'), { recursive: true });
    writeFileSync(join(dir, 'src/pages/index.astro'), 'a');
    writeFileSync(join(dir, 'astro.config.mjs'), 'a');
    const t0 = new Date('2026-12-01T00:00:00Z');
    utimesSync(join(dir, 'src/pages/index.astro'), t0, t0);
    utimesSync(join(dir, 'astro.config.mjs'), t0, t0);
    assert.equal(buildIsFresh(dir), false, 'no dist/ is not fresh');

    mkdirSync(join(dir, 'dist'));
    writeFileSync(join(dir, 'dist/index.html'), '<html>');
    const t1 = new Date('2026-12-02T00:00:00Z');
    utimesSync(join(dir, 'dist/index.html'), t1, t1);
    assert.equal(buildIsFresh(dir), true, 'a build newer than every source is fresh');

    const t2 = new Date('2026-12-03T00:00:00Z');
    utimesSync(join(dir, 'src/pages/index.astro'), t2, t2);
    assert.equal(buildIsFresh(dir), false, 'a source changed after the build is not fresh');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// Tools ubuntu-latest has without an install step (git, unzip and sh are used by tests and pass there).
const ON_RUNNER = ['git', 'unzip', 'sh', 'node', 'npm'];

export function toolsCalled(src: string): string[] {
  const out = new Set<string>();
  for (const m of src.matchAll(/\b(?:spawnSync|spawn|execFileSync|execFile|execSync|exec)\(\s*['"`]([\w.-]+)/g)) out.add(m[1]!);
  return [...out];
}

export function missingTools(tools: string[], workflowText: string): string[] {
  const lines = workflowText.split('\n').filter((l) => !/^\s*#/.test(l));
  const testAt = lines.findIndex((l) => /^\s*-?\s*run:\s*npm test\s*$/.test(l));
  const before = lines.slice(0, testAt < 0 ? 0 : testAt).join('\n');
  return tools.filter((t) => !ON_RUNNER.includes(t) && !new RegExp(`apt-get install[^\\n]*\\b${t.replace(/\W/g, '\\$&')}\\b`).test(before)
    && !(t === 'ffprobe' && /apt-get install[^\n]*\bffmpeg\b/.test(before)));
}

test('every system tool a test calls is on the runner or installed by deploy.yml before npm test', () => {
  const tools = new Set<string>();
  for (const f of readdirSync(`${root}tests`).filter((f) => f.endsWith('.test.ts'))) {
    for (const t of toolsCalled(readFileSync(`${root}tests/${f}`, 'utf8'))) tools.add(t);
  }
  assert.ok(tools.has('ffmpeg') && tools.has('ffprobe'), 'the scan finds the face-scan video checks');
  const missing = missingTools([...tools], workflow);
  assert.deepEqual(missing, [], `deploy.yml must install ${missing.join(', ')} before npm test`);
});

test('planted: a tool installed only after npm test, or never, is missing', () => {
  const after = 'steps:\n  - run: npm ci\n  - run: npm test\n  - run: sudo apt-get install -y ffmpeg\n';
  assert.deepEqual(missingTools(['ffmpeg', 'git'], after), ['ffmpeg']);
  const ok = 'steps:\n  - run: sudo apt-get install -y --no-install-recommends ffmpeg\n  - run: npm test\n';
  assert.deepEqual(missingTools(['ffmpeg', 'ffprobe', 'unzip'], ok), []);
  assert.deepEqual(toolsCalled("spawnSync('ffmpeg', []); execFileSync('git', []); spawnSync(process.execPath, [])"), ['ffmpeg', 'git']);
});
