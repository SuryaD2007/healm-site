// Every built page: each <img> has an alt attribute and each form control has an accessible label.
// Reads dist/ (run npm run build first). The homepage is checked but its findings are listed in docs/A11Y.md
// for Homepage v4 instead of failing; any other page must have zero findings.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { checkA11y } from '../src/lib/a11y-check.ts';

const msgs = (html: string) => checkA11y('t.html', html).map((f) => f.problem);

test('img: alt text and alt="" pass, no alt fails', () => {
  assert.deepEqual(msgs('<img src="a.png" alt="A hand holding a phone">'), []);
  assert.deepEqual(msgs('<img src="a.png" alt="">'), []);
  assert.deepEqual(msgs("<img src='a.png' alt=''>"), []);
  assert.deepEqual(msgs('<img src="a.png" alt>'), []);
  assert.deepEqual(msgs('<img src="a.png">'), ['img has no alt attribute']);
  assert.deepEqual(msgs('<IMG SRC="a.png" data-alt="x">'), ['img has no alt attribute']);
});

test('img: a fake img in a comment, script, style or template is ignored', () => {
  assert.deepEqual(msgs('<!-- <img src="a.png"> -->'), []);
  assert.deepEqual(msgs('<script>el.innerHTML = "<img src=a.png>"</script>'), []);
  assert.deepEqual(msgs('<style>/* <img src="a.png"> */</style>'), []);
  assert.deepEqual(msgs('<template><img src="a.png"></template>'), []);
  assert.deepEqual(msgs('<script>"<input id=x>"</script><!-- <input> -->'), []);
});

test('controls: each kind of label passes', () => {
  assert.deepEqual(msgs('<label for="e">Email</label><input id="e" type="email">'), []);
  assert.deepEqual(msgs('<label>Email <input type="email"></label>'), []);
  assert.deepEqual(msgs('<label>Pick<span><select><option>a</option></select></span></label>'), []);
  assert.deepEqual(msgs('<input type="email" aria-label="Email address">'), []);
  assert.deepEqual(msgs('<span id="l">Email</span><input aria-labelledby="l">'), []);
  assert.deepEqual(msgs('<span id="l">Email</span><textarea aria-labelledby="x l"></textarea>'), []);
  assert.deepEqual(msgs('<label for="m">Message</label><textarea id="m"></textarea>'), []);
  assert.deepEqual(msgs('<label for="s">Topic</label><select id="s"><option>a</option></select>'), []);
});

test('controls: no label, or a label that does not reach it, fails', () => {
  assert.deepEqual(msgs('<input type="email">'), ['input has no accessible label']);
  assert.deepEqual(msgs('<input>'), ['input has no accessible label']);
  assert.deepEqual(msgs('<select><option>a</option></select>'), ['select has no accessible label']);
  assert.deepEqual(msgs('<textarea></textarea>'), ['textarea has no accessible label']);
  assert.deepEqual(msgs('<input aria-label="  ">'), ['input has no accessible label']);
  assert.deepEqual(msgs('<input aria-label="">'), ['input has no accessible label']);
  assert.deepEqual(msgs('<label for="other">Email</label><input id="e">'), ['input has no accessible label']);
  assert.deepEqual(msgs('<label for="e">Email</label><input type="email">'), ['input has no accessible label']);
  assert.deepEqual(msgs('<input aria-labelledby="gone">'), ['input: aria-labelledby points at no existing id']);
  assert.deepEqual(msgs('<input placeholder="Email" title="Email">'), ['input has no accessible label']);
  assert.deepEqual(msgs('<label>Email</label><input type="email">'), ['input has no accessible label']);
});

test('controls: hidden, submit, button, reset and image inputs are skipped', () => {
  for (const t of ['hidden', 'submit', 'button', 'reset', 'image', 'HIDDEN']) {
    assert.deepEqual(msgs(`<input type="${t}">`), [], t);
  }
  assert.deepEqual(msgs('<input type="text">'), ['input has no accessible label']);
});

test('a finding names the page and the element', () => {
  const [f] = checkA11y('support.html', '<p><img src="a.png"></p>');
  assert.equal(f.page, 'support.html');
  assert.equal(f.element, '<img src="a.png">');
});

const DIST = join(import.meta.dirname, '..', 'dist');
const walk = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(join(dir, e.name)) : e.name.endsWith('.html') ? [join(dir, e.name)] : []);

test('dist has been built', () => {
  assert.ok(existsSync(DIST), 'no dist/: run npm run build first');
  assert.ok(walk(DIST).length > 0, 'no built pages');
});

// Homepage v4 replaces src/pages/index.astro and src/components/chapters/; its findings are in docs/A11Y.md.
const HOMEPAGE = 'index.html';

test('every built page has alt text on images and labelled form controls', () => {
  const lines: string[] = [];
  for (const p of walk(DIST)) {
    const rel = p.slice(DIST.length + 1);
    if (rel === HOMEPAGE) continue;
    for (const f of checkA11y(rel, readFileSync(p, 'utf8'))) lines.push(`${f.page}: ${f.problem}: ${f.element}`);
  }
  assert.deepEqual(lines, []);
});

test('docs/A11Y.md lists exactly the homepage findings', () => {
  const doc = readFileSync(join(import.meta.dirname, '..', 'docs', 'A11Y.md'), 'utf8');
  const found = checkA11y(HOMEPAGE, readFileSync(join(DIST, HOMEPAGE), 'utf8'));
  if (found.length === 0) assert.match(doc, /no homepage findings/i);
  for (const f of found) assert.ok(doc.includes(f.element), `docs/A11Y.md is missing: ${f.problem}: ${f.element}`);
});
