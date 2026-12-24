// The support page's beta section: it is there, writes to the site's contact address, and types no
// TestFlight URL: it shows testFlightLink once site.testFlightUrl is set. The built page is checked too when it exists.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { pickTestFlightLink } from '../src/lib/testflight.ts';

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

test('support page types no TestFlight URL and uses testFlightLink', () => {
  assert.doesNotMatch(source, testflightLink);
  assert.match(source, /import \{ testFlightLink \} from '@\/lib\/testflight'/);
  const section = betaSection(source);
  assert.ok(section.includes('href={testFlightLink}'), 'no link built from testFlightLink');
  assert.ok(section.includes('When the beta opens, its link'), 'lost the null-state sentence');
});

const valid = 'https://testflight.apple.com/join/AbCd1234';
test('beta link: null when testFlightUrl is null or invalid', () => {
  assert.equal(pickTestFlightLink(null, null), null);
  assert.equal(pickTestFlightLink('https://testflight.apple.com/join/x', null), null);
});
test('beta link: the URL when set, valid and no App Store link', () => {
  assert.equal(pickTestFlightLink(valid, null), valid);
});
test('beta link: null once the App Store link exists', () => {
  assert.equal(pickTestFlightLink(valid, 'https://apps.apple.com/app/id123456789'), null);
});

test('built support page has the beta section and no TestFlight link', { skip: !existsSync(built) && 'not built' }, () => {
  const page = readFileSync(built, 'utf8');
  assert.match(page, heading);
  assert.doesNotMatch(page, testflightLink);
  assert.match(page.replace(/\s+/g, ' '), /When the beta opens, its link will be on the home page\./);
});
