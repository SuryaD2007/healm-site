// The image rules for built pages (src/lib/image-sizes.ts).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkImages } from '../src/lib/image-sizes.ts';

const problems = (html: string) => checkImages('p.html', html).map((f) => f.problem);
const ok = '<img src="/a.png" width="10" height="20" loading="lazy">';

test('width and height table', () => {
  const rows: [string, number][] = [
    [ok, 0],
    ['<img src="/a.png" width="10" height="20" decoding="async">', 0],
    ['<img src="/a.png" height="20" loading="lazy">', 1],
    ['<img src="/a.png" width="10" loading="lazy">', 1],
    ['<img src="/a.png" width="auto" height="20" loading="lazy">', 1],
    ['<img src="/a.png" width="0" height="0" loading="lazy">', 1],
    ['<picture><source srcset="/a.avif"><img src="/a.png" width="10" height="20" loading="lazy"></picture>', 0],
    ['<picture><source srcset="/a.avif" width="10" height="20"><img src="/a.png" loading="lazy"></picture>', 1],
  ];
  for (const [html, n] of rows) assert.equal(problems(html).length, n, html);
});

test('loading or decoding attribute table', () => {
  assert.equal(problems('<img src="/a.png" width="1" height="1">').length, 1);
  assert.deepEqual(problems('<img src="/a.png" width="1" height="1" decoding="async">'), []);
  assert.deepEqual(problems('<img src="/a.png" width="1" height="1" loading="eager">'), []);
});

test('at most 2 eager images', () => {
  const eager = '<img src="/a.png" width="1" height="1" decoding="async">';
  assert.deepEqual(problems(eager + eager), []);
  assert.equal(problems(eager + eager + eager).length, 1);
  const e2 = '<img src="/a.png" width="1" height="1" loading="eager">';
  assert.equal(problems(e2 + e2 + e2).length, 1);
  assert.deepEqual(problems(eager + eager + ok + ok + ok), []);
});

test('launch-day layout: poster plus two App Store badges', () => {
  const poster = '<picture><source srcset="/p.avif"><img src="/p.png" width="600" height="600" decoding="async"></picture>';
  const badge = '<img src="/b.svg" width="150" height="50" decoding="async">';
  const lazyBadge = '<img src="/b.svg" width="150" height="50" loading="lazy" decoding="async">';
  const rows: [string, number][] = [
    [poster + badge + badge, 1],
    [poster + badge + lazyBadge, 0],
  ];
  for (const [html, n] of rows) assert.equal(problems(html).length, n, html);
  assert.match(problems(poster + badge + badge)[0], /more than 2 eager/);
});

test('src must stay on the site', () => {
  for (const src of ['https://x.test/a.png', '//x.test/a.png', 'http://x.test/a.png']) {
    assert.equal(problems(`<img src="${src}" width="1" height="1" loading="lazy">`).length, 1, src);
  }
  assert.deepEqual(problems('<img src="data:image/png;base64,AA" width="1" height="1" loading="lazy">'), []);
  const f = checkImages('i.html', '<img src="https://x.test/a.png" width="1" height="1" loading="lazy">');
  assert.equal(f[0].page, 'i.html');
  assert.match(f[0].element, /^<img /);
});

test('comments, script and style are skipped', () => {
  assert.deepEqual(problems('<!-- <img src="https://x.test/a.png"> -->' + ok), []);
  assert.deepEqual(problems('<script>el.innerHTML = \'<img src="https://x.test/a.png">\';</script>' + ok), []);
  assert.deepEqual(problems('<style>img{}</style>' + ok), []);
});
