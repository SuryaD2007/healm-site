import { test } from 'node:test';
import assert from 'node:assert/strict';
import { testFlightProblem, pickTestFlightLink, testFlightLink } from '../src/lib/testflight.ts';

const ok = 'https://testflight.apple.com/join/AbCd1234';

test('a valid join link passes', () => {
  assert.equal(testFlightProblem(ok), null);
  assert.equal(testFlightProblem('https://testflight.apple.com/join/abcdefgh12'), null);
});

test('invalid links are rejected', () => {
  for (const bad of [
    'http://testflight.apple.com/join/AbCd1234',
    'https://example.com/join/AbCd1234',
    'https://testflight.apple.com/join/Ab1',
    'https://testflight.apple.com/join/AbCd1234?x=1',
    'https://testflight.apple.com/join/AbCd1234#top',
    'https://testflight.apple.com/join/AbCd1234/',
    '',
  ]) assert.notEqual(testFlightProblem(bad), null, bad);
});

test('the link is off today', () => {
  assert.equal(testFlightLink, null);
});

test('pickTestFlightLink: set and valid shows, App Store wins, invalid or empty hides', () => {
  assert.equal(pickTestFlightLink(ok, null), ok);
  assert.equal(pickTestFlightLink(ok, 'https://apps.apple.com/app/id1'), null);
  assert.equal(pickTestFlightLink('nope', null), null);
  assert.equal(pickTestFlightLink(null, null), null);
});
