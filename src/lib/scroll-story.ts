/**
 * pinStory: a scroll-pinned story for the homepage (docs/superpowers/plans/2026-12-14-homepage-v4.md). Task 5's inside
 * story built it; the Sick Warning story (Task 6), Built for students and How the Cuff knows (Task 10) and What the
 * Cuff tracks (Task 18) reuse it. tests/inside-story.test.ts holds the rules.
 *
 *   const story = pinStory(pinEl, stepEls, ({ progress, step }) => cuff.open(progress), { lead: 0.2, needs3d: true });
 *
 * What it does:
 *   - Pins `section` (the element that holds still: a whole section, or the part of one with the stage and its steps)
 *     from the top of the view for a scroll of about `STEP_SCREENS` view heights per step, shorter on phones, through
 *     gsap ScrollTrigger. The site's lenis (src/scripts/smooth.ts) smooths the scroll with a mouse or trackpad.
 *   - Reports the pin's progress on every scroll (`onProgress`): 0 to 1, the step in view, and how far into it. The
 *     first `lead` of the pin comes before the first step (the inside story opens the Cuff there).
 *   - Shows each step in turn by marking it, so the section's own CSS can fade it, with transform and opacity only:
 *     the section gets data-story="pinned" and each step data-story-step="past", "current" or "next". It writes only
 *     when the step changes, and never an inline style. It runs no loop of its own: ScrollTrigger calls it on scroll.
 *
 * No pin (data-story="static", every step shown, and onProgress called once with the final state):
 *   - Reduce Motion: no pin, no scrub, no smooth scroll; the section's CSS keeps only fades;
 *   - a window under MIN_PIN_HEIGHT tall (a phone on its side): no room to pin;
 *   - with `needs3d`, no WebGL or a low-power phone: the 3D keeps its still, so the story shows its final state;
 *   - and if gsap can't be loaded.
 * With no JavaScript at all the page is that same final state, so the HTML holds every step visible.
 *
 * gsap, ScrollTrigger and lenis load lazily, after first paint and only where the story pins, so they stay out of the
 * home page's first-load JavaScript (scripts/check-bundle.mjs). The WebGL probe waits for the same quiet moment.
 */
import { prefersReducedMotion } from './motion.ts';
import { hasWebGL, lowPower } from './cuff3d/device.ts';

export type StoryMode = 'pinned' | 'static';

export interface StoryState {
  /** How far through the pin, 0 to 1. The final state is 1. */
  progress: number;
  /** The step in view, from 0; -1 during the lead, before the first step. */
  step: number;
  /** How far into that step (or into the lead), 0 to 1. */
  local: number;
}

export interface PinStoryOptions {
  /** The share of the pin before the first step (0 to 0.5): room for the scene to set itself up. Default 0. */
  lead?: number;
  /** The story drives the live 3D Cuff: pin only where it runs (WebGL, and not a low-power phone). Default false. */
  needs3d?: boolean;
}

export interface Story {
  /** 'pinned' while the pin is coming or in place; 'static' once the story shows its final state instead. */
  readonly mode: StoryMode;
  /** Settles once the pin is in place, or the final state is shown. */
  readonly ready: Promise<void>;
  /** Removes the pin and leaves the story in its final state. */
  dispose(): void;
}

/** Under this width a screen is a phone (docs/design-direction-v4.md: the 12-column grid starts at 900 px). */
export const PHONE_BELOW = 900;
/** A window shorter than this has no room to hold a pinned stage (the smallest phone page is about 550 px). */
export const MIN_PIN_HEIGHT = 500;
/** How long each step holds, in view heights of scrolling: shorter on phones, so the pin never feels like a trap. */
export const STEP_SCREENS = { phone: 0.42, wide: 0.6 } as const;

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const clampLead = (lead: number) => (Number.isFinite(lead) ? Math.min(0.5, Math.max(0, lead)) : 0);
const round = (x: number) => Math.round(x * 1e4) / 1e4;

/** Whether a story pins here. Pure, so the rule is tested on its own. */
export function storyMode(
  env: { reducedMotion: boolean; webgl: boolean; lowPower: boolean; height: number },
  needs3d: boolean,
): StoryMode {
  if (env.reducedMotion) return 'static';
  if (env.height < MIN_PIN_HEIGHT) return 'static';
  if (needs3d && (!env.webgl || env.lowPower)) return 'static';
  return 'pinned';
}

/** How far the pin holds, in px of scrolling, for `steps` steps after a `lead`, in a window `width` by `height`. */
export function pinLength(steps: number, lead: number, width: number, height: number): number {
  const perStep = width < PHONE_BELOW ? STEP_SCREENS.phone : STEP_SCREENS.wide;
  return Math.round((perStep * Math.max(1, steps) * height) / (1 - clampLead(lead)));
}

/** The step at a point in the pin: the lead first (-1), then each step an equal share, the last held to the end. */
export function stepAt(progress: number, steps: number, lead = 0): { step: number; local: number } {
  const p = Number.isFinite(progress) ? clamp01(progress) : 0;
  const l = clampLead(lead);
  if (steps < 1) return { step: -1, local: round(p) };
  if (p < l) return { step: -1, local: round(p / l) };
  const at = ((p - l) / (1 - l)) * steps;
  const step = Math.min(steps - 1, Math.floor(at));
  return { step, local: round(Math.min(1, at - step)) };
}

/** After first paint, when the browser has a quiet moment. */
function whenIdle(fn: () => void) {
  const w = globalThis as { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number };
  if (w.requestIdleCallback) w.requestIdleCallback(fn, { timeout: 1500 });
  else setTimeout(fn, 200);
}

interface Trigger {
  start: number;
  end: number;
  kill(): void;
}

export function pinStory(
  section: HTMLElement,
  steps: readonly HTMLElement[],
  onProgress: (state: StoryState) => void,
  options: PinStoryOptions = {},
): Story {
  const lead = clampLead(options.lead ?? 0);
  const needs3d = options.needs3d ?? false;
  // The cheap checks now; the WebGL probe waits for first paint.
  let mode: StoryMode = storyMode(
    { reducedMotion: prefersReducedMotion(), webgl: true, lowPower: false, height: innerHeight },
    false,
  );
  let trigger: Trigger | null = null;
  let disposed = false;
  let shown = Number.NaN;

  /** The final state: no pin, every step shown, the scene at its end (the inside story's opened Cuff). */
  const final = () => {
    section.dataset.story = 'static';
    for (const el of steps) delete el.dataset.storyStep;
    shown = Number.NaN;
    onProgress({ progress: 1, step: steps.length - 1, local: 1 });
  };

  const apply = (progress: number) => {
    const p = Number.isFinite(progress) ? clamp01(progress) : 0;
    const { step, local } = stepAt(p, steps.length, lead);
    if (step !== shown) {
      shown = step;
      steps.forEach((el, i) => {
        const state = i < step ? 'past' : i === step ? 'current' : 'next';
        if (el.dataset.storyStep !== state) el.dataset.storyStep = state;
      });
    }
    onProgress({ progress: p, step, local });
  };

  const pin = async () => {
    if (disposed) return;
    if (needs3d && storyMode({ reducedMotion: false, webgl: hasWebGL(), lowPower: lowPower(), height: innerHeight }, true) === 'static') {
      mode = 'static';
      final();
      return;
    }
    const [{ gsap }, { ScrollTrigger }, { startSmoothScroll }] = await Promise.all([
      import('gsap'),
      import('gsap/ScrollTrigger'),
      import('../scripts/smooth.ts'),
    ]);
    if (disposed) return;
    gsap.registerPlugin(ScrollTrigger);
    startSmoothScroll();

    // A visitor who is already past the story (a link to the waitlist) keeps their place when the pin adds its room,
    // and when the section itself changes height: without the pin a story is a list of its steps, often taller than
    // the one screen it holds pinned (What the Cuff tracks, the Sick Warning story).
    const before = section.getBoundingClientRect();
    const past = before.bottom <= 0;
    section.dataset.story = 'pinned';
    trigger = ScrollTrigger.create({
      trigger: section,
      pin: true,
      start: 'top top',
      end: () => `+=${pinLength(steps.length, lead, innerWidth, innerHeight)}`,
      invalidateOnRefresh: true,
      anticipatePin: 1,
      onRefresh: (self) => apply(self.progress),
      onUpdate: (self) => apply(self.progress),
    });
    // Pins further down the page may have measured themselves before this one added its room: measure them all
    // again, in page order.
    ScrollTrigger.sort();
    ScrollTrigger.refresh();
    if (past && trigger) scrollBy(0, trigger.end - trigger.start + (section.getBoundingClientRect().height - before.height));
  };

  const ready = new Promise<void>((resolve) => {
    if (mode === 'static') {
      final();
      resolve();
      return;
    }
    whenIdle(() => {
      pin()
        .catch(() => {
          // gsap didn't load (offline): show the final state instead of a story stuck on its first step.
          trigger?.kill();
          trigger = null;
          mode = 'static';
          if (!disposed) final();
        })
        .finally(resolve);
    });
  });

  return {
    get mode() {
      return mode;
    },
    ready,
    dispose() {
      if (disposed) return;
      disposed = true;
      trigger?.kill();
      trigger = null;
      mode = 'static';
      final();
    },
  };
}
