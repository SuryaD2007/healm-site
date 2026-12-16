// CLAUDE.md's commands must match package.json's scripts, and its safety lines must stay.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const root = new URL('../', import.meta.url).pathname;
const BUILT_INS = ['test', 'ci', 'install', 'i', 'start'];

export function checkCommands(claude: string, scripts: string[]): string[] {
  const problems: string[] = [];
  const named = new Set<string>();
  for (const m of claude.matchAll(/`npm run ([\w:-]+)/g)) named.add(m[1]);
  for (const m of claude.matchAll(/`npm ([\w:-]+)/g)) if (m[1] !== 'run') named.add(m[1]);
  for (const n of named) {
    if (!scripts.includes(n) && !BUILT_INS.includes(n)) problems.push(`CLAUDE.md names npm ${n}, which is not a script in package.json`);
  }
  for (const s of scripts) {
    const re = new RegExp(`npm (run )?${s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w:-])`);
    if (!re.test(claude)) problems.push(`package.json script "${s}" is not mentioned in CLAUDE.md: add one short line`);
  }
  return problems;
}

export function checkSafety(claude: string): string[] {
  const problems: string[] = [];
  for (const line of claude.split('\n')) {
    const bad = /git push|npm run deploy|gh workflow run|lighthouse[^\n]*(https?:\/\/|live site)/i.test(line);
    if (bad && !/\b(never|don't|do not|not)\b/i.test(line)) problems.push(`CLAUDE.md tells someone to push, deploy or test the live site: ${line.trim()}`);
  }
  if (!/src\/content\/legal\/privacy\.html[^]{0,160}?(exactly that\s+path|exact\s+path)/i.test(claude)) {
    problems.push('CLAUDE.md must say src/content/legal/privacy.html stays at exactly that path');
  }
  return problems;
}

const claude = readFileSync(`${root}CLAUDE.md`, 'utf8');
const scripts = Object.keys(JSON.parse(readFileSync(`${root}package.json`, 'utf8')).scripts);

test('CLAUDE.md and package.json scripts agree', () => {
  const p = checkCommands(claude, scripts);
  assert.deepEqual(p, [], p.join('\n'));
});

test('CLAUDE.md keeps its safety lines', () => {
  const p = checkSafety(claude);
  assert.deepEqual(p, [], p.join('\n'));
});

test('planted: a CLAUDE.md naming a missing script fails', () => {
  assert.equal(checkCommands('Run `npm run ghost`.', ['build']).length > 0, true);
});

test('planted: a package.json script CLAUDE.md never mentions fails', () => {
  assert.equal(checkCommands('Run `npm run build`.', ['build', 'extra']).length, 1);
});

test('planted: pushing, live Lighthouse and a lost privacy path fail', () => {
  const ok = 'src/content/legal/privacy.html must stay at exactly that path';
  assert.equal(checkSafety(`Then git push origin main.\n${ok}`).length, 1);
  assert.equal(checkSafety(`Run lighthouse on https://example.com\n${ok}`).length, 1);
  assert.equal(checkSafety('nothing here').length, 1);
});
