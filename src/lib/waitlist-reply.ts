/**
 * What the waitlist form shows for the web-waitlist endpoint's HTTP status and JSON reply ({ok: true} or
 * {ok: false, error}). Its own module so src/scripts/waitlist.ts can load it with import() when someone submits:
 * the home page's first-load JavaScript has a gzip budget (scripts/check-bundle.mjs). src/lib/waitlist.ts
 * re-exports all of it; tests/waitlist.test.ts checks it there.
 */

export const FAILED_MESSAGE = 'That didn’t go through. Try again in a moment.';
/** The web-waitlist v2 endpoint's rate limit (HTTP 429). */
export const RATE_LIMITED_MESSAGE = 'Too many tries just now. Wait a minute and try again.';

/** Shown when the email was refused (400, 409, 413, 422) without short plain words the site can vouch for. */
export const REFUSED_MESSAGE = 'That email didn’t go through. Check it and try again.';

/** The longest server error the form will show. */
const MAX_SHOWN = 160;

/** True when the server's words are short plain text: no markup, no links, no control characters. */
function safeToShow(s: string): boolean {
  if (s.length < 1 || s.length > MAX_SHOWN) return false;
  if (/[<>]/.test(s)) return false;
  if (/http|www\.|:\/\//i.test(s)) return false;
  return !/[\u0000-\u001f\u007f-\u009f]/.test(s);
}

export type Outcome = { done: true } | { message: string; aboutField: boolean };

/**
 * Turns the HTTP status and the parsed reply (null when the body wasn't JSON) into what to show:
 * - 429 (rate limited): RATE_LIMITED_MESSAGE, whatever the body says.
 * - 5xx: FAILED_MESSAGE, even when the body has an error, so the server's internals never show.
 * - 2xx with {ok: true}: done.
 * - 400, 409, 422: the server's own words, trimmed, when they are short plain text (1 to 160 characters, no '<'
 *   or '>', no 'http', 'www.' or '://', no control characters). Otherwise (unsafe, empty or non-string error,
 *   no error, non-JSON body) REFUSED_MESSAGE. Either way it is about the email, so it marks the field.
 * - 413 (too long): REFUSED_MESSAGE, whatever the body says; also about the email, so it marks the field.
 * - Any other 4xx (401, 403, 404, 405, 408 and so on): the endpoint's problem, not the email's, so FAILED_MESSAGE
 *   with the field left alone, and never the server's words.
 * - Anything else: FAILED_MESSAGE.
 */
export function replyOutcome(status: number, reply: unknown): Outcome {
  const failed = { message: FAILED_MESSAGE, aboutField: false };
  if (status === 429) return { message: RATE_LIMITED_MESSAGE, aboutField: false };
  if (status >= 500) return failed;
  const body = reply && typeof reply === 'object' ? (reply as { ok?: unknown; error?: unknown }) : null;
  if (status >= 200 && status < 300) return body?.ok === true ? { done: true } : failed;
  if (status === 413) return { message: REFUSED_MESSAGE, aboutField: true };
  if (status === 400 || status === 409 || status === 422) {
    const said = typeof body?.error === 'string' ? body.error.trim() : '';
    return { message: safeToShow(said) ? said : REFUSED_MESSAGE, aboutField: true };
  }
  return failed;
}
