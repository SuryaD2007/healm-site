/**
 * The live waitlist count, for the v5 site. The web-waitlist v2 endpoint answers GET with the aggregate
 * {ok: true, count: N} (Cache-Control public, max-age 300); POST (the form) is unchanged. Only that one number is
 * read: no email or other personal data is sent or received.
 *
 * The waitlist form's script loads this lazily (with src/lib/waitlist-count-show.ts) only when the live URL and
 * both site.waitlistCount numbers (src/lib/site.ts) are set; until the owner sets them nothing is fetched or shown.
 * tests/waitlist-count.test.ts checks it.
 */
import { site } from './site.ts';

/** How long to wait for the count before giving up (ms). */
export const WAITLIST_COUNT_TIMEOUT_MS = 3000;

/** The count from a parsed reply: only {ok: true, count} with a non-negative safe integer; anything else is null. */
export function parseCountReply(body: unknown): number | null {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
  const { ok, count } = body as { ok?: unknown; count?: unknown };
  if (ok !== true) return null;
  if (typeof count !== 'number' || !Number.isSafeInteger(count) || count < 0) return null;
  return count;
}

export type FetchCountOptions = {
  /** The fetch to use (injected so tests never touch the network). */
  fetch: typeof globalThis.fetch;
  /** The web-waitlist endpoint; defaults to site.waitlistUrl. */
  url?: string;
  /** The time limit in ms; defaults to WAITLIST_COUNT_TIMEOUT_MS. */
  timeoutMs?: number;
};

function usableUrl(url: string): boolean {
  if (url.includes('REPLACE-WITH')) return false;
  try {
    return new URL(url).protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * GETs the count. Null, never a throw, when the URL is the placeholder or not https (no request is made), on a
 * network error, a status other than 200, the time limit, or a body that isn't {ok: true, count}.
 */
export async function fetchWaitlistCount(opts: FetchCountOptions): Promise<number | null> {
  const url = opts.url ?? site.waitlistUrl;
  if (!usableUrl(url)) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), opts.timeoutMs ?? WAITLIST_COUNT_TIMEOUT_MS);
  try {
    const res = await opts.fetch(url, {
      method: 'GET',
      credentials: 'omit',
      headers: { accept: 'application/json' },
      signal: controller.signal,
    });
    if (res.status !== 200) return null;
    return parseCountReply(await res.json());
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export type CountSettings = { minToShow: number | null; roundTo: number | null };

/**
 * The number the site may show: null when there is no count, either setting is null (the default: never show),
 * roundTo is not a whole number of at least 1, or the count is below minToShow. Otherwise the count rounded down
 * to a multiple of roundTo, so the site never overstates it.
 */
export function countToShow(count: number | null, settings: CountSettings): number | null {
  const { minToShow, roundTo } = settings;
  if (count === null || minToShow === null || roundTo === null) return null;
  if (!Number.isSafeInteger(roundTo) || roundTo < 1) return null;
  if (count < minToShow) return null;
  return Math.floor(count / roundTo) * roundTo;
}
