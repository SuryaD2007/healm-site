// The home FAQ (src/lib/faqs.ts) and the support page (src/pages/support.astro) must say the same thing about
// emergencies, the beta, exporting or deleting data, and the Settings path. Each rule is a pure function that
// returns the problems it finds; each is tested on the real files and on a made-up string that breaks it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MEDICAL_CLAIMS } from '../src/lib/words.ts';

const norm = (s: string): string => s.replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim();
const text = (html: string): string => norm(html.replace(/<[^>]*>/g, ' '));

const faqSource = norm(readFileSync(new URL('../src/lib/faqs.ts', import.meta.url), 'utf8'));
const supportRaw = readFileSync(new URL('../src/pages/support.astro', import.meta.url), 'utf8');
const supportSource = norm(supportRaw);

/** The FAQ answer whose question is `q`. */
function faqAnswer(faq: string, q: string): string {
  const at = faq.indexOf(`q: '${norm(q)}'`);
  if (at === -1) return '';
  const m = /a: '((?:[^'\\]|\\.)*)'/.exec(faq.slice(at));
  return m ? m[1] : '';
}

/** The inner text of the first div with class "callout". */
function callout(page: string): string {
  const m = /<div class="callout">([\s\S]*?)<\/div>/.exec(page);
  return m ? text(m[1]) : '';
}

/** The `a` strings of the support page's questions array. */
function supportAnswers(page: string): string[] {
  const m = /const questions = \[([\s\S]*?)\n\];/.exec(page);
  if (!m) return [];
  return [...m[1].matchAll(/\ba:\s*'((?:[^'\\]|\\.)*)'/g)].map((x) => norm(x[1]));
}

/** The text of the "The beta" section, up to the next h2. */
function betaText(page: string): string {
  const start = /<h2\b[^>]*>\s*The beta\s*<\/h2>/.exec(page);
  if (!start) return '';
  const rest = page.slice(start.index + start[0].length);
  const next = rest.search(/<h2\b/);
  return text(next === -1 ? rest : rest.slice(0, next));
}

/** The answer under the "Can I use it in an emergency?" heading. */
function betaEmergencyAnswer(page: string): string {
  const m = /<h3>\s*Can I use it in an emergency\?\s*<\/h3>\s*<p>([\s\S]*?)<\/p>/.exec(page);
  return m ? text(m[1]) : '';
}

const missing = (where: string, hay: string, needles: string[]): string[] =>
  needles.filter((n) => !hay.includes(n)).map((n) => `${where}: missing "${n}"`);

function emergencyProblems(faq: string, support: string): string[] {
  return [
    ...missing('FAQ emergency answer', faqAnswer(faq, 'What happens in an emergency?'), ['911', '988']),
    ...missing('support callout', callout(support), ['In an emergency, call 911', 'call or text 988']),
  ];
}

function betaEmergencyProblems(support: string): string[] {
  return missing('support beta emergency answer', betaEmergencyAnswer(support), ['call 911']);
}

const EXPORT_SENTENCE = norm(
  'Export everything gives you a zip of your file. Delete everything removes your account from Healm’s server and everything from your phone.',
);
function exportDeleteProblems(faq: string, support: string): string[] {
  return [...missing('FAQ', faq, [EXPORT_SENTENCE]), ...missing('support page', text(support), [EXPORT_SENTENCE])];
}

function settingsPathProblems(faq: string, support: string): string[] {
  const re = /open you, then settings/i;
  return [['FAQ', faq], ['support page', support]].filter(([, s]) => !re.test(s)).map(([w]) => `${w}: no "open You, then Settings"`);
}

function wellnessProblems(page: string): string[] {
  const out: string[] = [];
  const parts = [...supportAnswers(page), betaText(page)];
  if (parts.some((p) => !p)) out.push('could not find the question answers or the beta section');
  for (const p of parts) {
    for (const re of MEDICAL_CLAIMS) {
      for (const m of p.matchAll(new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g'))) {
        out.push(`medical claim "${m[0]}"`);
      }
    }
    if (/\$\s?\d|\bUSD\b|\bINR\b/.test(p)) out.push(`price in "${p.slice(0, 40)}"`);
  }
  return out;
}

test('emergency: FAQ and support callout both name 911 and 988', () => {
  assert.deepEqual(emergencyProblems(faqSource, supportRaw), []);
  const bad = "q: 'What happens in an emergency?', a: 'Call 911.'";
  assert.equal(emergencyProblems(bad, '<div class="callout"><p>Be well.</p></div>').length, 3);
});

test('beta: the emergency answer says call 911', () => {
  assert.deepEqual(betaEmergencyProblems(supportRaw), []);
  const bad = '<h3>Can I use it in an emergency?</h3><p>No.</p>';
  assert.equal(betaEmergencyProblems(bad).length, 1);
});

test('export and delete: the same sentence in both files', () => {
  assert.deepEqual(exportDeleteProblems(faqSource, supportRaw), []);
  assert.equal(exportDeleteProblems('Export everything gives you a zip.', supportRaw).length, 1);
});

test('settings path: both say open You, then Settings', () => {
  assert.deepEqual(settingsPathProblems(faqSource, supportSource), []);
  assert.equal(settingsPathProblems('open You, then Settings', 'Go to the menu').length, 1);
});

test('wellness wording: no medical claims or prices in the support answers', () => {
  assert.deepEqual(wellnessProblems(supportRaw), []);
  const bad = `const questions = [\n  { q: 'x', a: 'Healm can diagnose you. It costs $5.' },\n];\n<h2>The beta</h2><p>Pay 10 USD.</p><h2>Next</h2>`;
  const found = wellnessProblems(bad);
  assert.ok(found.some((p) => p.startsWith('medical claim')), found.join('; '));
  assert.ok(found.filter((p) => p.startsWith('price')).length >= 2, found.join('; '));
});
