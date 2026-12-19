// Sample answers keep their promises: labelled, 911 beside breathing and chest pain, nothing sent anywhere, no
// prices, and triage in the app's "Ask again if" wording. Each rule reads source text and returns a list of
// problems; it is run on the real files and on a short string that breaks it.
//
// Until homepage v4 these rules read the "Try a question" chapter (TryChapter.astro, src/scripts/try.ts), which v4
// took off the home page. They now read the home page's own sections: every src/components/home/*.astro, where any
// samples array keeps the same promises and no section's script sends anything, and the built home page, where a
// section that mentions chest pain or trouble breathing also says 911.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { decodeEntities } from '../src/lib/words.ts';

const homeDir = new URL('../src/components/home/', import.meta.url);
const sections = (existsSync(homeDir) ? readdirSync(homeDir).filter((f) => f.endsWith('.astro')).sort() : []).map(
  (f) => [f, readFileSync(new URL(f, homeDir), 'utf8')] as const,
);
/** The code of a component's <script> blocks (not JSON-LD). */
const scriptsOf = (astro: string) =>
  [...astro.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)].filter(([, a]) => !/ld\+json/.test(a!)).map((m) => m[2]).join('\n');
const withSamples = sections.filter(([, s]) => s.includes('const samples = ['));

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

// Symptoms that call for 911 when a section names them.
const SYMPTOM = /chest pain|trouble breathing|hard to breathe|short(?:ness)? of breath|can(?:no|['’])t breathe/i;

/** Each data-home section of a built page that names a symptom without saying 911. */
function sectionEmergencyLine(html: string): string[] {
  const page = html.replace(/<!--[\s\S]*?-->|<(script|style|template)\b[\s\S]*?<\/\1>/gi, '');
  const end = page.search(/<\/main\s*>/i);
  const main = end < 0 ? page : page.slice(0, end);
  const roots = [...main.matchAll(/<[a-zA-Z][^>]*\sdata-home="([^"]+)"[^>]*>/g)];
  return roots.flatMap((r, i) => {
    const words = decodeEntities(main.slice(r.index, roots[i + 1]?.index ?? main.length).replace(/<[^>]*>/g, ' '));
    return SYMPTOM.test(words) && !words.includes('911') ? [`${r[1]} names ${SYMPTOM.exec(words)![0]} without "911"`] : [];
  });
}

test('the rules read the home sections', () => {
  // A wrong path would read nothing and pass every rule below.
  assert.ok(sections.length >= 10, `found ${sections.length} components in src/components/home/`);
});

test('labelled: every sample on the home page prints the sample label', () => {
  assert.deepEqual(withSamples.flatMap(([f, s]) => labelled(s).map((p) => `${f}: ${p}`)), []);
});
test('labelled: catches a missing label and an empty array', () => {
  assert.equal(labelled('const samples = [\n];\n{samples.map((s, i) => (<div class="try-panel"></div>))}').length, 2);
});

test('emergency line: breathing and chest pain come with 911', () => {
  assert.deepEqual(withSamples.flatMap(([f, s]) => emergencyLine(s).map((p) => `${f}: ${p}`)), []);
});
test('emergency line: catches breathing without 911', () => {
  assert.equal(emergencyLine(sampleOf("    answer: 'Hard to breathe.',\n    more: 'Rest.',")).length, 1);
  assert.equal(emergencyLine(sampleOf("    answer: 'Chest pain.',\n    more: 'Call 911.',")).length, 0);
});

const built = new URL('../dist/index.html', import.meta.url);
test('emergency line: a home section that names chest pain or trouble breathing says 911', () => {
  assert.ok(existsSync(built), 'no dist/index.html: run npm run build first');
  assert.deepEqual(sectionEmergencyLine(readFileSync(built, 'utf8')), []);
});
test('emergency line: catches a section that names a symptom without 911', () => {
  const page = (a: string, b: string) =>
    `<main id="main"><section data-home="SickWarningStory"><p>${a}</p></section><section data-home="FaqWaitlist"><p>${b}</p></section></main>`;
  assert.deepEqual(sectionEmergencyLine(page('If it comes with chest pain, see someone.', 'Call 911 in an emergency.')), [
    'SickWarningStory names chest pain without "911"',
  ]);
  assert.deepEqual(sectionEmergencyLine(page('Trouble breathing? Call 911.', 'Your breathing rate, read overnight.')), []);
});

test('nothing sent: no home section script makes a request', () => {
  assert.deepEqual(sections.flatMap(([f, s]) => nothingSent(scriptsOf(s)).map((p) => `${f}: ${p}`)), []);
});
test('nothing sent: catches a request', () => {
  assert.notEqual(nothingSent("await fetch('/x')").length, 0);
  assert.notEqual(nothingSent("const u = 'https://example.com'").length, 0);
  assert.notEqual(nothingSent('navigator.sendBeacon(u)').length, 0);
  assert.notEqual(nothingSent(scriptsOf("<p>Hi</p><script>\n  fetch('/x');\n</script>")).length, 0);
});

test('no prices: no sample shows an amount', () => {
  assert.deepEqual(withSamples.flatMap(([f, s]) => noPrices(s).map((p) => `${f}: ${p}`)), []);
});
test('no prices: catches amounts', () => {
  assert.equal(noPrices(sampleOf("    answer: 'It costs $5.',")).length, 1);
  assert.equal(noPrices(sampleOf("    answer: 'Pay 300 INR.',")).length, 1);
  assert.equal(noPrices(sampleOf("    answer: 'You logged 85 g.',")).length, 0);
});

test('triage wording: every triage starts with "Ask again if"', () => {
  assert.deepEqual(withSamples.flatMap(([f, s]) => triageWording(s).map((p) => `${f}: ${p}`)), []);
});
test('triage wording: catches other wording and allows null', () => {
  assert.equal(triageWording(sampleOf("    triage: 'See someone.',")).length, 1);
  assert.equal(triageWording(sampleOf('    triage: null,')).length, 0);
});
