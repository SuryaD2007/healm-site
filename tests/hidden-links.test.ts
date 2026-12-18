// No public page links to a noindex page (src/lib/hidden-links.ts). No build needed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkHiddenLinks, hiddenPages } from '../src/lib/hidden-links.ts';

const NOINDEX = '<meta name="robots" content="noindex, nofollow">';
const page = (body: string, head = '') => `<html><head><title>x</title>${head}</head><body>${body}</body></html>`;
const hidden = page('<p>Shared by link.</p>', NOINDEX);
const run = (body: string) =>
  checkHiddenLinks(new Map([['index.html', page(body)], ['investors.html', hidden]]));

test('a public page with no link to a hidden page passes', () => {
  assert.deepEqual(run('<a href="press.html">Press</a><a href="https://example.com/investors.html">x</a>'), []);
});

test('a relative href fails', () => {
  const [f] = run('<a href="investors.html">Investors</a>');
  assert.deepEqual(f, { page: 'index.html', href: 'investors.html', hidden: 'investors.html' });
});

test('a root-relative href with the base path fails', () => {
  assert.equal(run('<a href="/healm-site/investors.html">x</a>').length, 1);
});

test('an href with a hash or a query fails', () => {
  assert.equal(run('<a href="investors.html#top">x</a>').length, 1);
  assert.equal(run('<a href="investors.html?ref=1">x</a>').length, 1);
});

test('an extensionless href fails', () => {
  assert.equal(run('<a href="/healm-site/investors">x</a>').length, 1);
  assert.equal(run('<a href="investors">x</a>').length, 1);
});

test('an <area href> fails', () => {
  assert.equal(run('<map><area href="investors.html"></map>').length, 1);
});

test('a link from a hidden page to another hidden page passes', () => {
  const pages = new Map([['a.html', page('<a href="b.html">b</a>', NOINDEX)], ['b.html', hidden]]);
  assert.deepEqual(checkHiddenLinks(pages), []);
});

test('404.html is never hidden, so it may be linked', () => {
  const pages = new Map([['index.html', page('<a href="404.html">x</a>')], ['404.html', page('', NOINDEX)]]);
  assert.equal(hiddenPages(pages).size, 0);
  assert.deepEqual(checkHiddenLinks(pages), []);
});

test('naming a hidden page in text or a comment is not a link', () => {
  assert.deepEqual(run('<p>See investors.html</p><!-- <a href="investors.html">x</a> -->'), []);
});
