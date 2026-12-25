/**
 * The waitlist form's first-load rules, with no DOM: the email check, the request body for the web-waitlist
 * endpoint and how long to wait for it. src/scripts/waitlist.ts imports these up front; the reply rules
 * (./waitlist-reply) load when someone submits. src/lib/waitlist.ts re-exports both.
 */

// The server's own check (the app's waitlist uses the same pattern).
export const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const OFFLINE_MESSAGE = 'That didn’t go through. Check your connection and try again.';

/** How long the form waits for the endpoint before it gives up and shows OFFLINE_MESSAGE. */
export const WAITLIST_TIMEOUT_MS = 15000;

// EMAIL plus what the web-waitlist endpoint also needs: 254 characters at most, a local part of 64 at most, domain
// labels of 63 at most with none empty (no leading, trailing or doubled dot), no hyphen at either end of the domain.
// Kept as one pattern so the first-load bundle stays within its budget. No lookbehind: this runs in the browser, and
// Safari before 16.4 cannot parse one. The lookahead after the @ refuses a domain that starts or ends with a hyphen.
const LIMITS = /^(?!.{255})[^\s@]{1,64}@(?!-|.*-$)([^\s@.]{1,63}\.)+[^\s@.]{1,63}$/;

/** True when the email, trimmed, looks like an address the endpoint can take (LIMITS implies EMAIL). */
export function emailLooksRight(raw: string): boolean {
  return LIMITS.test(raw.trim());
}

/** What to fix in the email, or null when it looks right. */
export function emailProblem(raw: string): string | null {
  if (emailLooksRight(raw)) return null;
  return raw.trim() ? 'That email looks incomplete. Check it, like name@example.com.' : 'Enter your email, like name@example.com.';
}

/** The JSON body for the web-waitlist endpoint. `website` is the honeypot, passed through as is. */
export function requestBody(email: string, website: string): string {
  return JSON.stringify({ email, source: 'web', website });
}

/** What the form says while the waitlist URL is still the placeholder. */
export function notReadyMessage(contact: string): string {
  return `The waitlist opens soon. Until then, email ${contact} and you’re on it.`;
}
