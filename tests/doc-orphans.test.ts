// Every docs/**/*.md must be named or linked from CLAUDE.md, README.md or another doc, or nobody finds it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { orphanDocs } from '../src/lib/doc-orphans.ts';

const root = new URL('../', import.meta.url).pathname;

/** Docs nothing names yet. Shrink only: name or link a new doc instead of adding it here. */
const KNOWN_ORPHANS: string[] = [
  'docs/GO_LIVE.md',
  'docs/PRIVACY-WAITLIST-DRAFT.md',
  'docs/REDUCED-MOTION.md',
  'docs/V4_ON_MAIN.md',
  'docs/superpowers/plans/2026-11-29-site-v3-step4.md',
  'docs/superpowers/plans/2026-12-02-site-v3-step5.md',
];

const orphans = (files: Record<string, string>) => orphanDocs(new Map(Object.entries(files)));

test('a doc named in CLAUDE.md, README.md or another doc is not an orphan', () => {
  assert.deepEqual(orphans({ 'CLAUDE.md': 'See docs/A.md.', 'docs/A.md': '' }), []);
  assert.deepEqual(orphans({ 'README.md': 'A.md has the steps', 'docs/A.md': '' }), []);
  assert.deepEqual(orphans({ 'docs/A.md': 'See [b](./B.md#top).', 'docs/B.md': 'Back to `A.md`' }), []);
});

test('orphans are reported, sorted, and only for docs/', () => {
  const files = { 'docs/Z.md': '', 'docs/sub/M.md': '', 'docs/A.md': '', 'docs/pic.svg': '', 'CLAUDE.md': '', 'README.md': '' };
  assert.deepEqual(orphans(files), ['docs/A.md', 'docs/Z.md', 'docs/sub/M.md']);
});

test('a doc named only by itself, or by a file outside the docs, is an orphan', () => {
  assert.deepEqual(orphans({ 'docs/A.md': '# docs/A.md, also A.md' }), ['docs/A.md']);
  assert.deepEqual(orphans({ 'docs/A.md': '', 'src/notes.md': 'docs/A.md' }), ['docs/A.md']);
});

test('a name inside a code block counts', () => {
  assert.deepEqual(orphans({ 'CLAUDE.md': '```sh\ncat docs/A.md\n```', 'docs/A.md': '' }), []);
});

test('a name inside a longer file name does not count, but a whole one after it does', () => {
  const doc = { 'docs/GO_LIVE.md': '' };
  for (const longer of ['NOGO_LIVE.md', 'X-GO_LIVE.md', 'X_GO_LIVE.md', '2GO_LIVE.md', 'GO_LIVE.mdx', 'GO_LIVExmd']) {
    assert.deepEqual(orphans({ ...doc, 'CLAUDE.md': `See ${longer}.` }), ['docs/GO_LIVE.md'], longer);
  }
  assert.deepEqual(orphans({ ...doc, 'CLAUDE.md': 'X-GO_LIVE.md and GO_LIVE.md' }), []);
});

test('a nested doc named by its file name is not an orphan', () => {
  assert.deepEqual(orphans({ 'README.md': 'The plan: 2026-01-01-plan.md', 'docs/superpowers/plans/2026-01-01-plan.md': '' }), []);
});

test('every doc on disk is named somewhere, except the known orphans', () => {
  const docs = readdirSync(`${root}docs`, { recursive: true, encoding: 'utf8' })
    .filter((f) => f.endsWith('.md'))
    .map((f) => `docs/${f}`);
  assert.ok(docs.length > 0, 'no docs found under docs/');
  const paths = [...docs, ...['CLAUDE.md', 'README.md'].filter((f) => existsSync(`${root}${f}`))];
  const found = orphanDocs(new Map(paths.map((f) => [f, readFileSync(`${root}${f}`, 'utf8')])));
  const problems = [
    ...found
      .filter((f) => !KNOWN_ORPHANS.includes(f))
      .map((f) => `${f} is not named anywhere: name or link it from CLAUDE.md, README.md or another doc`),
    ...KNOWN_ORPHANS.filter((f) => !found.includes(f)).map(
      (f) => `${f} is ${docs.includes(f) ? 'now named' : 'gone'}: remove it from KNOWN_ORPHANS in tests/doc-orphans.test.ts`,
    ),
  ];
  assert.deepEqual(problems, [], problems.join('\n'));
});
