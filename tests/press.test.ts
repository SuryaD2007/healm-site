// Step 5's data and the press kit's zip (src/lib/zip.ts, src/lib/sources.ts, src/lib/faqs.ts).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { crc32, zip } from '../src/lib/zip.ts';
import { SOURCES } from '../src/lib/sources.ts';
import { faqs } from '../src/lib/faqs.ts';

const text = (s: string) => new TextEncoder().encode(s);

test('crc32 matches the standard check value', () => {
  assert.equal(crc32(text('123456789')), 0xcbf43926);
  assert.equal(crc32(new Uint8Array()), 0);
});

test('a zip lists every file with its name, size and CRC', () => {
  const files = [
    { name: 'README.txt', data: text('Healm press kit') },
    { name: 'screens/healm-today-light.png', data: new Uint8Array([137, 80, 78, 71, 0, 1, 2, 3]) },
  ];
  const bytes = zip(files);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  // End of central directory: the last 22 bytes.
  const end = bytes.length - 22;
  assert.equal(view.getUint32(end, true), 0x06054b50);
  assert.equal(view.getUint16(end + 10, true), 2);
  let at = view.getUint32(end + 16, true);
  for (const f of files) {
    assert.equal(view.getUint32(at, true), 0x02014b50);
    assert.equal(view.getUint32(at + 16, true), crc32(f.data));
    assert.equal(view.getUint32(at + 24, true), f.data.length);
    const nameLength = view.getUint16(at + 28, true);
    assert.equal(new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + nameLength)), f.name);
    at += 46 + nameLength;
  }
});

test('a zip opens with unzip', (t) => {
  try {
    execFileSync('unzip', ['-v'], { stdio: 'ignore' });
  } catch {
    t.skip('unzip is not installed');
    return;
  }
  const dir = mkdtempSync(`${tmpdir()}/healm-zip-`);
  writeFileSync(`${dir}/kit.zip`, zip([{ name: 'a.txt', data: text('hello') }, { name: 'b/c.txt', data: text('world') }]));
  const out = execFileSync('unzip', ['-t', `${dir}/kit.zip`]).toString();
  assert.match(out, /No errors detected/);
});

test('every source is linked over https and named', () => {
  for (const [id, s] of Object.entries(SOURCES)) {
    assert.match(s.href, /^https:\/\//, id);
    assert.ok(s.name.length > 3, id);
    assert.match(s.rest, /\.$/, `${id} ends with a full stop`);
  }
});

// Homepage v4 (Task 11) asks nine questions, not v3's twelve; tests/support-faq.test.ts holds their words.
test('the home page questions are each asked once and make no claim', () => {
  assert.equal(faqs.length, 9);
  assert.equal(new Set(faqs.map((f) => f.q)).size, faqs.length);
  for (const f of faqs) assert.doesNotMatch(f.a, /\b(diagnoses|cures|treats)\b/i, f.q);
});
