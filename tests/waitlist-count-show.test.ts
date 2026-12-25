// The waitlist form's live count line: shouldShowCount (src/lib/waitlist-count-show.ts) decides, WaitlistForm.astro
// carries the owner's settings only when the live URL and both numbers are set, and src/scripts/waitlist.ts loads the
// count code lazily and only behind that check. Reads source files only; never touches the network.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { countLine, countLineOn, shouldShowCount } from '../src/lib/waitlist-count-show.ts';
import { site, waitlistReady } from '../src/lib/site.ts';

const read = (rel: string) => readFileSync(new URL(rel, import.meta.url), 'utf8');
const SET = { minToShow: 50, roundTo: 100 };

test('shouldShowCount: nothing while the waitlist URL is the placeholder', () => {
  assert.equal(waitlistReady, false, 'site.waitlistUrl is still the placeholder');
  assert.equal(shouldShowCount(waitlistReady, SET, 1234), null);
  assert.equal(shouldShowCount(false, SET, 1234), null);
});

test('shouldShowCount: nothing while either setting is null', () => {
  assert.equal(shouldShowCount(true, { minToShow: null, roundTo: 100 }, 1234), null);
  assert.equal(shouldShowCount(true, { minToShow: 50, roundTo: null }, 1234), null);
  assert.equal(shouldShowCount(true, { minToShow: null, roundTo: null }, 1234), null);
  assert.equal(shouldShowCount(true, site.waitlistCount, 1234), null, 'the site settings stay null');
});

test('shouldShowCount: nothing below minToShow or without a count', () => {
  assert.equal(shouldShowCount(true, SET, 49), null);
  assert.equal(shouldShowCount(true, SET, null), null);
});

test('shouldShowCount: the count rounded down otherwise', () => {
  assert.equal(shouldShowCount(true, SET, 1234), 1200);
  // Never "0 people": a count that rounds down to 0 does not show.
  assert.equal(shouldShowCount(true, SET, 50), null);
  assert.equal(shouldShowCount(true, SET, 99), null);
  assert.equal(shouldShowCount(true, SET, 100), 100);
  assert.equal(shouldShowCount(true, { minToShow: 1000, roundTo: 1000 }, 12999), 12000);
});

test('countLine: plain words, number formatted en-US', () => {
  assert.equal(countLine(1200), '1,200 people have joined the waitlist.');
  assert.equal(countLine(500), '500 people have joined the waitlist.');
});

test('WaitlistForm.astro: a hidden count element, settings only behind ready and both set', () => {
  const src = read('../src/components/WaitlistForm.astro');
  const el = src.match(/<p\s+class="waitlist-count"[\s\S]*?><\/p>/)?.[0];
  assert.ok(el, 'the count element is in the form');
  assert.match(el, /\shidden\s*>/);
  assert.match(src, /const countOn = countLineOn\(waitlistReady, site\.waitlistCount\);/);
  assert.match(el, /data-waitlist-count-min=\{countOn \? String\(minToShow\) : undefined\}/);
  assert.match(el, /data-waitlist-count-round=\{countOn \? String\(roundTo\) : undefined\}/);
  // No other way onto the element.
  assert.equal(src.match(/data-waitlist-count-min/g)?.length, 1);
  assert.equal(src.match(/data-waitlist-count-round/g)?.length, 1);
  // Not the home page's count-up marker (src/scripts/home-motion-pass.ts counts every [data-count]; the motion test
  // treats any data-<word>-count the same).
  assert.doesNotMatch(el, /\sdata-(?:[a-z]+-)?count(?=[\s=/>])/);
  assert.match(src, /\.waitlist-count\[hidden\] \{ display: none; \}/);
});

test('waitlist.ts: the count code loads lazily, only behind the attribute check', () => {
  const src = read('../src/scripts/waitlist.ts');
  // Never a static import of the count code (it would grow the first-load JavaScript).
  assert.doesNotMatch(src, /^import[^;]*waitlist-count/m);
  const flag = src.indexOf('if (__HEALM_WAITLIST_COUNT__) {');
  assert.ok(flag > 0, 'the build-time flag wraps the count code');
  const guard = src.indexOf("this.querySelector<HTMLElement>('[data-waitlist-count-min][data-waitlist-count-round]');\n      if (count) {");
  assert.ok(guard > flag, 'the attribute check is there, inside the flag');
  const guardBlockEnd = src.indexOf('\n      }', guard);
  const block = src.slice(guard, guardBlockEnd);
  // The only mention of the count code is the dynamic import inside the guard, after load.
  const imports = [...src.matchAll(/import\('@\/lib\/waitlist-count[^']*'\)/g)].map((m) => m.index!);
  assert.equal(imports.length, 1);
  assert.ok(imports[0]! > guard && imports[0]! < guardBlockEnd, 'the count code loads only behind the check');
  assert.match(block, /import\('@\/lib\/waitlist-count-show'\)\.then\(\(m\) => m\.fillCount\(/);
  assert.match(block, /addEventListener\('load', show/);
  assert.equal(src.match(/fillCount|fetchWaitlistCount/g)?.length, 1);
});

test('countLineOn: on only when ready and both set; the build flag follows it and is off today', () => {
  assert.equal(countLineOn(true, SET), true);
  assert.equal(countLineOn(false, SET), false);
  assert.equal(countLineOn(true, { minToShow: null, roundTo: 100 }), false);
  assert.equal(countLineOn(true, { minToShow: 50, roundTo: null }), false);
  assert.equal(countLineOn(waitlistReady, site.waitlistCount), false);
  const config = read('../astro.config.mjs');
  assert.match(config, /__HEALM_WAITLIST_COUNT__: JSON\.stringify\(countLineOn\(waitlistReady, siteSettings\.waitlistCount\)\)/);
});

test('fillCount: fetches the count, then shows the rounded line or stays hidden', async () => {
  const lib = read('../src/lib/waitlist-count-show.ts');
  const body = lib.slice(lib.indexOf('export async function fillCount'));
  assert.match(lib, /^import \{[^}]*fetchWaitlistCount[^}]*\} from '\.\/waitlist-count\.ts';/m);
  assert.match(body, /fetchWaitlistCount\(\{ fetch: /);
  assert.match(body, /shouldShowCount\(ready, settings, count\)/);
  assert.match(body, /if \(shown === null\) return;\s*el\.textContent = countLine\(shown\);\s*el\.hidden = false;/);
  // Never throws: any failure leaves the line hidden, with no error shown.
  assert.match(body, /^\s*try \{[\s\S]*\} catch \{/m);
});

test('fillCount: a reply below the minimum or a failed fetch leaves the line hidden; a good one shows it', async () => {
  const { fillCount } = await import('../src/lib/waitlist-count-show.ts');
  const realFetch = globalThis.fetch;
  const make = () => ({ dataset: { waitlistCountMin: '50', waitlistCountRound: '100' }, hidden: true, textContent: '' });
  const url = 'https://example.invalid/functions/v1/web-waitlist';
  try {
    globalThis.fetch = (async () => new Response(JSON.stringify({ ok: true, count: 1234 }), { status: 200 })) as typeof fetch;
    const good = make();
    await fillCount(good as unknown as HTMLElement, true, url);
    assert.equal(good.hidden, false);
    assert.equal(good.textContent, '1,200 people have joined the waitlist.');

    const notReady = make();
    await fillCount(notReady as unknown as HTMLElement, false, url);
    assert.equal(notReady.hidden, true);

    globalThis.fetch = (async () => new Response(JSON.stringify({ ok: true, count: 12 }), { status: 200 })) as typeof fetch;
    const few = make();
    await fillCount(few as unknown as HTMLElement, true, url);
    assert.equal(few.hidden, true);
    assert.equal(few.textContent, '');

    globalThis.fetch = (async () => new Response(JSON.stringify({ ok: true, count: 60 }), { status: 200 })) as typeof fetch;
    const roundsToZero = make();
    await fillCount(roundsToZero as unknown as HTMLElement, true, url);
    assert.equal(roundsToZero.hidden, true, 'never "0 people have joined the waitlist."');
    assert.equal(roundsToZero.textContent, '');

    globalThis.fetch = (async () => { throw new TypeError('offline'); }) as typeof fetch;
    const failed = make();
    await fillCount(failed as unknown as HTMLElement, true, url);
    assert.equal(failed.hidden, true);
  } finally {
    globalThis.fetch = realFetch;
  }
});
