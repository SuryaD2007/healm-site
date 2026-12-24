/**
 * What the waitlist form shows for the web-waitlist endpoint's HTTP status and JSON reply ({ok: true} or
 * {ok: false, error}). Its own module so src/scripts/waitlist.ts can load it with import() when someone submits:
 * the home page's first-load JavaScript has a gzip budget (scripts/check-bundle.mjs). src/lib/waitlist.ts
 * re-exports all of it; tests/waitlist.test.ts checks it there.
 */

export const FAILED_MESSAGE = 'That didn’t go through. Try again in a moment.';
/** The web-waitlist v2 endpoint's rate limit (HTTP 429). */
export const RATE_LIMITED_MESSAGE = 'Too many tries just now. Wait a minute and try again.';

export type Outcome = { done: true } | { message: string; aboutField: boolean };

/**
 * Turns the HTTP status and the parsed reply (null when the body wasn't JSON) into what to show:
 * - 429 (rate limited): RATE_LIMITED_MESSAGE, whatever the body says.
 * - 5xx: FAILED_MESSAGE, even when the body has an error, so the server's internals never show.
 * - 2xx with {ok: true}: done.
 * - Any other 4xx with an error string: the server's own words, trimmed. They are about the email (already
 *   listed, not accepted), so they mark the field.
 * - Anything else: FAILED_MESSAGE. Only the server's own words about the email mark the field.
 */
export function replyOutcome(status: number, reply: unknown): Outcome {
  const failed = { message: FAILED_MESSAGE, aboutField: false };
  if (status === 429) return { message: RATE_LIMITED_MESSAGE, aboutField: false };
  if (status >= 500) return failed;
  const body = reply && typeof reply === 'object' ? (reply as { ok?: unknown; error?: unknown }) : null;
  if (status >= 200 && status < 300) return body?.ok === true ? { done: true } : failed;
  if (status >= 400 && status < 500) {
    const said = typeof body?.error === 'string' ? body.error.trim() : '';
    if (said) return { message: said, aboutField: true };
  }
  return failed;
}
