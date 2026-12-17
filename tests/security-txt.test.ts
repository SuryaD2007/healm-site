// After-build check: dist/.well-known/security.txt follows RFC 9116 and has not expired.
// The owner renews Expires yearly; this test fails once it is in the past or over 366 days away. Run npm run build first.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { site } from '../src/lib/site.ts';
import { SITE_ROOT } from '../src/lib/head-check.ts';

const FILE = join(import.meta.dirname, '..', 'dist', '.well-known', 'security.txt');
const FIELDS = new Set(['contact', 'expires', 'preferred-languages', 'canonical', 'encryption', 'acknowledgments', 'policy', 'hiring', 'csaf']);

function lines(): string[] {
  assert.ok(existsSync(FILE), 'dist/.well-known/security.txt missing: run npm run build first');
  return readFileSync(FILE, 'utf8').split(/\r?\n/);
}
function values(name: string): string[] {
  return lines().flatMap((l) => {
    const i = l.indexOf(':');
    return i > 0 && l.slice(0, i).trim().toLowerCase() === name ? [l.slice(i + 1).trim()] : [];
  });
}

test('the file exists', () => {
  lines();
});

test('Contact is exactly mailto: plus the site email', () => {
  assert.deepEqual(values('contact'), [`mailto:${site.email}`]);
});

test('Expires parses, is not in the past and is within 366 days', () => {
  const v = values('expires');
  assert.equal(v.length, 1, 'exactly one Expires line');
  const t = Date.parse(v[0]);
  assert.ok(!Number.isNaN(t), `Expires "${v[0]}" does not parse`);
  assert.ok(t > Date.now(), 'Expires is in the past: renew it');
  assert.ok(t - Date.now() <= 366 * 86400000, 'Expires is more than 366 days away');
});

test('Canonical is the site address', () => {
  assert.deepEqual(values('canonical'), [`${SITE_ROOT}.well-known/security.txt`]);
});

test('every line is an allowed field, a comment or blank', () => {
  for (const l of lines()) {
    if (l.trim() === '' || l.startsWith('#')) continue;
    const i = l.indexOf(':');
    assert.ok(i > 0 && FIELDS.has(l.slice(0, i).trim().toLowerCase()), `bad line: ${l}`);
  }
});
