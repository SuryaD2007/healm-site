// The waitlist form's rules (src/lib/waitlist.ts) against the web-waitlist contract: POST
// {email, source: "web", website}, reply {ok: true} or {ok: false, error}.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  FAILED_MESSAGE,
  RATE_LIMITED_MESSAGE,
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

test('a bare failure says try again and does not mark the field', () => {
  const bare = { message: FAILED, aboutField: false };
  assert.deepEqual(replyOutcome(400, { ok: false }), bare);
  assert.deepEqual(replyOutcome(400, { ok: false, error: '   ' }), bare);
  assert.deepEqual(replyOutcome(400, { ok: false, error: 42 }), bare);
});

test('a reply that is not JSON or not an object is a bare failure', () => {
  const bare = { message: FAILED, aboutField: false };
  for (const status of [200, 400]) {
    assert.deepEqual(replyOutcome(status, null), bare);
    assert.deepEqual(replyOutcome(status, 'ok'), bare);
    assert.deepEqual(replyOutcome(status, 42), bare);
    assert.deepEqual(replyOutcome(status, true), bare);
    assert.deepEqual(replyOutcome(status, []), bare);
  }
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
  assert.match(script, /setTimeout\(\(\) => controller\.abort\(\), WAITLIST_TIMEOUT_MS\)/);
  assert.doesNotMatch(script, /\bTIMEOUT_MS\s*=/);
  assert.match(script, /replyOutcome\(res\.status, /);
  // The reply rules load on submit, to keep the home page's first-load JavaScript inside its budget.
  assert.match(script, /await import\('@\/lib\/waitlist-reply'\)/);
  assert.doesNotMatch(script, /from '@\/lib\/waitlist(-reply)?'/);
  assert.match(script, /catch \{[\s\S]*?showError\(OFFLINE_MESSAGE, false\)/);
  assert.match(script, /finally \{[\s\S]*?window\.clearTimeout\(timer\);[\s\S]*?this\.setSending\(false\);/);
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
