// The waitlist form's rules (src/lib/waitlist.ts) against the web-waitlist contract: POST
// {email, source: "web", website}, reply {ok: true} or {ok: false, error}.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emailLooksRight, emailProblem, notReadyMessage, replyOutcome, requestBody } from '../src/lib/waitlist.ts';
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
  assert.deepEqual(replyOutcome({ ok: true }), { done: true });
});

test("the server's error is shown and marks the field", () => {
  assert.deepEqual(replyOutcome({ ok: false, error: 'x' }), { message: 'x', aboutField: true });
  assert.deepEqual(replyOutcome({ ok: false, error: '  already listed  ' }), {
    message: 'already listed',
    aboutField: true,
  });
});

test('a bare failure says try again and does not mark the field', () => {
  const bare = { message: FAILED, aboutField: false };
  assert.deepEqual(replyOutcome({ ok: false }), bare);
  assert.deepEqual(replyOutcome({ ok: false, error: '   ' }), bare);
  assert.deepEqual(replyOutcome({ ok: false, error: 42 }), bare);
});

test('a reply that is not JSON or not an object is a bare failure', () => {
  const bare = { message: FAILED, aboutField: false };
  assert.deepEqual(replyOutcome(null), bare);
  assert.deepEqual(replyOutcome('ok'), bare);
  assert.deepEqual(replyOutcome(42), bare);
  assert.deepEqual(replyOutcome(true), bare);
  assert.deepEqual(replyOutcome([]), bare);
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
