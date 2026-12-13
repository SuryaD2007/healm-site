// What a built file would load from other servers (src/lib/third-party.ts).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findLoads, isAllowed, isSameSite, type FileType } from '../src/lib/third-party.ts';
import { site } from '../src/lib/site.ts';

const SITE = 'https://suryad2007.github.io';
const X = 'https://cdn.example.com/a';

const outside = (text: string, type: FileType = 'html') =>
  findLoads(text, type)
    .filter((l) => !isSameSite(l.url, SITE))
    .map((l) => l.url);
/** Each sample, with its URL swapped for an outside one, is flagged; with a local one, it passes. */
const loadsIt = (samples: string[], type: FileType = 'html') => {
  for (const s of samples) {
    assert.deepEqual(outside(s.replaceAll('URL', X), type), [X], s);
    const local = type === 'js' ? `${SITE}/healm-site/a` : '/healm-site/a';
    assert.deepEqual(outside(s.replaceAll('URL', local), type), [], s);
  }
};
const ignores = (samples: string[], type: FileType = 'html') => {
  for (const s of samples) assert.deepEqual(outside(s.replaceAll('URL', X), type), [], s);
};

test('same-site and outside URLs', () => {
  for (const url of [
    '/healm-site/a.js', 'a.css', '../a.png', './a', '?v=2', '#top', '', 'data:image/png;base64,AA==',
    `blob:${SITE}/1234`, `${SITE}/healm-site/`, '//suryad2007.github.io/a', 'HTTPS://SURYAD2007.GITHUB.IO/a',
  ]) assert.ok(isSameSite(url, SITE), url);
  for (const url of [
    X, '//cdn.example.com/a', '\\\\cdn.example.com\\a', 'http://suryad2007.github.io/a', 'wss://example.com',
    'https://suryad2007.github.io.example.com/a', 'https://fonts.googleapis.com/css', 'https://[bad',
  ]) assert.ok(!isSameSite(url, SITE), url);
});

test('every loading tag and attribute', () => {
  loadsIt([
    '<script src="URL"></script>',
    '<script type="module" src=URL></script>',
    '<img src="URL">',
    "<IMG SRC='URL' alt=''>",
    '<img srcset="URL 2x">',
    '<source src="URL">',
    '<source srcset="URL">',
    '<video src="URL"></video>',
    '<video poster="URL"></video>',
    '<audio src="URL"></audio>',
    '<track src="URL">',
    '<iframe src="URL"></iframe>',
    '<embed src="URL">',
    '<object data="URL"></object>',
    '<object src="URL"></object>',
    '<input type="image" src="URL">',
    '<base href="URL">',
    '<svg><image href="URL"/></svg>',
    '<svg><image xlink:href="URL"/></svg>',
    '<svg><use href="URL"></use></svg>',
    '<svg><use xlink:href="URL"/></svg>',
    '<svg><script href="URL"/></svg>',
    '<?xml-stylesheet href="URL"?><svg></svg>',
    '<link rel="preload" as="image" imagesrcset="URL 1x">',
    '<iframe srcdoc="<img src=&quot;URL&quot;>"></iframe>',
    '<noscript><img src="URL"></noscript>',
  ]);
});

test('every loading link rel', () => {
  const rels = [
    'stylesheet', 'preload', 'modulepreload', 'prefetch', 'preconnect', 'dns-prefetch', 'icon', 'shortcut icon',
    'apple-touch-icon', 'manifest', 'alternate stylesheet',
  ];
  loadsIt(rels.map((rel) => `<link rel="${rel}" href="URL">`));
  loadsIt(['<link href="URL" rel=STYLESHEET />']);
  ignores([
    '<link rel="canonical" href="URL">',
    '<link rel="alternate" hreflang="en" href="URL">',
    '<link rel="sitemap" href="URL">',
    '<link rel="me" href="URL">',
  ]);
});

test('protocol-relative URLs with another host are outside', () => {
  assert.deepEqual(outside('<script src="//cdn.example.com/a.js"></script>'), ['//cdn.example.com/a.js']);
  assert.deepEqual(outside('a{background:url(//cdn.example.com/a.png)}', 'css'), ['//cdn.example.com/a.png']);
  assert.deepEqual(outside('fetch("//cdn.example.com/a")', 'js'), ['//cdn.example.com/a']);
  assert.deepEqual(outside('<script src="//suryad2007.github.io/a.js"></script>'), []);
});

test('srcset with several candidates', () => {
  const html = `<img srcset="/a.png 1x, https://a.example.com/b.png 2x,//b.example.com/c.png 640w">
    <source srcset="data:image/png;base64,AA==, https://c.example.com/d.png">`;
  assert.deepEqual(outside(html), [
    'https://a.example.com/b.png',
    '//b.example.com/c.png',
    'https://c.example.com/d.png',
  ]);
});

test('links, text, comments and data scripts are not loads', () => {
  ignores([
    '<a href="URL">Source</a>',
    '<a href="https://apps.apple.com/app/id1" ping="">App Store</a>',
    '<svg><a href="URL"><text>x</text></a></svg>',
    '<form action="URL"></form>',
    '<meta property="og:image" content="URL">',
    '<p>Read URL for more.</p>',
    '<!-- <script src="URL"></script> -->',
    '<div data-url="URL"></div>',
    '<script type="application/ld+json">{"@context":"https://schema.org","url":"URL"}</script>',
    '<script type="application/ld+json">{"x":"fetch(\'URL\')"}</script>',
    '<script type="text/template"><img src="URL"></script>',
    '<textarea><img src="URL"></textarea>',
  ]);
});

test('inline scripts, event handlers, style blocks and style attributes', () => {
  loadsIt([
    '<style>@import "URL";</style>',
    '<style media="print">a{background:url(URL)}</style>',
    '<div style="background-image:url(&quot;URL&quot;)"></div>',
    "<div style='background:url(URL)'></div>",
    '<body onload="fetch(\'URL\')">',
  ]);
  for (const type of ['', ' type="module"', ' type="text/javascript"']) {
    assert.deepEqual(outside(`<script${type}>fetch("${X}")</script>`), [X], type);
  }
  // A script's text is not markup, and a stray quote in a tag does not hide what follows.
  assert.deepEqual(outside(`<script>const a = '<img src="${X}">';</script>`), []);
  assert.deepEqual(outside(`<meta content=it's><img src="${X}">`), [X]);
});

test('CSS url() and @import', () => {
  loadsIt(
    [
      '@import "URL";',
      "@import 'URL' screen;",
      '@import url(URL);',
      '@import url("URL");',
      '@font-face{font-family:a;src:url(URL) format("woff2")}',
      "a{background:url( 'URL' )}",
      'a{background:Url("URL")}',
      'a{background-image:image-set("URL" 1x)}',
      'a{background-image:-webkit-image-set(url(URL) 1x)}',
      'a{background-image:image-set(url("URL") type("image/avif"))}',
    ],
    'css',
  );
  ignores(['/* url(URL) */', 'a::after{content:"url(URL)"}', 'a{--source:"URL"}'], 'css');
});

test('each JavaScript call form, in every quote style', () => {
  const forms = [
    'fetch(URL)',
    'await window.fetch( URL ,{method:"POST"})',
    'import(URL)',
    'import(/* @vite-ignore */ URL)',
    'new Worker(URL,{type:"module"})',
    'new SharedWorker(URL)',
    'navigator.sendBeacon(URL,d)',
    'x.open("GET",URL)',
    "x.open('POST',URL,!0)",
    'x.open(m,URL)',
    'new WebSocket(URL)',
    'new window.EventSource(URL)',
  ];
  for (const quote of ['"', "'", '`']) loadsIt(forms.map((f) => f.replace('URL', `${quote}URL${quote}`)), 'js');
});

test('static import and export from, minified or not', () => {
  loadsIt(
    [
      'import a from"URL";',
      'import{a as b,c}from"URL";',
      "import * as t from 'URL';",
      'import a,{b}from"URL"',
      'import"URL";',
      'export*from"URL";',
      'export{a as default}from "URL"',
      'var a=1;import{b}from"URL"',
    ],
    'js',
  );
});

test('literals that are escaped, joined or filled in', () => {
  assert.deepEqual(outside(String.raw`fetch("https:\/\/cdn.example.com\x2fa")`, 'js'), [X]);
  assert.deepEqual(outside('fetch("https://cdn.example.com/a?q="+q)', 'js'), [`${X}?q=`]);
  // Minifiers turn "a"+q into a template, so a template whose host is already spelled out counts.
  assert.deepEqual(outside('fetch(`https://cdn.example.com/a?q=${q}`)', 'js'), [`${X}?q=`]);
  assert.deepEqual(outside('fetch(`https://${host}/a`);fetch(`https://cdn.${d}/a`);fetch(`${base}/a`)', 'js'), []);
});

test('JavaScript that loads nothing', () => {
  ignores(
    [
      'const a="URL"',
      'window.open("URL","_blank")',
      'location.href="URL"',
      'fetch(url)',
      'prefetch("URL")',
      'throw Error("See URL")',
      'import a from"./a.js";const from="URL"',
      'export const from="URL"',
      'Array.from("URL")',
    ],
    'js',
  );
});

test('XML namespace strings are ignored', () => {
  const ns = 'http://www.w3.org/2000/svg';
  assert.deepEqual(findLoads(`<svg xmlns="${ns}" xmlns:xlink="http://www.w3.org/1999/xlink"></svg>`, 'html'), []);
  assert.deepEqual(findLoads(`document.createElementNS("${ns}","svg")`, 'js'), []);
  assert.deepEqual(findLoads(`@namespace svg url(${ns});`, 'css'), []);
  assert.deepEqual(outside(`a{background:url("data:image/svg+xml,<svg xmlns='${ns}'></svg>")}`, 'css'), []);
});

test('only the waitlist host is allowed, and only for fetch', () => {
  const only = (js: string) => findLoads(js, 'js').map(isAllowed);
  assert.deepEqual(only(`fetch("${site.waitlistUrl}",{method:"POST"})`), [true]);
  assert.deepEqual(only('fetch(`https://abcdefgh.supabase.co/functions/v1/web-waitlist`)'), [true]);
  for (const url of [
    X,
    'http://abcdefgh.supabase.co/functions/v1/web-waitlist',
    '//abcdefgh.supabase.co/a',
    'https://supabase.co.example.com/a',
    'https://notsupabase.co/a',
    'https://abcdefgh.supabase.co@example.com/a',
    'https://example.com/?u=.supabase.co',
  ]) assert.deepEqual(only(`fetch("${url}")`), [false], url);

  const ok = site.waitlistUrl;
  assert.deepEqual(only(`navigator.sendBeacon("${ok}");import("${ok}");x.open("POST","${ok}")`), [false, false, false]);
  for (const html of [
    `<script src="${ok}"></script>`,
    `<link rel="preconnect" href="${ok}">`,
    `<img src="${ok}">`,
  ]) assert.deepEqual(findLoads(html, 'html').map(isAllowed), [false], html);
});
