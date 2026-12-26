// Every built page, the homepage included: each <img> has an alt attribute, each form control has an accessible
// label, aria-pressed/selected/checked/expanded hold valid values, and aria-hidden content holds nothing focusable.
// Reads dist/ (run npm run build first). Every page must have zero findings.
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

test('aria state attributes: true and false pass, mixed only for pressed and checked', () => {
  for (const a of ['aria-pressed', 'aria-selected', 'aria-checked', 'aria-expanded']) {
    assert.deepEqual(msgs(`<button ${a}="true">x</button>`), [], a);
    assert.deepEqual(msgs(`<button ${a}="false">x</button>`), [], a);
  }
  assert.deepEqual(msgs('<button aria-pressed="mixed">x</button>'), []);
  assert.deepEqual(msgs('<div role="checkbox" aria-checked="mixed"></div>'), []);
  assert.deepEqual(msgs("<button aria-expanded='true'>x</button>"), []);
});

test('aria state attributes: other values, empty values and bare attributes fail', () => {
  assert.equal(msgs('<button aria-pressed="yes">x</button>').length, 1);
  assert.equal(msgs('<button aria-pressed="">x</button>').length, 1);
  assert.equal(msgs('<button aria-pressed>x</button>').length, 1);
  assert.equal(msgs('<button aria-expanded="1">x</button>').length, 1);
  assert.equal(msgs('<li role="tab" aria-selected="mixed">x</li>').length, 1);
  assert.equal(msgs('<div role="option" aria-selected>x</div>').length, 1);
  assert.equal(msgs('<div role="menuitemcheckbox" aria-checked="on"></div>').length, 1);
  assert.equal(msgs('<button aria-expanded="mixed">x</button>').length, 1);
  assert.deepEqual(msgs('<button aria-pressed="maybe">x</button>'), ['aria-pressed must be true, false, mixed (found "maybe")']);
});

test('aria state attributes: a choice button marked only by a class is not flagged', () => {
  assert.deepEqual(msgs('<button class="choice is-selected">Small</button><button class="choice">Large</button>'), []);
});

const HIDDEN_FOCUS = 'aria-hidden content holds a focusable control';

test('aria-hidden: no focusable control inside passes', () => {
  assert.deepEqual(msgs('<div aria-hidden="true"><span>x</span><svg><path d="M0 0"/></svg><img src="a.png" alt=""></div>'), []);
  assert.deepEqual(msgs('<div aria-hidden="false"><a href="/x">x</a></div>'), []);
  assert.deepEqual(msgs('<div><a href="/x">x</a><button>y</button></div>'), []);
  assert.deepEqual(msgs('<a href="/x">x</a><div aria-hidden="true"><p>text</p></div><a href="/y">y</a>'), []);
  assert.deepEqual(msgs('<div aria-hidden="true"><a name="top">anchor</a><div tabindex="-1">x</div></div>'), []);
});

test('aria-hidden: a link, button, input, select, textarea or tabindex inside fails', () => {
  assert.deepEqual(msgs('<div aria-hidden="true"><a href="/x">x</a></div>'), [HIDDEN_FOCUS]);
  assert.deepEqual(msgs('<div aria-hidden="true"><button>x</button></div>'), [HIDDEN_FOCUS]);
  assert.deepEqual(msgs('<div aria-hidden="true"><input type="text" aria-label="x"></div>'), [HIDDEN_FOCUS]);
  assert.deepEqual(msgs('<div aria-hidden="true"><select aria-label="x"><option>a</option></select></div>'), [HIDDEN_FOCUS]);
  assert.deepEqual(msgs('<div aria-hidden="true"><textarea aria-label="x"></textarea></div>'), [HIDDEN_FOCUS]);
  assert.deepEqual(msgs('<div aria-hidden="true"><span tabindex="0">x</span></div>'), [HIDDEN_FOCUS]);
  assert.deepEqual(msgs('<div aria-hidden="true"><span tabindex="3">x</span></div>'), [HIDDEN_FOCUS]);
});

test('aria-hidden: a native control counts whatever its tabindex, other elements need 0 or more', () => {
  assert.deepEqual(msgs('<div aria-hidden="true"><button tabindex="-1">x</button></div>'), [HIDDEN_FOCUS]);
  assert.deepEqual(msgs('<div aria-hidden="true"><a href="/x" tabindex="-1">x</a></div>'), [HIDDEN_FOCUS]);
  assert.deepEqual(msgs('<div aria-hidden="true"><input tabindex="-1" aria-label="x"></div>'), [HIDDEN_FOCUS]);
  assert.deepEqual(msgs('<div aria-hidden="true"><select tabindex="-1" aria-label="x"></select></div>'), [HIDDEN_FOCUS]);
  assert.deepEqual(msgs('<div aria-hidden="true"><textarea tabindex="-1" aria-label="x"></textarea></div>'), [HIDDEN_FOCUS]);
  assert.deepEqual(msgs('<div aria-hidden="true"><div tabindex="-1">x</div></div>'), []);
  assert.deepEqual(msgs('<div aria-hidden="true"><span tabindex="-1">x</span></div>'), []);
});

test('aria-hidden: the allow list covers only the waitlist honeypot on index.html', () => {
  const hp = '<input id="waitlist-website" type="text" name="website" tabindex="-1" autocomplete="off" data-honeypot>';
  const html = `<div class="waitlist-hp" aria-hidden="true"><label for="waitlist-website">Website</label>${hp}</div>`;
  const on = (page: string, h: string) => checkA11y(page, h).map((f) => f.problem);
  assert.deepEqual(on('index.html', html), []);
  assert.deepEqual(on('support.html', html), [HIDDEN_FOCUS]);
  assert.deepEqual(on('press.html', html), [HIDDEN_FOCUS]);
  // a different input on index.html is still a finding, even one that only differs a little
  const other = html.replace('name="website"', 'name="site"');
  assert.deepEqual(on('index.html', other), [HIDDEN_FOCUS]);
  const noTrap = '<div aria-hidden="true"><input id="waitlist-email" type="email" tabindex="-1" aria-label="Email"></div>';
  assert.deepEqual(on('index.html', noTrap), [HIDDEN_FOCUS]);
  // the allowed input does not excuse a second control beside it
  assert.deepEqual(on('index.html', html.replace('</div>', '<button>x</button></div>')), [HIDDEN_FOCUS]);
});

test('aria-hidden: the aria-hidden element itself counts', () => {
  assert.deepEqual(msgs('<a href="/x" aria-hidden="true">x</a>'), [HIDDEN_FOCUS]);
  assert.deepEqual(msgs('<button aria-hidden="true">x</button>'), [HIDDEN_FOCUS]);
  assert.deepEqual(msgs('<span aria-hidden="true" tabindex="0">x</span>'), [HIDDEN_FOCUS]);
  assert.deepEqual(msgs('<a aria-hidden="true">no href</a>'), []);
});

test('aria-hidden: nesting, void elements, and what ends the scope', () => {
  assert.deepEqual(msgs('<div aria-hidden="true"><div><ul><li><p><a href="/x">x</a></p></li></ul></div></div>'), [HIDDEN_FOCUS]);
  // void elements open no scope, so the </div> after them still closes the aria-hidden element
  assert.deepEqual(msgs('<div aria-hidden="true"><img src="a.png" alt=""><input type="hidden"><br></div><a href="/x">x</a>'), []);
  assert.deepEqual(msgs('<div aria-hidden="true"><input type="hidden" name="a"><br><hr></div><button>x</button>'), []);
  // a sibling after the closing tag is outside
  assert.deepEqual(msgs('<div aria-hidden="true"><div><span>a</span></div></div><button>x</button>'), []);
  // an inner element closing does not end the outer scope
  assert.deepEqual(msgs('<div aria-hidden="true"><div><span>a</span></div><button>x</button></div>'), [HIDDEN_FOCUS]);
  // self-closed tags open no scope
  assert.deepEqual(msgs('<div aria-hidden="true"><svg><circle r="1"/></svg><a href="/x">x</a></div>'), [HIDDEN_FOCUS]);
  // an li left unclosed does not leak the scope past the </div>
  assert.deepEqual(msgs('<div aria-hidden="true"><ul><li>a<li>b</ul></div><a href="/x">x</a>'), []);
  // a hidden input is no control, a visible one is
  assert.deepEqual(msgs('<div aria-hidden="true"><input type="hidden"><input aria-label="x"></div>'), [HIDDEN_FOCUS]);
});

test('aria-hidden: disabled controls and inert elements pass', () => {
  assert.deepEqual(msgs('<div aria-hidden="true"><button disabled>x</button></div>'), []);
  assert.deepEqual(msgs('<div aria-hidden="true"><input disabled aria-label="x"></div>'), []);
  assert.deepEqual(msgs('<div aria-hidden="true"><fieldset disabled><input aria-label="x"><button>y</button></fieldset></div>'), []);
  assert.deepEqual(msgs('<div aria-hidden="true" inert><a href="/x">x</a><button>y</button></div>'), []);
  assert.deepEqual(msgs('<div aria-hidden="true"><div inert><a href="/x">x</a></div></div>'), []);
  assert.deepEqual(msgs('<div inert><div aria-hidden="true"><button>x</button></div></div>'), []);
  assert.deepEqual(msgs('<a href="/x" aria-hidden="true" inert>x</a>'), []);
  // inert covers only its own subtree
  assert.deepEqual(msgs('<div aria-hidden="true"><div inert><a href="/x">x</a></div><a href="/y">y</a></div>'), [HIDDEN_FOCUS]);
  // disabled on one button does not cover its sibling
  assert.deepEqual(msgs('<div aria-hidden="true"><button disabled>x</button><button>y</button></div>'), [HIDDEN_FOCUS]);
});

test('aria-hidden: markup in comments and templates is ignored', () => {
  assert.deepEqual(msgs('<div aria-hidden="true"><!-- <a href="/x">x</a> --></div>'), []);
  assert.deepEqual(msgs('<div aria-hidden="true"><template><button>x</button></template></div>'), []);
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

// The live homepage (Homepage v4) is held to the same rule as every other page: no exceptions.
test('every built page, the homepage included, has zero accessibility findings', () => {
  const lines: string[] = [];
  const pages = walk(DIST);
  assert.ok(pages.some((p) => p.slice(DIST.length + 1) === 'index.html'), 'the homepage index.html was not checked');
  for (const p of pages) {
    const rel = p.slice(DIST.length + 1);
    for (const f of checkA11y(rel, readFileSync(p, 'utf8'))) lines.push(`${f.page}: ${f.problem}: ${f.element}`);
  }
  assert.deepEqual(lines, []);
});
