import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkContact } from '../src/lib/contact-check.ts';

const EMAIL = 'gethealm@gmail.com';
const footer = (inner = EMAIL) => `<footer class="site-footer"><a href="mailto:${EMAIL}">${inner}</a></footer>`;
const run = (html: string) => checkContact([{ file: 'p.html', html }], EMAIL);
const rules = (html: string) => run(html).map((p) => p.rule);

test('a clean page passes, placeholders included', () => {
  const html = `<input placeholder="you@example.com"><p>Try name@example.com</p>${footer()}`;
  assert.deepEqual(run(html), []);
});

test('mailto with another address fails', () => {
  assert.deepEqual(rules(`<a href="mailto:other@gmail.com">x</a>${footer()}`), ['mailto', 'address']);
});

test('mailto with ?subject= passes', () => {
  assert.deepEqual(run(`<a href="mailto:${EMAIL}?subject=Hi%20there">x</a>${footer()}`), []);
});

test('uppercase address passes', () => {
  assert.deepEqual(run(`<a href="MAILTO:GetHealm@Gmail.com">GetHealm@Gmail.com</a>${footer()}`), []);
});

test('a stray address in text, attributes and JSON-LD fails', () => {
  assert.ok(rules(`<p>Mail bob@corp.io</p>${footer()}`).includes('address'));
  assert.ok(rules(`<img alt="bob@corp.io">${footer()}`).includes('address'));
  assert.ok(rules(`<script type="application/ld+json">{"email":"bob@corp.io"}</script>${footer()}`).includes('address'));
});

test('a page whose footer lacks the address fails', () => {
  assert.deepEqual(rules(`<footer class="site-footer"><p>Hi</p></footer>`), ['footer']);
});

test('a page without a footer is not checked for one', () => {
  assert.deepEqual(run('<p>Hello</p>'), []);
});

test('social handles are not email addresses', () => {
  assert.deepEqual(run(`<p>Follow @healm.health and (@healm_app)</p>${footer()}`), []);
});
