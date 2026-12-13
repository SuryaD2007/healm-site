// The App Store download rules for the built pages (src/lib/store-check.ts).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkStore } from '../src/lib/store-check.ts';

const run = (html: string, id: string | null) => checkStore([{ file: 'p.html', html }], id).map((p) => p.rule);

test('null id: clean page passes', () => {
  assert.deepEqual(run('<p>Coming to the App Store</p><a href="/waitlist">Join</a>', null), []);
});
test('null id: badge image or link fails', () => {
  assert.ok(run('<img src="/badges/app-store.svg" height="40" alt="x">', null).includes('badge'));
  assert.ok(run('<a href="/healm-site/badges/app-store-black.svg">x</a>', null).includes('badge'));
});
test('null id: download text fails, ignoring case and spacing', () => {
  assert.ok(run('<p>Download on the App Store</p>', null).includes('download-text'));
  assert.ok(run('<p>DOWNLOAD on the   app store</p>', null).includes('download-text'));
  assert.ok(run('<img alt="Download on the App Store" src="/a.png">', null).includes('download-alt'));
});
test('null id: apple links fail', () => {
  assert.ok(run('<a href="https://apps.apple.com/app/id1">x</a>', null).includes('store-link'));
  assert.ok(run('<a href="itms-apps://apps.apple.com/app/id1">x</a>', null).includes('store-link'));
});
test('null id: smart app banner fails', () => {
  assert.ok(run('<meta name="apple-itunes-app" content="app-id=1">', null).includes('smart-banner'));
});
test('set id: good badge and link pass', () => {
  const html = '<a href="https://apps.apple.com/app/id123"><img src="/badges/app-store.svg" height="44" alt="x"></a>';
  assert.deepEqual(run(html, '123'), []);
});
test('set id: short or missing badge height fails', () => {
  assert.ok(run('<img src="/badges/app-store.svg" height="30" alt="x">', '123').includes('badge-height'));
  assert.ok(run('<img src="/badges/app-store.svg" alt="x">', '123').includes('badge-height'));
});
test('set id: link without the id fails', () => {
  assert.ok(run('<a href="https://apps.apple.com/app/id999">x</a>', '123').includes('store-id'));
});
