import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { goLiveStatus, formatRow, type GoLiveSettings } from '../src/lib/go-live-status.ts';
import { site, waitlistReady } from '../src/lib/site.ts';

const doc = readFileSync(new URL('../docs/GO_LIVE.md', import.meta.url), 'utf8');
const script = fileURLToPath(new URL('../scripts/go-live-status.mjs', import.meta.url));

const base: GoLiveSettings = {
  waitlistUrl: 'https://abc.supabase.co/functions/v1/web-waitlist',
  testFlightUrl: 'https://testflight.apple.com/join/AbCd1234',
  appStoreId: '1234567890',
  waitlistCount: { minToShow: 100, roundTo: 50 },
};
const rowFor = (s: GoLiveSettings, name: string) => goLiveStatus(s, true).find((r) => r.name === name)!;

/** The settings the doc names: backticked site.X (waitlistCount as its keys) and waitlistReady. */
function docNames(text: string): string[] {
  const names = new Set<string>();
  for (const m of text.matchAll(/`site\.(\w+)`/g)) {
    if (m[1] === 'waitlistCount') for (const k of Object.keys(site.waitlistCount)) names.add(`waitlistCount.${k}`);
    else names.add(m[1]);
  }
  if (/`waitlistReady`/.test(text)) names.add('waitlistReady');
  return [...names];
}

test('every setting GO_LIVE.md names has a row', () => {
  const rows = goLiveStatus(site, waitlistReady).map((r) => r.name);
  const names = docNames(doc);
  assert.ok(names.length >= 6);
  for (const n of names) assert.ok(rows.includes(n), `no row for ${n}`);
});

test('a doc naming an unknown setting is caught', () => {
  const rows = goLiveStatus(site, waitlistReady).map((r) => r.name);
  assert.ok(docNames('Set `site.newThing`.').some((n) => !rows.includes(n)));
});

test('all set', () => {
  for (const r of goLiveStatus(base, true)) assert.deepEqual(r, { name: r.name, state: 'set' });
});

test('unset values', () => {
  const s: GoLiveSettings = { waitlistUrl: null, testFlightUrl: null, appStoreId: null, waitlistCount: { minToShow: null, roundTo: null } };
  for (const r of goLiveStatus(s, false)) assert.deepEqual(r, { name: r.name, state: 'unset' });
  assert.equal(rowFor({ ...base, waitlistUrl: '' }, 'waitlistUrl').state, 'unset');
  assert.equal(rowFor({ ...base, waitlistUrl: 'https://REPLACE-WITH-X.supabase.co/x' }, 'waitlistUrl').state, 'unset');
});

test('invalid values have a one-line reason that never echoes the value', () => {
  const cases: [Partial<GoLiveSettings>, string, string][] = [
    [{ waitlistUrl: 'not a url secretvalue' }, 'waitlistUrl', 'secretvalue'],
    [{ waitlistUrl: 'http://abc.example/x' }, 'waitlistUrl', 'abc.example'],
    [{ testFlightUrl: 'https://testflight.apple.com/join/short' }, 'testFlightUrl', 'short'],
    [{ appStoreId: 'id12x' }, 'appStoreId', 'id12x'],
    [{ waitlistCount: { minToShow: 0, roundTo: 5 } }, 'waitlistCount.minToShow', '0'],
    [{ waitlistCount: { minToShow: 5, roundTo: 2.5 } }, 'waitlistCount.roundTo', '2.5'],
  ];
  for (const [patch, name, raw] of cases) {
    const r = rowFor({ ...base, ...patch }, name);
    assert.equal(r.state, 'invalid', name);
    assert.ok(r.reason && !r.reason.includes('\n'));
    assert.ok(!r.reason.includes(raw), `${name} reason echoes ${raw}`);
  }
  assert.equal(rowFor({ ...base, waitlistUrl: 'http://x.example/' }, 'waitlistUrl').reason, 'the waitlist URL must be https');
});

test('a query string or hash never shows in any row', () => {
  const s = {
    ...base,
    waitlistUrl: 'https://abc.example/f?token=SECRETQ#SECRETH',
    testFlightUrl: 'https://testflight.apple.com/join/AbCd1234?k=SECRETQ#SECRETH',
  };
  const out = goLiveStatus(s, true).map(formatRow).join('\n') + JSON.stringify(goLiveStatus(s, true));
  assert.ok(!/SECRETQ|SECRETH|token=|\?k=/.test(out));
});

test('the script exits 0 and prints one line per row', () => {
  const out = execFileSync(process.execPath, [script], { encoding: 'utf8' });
  const lines = out.trim().split('\n');
  const rows = goLiveStatus(site, waitlistReady);
  assert.equal(lines.length, rows.length);
  assert.deepEqual(lines, rows.map(formatRow));
  assert.ok(!out.includes('?') && !out.includes('#'));
});
