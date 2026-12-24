/**
 * The waitlist form's rules, with no DOM: the email check, the request body for the web-waitlist endpoint,
 * how long to wait for it, and what to show for its HTTP status and reply ({ok: true} or {ok: false, error}).
 * src/scripts/waitlist.ts wires them up; tests/waitlist.test.ts checks them against that contract.
 */

// The server's own check (the app's waitlist uses the same pattern).
export const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const FAILED_MESSAGE = 'That didn’t go through. Try again in a moment.';
export const OFFLINE_MESSAGE = 'That didn’t go through. Check your connection and try again.';
/** The web-waitlist v2 endpoint's rate limit (HTTP 429). */
export const RATE_LIMITED_MESSAGE = 'Too many tries just now. Wait a minute and try again.';

/** How long the form waits for the endpoint before it gives up and shows OFFLINE_MESSAGE. */
export const WAITLIST_TIMEOUT_MS = 15000;

/** True when the email, trimmed, looks like an address. */
export function emailLooksRight(raw: string): boolean {
  return EMAIL.test(raw.trim());
}

/** What to fix in the email, or null when it looks right. */
export function emailProblem(raw: string): string | null {
  const email = raw.trim();
  if (EMAIL.test(email)) return null;
  return email ? 'That email looks incomplete. Check it, like name@example.com.' : 'Enter your email, like name@example.com.';
}

/** The JSON body for the web-waitlist endpoint. `website` is the honeypot, passed through as is. */
export function requestBody(email: string, website: string): string {
  return JSON.stringify({ email, source: 'web', website });
}

/** What the form says while the waitlist URL is still the placeholder. */
export function notReadyMessage(contact: string): string {
  return `The waitlist opens soon. Until then, email ${contact} and you’re on it.`;
}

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
