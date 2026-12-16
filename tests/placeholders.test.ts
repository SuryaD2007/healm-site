import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ALLOWED_PLACEHOLDERS, applyAllowList, checkPlaceholders } from '../src/lib/placeholders.ts';

const page = (body: string) => `<html><body>${body}</body></html>`;
const flagged = (body: string) => checkPlaceholders('a.html', page(body)).length > 0;

test('flags each planted pattern in visible text', () => {
  for (const s of ['TODO fix', 'FIXME', 'TBD', 'XXX', 'Lorem ipsum dolor', 'undefined', 'null', 'NaN',
    '[object Object]', 'Hello {{ name }}', 'x }}', 'Hi ${name}', 'Costs $ ', '$']) {
    assert.ok(flagged(`<p>${s}</p>`), s);
  }
});

test('flags case variants', () => {
  for (const s of ['todo', 'Fixme', 'tbd', 'xxx', 'LOREM IPSUM', 'Undefined', 'NULL']) assert.ok(flagged(`<p>${s}</p>`), s);
});

test('flags attributes', () => {
  for (const a of ['alt', 'title', 'aria-label', 'placeholder', 'content']) {
    assert.ok(flagged(`<img ${a}="TODO write this">`), a);
  }
  assert.ok(!flagged('<img data-x="TODO" class="null">'));
});

test('ignores script, style, code, pre and comments', () => {
  assert.ok(!flagged('<script>var a = undefined; // TODO ${x}</script><style>/* TODO */</style>'));
  assert.ok(!flagged('<code>{{ x }} null</code><pre>lorem ipsum $</pre><!-- TODO FIXME -->'));
});

test('does not flag words that merely contain a pattern', () => {
  for (const s of ['My todos', 'nullify it', 'Nullable', 'taxxxi', 'Costs $5', '$4.99', 'a-null', 'Tbdx']) {
    assert.ok(!flagged(`<p>${s}</p>`), s);
  }
});

test('allow list: exact pair is allowed, stale entry fails', () => {
  const found = checkPlaceholders('a.html', page('<p>TODO</p>'));
  const entry = { page: 'a.html', text: 'TODO', reason: 'quoted on purpose' };
  assert.equal(applyAllowList(found, [entry]).length, 0);
  assert.equal(applyAllowList(found, [{ ...entry, page: 'b.html' }]).length, 2);
  const stale = applyAllowList([], [entry]);
  assert.equal(stale.length, 1);
  assert.match(stale[0].problem, /no longer appears/);
});

test('allow list is empty today', () => {
  assert.deepEqual(ALLOWED_PLACEHOLDERS, []);
});
