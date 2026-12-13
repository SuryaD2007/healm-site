/**
 * The waitlist form's rules, with no DOM: the email check, the request body for the web-waitlist endpoint,
 * and what to show for its reply ({ok: true} or {ok: false, error}). src/scripts/waitlist.ts wires them up;
 * tests/waitlist.test.ts checks them against that contract.
 */

// The server's own check (the app's waitlist uses the same pattern).
export const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const FAILED_MESSAGE = 'That didn’t go through. Try again in a moment.';
export const OFFLINE_MESSAGE = 'That didn’t go through. Check your connection and try again.';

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
 * Turns a parsed reply (null when the body wasn't JSON) into what to show. The server's own words are about
 * the email (already listed, not accepted), so they mark the field; a bare failure does not.
 */
export function replyOutcome(reply: unknown): Outcome {
  if (reply && typeof reply === 'object' && (reply as { ok?: unknown }).ok) return { done: true };
  const error = reply && typeof reply === 'object' ? (reply as { error?: unknown }).error : undefined;
  const said = typeof error === 'string' ? error.trim() : '';
  return said ? { message: said, aboutField: true } : { message: FAILED_MESSAGE, aboutField: false };
}
