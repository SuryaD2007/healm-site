// The waitlist count helper (src/lib/waitlist-count.ts) against the web-waitlist v2 contract: GET answers the
// aggregate {ok: true, count: N}. Every fetch here is fake; no request leaves the machine.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  WAITLIST_COUNT_TIMEOUT_MS,
  countToShow,
  fetchWaitlistCount,
  parseCountReply,
} from '../src/lib/waitlist-count.ts';
import { site } from '../src/lib/site.ts';

const URL_OK = 'https://example.supabase.co/functions/v1/web-waitlist';

type Call = { url: string; init: RequestInit | undefined };

/** A fake fetch that records its calls and answers with the given status and body text. */
function fakeFetch(status: number, body: string) {
  const calls: Call[] = [];
  const fetch = (async (url: string, init?: RequestInit) => {
    calls.push({ url: String(url), init });
    return new Response(body, { status, headers: { 'content-type': 'application/json' } });
  }) as typeof globalThis.fetch;
  return { fetch, calls };
}

test('parseCountReply accepts {ok: true, count} with a non-negative safe integer', () => {
  assert.equal(parseCountReply({ ok: true, count: 0 }), 0);
  assert.equal(parseCountReply({ ok: true, count: 1234 }), 1234);
});

test('parseCountReply rejects anything else', () => {
  for (const body of [
    null,
    undefined,
    'ok',
    42,
    [],
    {},
    { ok: false, count: 10 },
    { ok: 'true', count: 10 },
    { ok: true },
    { ok: true, count: -1 },
    { ok: true, count: 1.5 },
    { ok: true, count: '10' },
    { ok: true, count: Number.NaN },
    { ok: true, count: Number.POSITIVE_INFINITY },
    { ok: true, count: Number.MAX_SAFE_INTEGER + 1 },
  ]) {
    assert.equal(parseCountReply(body), null, JSON.stringify(body));
  }
});

test('a good reply gives the count', async () => {
  const { fetch, calls } = fakeFetch(200, JSON.stringify({ ok: true, count: 512 }));
  assert.equal(await fetchWaitlistCount({ fetch, url: URL_OK }), 512);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, URL_OK);
});

test('the request is a GET with no body and no credentials', async () => {
  const { fetch, calls } = fakeFetch(200, JSON.stringify({ ok: true, count: 1 }));
  await fetchWaitlistCount({ fetch, url: URL_OK });
  const init = calls[0].init ?? {};
  assert.equal(init.method ?? 'GET', 'GET');
  assert.equal(init.body, undefined);
  assert.equal(init.credentials, 'omit');
  assert.ok(init.signal instanceof AbortSignal);
});

test('ok false, a negative, float or string count give null', async () => {
  for (const body of [
    { ok: false, count: 5 },
    { ok: false, error: 'nope' },
    { ok: true, count: -3 },
    { ok: true, count: 2.5 },
    { ok: true, count: '7' },
  ]) {
    const { fetch } = fakeFetch(200, JSON.stringify(body));
    assert.equal(await fetchWaitlistCount({ fetch, url: URL_OK }), null, JSON.stringify(body));
  }
});

test('a body that is not JSON gives null', async () => {
  const { fetch } = fakeFetch(200, '<html>oops</html>');
  assert.equal(await fetchWaitlistCount({ fetch, url: URL_OK }), null);
});

test('a non-200 status gives null, even with a good body', async () => {
  for (const status of [500, 503, 429, 404, 204]) {
    const { fetch } = fakeFetch(status, status === 204 ? '' : JSON.stringify({ ok: true, count: 9 }));
    assert.equal(await fetchWaitlistCount({ fetch, url: URL_OK }), null, String(status));
  }
});

test('a network error gives null and never throws', async () => {
  const fetch = (async () => {
    throw new TypeError('Failed to fetch');
  }) as typeof globalThis.fetch;
  assert.equal(await fetchWaitlistCount({ fetch, url: URL_OK }), null);
});

test('a fetch that never answers is aborted at the time limit and gives null', async () => {
  let aborted = false;
  const fetch = ((_url: string, init?: RequestInit) =>
    new Promise<Response>((_resolve, reject) => {
      init?.signal?.addEventListener('abort', () => {
        aborted = true;
        reject(new DOMException('aborted', 'AbortError'));
      });
    })) as typeof globalThis.fetch;
  const started = Date.now();
  assert.equal(await fetchWaitlistCount({ fetch, url: URL_OK, timeoutMs: 20 }), null);
  assert.equal(aborted, true);
  assert.ok(Date.now() - started < 1000);
});

test('the default time limit is 3 seconds', () => {
  assert.equal(WAITLIST_COUNT_TIMEOUT_MS, 3000);
});

test('the placeholder URL makes no request at all', async () => {
  const { fetch, calls } = fakeFetch(200, JSON.stringify({ ok: true, count: 1 }));
  assert.equal(await fetchWaitlistCount({ fetch, url: 'https://REPLACE-WITH-REF.supabase.co/functions/v1/web-waitlist' }), null);
  assert.equal(calls.length, 0);
});

test('the default URL is site.waitlistUrl', async () => {
  const { fetch, calls } = fakeFetch(200, JSON.stringify({ ok: true, count: 3 }));
  const got = await fetchWaitlistCount({ fetch });
  if (site.waitlistUrl.includes('REPLACE-WITH')) {
    assert.equal(got, null);
    assert.equal(calls.length, 0);
  } else {
    assert.equal(calls[0].url, site.waitlistUrl);
  }
});

test('a non-https URL makes no request', async () => {
  for (const url of ['http://example.supabase.co/functions/v1/web-waitlist', 'ftp://example.com/x', 'not a url', '']) {
    const { fetch, calls } = fakeFetch(200, JSON.stringify({ ok: true, count: 1 }));
    assert.equal(await fetchWaitlistCount({ fetch, url }), null, url);
    assert.equal(calls.length, 0, url);
  }
});

test('countToShow is null while either setting is null', () => {
  assert.equal(countToShow(500, { minToShow: null, roundTo: null }), null);
  assert.equal(countToShow(500, { minToShow: 100, roundTo: null }), null);
  assert.equal(countToShow(500, { minToShow: null, roundTo: 10 }), null);
});

test('the site ships with both settings null, so the count never shows', () => {
  assert.equal(site.waitlistCount.minToShow, null);
  assert.equal(site.waitlistCount.roundTo, null);
  assert.equal(countToShow(10_000, site.waitlistCount), null);
});

test('countToShow is null for a null count or one below the minimum', () => {
  const settings = { minToShow: 100, roundTo: 10 };
  assert.equal(countToShow(null, settings), null);
  assert.equal(countToShow(99, settings), null);
  assert.equal(countToShow(0, settings), null);
});

test('countToShow rounds down to a multiple of roundTo', () => {
  const settings = { minToShow: 100, roundTo: 50 };
  assert.equal(countToShow(100, settings), 100);
  assert.equal(countToShow(149, settings), 100);
  assert.equal(countToShow(150, settings), 150);
  assert.equal(countToShow(1234, { minToShow: 0, roundTo: 1 }), 1234);
  assert.equal(countToShow(1234, { minToShow: 1000, roundTo: 1000 }), 1000);
});

test('countToShow treats a roundTo below 1 or not an integer as invalid', () => {
  for (const roundTo of [0, -10, 2.5, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.equal(countToShow(500, { minToShow: 0, roundTo }), null, String(roundTo));
  }
});
