import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { checkLegal } from '../src/lib/legal.ts';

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
test('privacy source stays in place and is rendered', () => {
  assert.ok(existsSync('src/content/legal/privacy.html'));
  assert.ok(readFileSync('src/pages/privacy.astro', 'utf8').includes("'@/content/legal/privacy.html?raw'"));
});
