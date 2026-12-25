import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as siteModule from '../src/lib/site.ts';
import { site } from '../src/lib/site.ts';

const doc = readFileSync(new URL('../docs/GO_LIVE.md', import.meta.url), 'utf8');
const scripts = Object.keys(JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).scripts);

/** Every name the doc uses that does not exist. */
function problems(text: string): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(/npm run ([\w:-]+)/g))
    if (!scripts.includes(m[1])) out.push(`npm run ${m[1]}`);
  for (const m of text.matchAll(/`site\.(\w+)`/g))
    if (!Object.hasOwn(site, m[1])) out.push(`site.${m[1]}`);
  if (/`waitlistReady`/.test(text) && !('waitlistReady' in siteModule)) out.push('waitlistReady');
  return out;
}

/** Every site.waitlistCount key (and the setting itself) the doc does not name in backticks. */
function missingCountNames(text: string): string[] {
  const names = ['site.waitlistCount', ...Object.keys(site.waitlistCount)];
  return names.filter((n) => !text.includes('`' + n + '`'));
}

test('docs/GO_LIVE.md names only real npm scripts and site.ts settings', () => {
  assert.deepEqual(problems(doc), []);
  assert.match(doc, /`site\.waitlistUrl`/);
  assert.match(doc, /`site\.testFlightUrl`/);
  assert.match(doc, /`waitlistReady`/);
});

test('a fake doc with npm run nope and site.nope is reported', () => {
  assert.deepEqual(problems('Run `npm run nope` and set `site.nope`.'), ['npm run nope', 'site.nope']);
});

test('docs/GO_LIVE.md names site.waitlistCount and each of its keys', () => {
  assert.ok(Object.keys(site.waitlistCount).length > 0);
  assert.deepEqual(missingCountNames(doc), []);
});

test('a fake doc missing a waitlistCount name is reported', () => {
  assert.deepEqual(missingCountNames('Set `site.waitlistCount` and `minToShow`.'), ['roundTo']);
});
