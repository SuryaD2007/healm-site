/**
 * Waits for the page to stop scrolling (homepage v4, Task 12). Some work is a long task on a phone: the live 3D Cuff
 * taking the page's one WebGL renderer (src/lib/cuff3d/client.ts, src/lib/cuff-lineup.ts) resizes the canvas and
 * readies its shaders. Done in the middle of a scroll, it drops frames (scripts/frame-check.mjs); done once the scroll
 * rests, nobody sees it, and until then the spot shows its still, rendered from the same model.
 *
 *   whenScrollRests(() => stage.wake());
 *
 * Any scroll counts: the page's, and a row that scrolls sideways (the lineup's cards on a phone), through one passive
 * listener on the document, capturing, since a scroll event doesn't bubble. It is added when this module loads (with
 * the page's first scripts), so a scroll already under way when the work is asked for is seen.
 *
 * restWatcher holds the rule with an injected clock, so tests/scroll-rest.test.ts runs it without a browser.
 */

/** How long the page must be still: long enough to see the scroll has stopped, short enough not to feel late. */
export const REST_MS = 150;

export interface Clock {
  now(): number;
  later(fn: () => void, ms: number): void;
}

export function restWatcher(clock: Clock) {
  let last = Number.NEGATIVE_INFINITY;
  return {
    /** The page scrolled now. */
    scrolled() {
      last = clock.now();
    },
    /** Runs `fn` once the page has not scrolled for REST_MS: at once if it isn't scrolling. */
    whenRested(fn: () => void) {
      const check = () => {
        const quiet = clock.now() - last;
        if (quiet >= REST_MS) fn();
        else clock.later(check, REST_MS - quiet);
      };
      check();
    },
  };
}

let page: ReturnType<typeof restWatcher> | null = null;

function pageWatcher() {
  if (!page) {
    const watcher = restWatcher({ now: () => performance.now(), later: (fn, ms) => void setTimeout(fn, ms) });
    document.addEventListener('scroll', () => watcher.scrolled(), { capture: true, passive: true });
    page = watcher;
  }
  return page;
}

/** Runs `fn` once the page (or any part of it) has stopped scrolling. */
export function whenScrollRests(fn: () => void): void {
  pageWatcher().whenRested(fn);
}

// Listen from the start, so a scroll under way before the first call counts.
if (typeof document !== 'undefined') pageWatcher();
