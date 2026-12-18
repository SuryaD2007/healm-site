// The safe-HTML rules for built pages (src/lib/safe-html.ts).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkSafeHtml } from '../src/lib/safe-html.ts';

const problems = (html: string) => checkSafeHtml('p.html', html).map((f) => f.problem);

test('inline event handlers are caught, in any case', () => {
  for (const attr of ['onclick="go()"', 'ONLOAD=x', "onerror='x()'"]) {
    const f = checkSafeHtml('index.html', `<p>hi</p><img src="a.png" ${attr}>`);
    assert.equal(f.length, 1, attr);
    assert.equal(f[0].page, 'index.html');
    assert.match(f[0].element, /^<img /);
    assert.match(f[0].problem, /event handler/);
  }
});

test('javascript: URLs are caught in href, src, action and formaction', () => {
  for (const [tag, attr] of [['a', 'href'], ['iframe', 'src'], ['form', 'action'], ['button', 'formaction']]) {
    const f = checkSafeHtml('x.html', `<${tag} ${attr}="  JavaScript:alert(1)">`);
    assert.equal(f.length, 1, attr);
    assert.match(f[0].element, new RegExp(`^<${tag} `));
  }
});

test('target=_blank needs noopener or noreferrer', () => {
  assert.equal(problems('<a href="https://a.test" target="_blank">x</a>').length, 1);
  assert.equal(problems('<a href="https://a.test" target="_blank" rel="nofollow">x</a>').length, 1);
  assert.deepEqual(problems('<a href="/a" target="_blank" rel="noopener">x</a>'), []);
  assert.deepEqual(problems('<a href="/a" target=_blank rel="noreferrer nofollow">x</a>'), []);
});

test('near misses pass', () => {
  assert.deepEqual(problems('<button data-onclick="x" class="onload">go</button>'), []);
  assert.deepEqual(problems('<p>Links starting javascript: are unsafe. onclick="x"</p>'), []);
  assert.deepEqual(problems('<a href="/a" target="_self">x</a>'), []);
  assert.deepEqual(problems('<script>el.setAttribute("onclick","x"); <a onclick="y"></script>'), []);
  assert.deepEqual(problems('<!-- <a onclick="x"> --><a href="/a">x</a>'), []);
});
