import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkFuture, stripFuture } from '../src/lib/future.ts';

const page = (body: string) => `<html><body><main>${body}</main></body></html>`;

const roadmap = page(`<ol>
<li class="roadmap-stage is-now"><h3>Now, in beta.</h3><p>Scans, Ask, and food.</p></li>
<li class="roadmap-stage" data-future><h3>Coming next.</h3><p>Book a licensed doctor online, and get prescriptions delivered.</p></li>
<li class="roadmap-stage" data-future><h3>Later.</h3><p>A doctor who comes to your home.</p></li></ol>`);

test('the roadmap with data-future passes', () => {
  assert.deepEqual(checkFuture(roadmap), []);
});

test('stripFuture removes only data-future items', () => {
  const out = stripFuture(roadmap);
  assert.ok(!/prescriptions/.test(out));
  assert.ok(/Scans, Ask/.test(out));
});

for (const s of [
  'If something feels wrong, see a doctor.',
  'See a clinician today.',
  'Is Healm a doctor? No.',
  'Ask the clinician who prescribed it.',
  'Joining the clinician waitlist.',
  'Healm reads prescription labels.',
  'Never start, stop, or change a prescription.',
]) {
  test(`safety advice passes: ${s}`, () => assert.deepEqual(checkFuture(page(`<p>${s}</p>`)), []));
}

for (const s of [
  'Book a doctor in Healm',
  'Pair your Healm Cuff',
  'Get prescriptions delivered',
  'Start a video visit',
  'A house call',
]) {
  test(`unlaunched feature fails: ${s}`, () => assert.ok(checkFuture(page(`<p>${s}</p>`)).length > 0));
}

test('a feature in an attribute fails', () => {
  assert.ok(checkFuture(page('<img alt="Healm Cuff" src="a.png">')).length > 0);
});

test('a data-future block with no label fails', () => {
  assert.equal(checkFuture(page('<ul><li data-future>Scans and food.</li></ul>')).length, 1);
});
