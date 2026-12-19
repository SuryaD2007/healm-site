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
/**
 * And how many new frames must be drawn after that with no scroll (where the clock sees frames: the page's animation
 * timeline, which moves on once a frame; nothing is animated or scheduled per frame). A phone that can't keep up draws a frame every 150 ms or more in the middle of a scroll, so
 * time alone takes a slow frame for a stop and wakes the 3D mid-scroll (the Task 12 follow-up found it in
 * scripts/frame-check.mjs on a busy machine: a 100 to 600 ms task). A scroll shows by the next frame, so frames going
 * by with none means the page has really stopped, however slow its frames.
 */
export const REST_FRAMES = 3;

export interface Clock {
  now(): number;
  later(fn: () => void, ms: number): void;
  /**
   * The time of the last frame the page drew (document.timeline.currentTime: it moves on once a frame), or null.
   * Without it, REST_MS alone decides.
   */
  frameTime?(): number | null;
}

/** How often the frames are looked at once the time is up: about a frame at 60 Hz. */
const FRAME_POLL_MS = 16;

export function restWatcher(clock: Clock) {
  let last = Number.NEGATIVE_INFINITY;
  let scrolls = 0;
  return {
    /** The page scrolled now. */
    scrolled() {
      last = clock.now();
      scrolls++;
    },
    /**
     * Runs `fn` once the page has not scrolled for REST_MS and, where the clock sees frames, REST_FRAMES new frames
     * have been drawn after that with no scroll: at once if it has never scrolled.
     */
    whenRested(fn: () => void) {
      let seen = scrolls;
      let frame: number | null = null;
      let quietFrames = 0;
      const check = () => {
        if (scrolls !== seen) {
          seen = scrolls;
          quietFrames = 0;
          frame = null;
        }
        const quiet = clock.now() - last;
        const drawn = clock.frameTime?.() ?? null;
        if (quiet < REST_MS) {
          clock.later(check, REST_MS - quiet);
          return;
        }
        if (drawn === null || last === Number.NEGATIVE_INFINITY) {
          fn();
          return;
        }
        if (frame !== null && drawn !== frame) quietFrames++;
        frame = drawn;
        if (quietFrames >= REST_FRAMES) fn();
        else clock.later(check, FRAME_POLL_MS);
      };
      check();
    },
  };
}

let page: ReturnType<typeof restWatcher> | null = null;

function pageWatcher() {
  if (!page) {
    const timeline = document.timeline as { currentTime: number | { value: number } | null } | undefined;
    const watcher = restWatcher({
      now: () => performance.now(),
      later: (fn, ms) => void setTimeout(fn, ms),
      frameTime: () => {
        const t = timeline?.currentTime;
        return t == null ? null : typeof t === 'number' ? t : t.value;
      },
    });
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
