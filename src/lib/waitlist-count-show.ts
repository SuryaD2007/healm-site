/**
 * Whether the waitlist form shows the live count, and its words. The form's script (src/scripts/waitlist.ts) loads
 * this lazily, only when WaitlistForm.astro put the owner's settings on the count element (the live waitlist URL is
 * set and both site.waitlistCount numbers are set). tests/waitlist-count-show.test.ts checks it.
 */
import { countToShow, fetchWaitlistCount, type CountSettings } from './waitlist-count.ts';

/**
 * Whether the count line is on at all: the live waitlist URL is set (ready) and the owner set both numbers. The form
 * (WaitlistForm.astro) puts the settings on its count line only then, and astro.config.mjs builds the form script's
 * count code in only then (__HEALM_WAITLIST_COUNT__), so while it is off the page fetches nothing and ships no bytes.
 */
export function countLineOn(ready: boolean, settings: CountSettings): boolean {
  return ready && settings.minToShow !== null && settings.roundTo !== null;
}

/**
 * The rounded count to show, or null: null while the waitlist is not ready (the placeholder URL), while either
 * setting is null, or when countToShow gives null (no count, or below minToShow).
 */
export function shouldShowCount(ready: boolean, settings: CountSettings, count: number | null): number | null {
  if (!countLineOn(ready, settings)) return null;
  // A count that rounds down to 0 (minToShow below roundTo) would say "0 people" while people have joined: never shown.
  const n = countToShow(count, settings);
  return n === null || n < 1 ? null : n;
}

/** The line under the form, with the count rounded down by countToShow. Listed in docs/COPY.md ("Count line"). */
export function countLine(count: number): string {
  const n = count.toLocaleString('en-US');
  return `${n} people have joined the waitlist.`;
}

/**
 * Fills the form's count line (it carries data-waitlist-count-min and data-waitlist-count-round) from the live count,
 * and unhides it only when shouldShowCount gives a number. fetchWaitlistCount sends nothing about the visitor (a GET
 * with credentials omitted) and gives null on a failure or its time limit, so the line just stays hidden. Never throws.
 */
export async function fillCount(el: HTMLElement, ready: boolean, url: string): Promise<void> {
  try {
    const settings = { minToShow: Number(el.dataset.waitlistCountMin), roundTo: Number(el.dataset.waitlistCountRound) };
    const count = await fetchWaitlistCount({ fetch: globalThis.fetch.bind(globalThis), url });
    const shown = shouldShowCount(ready, settings, count);
    if (shown === null) return;
    el.textContent = countLine(shown);
    el.hidden = false;
  } catch {
    // Stays hidden: the count is a nice-to-have, never an error.
  }
}
