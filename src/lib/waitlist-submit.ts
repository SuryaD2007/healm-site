/**
 * The order a waitlist sign-up runs in, with no DOM and no network of its own: src/scripts/waitlist.ts passes in the
 * parts, tests/waitlist-submit.test.ts passes in fakes. The order keeps the messages true:
 * - The reply rules load before anything is sent, so when they can't load, nothing was sent.
 * - One time limit covers the load and the request. An import can't be aborted, so everything races the timer.
 * - What the page shows happens after the catch: once the server has said yes, a mistake in showDone can't bring up
 *   the offline message. It surfaces in the console instead.
 */
import { OFFLINE_MESSAGE } from './waitlist-form.ts';
import type { Outcome, replyOutcome } from './waitlist-reply.ts';

export interface SubmitSteps {
  /** Loads the rules that read the reply (lazy, to keep them out of the first-load JavaScript). */
  loadRules: () => Promise<typeof replyOutcome>;
  /** Sends the email; the signal cuts it off when the time runs out. */
  send: (signal: AbortSignal) => Promise<Pick<Response, 'status' | 'json'>>;
  /** Starts the time limit, which calls onTimeout when it runs out. Returns what stops it. */
  startTimer: (onTimeout: () => void) => () => void;
  setSending: (on: boolean) => void;
  showDone: () => void;
  showError: (message: string, aboutField: boolean) => void;
}

export async function submitInOrder(steps: SubmitSteps): Promise<void> {
  steps.setSending(true);
  const controller = new AbortController();
  let stopTimer!: () => void;
  const late = new Promise<never>((_, reject) => {
    stopTimer = steps.startTimer(() => {
      // Reject first: an aborted reply body must not win the race and read as an empty reply.
      reject();
      controller.abort();
    });
  });
  const inTime = <T>(work: Promise<T>) => Promise.race([late, work]);
  let outcome: Outcome;
  try {
    const replyOutcome = await inTime(steps.loadRules());
    const res = await inTime(steps.send(controller.signal));
    outcome = replyOutcome(res.status, await inTime(res.json().catch(() => null)));
  } catch {
    // The rules didn't load (nothing was sent), the time ran out, or the network failed.
    outcome = { message: OFFLINE_MESSAGE, aboutField: false };
  } finally {
    stopTimer();
  }
  try {
    if ('done' in outcome) steps.showDone();
    else steps.showError(outcome.message, outcome.aboutField);
  } finally {
    // Whatever happened, the form is never left sending.
    steps.setSending(false);
  }
}
