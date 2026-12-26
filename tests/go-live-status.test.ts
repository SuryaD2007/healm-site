import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  goLiveStatus,
  formatRow,
  requiredMissing,
  type GoLiveRow,
  type GoLiveSettings,
  type GoLiveState,
} from '../src/lib/go-live-status.ts';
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

// Made-up rows: everything set, but for the states given.
const madeRows = (states: Record<string, GoLiveState> = {}): GoLiveRow[] =>
  ['waitlistUrl', 'waitlistReady', 'testFlightUrl', 'appStoreId', 'waitlistCount.minToShow', 'waitlistCount.roundTo'].map(
    (name) => ({ name, state: states[name] ?? 'set' }),
  );
const run = (...args: string[]) => spawnSync(process.execPath, [script, ...args], { encoding: 'utf8' });

test('requiredMissing: the waitlist group needs its URL and ready flag set', () => {
  assert.deepEqual(requiredMissing(madeRows(), 'waitlist'), []);
  for (const name of ['waitlistUrl', 'waitlistReady'])
    for (const state of ['unset', 'invalid'] as const)
      assert.deepEqual(requiredMissing(madeRows({ [name]: state }), 'waitlist'), [name]);
  assert.deepEqual(requiredMissing(madeRows({ testFlightUrl: 'invalid', appStoreId: 'unset' }), 'waitlist'), []);
});

test('requiredMissing: the count settings matter only when invalid', () => {
  for (const name of ['waitlistCount.minToShow', 'waitlistCount.roundTo']) {
    assert.deepEqual(requiredMissing(madeRows({ [name]: 'unset' }), 'waitlist'), []);
    assert.deepEqual(requiredMissing(madeRows({ [name]: 'invalid' }), 'waitlist'), [name]);
  }
});

test('requiredMissing: the testflight group needs only testFlightUrl', () => {
  assert.deepEqual(requiredMissing(madeRows({ waitlistUrl: 'unset', 'waitlistCount.roundTo': 'invalid' }), 'testflight'), []);
  for (const state of ['unset', 'invalid'] as const)
    assert.deepEqual(requiredMissing(madeRows({ testFlightUrl: state }), 'testflight'), ['testFlightUrl']);
});

test('requiredMissing: a required setting with no row counts as missing', () => {
  assert.deepEqual(requiredMissing([], 'waitlist'), ['waitlistUrl', 'waitlistReady']);
  assert.deepEqual(requiredMissing([], 'testflight'), ['testFlightUrl']);
});

test('requiredMissing: an unknown group is null, never an empty list', () => {
  for (const group of ['nope', '', 'constructor', undefined]) assert.equal(requiredMissing(madeRows(), group), null);
});

test('the script with --require prints the same lines and exits 1 while a setting is missing', () => {
  const rows = goLiveStatus(site, waitlistReady);
  const plain = run();
  assert.equal(plain.status, 0);
  for (const group of ['waitlist', 'testflight']) {
    const r = run('--require', group);
    // 1 today; follows site.ts by itself once the owner sets the values.
    assert.equal(r.status, requiredMissing(rows, group)!.length ? 1 : 0, group);
    assert.equal(r.stdout, plain.stdout);
    assert.equal(r.stderr, '');
    assert.ok(!r.stdout.includes('?') && !r.stdout.includes('#'));
  }
});

test('a wrong --require prints one usage line, never the value, and exits 2', () => {
  for (const args of [['--require', 'SECRETQ'], ['--require'], ['--require=waitlist'], ['--require', 'waitlist', 'SECRETQ']]) {
    const r = run(...args);
    assert.equal(r.status, 2, args.join(' '));
    assert.equal(r.stdout, '');
    assert.match(r.stderr, /^Usage: [^\n]+\n$/);
    assert.ok(!/SECRETQ|[?#]/.test(r.stderr));
  }
});

test('a query string or hash never shows in what --require returns or prints', () => {
  const tail = '?token=SECRETQ#SECRETH';
  const urls = [
    ['https://abc.example/f', 'https://testflight.apple.com/join/AbCd1234'],
    ['http://abc.example/f', 'http://testflight.apple.com/join/AbCd1234'],
    ['not a url', 'not a url'],
  ];
  for (const [waitlistUrl, testFlightUrl] of urls) {
    const rows = goLiveStatus({ ...base, waitlistUrl: waitlistUrl + tail, testFlightUrl: testFlightUrl + tail }, true);
    const missing = ['waitlist', 'testflight'].map((g) => requiredMissing(rows, g));
    assert.deepEqual(missing[1], ['testFlightUrl']);
    const out = JSON.stringify(rows) + JSON.stringify(missing) + rows.map(formatRow).join('\n');
    assert.ok(!/SECRETQ|SECRETH|token=/.test(out));
  }
});
