// The footnote honesty rules (src/lib/footnotes.ts).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkFootnotes, checkSources } from '../src/lib/footnotes.ts';

const src = [{ name: 'KFF & Co', href: 'https://kff.org/a', rest: ', May 2026.' }];
const mark = (id: string, name = 'KFF &amp; Co') =>
  `<a class="fn-ref" href="#${id}" aria-label="Source 1: ${name}"><sup>1</sup></a>`;
const list = (items: string) => `<ol class="fn-list">${items}</ol>`;
const li = (id: string, href = 'https://kff.org/a', name = 'KFF &amp; Co') =>
  `<li id="${id}"><a href="${href}" rel="noopener">${name}</a>, May 2026.</li>`;
const rules = (html: string) => checkFootnotes(html, src).map((p) => p.rule);

test('a matching page passes', () => {
  assert.deepEqual(checkFootnotes(`<p>x${mark('p-1')}</p>${list(li('p-1'))}`, src), []);
});
test('a mark to a missing id fails', () => {
  assert.ok(rules(`${mark('p-9')}${list(li('p-1'))}`).includes('missing-target'));
});
test('a mark whose name differs from its footnote fails', () => {
  assert.ok(rules(`${mark('p-1', 'Other')}${list(li('p-1'))}`).includes('name-mismatch'));
});
test('a footnote href not in SOURCES fails', () => {
  assert.ok(rules(`${mark('p-1')}${list(li('p-1', 'https://evil.example/'))}`).includes('href-not-in-sources'));
});
test('an orphan footnote fails', () => {
  assert.ok(rules(`${mark('p-1')}${list(li('p-1') + li('p-2'))}`).includes('orphan-footnote'));
});
test('duplicate ids fail', () => {
  assert.ok(rules(`${mark('p-1')}${list(li('p-1') + li('p-1'))}`).includes('duplicate-id'));
});
test('sources: https, name, year and final period', () => {
  assert.deepEqual(checkSources(src), []);
  assert.equal(checkSources([{ ...src[0], href: 'http://kff.org/a' }])[0].rule, 'source-https');
  assert.ok(checkSources([{ ...src[0], rest: ', May.' }]).length > 0);
});
