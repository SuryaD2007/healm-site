// After-build check: every <a href> to another host uses https and a host on the allow list
// (tests/outbound-links-allow.json). Needs `npm run build` first.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import allow from './outbound-links-allow.json' with { type: 'json' };

const DIST = join(import.meta.dirname, '..', 'dist');
const SITE_HOST = 'suryad2007.github.io';
const ALLOWED = new Set(Object.keys(allow));

/** Every problem with outbound <a href> links in one page of HTML. */
function outboundProblems(html: string, allowed: Set<string> = ALLOWED): string[] {
  const out: string[] = [];
  const clean = html.replace(/<!--[\s\S]*?-->/g, '');
  for (const m of clean.matchAll(/<a\b[^>]*?\shref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi)) {
    const href = (m[1] ?? m[2] ?? m[3]).trim();
    if (/^(mailto|tel|sms):/i.test(href)) continue;
    const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(href)?.[1];
    const protoRel = href.startsWith('//') || href.startsWith('\\\\');
    if (!scheme && !protoRel) continue; // relative path, #hash or ?query
    let url: URL;
    try {
      url = new URL(protoRel ? `https:${href.replace(/\\/g, '/').slice(2)}` : href);
    } catch {
      out.push(`unreadable link: ${href}`);
      continue;
    }
    if (protoRel) out.push(`protocol-relative link (use https://): ${href}`);
    else if (scheme!.toLowerCase() !== 'https') out.push(`not https (${scheme}:): ${href}`);
    if (url.hostname === SITE_HOST && url.protocol === 'https:') continue;
    if (!allowed.has(url.hostname)) out.push(`host not on the allow list (${url.hostname}): ${href}`);
  }
  return out;
}

test('http:// links are caught', () => {
  assert.equal(outboundProblems('<a href="http://apps.apple.com/a">x</a>').length, 1);
});

test('an unlisted host is caught', () => {
  const p = outboundProblems('<a href="https://evil.example.com/a">x</a>');
  assert.equal(p.length, 1);
  assert.match(p[0], /allow list/);
  assert.equal(outboundProblems('<a href="https://apps.apple.com.evil.test/a">x</a>').length, 1);
});

test('a protocol-relative //host link is caught', () => {
  assert.ok(outboundProblems('<a href="//apps.apple.com/a">x</a>').length >= 1);
  assert.ok(outboundProblems('<a href="//evil.example.com/a">x</a>').length >= 1);
});

test('a data-href before the real href does not hide it', () => {
  assert.ok(outboundProblems('<a data-href="/x" href="http://evil.example.com">x</a>').length >= 1);
});

test('an uppercase scheme is still checked', () => {
  assert.equal(outboundProblems('<a href="HTTP://apps.apple.com/a">x</a>').length, 1);
  assert.equal(outboundProblems('<a href="HTTPS://EVIL.example.com/a">x</a>').length, 1);
  assert.deepEqual(outboundProblems('<a href="HTTPS://APPS.APPLE.COM/a">x</a>'), []);
});

test("the site's own links, mailto, tel and listed hosts pass", () => {
  assert.deepEqual(
    outboundProblems(
      `<a href="/healm-site/privacy.html">p</a><a href="#top">t</a><a href="a.html">a</a>
       <a href="mailto:gethealm@gmail.com">m</a><a href="tel:988">c</a>
       <a href="https://${SITE_HOST}/healm-site/">home</a><a href="https://testflight.apple.com/join/x">tf</a>`,
    ),
    [],
  );
  assert.ok(outboundProblems(`<a href="http://${SITE_HOST}/a">x</a>`).length >= 1);
});

test('built pages link out only to allowed hosts over https', () => {
  assert.ok(existsSync(DIST), 'no dist/: run npm run build first');
  const pages = readdirSync(DIST, { recursive: true, withFileTypes: true }).filter(
    (e) => e.isFile() && e.name.endsWith('.html'),
  );
  assert.ok(pages.length > 0, 'dist/ has no pages');
  const failures = pages.flatMap((e) =>
    outboundProblems(readFileSync(join(e.parentPath, e.name), 'utf8')).map((p) => `${e.name}: ${p}`),
  );
  assert.deepEqual(failures, []);
});
