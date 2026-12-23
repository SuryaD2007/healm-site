// The share image (Open Graph and X): src/pages/share-card.astro shows the v4 hero's words, taken from
// src/lib/home-hero.ts so the two can't drift, and public/share/healm.png is 1200 x 630.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { HERO_HEADLINE, HERO_LABEL } from '../src/lib/home-hero.ts';
import { decodeEntities } from '../src/lib/words.ts';

const at = (p: string) => fileURLToPath(new URL(`../${p}`, import.meta.url));
const SOURCE = at('src/pages/share-card.astro');
const BUILT = at('dist/share-card.html');
const PNG = at('public/share/healm.png');

const V3_WORDS = ['Turn your head', 'Healm reads the rest', 'scans your skin, hair and body'];
const sentences = HERO_HEADLINE.split(/(?<=\.)\s+/);

const source = () => readFileSync(SOURCE, 'utf8');
const built = () => {
  assert.ok(existsSync(BUILT), 'dist/share-card.html exists (npm test builds first)');
  return decodeEntities(readFileSync(BUILT, 'utf8'));
};

test('the card takes its headline and label from src/lib/home-hero.ts, not retyped', () => {
  const src = source();
  assert.match(src, /import\s*\{[^}]*\bHERO_HEADLINE\b[^}]*\}\s*from\s*['"]@\/lib\/home-hero(?:\.ts)?['"]/);
  assert.match(src, /import\s*\{[^}]*\bHERO_LABEL\b[^}]*\}\s*from\s*['"]@\/lib\/home-hero(?:\.ts)?['"]/);
  assert.ok(!src.includes(HERO_HEADLINE), 'the headline is not typed in the card');
  assert.ok(!src.includes(HERO_LABEL), 'the label is not typed in the card');
});

test('the built card shows each sentence of the headline and the label', () => {
  const html = built();
  assert.ok(sentences.length >= 2);
  for (const s of sentences) assert.ok(html.includes(s), `built card shows "${s}"`);
  assert.ok(html.includes(HERO_LABEL), 'built card shows the label');
});

test('the card carries none of v3 words', () => {
  const src = source();
  const html = built();
  for (const w of V3_WORDS) {
    assert.ok(!src.includes(w), `source has no "${w}"`);
    assert.ok(!html.includes(w), `built card has no "${w}"`);
  }
});

test('public/share/healm.png is a 1200 x 630 PNG', () => {
  assert.ok(existsSync(PNG), 'public/share/healm.png exists');
  const buf = readFileSync(PNG);
  assert.deepEqual([...buf.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10], 'PNG signature');
  assert.equal(buf.toString('ascii', 12, 16), 'IHDR');
  assert.equal(buf.readUInt32BE(16), 1200, 'width');
  assert.equal(buf.readUInt32BE(20), 630, 'height');
});
