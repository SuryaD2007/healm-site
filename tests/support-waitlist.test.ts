// The support page's waitlist note: says what the website waitlist keeps and how to leave, in the words of
// privacy.html's waitlist row, with the contact built from site.email (never typed).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../src/pages/support.astro', import.meta.url), 'utf8');

/** Returns the problems with the waitlist note in a support.astro source; empty when it is right. */
export function checkWaitlistNote(src: string): string[] {
  const m = /<p data-waitlist-note>([\s\S]*?)<\/p>/.exec(src);
  if (!m) return ['no <p data-waitlist-note> paragraph'];
  const text = m[1].replace(/\s+/g, ' ');
  const problems: string[] = [];
  if (!text.includes('takes your email only')) problems.push('missing "takes your email only"');
  if (!text.includes('It is never sold or used for ads.')) problems.push('missing "never sold or used for ads"');
  if (!text.includes('Kept until you ask to be removed: email')) problems.push('missing the removal sentence');
  if (!text.includes('Delete everything in the app does not remove it.')) problems.push('missing the app-delete sentence');
  if (!text.includes('href={`mailto:${site.email}`}')) problems.push('no mailto built from site.email');
  if (/[\w.+-]+@[\w-]+\.[\w.]+/.test(text)) problems.push('a typed email address');
  return problems;
}

test('the support page says what the waitlist keeps and how to leave it', () => {
  assert.deepEqual(checkWaitlistNote(source), []);
});

test('the note sits after the TestFlight ternary closes, so it always shows', () => {
  const t = source.indexOf('testFlightLink ? (');
  const i = source.indexOf('<p data-waitlist-note>');
  assert.ok(t !== -1 && i > t, 'note not found after the ternary');
  const close = source.indexOf(')}', t);
  assert.ok(close !== -1 && close < i, 'note must come after the ternary closes');
});

test('self-test: the checker fails without the removal sentence', () => {
  const broken = source.replace(/Kept until you ask to be\s+removed: email/, '');
  assert.notEqual(broken, source);
  assert.ok(checkWaitlistNote(broken).includes('missing the removal sentence'));
});
