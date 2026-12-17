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

// Homepage v4: a whole <section data-future> may hold Cuff, video-visit and doctor-review words when it carries a
// visible label matching /coming 2027|coming with the cuff in 2027|coming later|coming soon/i.
const cuffWords = '<p>The Healm Cuff, in gold.</p><p>A doctor video visit in one tap, and doctor reviews.</p>';
const futureSection = (label: string) =>
  page(`<section id="lineup" data-future aria-labelledby="t"><h2 id="t">Cuff Slim, Pro and Max</h2>${label}${cuffWords}
<img alt="The Healm Cuff in gold" src="still.webp"></section>`);

for (const label of ['<p>Coming 2027. Renders are concept designs.</p>', '<p class="note">Coming later</p>', '<p>COMING SOON</p>']) {
  test(`a data-future section with a visible label passes: ${label}`, () => {
    assert.deepEqual(checkFuture(futureSection(label)), []);
  });
}

test('the same section without the label fails, and its words are not excused', () => {
  const problems = checkFuture(futureSection('<p>Renders are concept designs.</p>'));
  assert.ok(problems.some((p) => /no visible label/.test(p.snippet)), JSON.stringify(problems));
  assert.ok(problems.some((p) => /Cuff/.test(p.snippet)), JSON.stringify(problems));
});

// The evening additions (the owner, December 14, 2026): "Cuff features labeled 'Coming with the Cuff in 2027'."
test('a data-future section labelled "Coming with the Cuff in 2027" passes', () => {
  assert.deepEqual(checkFuture(futureSection('<p>Coming with the Cuff in 2027.</p>')), []);
  assert.deepEqual(checkFuture(futureSection('<p class="home-note">Blood oxygen. <span>Coming with the Cuff in 2027</span></p>')), []);
});

test('the same section without "Coming with the Cuff in 2027" fails, and its words are not excused', () => {
  for (const label of ['', '<p>With the Cuff in 2027.</p>', '<p>The Cuff, 2027.</p>', '<p class="sr-only">Coming with the Cuff in 2027.</p>']) {
    const problems = checkFuture(futureSection(label));
    assert.ok(problems.some((p) => /no visible label/.test(p.snippet)), `${label}: ${JSON.stringify(problems)}`);
    assert.ok(problems.some((p) => /Cuff/.test(p.snippet)), `${label}: ${JSON.stringify(problems)}`);
  }
});

test('the missing-label message names every block label, the Cuff one too', () => {
  const [problem] = checkFuture(page('<section data-future><p>Healm Cuff.</p></section>'));
  assert.match(problem!.snippet, /Coming 2027, Coming with the Cuff in 2027, Coming later, Coming soon/);
});

test('a section label must be one of the coming labels: "Later" alone is for roadmap items', () => {
  assert.ok(checkFuture(futureSection('<p>Later.</p>')).length > 0);
  assert.ok(checkFuture(futureSection('<p>Coming next.</p>')).length > 0);
});

test('a label people cannot see does not count', () => {
  for (const hidden of [
    '<p class="sr-only">Coming 2027.</p>',
    '<p aria-hidden="true">Coming 2027.</p>',
    '<p hidden>Coming 2027.</p>',
    '<p aria-label="Coming 2027."></p>',
  ]) {
    assert.ok(checkFuture(futureSection(hidden)).length > 0, hidden);
  }
});

test('Cuff words outside any data-future block still fail', () => {
  for (const s of [
    '<section><h2>The Healm Cuff</h2></section>',
    '<p>Cuff Max, in black.</p>',
    '<p>Meet Cuff.</p>',
    '<p>A doctor in one tap.</p>',
    '<p>Doctor-review add-on.</p>',
    '<img alt="Cuff Pro on its charging dish" src="a.png">',
  ]) {
    assert.ok(checkFuture(page(s)).length > 0, s);
  }
  const after = page(`<section data-future><p>Coming 2027.</p>${cuffWords}</section><p>Cuff Pro, in silver.</p>`);
  assert.equal(checkFuture(after).length, 1, 'the Cuff after the section closes is not excused');
});

test('a data-future section holding nested sections is matched to its own closing tag', () => {
  const nested = page(
    `<section data-future><section><h3>Inside</h3></section><p>Coming 2027.</p>${cuffWords}</section><p>Scans and food.</p>`,
  );
  assert.deepEqual(checkFuture(nested), []);
  assert.ok(!/Cuff/.test(stripFuture(nested)));
  assert.ok(/Scans and food/.test(stripFuture(nested)));
});

test('other block elements use the coming labels too', () => {
  assert.deepEqual(checkFuture(page('<div data-future><p>Doctor reviews, coming later.</p></div>')), []);
  assert.ok(checkFuture(page('<div data-future><p>Doctor reviews.</p></div>')).length > 0);
});

test('a data-future block inside a script or comment is not a block', () => {
  const html = page('<!-- <section data-future>Coming 2027.</section> --><script>"<section data-future>"</script><p>Healm Cuff</p>');
  assert.equal(checkFuture(html).length, 1);
});
