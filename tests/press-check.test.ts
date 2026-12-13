// The zip reader (src/lib/zip.ts) and the press kit check (src/lib/press-check.ts). Synthetic bytes only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readZip, zip } from '../src/lib/zip.ts';
import { checkPressKit, README_PATH } from '../src/lib/press-check.ts';

const text = (s: string) => new TextEncoder().encode(s);
const EMAIL = 'press@example.test';
const README = [
  'Healm press kit',
  '',
  'Healm gives health information, not diagnosis or treatment.',
  `Press questions: ${EMAIL}`,
  '',
].join('\n');

test('readZip round-trips zip()', () => {
  const entries = [
    { name: 'a/one.bin', data: new Uint8Array([1, 2, 3, 250]) },
    { name: 'a/two.txt', data: text('héllo') },
    { name: 'empty', data: new Uint8Array() },
  ];
  assert.deepEqual(readZip(zip(entries)), entries);
});

test('readZip rejects a bad signature', () => {
  const bytes = zip([{ name: 'a', data: text('x') }]);
  assert.throws(() => readZip(new Uint8Array(40)), /not a zip/);
  const bad = bytes.slice();
  new DataView(bad.buffer).setUint32(bad.length - 22 - 46 - 1, 0, true); // inside the central header
  assert.throws(() => readZip(bad), Error);
  const noSig = bytes.slice();
  noSig[0] = 0;
  assert.throws(() => readZip(noSig), /signature/);
});

test('readZip rejects a flipped data byte', () => {
  const bytes = zip([{ name: 'a', data: text('hello') }]);
  bytes[30 + 1] ^= 0xff; // first data byte, after the 30-byte header and 1-byte name
  assert.throws(() => readZip(bytes), /CRC/);
});

test('readZip rejects a compressed entry', () => {
  const bytes = zip([{ name: 'a', data: text('hello') }]);
  const central = 30 + 1 + 5;
  new DataView(bytes.buffer).setUint16(central + 10, 8, true);
  assert.throws(() => readZip(bytes), /compression method 8/);
});

const files: [string, Uint8Array][] = [
  ['healm-press-kit/icon.png', new Uint8Array([1, 2, 3])],
  ['healm-press-kit/logo/l.svg', text('<svg/>')],
];
const kit = (readme: string | null = README, over: { name: string; data: Uint8Array }[] = files.map(([name, data]) => ({ name, data }))) => [
  ...(readme === null ? [] : [{ name: README_PATH, data: text(readme) }]),
  ...over,
];
const rules = (entries: ReturnType<typeof kit>, email = EMAIL) =>
  checkPressKit(entries, { files, email }).map((p) => p.rule);

test('a clean kit passes', () => {
  assert.deepEqual(rules(kit()), []);
});

test('missing-file, changed-file, extra-file', () => {
  assert.deepEqual(rules(kit(README, [{ name: files[0]![0], data: files[0]![1] }])), ['missing-file']);
  assert.deepEqual(
    rules(kit(README, [{ name: files[0]![0], data: new Uint8Array([9]) }, { name: files[1]![0], data: files[1]![1] }])),
    ['changed-file'],
  );
  assert.deepEqual(rules([...kit(), { name: 'healm-press-kit/other.txt', data: text('x') }]), ['extra-file']);
});

test('readme and safety-line', () => {
  assert.deepEqual(rules(kit(null)), ['readme']);
  assert.deepEqual(rules(kit(`Healm press kit\nPress questions: ${EMAIL}\n`)), ['safety-line']);
});

test('medical-claim and social-proof', () => {
  assert.deepEqual(rules(kit(`${README}\nHealm cures acne.\n`)), ['medical-claim']);
  assert.deepEqual(rules(kit(`${README}\nLoved by thousands.\n`)), ['social-proof']);
  // negated: not a claim
  assert.deepEqual(rules(kit(`${README}\nHealm does not diagnose, treat, or cure.\n`)), []);
});

test('price', () => {
  assert.deepEqual(rules(kit(`${README}\nOnly $5 a month.\n`)), ['price']);
  assert.deepEqual(rules(kit(`${README}\nOnly ₹400.\n`)), ['price']);
  assert.deepEqual(rules(kit(`${README}\nOnly 10 USD.\n`)), ['price']);
});

test('wellness', () => {
  assert.deepEqual(rules(kit(`${README}\nAn abnormal reading.\n`)), ['wellness']);
  assert.deepEqual(rules(kit(`${README}\nYou have a thing.\n`)), ['wellness']);
  assert.deepEqual(rules(kit(`${README}\nYou’re sick.\n`)), ['wellness']);
});

test('contact', () => {
  assert.deepEqual(rules(kit(`${README}\nAlso write to other@example.test\n`)), ['contact']);
  assert.deepEqual(rules(kit(), 'different@example.test'), ['contact']);
});
