/**
 * The waitlist form's rules, with no DOM, in one place: the email check, the request body for the web-waitlist
 * endpoint, how long to wait for it (WAITLIST_TIMEOUT_MS), and what to show for its HTTP status and reply
 * ({ok: true} or {ok: false, error}; replyOutcome, RATE_LIMITED_MESSAGE). tests/waitlist.test.ts checks them
 * here against that contract.
 *
 * They live in two modules so the home page's first-load JavaScript stays inside its gzip budget
 * (scripts/check-bundle.mjs): src/scripts/waitlist.ts imports ./waitlist-form up front and loads ./waitlist-reply
 * with import() when someone submits. The form script must not import this file, or the reply rules load up front.
 */
export * from './waitlist-form.ts';
export * from './waitlist-reply.ts';
