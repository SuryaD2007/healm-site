// The waitlist form's rules (src/lib/waitlist.ts) against the web-waitlist contract: POST
// {email, source: "web", website}, reply {ok: true} or {ok: false, error}.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  FAILED_MESSAGE,
  RATE_LIMITED_MESSAGE,
  REFUSED_MESSAGE,
  WAITLIST_TIMEOUT_MS,
  emailLooksRight,
  emailProblem,
  notReadyMessage,
  replyOutcome,
  requestBody,
} from '../src/lib/waitlist.ts';
import { site, waitlistReady } from '../src/lib/site.ts';

const EMPTY = 'Enter your email, like name@example.com.';
const INCOMPLETE = 'That email looks incomplete. Check it, like name@example.com.';
const FAILED = 'That didn’t go through. Try again in a moment.';

test('a valid email has no problem', () => {
  for (const email of ['name@example.com', 'a.b+c@mail.co.uk', 'x@y.z']) {
    assert.equal(emailProblem(email), null, email);
    assert.equal(emailLooksRight(email), true, email);
  }
});

test('an empty email asks for one', () => {
  assert.equal(emailProblem(''), EMPTY);
  assert.equal(emailProblem('   '), EMPTY);
});

test('an incomplete email says so', () => {
  for (const email of ['name', 'name@', 'name@example', '@example.com', 'na me@example.com', 'a@b@c.com']) {
    assert.equal(emailProblem(email), INCOMPLETE, email);
    assert.equal(emailLooksRight(email), false, email);
  }
});

test('whitespace around the email is trimmed', () => {
  assert.equal(emailProblem('  name@example.com \n'), null);
  assert.equal(emailLooksRight('\tname@example.com  '), true);
});

// The endpoint's limits: 254 characters in all, 64 before the @, 63 in a domain label.
const a = (n: number) => 'a'.repeat(n);
const longest = `${a(64)}@${a(63)}.${a(63)}.${a(61)}`;
const boundaryRows: Array<[string, string, boolean]> = [
  ['an ordinary school address', 'name@school.edu', true],
  ['a dotted, tagged address', 'a.b+tag@example.co.in', true],
  ['a hyphen inside a label', 'name@my-school.example.com', true],
  ['surrounding spaces', '  name@school.edu  ', true],
  ['surrounding tabs', '\t\tname@school.edu\t', true],
  ['254 characters in all', longest, true],
  ['255 characters in all', `${longest}a`, false],
  ['a local part of 64', `${a(64)}@example.com`, true],
  ['a local part of 65', `${a(65)}@example.com`, false],
  ['a domain label of 63', `name@${a(63)}.com`, true],
  ['a domain label of 64', `name@${a(64)}.com`, false],
  ['a last domain label of 64', `name@example.${a(64)}`, false],
  ['an address of 298 characters', `${a(70)}@${a(60)}.${a(60)}.${a(60)}.${a(40)}.com`, false],
  ['a leading dot in the domain', 'name@.example.com', false],
  ['a trailing dot in the domain', 'name@example.com.', false],
  ['a leading hyphen in the domain', 'name@-example.com', false],
  ['a trailing hyphen in the domain', 'name@example.com-', false],
  ['two dots in a row in the domain', 'name@example..com', false],
  ['two @ signs', 'name@@example.com', false],
  ['two @ signs apart', 'a@b@example.com', false],
];

test('the longest accepted address is really 254 characters, each label within 63', () => {
  assert.equal(longest.length, 254);
  const [local, domain] = longest.split('@');
  assert.equal(local.length, 64);
  for (const label of domain.split('.')) assert.ok(label.length <= 63);
});

test('the endpoint limits on length and domain shape, row by row', () => {
  for (const [name, email, ok] of boundaryRows) {
    assert.equal(emailLooksRight(email), ok, name);
    assert.equal(emailProblem(email), ok ? null : INCOMPLETE, name);
  }
});

test('the email pattern has no lookbehind', () => {
  const source = readFileSync(new URL('../src/lib/waitlist-form.ts', import.meta.url), 'utf8');
  assert.ok(!source.includes('(?<'), 'this code runs in Safari before 16.4, which cannot parse a lookbehind');
});

test('emailLooksRight and emailProblem always agree', () => {
  for (const [name, email] of boundaryRows) {
    assert.equal(emailLooksRight(email), emailProblem(email) === null, name);
  }
});

test('the body is {email, source: "web", website}', () => {
  assert.deepEqual(JSON.parse(requestBody('name@example.com', '')), {
    email: 'name@example.com',
    source: 'web',
    website: '',
  });
});

test('the source is always web and the honeypot passes through', () => {
  const body = JSON.parse(requestBody('a@b.co', 'http://spam.example'));
  assert.equal(body.source, 'web');
  assert.equal(body.website, 'http://spam.example');
  assert.deepEqual(Object.keys(body).sort(), ['email', 'source', 'website']);
});

test('{ok: true} is done', () => {
  assert.deepEqual(replyOutcome(200, { ok: true }), { done: true });
});

test("the server's error is shown and marks the field", () => {
  assert.deepEqual(replyOutcome(400, { ok: false, error: 'x' }), { message: 'x', aboutField: true });
  assert.deepEqual(replyOutcome(409, { ok: false, error: '  already listed  ' }), {
    message: 'already listed',
    aboutField: true,
  });
});

const REFUSED = { message: REFUSED_MESSAGE, aboutField: true };

test('a 4xx with no usable error shows the site’s own refused line and marks the field', () => {
  assert.deepEqual(replyOutcome(400, { ok: false }), REFUSED);
  assert.deepEqual(replyOutcome(400, { ok: false, error: '   ' }), REFUSED);
  assert.deepEqual(replyOutcome(400, { ok: false, error: 42 }), REFUSED);
});

test('a reply that is not JSON or not an object: bare failure on 2xx, refused on 4xx', () => {
  const bare = { message: FAILED, aboutField: false };
  for (const [status, want] of [[200, bare], [400, REFUSED]] as const) {
    assert.deepEqual(replyOutcome(status, null), want);
    assert.deepEqual(replyOutcome(status, 'ok'), want);
    assert.deepEqual(replyOutcome(status, 42), want);
    assert.deepEqual(replyOutcome(status, true), want);
    assert.deepEqual(replyOutcome(status, []), want);
  }
});

test('a plain short 4xx error is shown and marks the field', () => {
  assert.deepEqual(replyOutcome(409, { ok: false, error: 'Already on the list.' }), {
    message: 'Already on the list.',
    aboutField: true,
  });
});

test('a 4xx error with markup is refused', () => {
  assert.deepEqual(replyOutcome(400, { ok: false, error: '<b>No</b>' }), REFUSED);
  assert.deepEqual(replyOutcome(400, { ok: false, error: 'a > b' }), REFUSED);
});

test('a 4xx error with a link is refused', () => {
  for (const error of ['See http://x.example', 'See https://x.example', 'Go to www.example.com', 'ftp://x', 'HTTPS now']) {
    assert.deepEqual(replyOutcome(400, { ok: false, error }), REFUSED, error);
  }
});

test('a 4xx error over 160 characters is refused; 160 is shown', () => {
  assert.deepEqual(replyOutcome(400, { ok: false, error: 'a'.repeat(161) }), REFUSED);
  assert.deepEqual(replyOutcome(400, { ok: false, error: 'a'.repeat(160) }), { message: 'a'.repeat(160), aboutField: true });
  assert.deepEqual(replyOutcome(400, { ok: false, error: `  ${'a'.repeat(160)}  ` }), { message: 'a'.repeat(160), aboutField: true });
});

test('a 4xx error with control characters is refused', () => {
  for (const error of ['one\ntwo', 'one\rtwo', 'one\ttwo', 'bell\u0007', 'del\u007f', 'c1\u0085x', 'nul\u0000x']) {
    assert.deepEqual(replyOutcome(400, { ok: false, error }), REFUSED, JSON.stringify(error));
  }
});

test('an empty or whitespace 4xx error is refused', () => {
  for (const error of ['', ' ', '\t\n ']) {
    assert.deepEqual(replyOutcome(422, { ok: false, error }), REFUSED, JSON.stringify(error));
  }
});

test('a non-string 4xx error is refused', () => {
  for (const error of [7, { text: 'x' }, null, ['x'], true]) {
    assert.deepEqual(replyOutcome(400, { ok: false, error }), REFUSED, JSON.stringify(error));
  }
});

test('a 4xx that is not about the email never blames it', () => {
  // The function isn't deployed, wants a login, refuses the origin, or the method or time is wrong.
  const bodies = [{ code: 401, message: 'Missing authorization header' }, { ok: false, error: 'Plain words.' }, null];
  for (const status of [401, 403, 404, 405, 408, 418]) {
    for (const body of bodies) {
      assert.deepEqual(
        replyOutcome(status, body),
        { message: FAILED_MESSAGE, aboutField: false },
        `${status} ${JSON.stringify(body)}`,
      );
    }
  }
});

test('413 is about the email but never shows the server’s words', () => {
  for (const body of [{ ok: false, error: 'Payload too large' }, { ok: false }, null]) {
    assert.deepEqual(replyOutcome(413, body), REFUSED, JSON.stringify(body));
  }
});

test('429 and 503 ignore the refused rule', () => {
  assert.deepEqual(replyOutcome(429, { ok: false, error: '<b>slow</b>' }), { message: RATE_LIMITED_MESSAGE, aboutField: false });
  assert.deepEqual(replyOutcome(503, { ok: false, error: 'Plain words.' }), { message: FAILED, aboutField: false });
});

test('the reply is read with its HTTP status', () => {
  const failed = { message: FAILED, aboutField: false };
  const limited = { message: RATE_LIMITED_MESSAGE, aboutField: false };
  const table: [number, unknown, ReturnType<typeof replyOutcome>][] = [
    [200, { ok: true }, { done: true }],
    [200, { ok: false }, failed],
    [400, { ok: false, error: 'Enter a valid email.' }, { message: 'Enter a valid email.', aboutField: true }],
    [409, { ok: false, error: 'You’re already on the list.' }, { message: 'You’re already on the list.', aboutField: true }],
    [429, { ok: false, error: 'rate limit exceeded' }, limited],
    [429, { ok: true }, limited],
    [429, null, limited],
    [500, { ok: false, error: 'relation "waitlist" does not exist' }, failed],
    [503, null, failed],
    [503, '<html>Service Unavailable</html>', failed],
  ];
  for (const [status, body, want] of table) {
    assert.deepEqual(replyOutcome(status, body), want, `${status} ${JSON.stringify(body)}`);
  }
});

test('a 5xx never shows the server’s own words', () => {
  for (const status of [500, 502, 503, 504]) {
    const outcome = replyOutcome(status, { ok: false, error: 'internal detail' });
    assert.ok(!('done' in outcome));
    assert.equal(outcome.message, FAILED_MESSAGE);
    assert.equal(outcome.aboutField, false);
  }
});

test('{ok: true} counts only with a 2xx', () => {
  for (const status of [0, 301, 400, 404, 500]) {
    assert.ok(!('done' in replyOutcome(status, { ok: true })), String(status));
  }
});

test('the rate-limit line and the time limit', () => {
  assert.equal(RATE_LIMITED_MESSAGE, 'Too many tries just now. Wait a minute and try again.');
  assert.equal(WAITLIST_TIMEOUT_MS, 15000);
});

test('the form script uses the shared time limit and passes the status', () => {
  const script = readFileSync(new URL('../src/scripts/waitlist.ts', import.meta.url), 'utf8');
  // The order of the steps lives in src/lib/waitlist-submit.ts (tests/waitlist-submit.test.ts runs it).
  const order = readFileSync(new URL('../src/lib/waitlist-submit.ts', import.meta.url), 'utf8');
  assert.match(script, /const timer = window\.setTimeout\(onTimeout, WAITLIST_TIMEOUT_MS\);\s*return \(\) => window\.clearTimeout\(timer\);/);
  assert.match(order, /stopTimer = steps\.startTimer\(\(\) => \{[\s\S]*?controller\.abort\(\);\s*\}\);/);
  for (const src of [script, order]) assert.doesNotMatch(src, /\bTIMEOUT_MS\s*=/);
  assert.match(order, /replyOutcome\(res\.status, /);
  // The reply rules load on submit, to keep the home page's first-load JavaScript inside its budget.
  assert.match(script, /await import\('@\/lib\/waitlist-reply'\)/);
  assert.doesNotMatch(script, /from '@\/lib\/waitlist(-reply)?'/);
  assert.doesNotMatch(order, /^import (?!type )[^;]*from '[^']*\/waitlist(-reply)?(\.ts)?'/m);
  assert.match(order, /catch \{[\s\S]*?outcome = \{ message: OFFLINE_MESSAGE, aboutField: false \};/);
  assert.match(order, /finally \{\s*stopTimer\(\);[\s\S]*?finally \{[\s\S]*?steps\.setSending\(false\);/);
});

test('the not-ready message names the contact email', () => {
  assert.equal(
    notReadyMessage('gethealm@gmail.com'),
    'The waitlist opens soon. Until then, email gethealm@gmail.com and you’re on it.',
  );
});

test('the waitlist is not ready while the URL is the placeholder', () => {
  // Holds once the real URL lands too: then the form is ready.
  assert.equal(waitlistReady, !site.waitlistUrl.includes('REPLACE-WITH'));
  if (site.waitlistUrl.includes('REPLACE-WITH')) assert.equal(waitlistReady, false);
});
