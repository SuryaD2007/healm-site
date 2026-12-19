/**
 * <healm-face-scan>: the face scan demo in the scans card (src/components/home/FaceScanDemo.astro; homepage v4,
 * Task 21). The app's scan screen in a phone, the AI-generated face video (Task 20) in its circle, and the app's ring
 * (ScanRing) drawn in code round it, filling clockwise from the left as the head turns.
 *
 * The ring follows the video's own time, never a timer: each presented frame's mediaTime
 * (requestVideoFrameCallback), or else currentTime read in the FrameLoop. Task 20's ringAt and litTicks
 * (src/lib/face-scan.ts) say which ticks are lit at that time (never more than 15 a second); ScanRing draws them at
 * once (setProgress, see RING_START_TICK), each on its spring and glow, so the ring never trails the face. "Scan
 * complete" shows from TIMING.complete (7 s) until the video loops, with the ring's one 1.06 pulse; then the ring
 * fades out and comes back empty as the video starts over.
 *
 * The video is fetched only as the card nears the view: its sources wait in data-src, under preload="none", until an
 * IntersectionObserver with a root margin sees the card within half a screen (and, in the carousel, within half a
 * track). It plays only while at least half the phone is on screen in a visible tab, and has a pause button (the loop
 * is 10 s; WCAG 2.2.2 and the site ask for one past 5 s).
 *
 * The markup is the finished still: the poster, a full ring drawn at build time, and "Scan complete". That is what
 * a visitor sees with JavaScript off, before the video plays, and with Reduce Motion, where the ring is the app's
 * progress stroke, drawn full, nothing plays by itself, and the button offers play.
 *
 * FaceScanController and followVideo hold the rules with no DOM, so node's tests (tests/face-scan-demo.test.ts) run
 * them on stand-ins; the element at the end wires them to the page.
 */
import { FrameLoop, prefersReducedMotion, reveal, tokenNumber } from '../lib/motion.ts';
import { RING } from '../lib/scan.ts';
import { TIMING, litTicks, ringAt } from '../lib/face-scan.ts';
import type { HealmScanRing } from './scan-ring.ts';

/** The button's name: it says what pressing it does. */
export const LABEL = { pause: 'Pause the face scan video', play: 'Play the face scan video' } as const;
export type Offer = keyof typeof LABEL;

/**
 * How near the card must be to start fetching the video: within half a screen above or below the view, and, inside
 * the carousel, within half the track's width to either side.
 */
export const NEAR_MARGIN = { block: '50% 0px', inline: '0px 50%' } as const;
/** It plays once this share of the phone is on screen. */
export const IN_VIEW_SHARE = 0.5;
/** After the video starts over, the ring fades out for this long (seconds of video), then comes back empty. */
export const CLEAR_SECONDS = 0.3;
/**
 * The first tick to light: the left side's bottom end, about half past seven. Every tick after it lights clockwise,
 * so the lit ticks are always one clockwise run of N from here. FaceScanDemo.astro turns the ring's drawing by
 * RING_START_TICK x 6 degrees, so ScanRing.setProgress(N / 60), which fills N ticks clockwise from its tick 0 at once,
 * draws exactly the ticks lit at the video's time. (ScanRing.queue would pace them on the ring's own clock, which
 * falls behind the video when frames run slow.)
 */
export const RING_START_TICK = litTicks(TIMING.complete)[0]!;

/** What the ring shows at one frame of the video. */
export interface RingFrame {
  /** The lit ticks, as indexes on the app's ring, in the order they lit (litTicks). */
  ticks: number[];
  /** "Scan complete" shows. */
  complete: boolean;
  /** The ring is fading out: the video has started over and the last loop's ring has not cleared yet. */
  fade: boolean;
  /** Clear the ring now, before drawing `ticks`: once a loop. */
  reset: boolean;
  /** The ring's one 1.06 pulse, as the scan completes. */
  pulse: boolean;
}

export interface DemoVideo {
  readonly paused: boolean;
  preload: string;
  play(): Promise<void> | void;
  pause(): void;
  load(): void;
}
export interface DemoSource {
  getAttribute(name: string): string | null;
  setAttribute(name: string, value: string): void;
}
export interface DemoView {
  ring(frame: RingFrame): void;
  /** The pause button: shown, offering pause while it plays (or will), and play while the visitor has it paused. */
  button(offers: Offer): void;
  /** The ring drawn in code takes over from the still one drawn at build time. */
  live(): void;
  /** The video shows over its poster (its first frame, so nothing jumps). */
  shown(): void;
}
export interface DemoOptions {
  video: DemoVideo;
  sources: DemoSource[];
  view: DemoView;
  reduced: boolean;
  pageVisible?: boolean;
}

/** All 60 ticks, in the order they light. */
const FULL = litTicks(TIMING.complete);

export class FaceScanController {
  // Plain fields, not constructor parameter properties: node --test strips types and can't load those.
  private video: DemoVideo;
  private sources: DemoSource[];
  private view: DemoView;
  private reduced: boolean;
  private near = false;
  private inView = false;
  private pageVisible: boolean;
  /** The visitor's pause; under Reduce Motion it starts paused, and the visitor may press play. */
  private userPaused: boolean;
  private loaded = false;
  private isLive = false;
  private isShown = false;
  /** Ticks the view's ring holds now. */
  private drawn = 0;
  private pendingReset = false;
  /** The markup starts as the finished still, so the first pulse waits for a scan that was not complete. */
  private wasComplete = true;

  constructor(o: DemoOptions) {
    this.video = o.video;
    this.sources = o.sources;
    this.view = o.view;
    this.reduced = o.reduced;
    this.pageVisible = o.pageVisible ?? true;
    this.userPaused = o.reduced;
    if (o.reduced) {
      // The app's Reduce Motion ring: a progress stroke, here full, round the poster.
      this.isLive = true;
      this.view.live();
      this.drawn = FULL.length;
      this.view.ring({ ticks: [...FULL], complete: true, fade: false, reset: false, pulse: false });
    }
    this.view.button(this.userPaused ? 'play' : 'pause');
  }

  /** The card is near the view (the near watch): fetch the video, unless the visitor has it paused. */
  setNear(near: boolean) {
    this.near = near;
    this.sync();
  }

  /** Enough of the phone is on screen to play. */
  setInView(inView: boolean) {
    this.inView = inView;
    this.sync();
  }

  setPageVisible(visible: boolean) {
    this.pageVisible = visible;
    this.sync();
  }

  /** The pause button. */
  toggle() {
    this.userPaused = !this.userPaused;
    this.view.button(this.userPaused ? 'play' : 'pause');
    if (this.userPaused) {
      if (!this.video.paused) this.video.pause();
      return;
    }
    // The visitor asked for it: load and play now, even with less than IN_VIEW_SHARE of the phone on screen.
    this.load();
    if (this.pageVisible) this.start();
  }

  /** The video's "playing" event. */
  playing() {
    if (!this.isLive) {
      this.isLive = true;
      this.view.live();
    }
    if (!this.isShown) {
      this.isShown = true;
      this.view.shown();
    }
  }

  /** One frame of the video, at its own time `t` in seconds. */
  frame(t: number) {
    if (!this.isLive || !Number.isFinite(t)) return;
    const local = ((t % TIMING.loop) + TIMING.loop) % TIMING.loop;
    const ticks = litTicks(local);
    const { complete } = ringAt(local);
    // Fewer ticks than the ring holds: the video has started over (or the still's full ring is giving way).
    if (ticks.length < this.drawn) this.pendingReset = true;
    let fade = false;
    let reset = false;
    if (this.pendingReset) {
      if (ticks.length === 0 && local < CLEAR_SECONDS) fade = true;
      else {
        reset = true;
        this.pendingReset = false;
        this.drawn = 0;
      }
    }
    if (!fade) this.drawn = ticks.length;
    const pulse = !this.reduced && complete && !this.wasComplete;
    this.wasComplete = complete;
    this.view.ring({ ticks: fade ? [] : ticks, complete, fade, reset, pulse });
  }

  private sync() {
    const play = this.inView && this.pageVisible && !this.userPaused;
    if (play || (this.near && !this.userPaused)) this.load();
    if (play) this.start();
    else if (!this.video.paused) this.video.pause();
  }

  private load() {
    if (this.loaded) return;
    this.loaded = true;
    for (const s of this.sources) {
      const src = s.getAttribute('data-src');
      if (src) s.setAttribute('src', src);
    }
    this.video.preload = 'auto';
    this.video.load();
  }

  private start() {
    if (!this.video.paused) return;
    const played = this.video.play();
    if (!played || typeof played.catch !== 'function') return;
    played.catch((error: { name?: string } | undefined) => {
      // Autoplay refused (Low Power Mode on iOS, for one): the still stays, with play on the button. An AbortError
      // only means it was paused again before it started, which is not the visitor's call.
      if (error?.name !== 'NotAllowedError') return;
      this.userPaused = true;
      this.view.button('play');
    });
  }
}

export interface ClockVideo {
  readonly paused: boolean;
  readonly currentTime: number;
  requestVideoFrameCallback?: (callback: (now: number, meta: { mediaTime: number }) => void) => number;
  addEventListener(type: string, listener: () => void): void;
}

/**
 * Calls `onTime` with the video's own time on each frame: the presented frame's mediaTime where the browser reports
 * frames (requestVideoFrameCallback), else currentTime read in a frame loop (`makeLoop`: a FrameLoop on the page)
 * that runs while the video plays.
 */
export function followVideo(
  video: ClockVideo,
  onTime: (t: number) => void,
  makeLoop: (tick: () => boolean) => { start(): void },
): void {
  if (typeof video.requestVideoFrameCallback === 'function') {
    const step = (_now: number, meta: { mediaTime: number }) => {
      onTime(meta.mediaTime);
      video.requestVideoFrameCallback!(step);
    };
    video.requestVideoFrameCallback(step);
    return;
  }
  const loop = makeLoop(() => {
    onTime(video.currentTime);
    return !video.paused;
  });
  video.addEventListener('playing', () => loop.start());
}

// ---------------------------------------------------------------------------------------------------------------
// The element. Defined only in a browser, so node's tests can load the rules above.
// ---------------------------------------------------------------------------------------------------------------
function defineFaceScan() {
  class HealmFaceScan extends HTMLElement {
    private wired = false;
    private observers: IntersectionObserver[] = [];
    private onVisibility?: () => void;

    connectedCallback() {
      // ScanRing's element must be upgraded before the ring can be driven; its script may run after this one.
      customElements.whenDefined('healm-scan-ring').then(() => {
        if (this.isConnected && !this.wired) this.wire();
      });
    }

    disconnectedCallback() {
      this.observers.forEach((o) => o.disconnect());
      this.observers = [];
      if (this.onVisibility) document.removeEventListener('visibilitychange', this.onVisibility);
      this.wired = false;
    }

    private wire() {
      const video = this.querySelector<HTMLVideoElement>('video[data-fs-video]');
      const ring = this.querySelector<HealmScanRing>('healm-scan-ring');
      const button = this.querySelector<HTMLButtonElement>('[data-demo-pause]');
      const pulseAt = this.querySelector<HTMLElement>('[data-fs-pulse]');
      if (!video || !ring || !button) return;
      this.wired = true;
      const sources = [...video.querySelectorAll<HTMLSourceElement>('source[data-src]')];
      const label = button.querySelector('[data-label]');
      const reduced = prefersReducedMotion();
      this.toggleAttribute('data-reduced', reduced);

      // HealmMotion.ringPulse (tokens.css): out to 1.06 on the reveal curve, back from 0.25 s.
      const out = tokenNumber('--dur-ring-pulse', 500);
      const back = tokenNumber('--dur-ring-pulse-return', 250);
      const peak = 1 + (tokenNumber('--ring-pulse-scale', 1.06) - 1) * reveal(back / out);
      const ease = getComputedStyle(document.documentElement).getPropertyValue('--ease-reveal').trim() || 'ease-out';

      const view: DemoView = {
        ring: (f) => {
          this.toggleAttribute('data-complete', f.complete);
          if (f.reset) ring.reset();
          ring.classList.toggle('is-clearing', f.fade);
          if (f.fade) return;
          // N ticks from RING_START_TICK (the drawing is turned to start there). Under Reduce Motion ScanRing is a
          // progress stroke measured against the 51 ticks that complete an app scan, so scale it to show N of 60.
          const share = f.ticks.length / RING.ticks;
          ring.setProgress(reduced ? share * RING.completeShare : share);
          if (f.pulse && pulseAt) {
            pulseAt.animate(
              [{ transform: 'scale(1)', easing: ease }, { transform: `scale(${peak.toFixed(4)})`, offset: back / (back + out), easing: ease }, { transform: 'scale(1)' }],
              { duration: back + out },
            );
          }
        },
        button: (offers) => {
          button.hidden = false;
          button.classList.toggle('is-paused', offers === 'play');
          if (label) label.textContent = LABEL[offers];
        },
        live: () => this.toggleAttribute('data-live', true),
        shown: () => this.toggleAttribute('data-playing', true),
      };

      const controller = new FaceScanController({ video, sources, view, reduced, pageVisible: document.visibilityState === 'visible' });
      followVideo(video, (t) => controller.frame(t), (tick) => new FrameLoop(this, tick));
      video.addEventListener('playing', () => controller.playing());
      button.addEventListener('click', () => controller.toggle());
      this.onVisibility = () => controller.setPageVisible(document.visibilityState === 'visible');
      document.addEventListener('visibilitychange', this.onVisibility);

      // Near: the page has scrolled to within half a screen of the carousel, and the card is within half a track
      // of the carousel's view. Once is enough: the video loads once.
      const card = this.closest<HTMLElement>('[data-slide]') ?? this;
      const track = this.closest<HTMLElement>('[data-carousel-track]');
      let block = false;
      let inline = !track;
      const nearWatch: IntersectionObserver[] = [];
      const near = () => {
        if (!block || !inline) return;
        nearWatch.forEach((o) => o.disconnect());
        controller.setNear(true);
      };
      nearWatch.push(
        new IntersectionObserver((entries) => {
          block = entries.some((e) => e.isIntersecting);
          near();
        }, { rootMargin: NEAR_MARGIN.block }),
      );
      nearWatch[0]!.observe(track ?? card);
      if (track) {
        nearWatch.push(
          new IntersectionObserver((entries) => {
            inline = entries.some((e) => e.isIntersecting);
            near();
          }, { root: track, rootMargin: NEAR_MARGIN.inline }),
        );
        nearWatch[1]!.observe(card);
      }

      // In view: at least half the phone on screen, the carousel's own clipping included.
      const phone = this.querySelector('.phone') ?? this;
      const viewWatch = new IntersectionObserver((entries) => {
        const e = entries[entries.length - 1];
        controller.setInView(Boolean(e?.isIntersecting) && e!.intersectionRatio >= IN_VIEW_SHARE - 0.01);
      }, { threshold: [0, IN_VIEW_SHARE] });
      viewWatch.observe(phone);
      this.observers = [...nearWatch, viewWatch];
    }
  }
  customElements.define('healm-face-scan', HealmFaceScan);
}

if (typeof customElements !== 'undefined' && !customElements.get('healm-face-scan')) defineFaceScan();
