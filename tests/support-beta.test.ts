// The support page's beta section: it is there, writes to the site's contact address, and carries no
// TestFlight link of its own (the beta link is set elsewhere). The built page is checked too when it exists.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

const source = readFileSync(new URL('../src/pages/support.astro', import.meta.url), 'utf8');
const built = new URL('../dist/support.html', import.meta.url);

const heading = /<h2\b[^>]*>\s*The beta\s*<\/h2>/;
const testflightLink = /testflight\.apple\.com/i;

/** From the "The beta" heading to the next <h2>. The answers are written there as markup. */
function betaSection(page: string): string {
  const start = heading.exec(page);
  assert.ok(start, 'no "The beta" <h2>');
  const rest = page.slice(start.index + start[0].length);
  const next = rest.search(/<h2\b/);
  assert.notEqual(next, -1, 'no <h2> after "The beta"');
  return rest.slice(0, next);
}

test('support page has the beta section', () => {
  assert.match(source, heading);
});

test('the beta section uses the site contact, not a typed address', () => {
  const section = betaSection(source);
  assert.ok(section.includes('href={`mailto:${site.email}`}'), 'no mailto link built from site.email');
  assert.doesNotMatch(section, /[\w.+-]+@[\w-]+\.\w+/);
});

test('support page has no TestFlight link', () => {
  assert.doesNotMatch(source, testflightLink);
});

test('built support page has the beta section and no TestFlight link', { skip: !existsSync(built) && 'not built' }, () => {
  const page = readFileSync(built, 'utf8');
  assert.match(page, heading);
  assert.doesNotMatch(page, testflightLink);
});
