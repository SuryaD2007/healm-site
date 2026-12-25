import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkWaitlistForms } from '../src/lib/waitlist-forms-check.ts';

const URL_OK = 'https://REPLACE-WITH-PROJECT-REF.supabase.co/functions/v1/web-waitlist';
const form = (attrs = `data-url="${URL_OK}" data-ready="false"`) =>
  `<healm-waitlist ${attrs}><form novalidate data-form><input type="email" name="email" data-email-input>` +
  `<input type="text" name="website" data-honeypot></form></healm-waitlist>`;
const page = (body: string) => `<main><section id="waitlist">${body}</section></main>`;
const run = (html: string, ready = false) => checkWaitlistForms([{ file: 'p.html', html }], URL_OK, ready);
const rules = (html: string, ready = false) => run(html, ready).map((p) => p.rule);

test('a good page passes', () => {
  assert.deepEqual(run(`<a href="#waitlist">Join</a>${page(form())}`), []);
});

test('a ready waitlist passes when waitlistReady is true', () => {
  assert.deepEqual(run(page(form(`data-url="${URL_OK}" data-ready="true"`)), true), []);
});

test('a data-url other than site.waitlistUrl fails', () => {
  assert.deepEqual(rules(page(form('data-url="https://other.example/x" data-ready="false"'))), ['url']);
  assert.deepEqual(rules(page(form('data-ready="false"'))), ['url']);
});

test('a data-ready that is not true or false fails', () => {
  assert.deepEqual(rules(page(form(`data-url="${URL_OK}" data-ready="yes"`))), ['ready']);
  assert.deepEqual(rules(page(form(`data-url="${URL_OK}"`))), ['ready']);
});

test('a data-ready that disagrees with waitlistReady fails', () => {
  assert.deepEqual(rules(page(form(`data-url="${URL_OK}" data-ready="true"`)), false), ['ready']);
  assert.deepEqual(rules(page(form(`data-url="${URL_OK}" data-ready="false"`)), true), ['ready']);
});

test('a form with an email input outside <healm-waitlist> fails', () => {
  const stray = '<form><input type="email" name="email"></form>';
  assert.deepEqual(rules(page(form() + stray)), ['outside']);
});

test('a form without an email input outside <healm-waitlist> is fine', () => {
  assert.deepEqual(run(page(form() + '<form role="search"><input type="text" name="q"></form>')), []);
});

test('a form action pointing to another host fails', () => {
  const bad = '<form action="https://collect.example.net/join"><input type="text"></form>';
  assert.deepEqual(rules(page(form() + bad)), ['action']);
  assert.deepEqual(rules(page(form() + '<form action="//collect.example.net/join"></form>')), ['action']);
});

test('a form action on the site passes', () => {
  assert.deepEqual(run(page(form() + '<form action="/healm-site/support"><input type="text"></form>')), []);
});

test('a link to #waitlist with no target fails', () => {
  assert.deepEqual(rules(`<a href="#waitlist">Join</a>${form()}`), ['anchor']);
});

test('a link to the home page waitlist from another page is not a same-page link', () => {
  assert.deepEqual(rules(`<a href="/healm-site/#waitlist">Join</a>${form()}`), []);
});

test('markup inside comments and scripts is ignored', () => {
  const html =
    page(form()) + '<!-- <form><input type="email"></form> --><script>"<form><input type=email></form>"</script>';
  assert.deepEqual(run(html), []);
});

test('no waitlist on any page fails once, naming no single file', () => {
  const problems = checkWaitlistForms(
    [{ file: 'a.html', html: '<p>Hi</p>' }, { file: 'b.html', html: '<p>Yo</p>' }],
    URL_OK,
    false,
  );
  assert.deepEqual(problems.map((p) => [p.file, p.rule]), [['(all pages)', 'none']]);
});

test('one page with a waitlist is enough for the others to have none', () => {
  const problems = checkWaitlistForms(
    [{ file: 'a.html', html: '<p>Hi</p>' }, { file: 'b.html', html: page(form()) }],
    URL_OK,
    false,
  );
  assert.deepEqual(problems, []);
});
