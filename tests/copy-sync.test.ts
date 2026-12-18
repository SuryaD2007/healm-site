// docs/COPY.md must hold the same words the site shows (FAQ and press description).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { faqs } from '../src/lib/faqs.ts';
import { pressDescription } from '../src/lib/press.ts';

const norm = (s: string) =>
  s
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/ /g, ' ')
    .split('\n')
    .map((l) => l.replace(/^\s*\d+\.\s+/, '').replace(/^\s+/, ''))
    .join(' ')
    .replace(/\*\*/g, '')
    .replace(/\s+/g, ' ')
    .trim();

const copy = norm(readFileSync(fileURLToPath(new URL('../docs/COPY.md', import.meta.url)), 'utf8'));

for (const { q, a } of faqs) {
  test(`COPY.md holds FAQ: ${q}`, () => {
    assert.ok(copy.includes(norm(q)), `COPY.md is missing the FAQ question: ${q}`);
    assert.ok(copy.includes(norm(a)), `COPY.md is missing the FAQ answer for: ${q}`);
  });
}

test('COPY.md holds the press description', () => {
  assert.ok(copy.includes(norm(pressDescription)), 'COPY.md is missing the press description');
});
