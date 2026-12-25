import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { checkLegal, checkLastUpdated, localToday } from '../src/lib/legal.ts';
import { extractPage } from '../src/lib/words.ts';

const page = (file: string, body: string) =>
  `<html><head><link rel="canonical" href="https://x.test/healm-site/${file}"></head><body><p>${body}</p><script>911</script></body></html>`;
const good = () =>
  new Map([
    ['privacy.html', page('privacy.html', 'Healm is not diagnosis or treatment. Call 911.')],
    ['terms.html', page('terms.html', 'Healm does not diagnose, treat, or prescribe. Call 911 or 988.')],
    ['support.html', page('support.html', 'Call or text 988.')],
  ]);

test('a passing set has no problems', () => assert.deepEqual(checkLegal(good()), []));
test('a missing page is flagged', () => {
  const m = good();
  m.delete('terms.html');
  assert.equal(checkLegal(m).length, 1);
});
test('privacy/index.html is not privacy.html', () => {
  const m = good();
  m.set('privacy/index.html', m.get('privacy.html')!);
  m.delete('privacy.html');
  assert.ok(checkLegal(m).some((p) => p.startsWith('privacy.html')));
});
test('missing 911 is flagged', () => {
  const m = good();
  m.set('privacy.html', page('privacy.html', 'Healm is not diagnosis or treatment.'));
  assert.equal(checkLegal(m).length, 1);
});
test('missing 988 on support is flagged', () => {
  const m = good();
  m.set('support.html', page('support.html', 'Hello.'));
  assert.equal(checkLegal(m).length, 1);
});
test('a wrong canonical is flagged', () => {
  const m = good();
  m.set('support.html', page('support.html', '988').replace('support.html"', 'help.html"'));
  assert.equal(checkLegal(m).length, 1);
});
// "Last updated" date on privacy and terms.
const TODAY = { year: 2026, month: 12, day: 25 };
const dated = (line: string) =>
  new Map([
    ['privacy.html', page('privacy.html', `Healm is not diagnosis or treatment. Call 911. ${line}`)],
    ['terms.html', page('terms.html', `Healm does not diagnose, treat, or prescribe. Call 911 or 988. ${line}`)],
    ['support.html', page('support.html', 'Call or text 988.')],
  ]);
const dateProblems = (line: string, today = TODAY) => checkLegal(dated(line), today);

test('a good date passes on both pages, and support needs none', () => {
  assert.deepEqual(dateProblems('Last updated December 23, 2026'), []);
});
test('a page dated today passes, tomorrow does not', () => {
  assert.deepEqual(dateProblems('Last updated December 25, 2026'), []);
  assert.equal(dateProblems('Last updated December 26, 2026').length, 2);
});
test('a missing Last updated line is flagged on privacy and terms', () => {
  const p = checkLegal(good(), TODAY);
  assert.equal(p.length, 2);
  assert.ok(p.every((x) => /^(privacy|terms)\.html: missing/.test(x)));
});
test('two Last updated lines are flagged', () => {
  const p = dateProblems('Last updated December 23, 2026. Last updated December 24, 2026');
  assert.equal(p.length, 2);
  assert.ok(p[0].startsWith('privacy.html: has 2'));
});
test('February 30 is not a real date', () => {
  const p = dateProblems('Last updated February 30, 2026');
  assert.equal(p.length, 2);
  assert.ok(p[0].includes('not a real calendar date'));
});
test('a leap day is only real in a leap year', () => {
  assert.deepEqual(dateProblems('Last updated February 29, 2028', { year: 2028, month: 3, day: 1 }), []);
  assert.equal(dateProblems('Last updated February 29, 2027', { year: 2028, month: 3, day: 1 }).length, 2);
});
test('a future date is flagged', () => {
  const p = dateProblems('Last updated January 1, 2027');
  assert.equal(p.length, 2);
  assert.ok(p[0].includes('in the future'));
});
test('only the calendar date counts, not the time', () => {
  assert.deepEqual(localToday(new Date(2026, 11, 25, 23, 59)), TODAY);
  assert.deepEqual(localToday(new Date(2026, 11, 25, 0, 0)), TODAY);
});
test('a lowercase month, an abbreviation or another format is flagged', () => {
  for (const line of [
    'Last updated december 23, 2026',
    'Last updated Dec 23, 2026',
    'Last updated Dec. 23, 2026',
    'Last updated 23 December 2026',
    'Last updated 2026-12-23',
    'Last updated December 23 2026',
    'Last updated December 05, 2026',
    'Last updated',
  ]) {
    assert.equal(dateProblems(line).length, 2, line);
  }
});
test('a date before 2026-01-01 is flagged', () => {
  const p = dateProblems('Last updated December 31, 2025');
  assert.equal(p.length, 2);
  assert.ok(p[0].includes('before 2026-01-01'));
  assert.deepEqual(dateProblems('Last updated January 1, 2026'), []);
});
test('checkLastUpdated reads the text it is given and names the file', () => {
  assert.deepEqual(checkLastUpdated('privacy.html', 'x Last updated June 3, 2026 y', TODAY), []);
  assert.ok(checkLastUpdated('terms.html', 'nothing', TODAY)[0].startsWith('terms.html:'));
});
test("today's built privacy and terms pages have a valid Last updated date", () => {
  // Fixed "today" (2026-12-25 or later) so this never flakes; npm test's pretest builds dist/.
  for (const f of ['privacy.html', 'terms.html']) {
    const text = extractPage(readFileSync(`dist/${f}`, 'utf8')).text;
    assert.deepEqual(checkLastUpdated(f, text, TODAY), [], f);
  }
});

test('privacy source stays in place and is rendered', () => {
  assert.ok(existsSync('src/content/legal/privacy.html'));
  assert.ok(readFileSync('src/pages/privacy.astro', 'utf8').includes("'@/content/legal/privacy.html?raw'"));
});
