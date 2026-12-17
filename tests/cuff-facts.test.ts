// After-build check: every Cuff model and size on a built page matches the locked Cuff facts. Run npm run build first.
// Checks the visible text and the JSON-LD of every built HTML page in dist/: a Cuff model followed by a millimetre
// size (within 40 characters) must match the locked pair, no other Cuff model name may appear, and any "Healm Cuff"
// sentence that states a size must use one of the locked sizes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

// The locked Cuff facts. Source: the Healm plan and PLATFORM.md 4.9 (the app repo). Change them there first.
const CUFF_FACTS: Record<string, number> = { Slim: 4, Pro: 6, Max: 8 };

const DIST = join(import.meta.dirname, '..', 'dist');
const MODELS = Object.keys(CUFF_FACTS).map((m) => m.toLowerCase());
const ALLOWED_SIZES = new Set(Object.values(CUFF_FACTS));
const SIZE = String.raw`(\d+(?:\.\d+)?)\s*(?:mm|millimet(?:re|er)s?)\b`;

function walk(dir: string, rel = ''): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const r = rel ? `${rel}/${e.name}` : e.name;
    return e.isDirectory() ? walk(join(dir, e.name), r) : [r];
  });
}

function decode(s: string): string {
  return s
    .replace(/&nbsp;/gi, ' ')
    .replace(/&#(?:x27|39);/gi, "'")
    .replace(/&quot;/gi, '"')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&amp;/gi, '&');
}

// The text a reader sees (tags, scripts and styles removed), then the JSON-LD blocks, each checked on its own.
export function textsOf(html: string): string[] {
  const jsonld = [...html.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1]);
  // Block tags become line breaks (so a heading never runs into the next paragraph); inline tags join their text.
  const visible = html
    .replace(/<script\b[\s\S]*?<\/script>/gi, '\n')
    .replace(/<style\b[\s\S]*?<\/style>/gi, '\n')
    .replace(/<\/?(?:p|div|li|ul|ol|h[1-6]|section|article|header|footer|main|nav|tr|td|th|table|br|dt|dd|figcaption|blockquote|summary|details|button|label|option|title)\b[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, '');
  return [decode(visible), ...jsonld.map(decode)];
}

// Returns one message per problem on the page. Zero mentions give zero problems.
export function checkText(page: string, text: string): string[] {
  const problems: string[] = [];

  // A known model, then a size within 40 characters after it. The size is read in a lookahead, so it is not consumed.
  const pair = new RegExp(String.raw`\bcuff\s+(${MODELS.join('|')})\b(?=[\s\S]{0,40}?${SIZE})`, 'gi');
  for (const m of text.matchAll(pair)) {
    const name = m[1][0].toUpperCase() + m[1].slice(1).toLowerCase();
    const size = m.index !== undefined ? Number(new RegExp(String.raw`[\s\S]{0,40}?${SIZE}`, 'i').exec(text.slice(m.index + m[0].length))?.[1]) : NaN;
    if (size !== CUFF_FACTS[name]) {
      problems.push(`${page}: Cuff ${name} states ${size} mm, locked is ${CUFF_FACTS[name]} mm ("${text.slice(m.index ?? 0, (m.index ?? 0) + 80).trim()}")`);
    }
  }

  // Any other Cuff model name: a capitalised word after "Cuff" on the same line that is not a locked model (Cuff Mini, Cuff Ultra).
  for (const m of text.matchAll(/\bcuff[ \t]+([A-Za-z][A-Za-z-]*)/gi)) {
    const word = m[1];
    if (/^[A-Z]/.test(word) && !MODELS.includes(word.toLowerCase()) && word.toLowerCase() !== 'cuff') {
      problems.push(`${page}: unknown Cuff model "Cuff ${word}" (locked models: ${Object.keys(CUFF_FACTS).join(', ')})`);
    }
  }

  // Any sentence about the Healm Cuff that states a size must use a locked size.
  for (const sentence of text.split(/(?<=[.!?])\s+|\n+/)) {
    if (!/\bhealm\s+cuff\b/i.test(sentence)) continue;
    for (const m of sentence.matchAll(new RegExp(SIZE, 'gi'))) {
      if (!ALLOWED_SIZES.has(Number(m[1]))) {
        problems.push(`${page}: Healm Cuff sentence states ${m[1]} mm, allowed sizes are ${[...ALLOWED_SIZES].join(', ')} mm ("${sentence.trim().slice(0, 80)}")`);
      }
    }
  }
  return problems;
}

export function checkPage(page: string, html: string): string[] {
  return textsOf(html).flatMap((t) => checkText(page, t));
}

test('every Cuff model and size on a built page matches the locked Cuff facts', () => {
  assert.ok(existsSync(DIST), 'dist/ missing: run npm run build first');
  const pages = walk(DIST).filter((f) => f.endsWith('.html'));
  assert.ok(pages.length > 0, 'no HTML pages found in dist/');
  const problems = pages.flatMap((page) => checkPage(page, readFileSync(join(DIST, page), 'utf8')));
  assert.deepEqual(problems, []);
});

test('a wrong Cuff size fails, in visible text and in JSON-LD', () => {
  const visible = checkPage('index.html', '<p>The Cuff Slim is 6 mm around.</p>');
  assert.equal(visible.length, 1);
  assert.match(visible[0], /Cuff Slim states 6 mm, locked is 4 mm/);

  const jsonld = checkPage(
    'index.html',
    '<script type="application/ld+json">{"name":"Cuff Max","description":"8 millimeters, 5 mm"}</script>',
  );
  assert.equal(jsonld.length, 0, 'Cuff Max 8 millimeters is correct, and 5 mm is not near it');
  const wrongJsonld = checkPage('index.html', '<script type="application/ld+json">{"name":"Cuff Pro 8 mm"}</script>');
  assert.match(wrongJsonld.join('\n'), /Cuff Pro states 8 mm, locked is 6 mm/);
});

test('an unknown Cuff model name fails', () => {
  const problems = checkPage('index.html', '<p>Meet the Cuff Mini, our smallest band.</p>');
  assert.equal(problems.length, 1);
  assert.match(problems[0], /unknown Cuff model "Cuff Mini"/);
  assert.match(checkPage('index.html', '<p>Cuff Ultra is coming.</p>').join('\n'), /"Cuff Ultra"/);
});

test('a Healm Cuff sentence with a size outside 4, 6 and 8 mm fails', () => {
  const problems = checkPage('index.html', '<p>The Healm Cuff is 5 mm wide and sits on your arm.</p>');
  assert.equal(problems.length, 1);
  assert.match(problems[0], /Healm Cuff sentence states 5 mm, allowed sizes are 4, 6, 8 mm/);
});

test('correct Cuff models, sizes and Healm Cuff sentences pass', () => {
  const html = `
    <h1>Healm Cuff</h1>
    <p>Cuff Slim is 4 mm. Cuff Pro is 6 millimeters, and Cuff Max is 8 millimetre.</p>
    <p>The Healm Cuff comes in 4 mm, 6 mm or 8 mm sizes.</p>
    <p>The cuff on your arm sends a scan. Healm Cuff is coming later.</p>
    <script type="application/ld+json">{"@type":"Product","name":"Cuff Pro","description":"Cuff Pro, 6 mm"}</script>`;
  assert.deepEqual(checkPage('index.html', html), []);
});
