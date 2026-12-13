// The "Try a question" samples keep their promises: labelled, 911 beside breathing and chest pain, nothing
// sent anywhere, no prices, and triage in the app's "Ask again if" wording. Each rule reads source text and
// returns a list of problems; it is run on the real files and on a short string that breaks it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const chapter = readFileSync(new URL('../src/components/chapters/TryChapter.astro', import.meta.url), 'utf8');
const script = readFileSync(new URL('../src/scripts/try.ts', import.meta.url), 'utf8');

const LABEL = 'Sample answer, not medical advice';

type Sample = { answer: string; more: string; triage: string | null; strings: string[] };

/** The samples array's entries, each with its quoted strings and the fields the rules read. */
function parseSamples(source: string): Sample[] {
  const start = source.indexOf('const samples = [');
  if (start === -1) return [];
  const end = source.indexOf('\n];', start);
  const body = source.slice(start + 'const samples = ['.length, end === -1 ? undefined : end);
  const chunks = body.split(/\n {2}\{\n/).slice(1);
  const str = /'((?:[^'\\]|\\.)*)'/g;
  return chunks.map((text) => {
    const field = (name: string) => new RegExp(`${name}:\\s*'((?:[^'\\\\]|\\\\.)*)'`).exec(text)?.[1] ?? '';
    return {
      answer: field('answer'),
      more: field('more'),
      triage: new RegExp(`triage:\\s*'((?:[^'\\\\]|\\\\.)*)'`).exec(text)?.[1] ?? null,
      strings: [...text.matchAll(str)].map((m) => m[1]),
    };
  });
}

function labelled(source: string): string[] {
  const problems: string[] = [];
  if (parseSamples(source).length < 1) problems.push('the samples array has no entries');
  // The map that makes the panels: from the "samples.map(" just before class="try-panel" to the next "))}".
  const mark = source.indexOf('class="try-panel"');
  const at = mark === -1 ? -1 : source.lastIndexOf('samples.map(', mark);
  const panel = at === -1 ? '' : source.slice(at, source.indexOf('))}', mark));
  if (!panel.includes(LABEL)) problems.push(`the per-sample panel markup does not print "${LABEL}"`);
  return problems;
}

function emergencyLine(source: string): string[] {
  const problems: string[] = [];
  parseSamples(source).forEach((s, i) => {
    if (/breath|chest pain/i.test(`${s.answer} ${s.more}`) && !s.strings.some((x) => x.includes('911'))) {
      problems.push(`sample ${i} mentions breathing or chest pain without "911"`);
    }
  });
  return problems;
}

function nothingSent(code: string): string[] {
  const bad: [string, RegExp][] = [
    ['fetch(', /\bfetch\s*\(/],
    ['XMLHttpRequest', /XMLHttpRequest/],
    ['sendBeacon', /sendBeacon/],
    ['WebSocket', /WebSocket/],
    ['EventSource', /EventSource/],
    ['import( of a URL', /import\s*\(\s*[`'"]https?:/],
    ['an http(s):// string', /https?:\/\//],
  ];
  return bad.filter(([, re]) => re.test(code)).map(([name]) => `try.ts contains ${name}`);
}

function noPrices(source: string): string[] {
  const price = /[$₹]\s?\d|\d\s?(USD|INR)\b/;
  return parseSamples(source).flatMap((s, i) =>
    s.strings.filter((x) => price.test(x)).map((x) => `sample ${i} has a price: "${x}"`),
  );
}

function triageWording(source: string): string[] {
  return parseSamples(source).flatMap((s, i) =>
    s.triage !== null && !s.triage.startsWith('Ask again if')
      ? [`sample ${i} triage does not start with "Ask again if": "${s.triage}"`]
      : [],
  );
}

const sampleOf = (fields: string) => `const samples = [\n  {\n${fields}\n  },\n];\n`;

test('labelled: every sample prints the sample label', () => {
  assert.deepEqual(labelled(chapter), []);
});
test('labelled: catches a missing label and an empty array', () => {
  assert.equal(labelled('const samples = [\n];\n{samples.map((s, i) => (<div class="try-panel"></div>))}').length, 2);
});

test('emergency line: breathing and chest pain come with 911', () => {
  assert.deepEqual(emergencyLine(chapter), []);
});
test('emergency line: catches breathing without 911', () => {
  assert.equal(emergencyLine(sampleOf("    answer: 'Hard to breathe.',\n    more: 'Rest.',")).length, 1);
  assert.equal(emergencyLine(sampleOf("    answer: 'Chest pain.',\n    more: 'Call 911.',")).length, 0);
});

test('nothing sent: try.ts makes no requests', () => {
  assert.deepEqual(nothingSent(script), []);
});
test('nothing sent: catches a request', () => {
  assert.notEqual(nothingSent("await fetch('/x')").length, 0);
  assert.notEqual(nothingSent("const u = 'https://example.com'").length, 0);
  assert.notEqual(nothingSent('navigator.sendBeacon(u)').length, 0);
});

test('no prices: no sample shows an amount', () => {
  assert.deepEqual(noPrices(chapter), []);
});
test('no prices: catches amounts', () => {
  assert.equal(noPrices(sampleOf("    answer: 'It costs $5.',")).length, 1);
  assert.equal(noPrices(sampleOf("    answer: 'Pay 300 INR.',")).length, 1);
  assert.equal(noPrices(sampleOf("    answer: 'You logged 85 g.',")).length, 0);
});

test('triage wording: every triage starts with "Ask again if"', () => {
  assert.deepEqual(triageWording(chapter), []);
});
test('triage wording: catches other wording and allows null', () => {
  assert.equal(triageWording(sampleOf("    triage: 'See someone.',")).length, 1);
  assert.equal(triageWording(sampleOf('    triage: null,')).length, 0);
});
