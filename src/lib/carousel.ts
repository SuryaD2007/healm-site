/**
 * A scroll-snap carousel's logic, kept apart from the DOM so tests/what-healm-does.test.ts can run it on plain
 * objects. The custom element (src/scripts/carousel.ts) feeds it the track, its slides and the two buttons.
 *
 * The carousel only ever moves when someone asks: a button, an arrow key, or their own swipe. It has no timer.
 * Each slide's stop is its distance from the first slide, so the track's own padding is the snap's padding; the last
 * stops are clamped to the end of the scroll, where a slide can't reach the left edge on a wide screen.
 */

export type CarouselAction = 'prev' | 'next';

/** The scrolling element: an HTMLElement fits. */
export interface TrackLike {
  scrollLeft: number;
  readonly scrollWidth: number;
  readonly clientWidth: number;
  scrollTo(options: { left: number; behavior: 'auto' | 'smooth' }): void;
}

/** A slide: an HTMLElement inside the track (its offsetParent), so offsetLeft is measured from the same edge. */
export interface SlideLike {
  readonly offsetLeft: number;
}

/** A previous or next button. */
export interface ButtonLike {
  setAttribute(name: string, value: string): void;
}

/** Sub-pixel scroll positions (zoom, high-density screens) count as the stop they are next to. */
const SLACK = 2;

/** The left and right arrow keys move one slide. Arrows with a modifier are the browser's (Alt+Left is Back). */
export function actionForKey(e: { key: string; altKey?: boolean; ctrlKey?: boolean; metaKey?: boolean }): CarouselAction | null {
  if (e.altKey || e.ctrlKey || e.metaKey) return null;
  if (e.key === 'ArrowLeft') return 'prev';
  if (e.key === 'ArrowRight') return 'next';
  return null;
}

export class Carousel {
  // Plain fields, not constructor parameter properties: node --test strips types and can't load those.
  private track: TrackLike;
  private slides: readonly SlideLike[];
  private smooth: () => boolean;
  /** The slide a button or key sent the track to, until it gets there or someone scrolls it themselves. */
  private pending: number | null = null;

  /** `smooth` is asked on every move: false under Reduce Motion, so the track jumps. */
  constructor(track: TrackLike, slides: readonly SlideLike[], smooth: () => boolean) {
    this.track = track;
    this.slides = slides;
    this.smooth = smooth;
  }

  private get max(): number {
    return Math.max(0, this.track.scrollWidth - this.track.clientWidth);
  }

  /** Where the track scrolls to show each slide first, measured now (a resize changes them). */
  stops(): number[] {
    const first = this.slides[0]?.offsetLeft ?? 0;
    return this.slides.map((s) => Math.min(Math.max(0, s.offsetLeft - first), this.max));
  }

  /** The slide whose stop is nearest the scroll position: the one in view. */
  current(): number {
    const at = this.track.scrollLeft;
    let best = 0;
    this.stops().forEach((stop, i, all) => {
      if (Math.abs(stop - at) < Math.abs(all[best]! - at)) best = i;
    });
    return best;
  }

  /** Whether the track is at its start and at its end. */
  edges(): { start: boolean; end: boolean } {
    const at = this.track.scrollLeft;
    return { start: at <= SLACK, end: at >= this.max - SLACK };
  }

  /**
   * Scrolls one slide back or on from the slide in view, and returns the slide it shows; null at either end, where
   * nothing moves. While a smooth scroll is still on its way, a second press counts from where it is going, so two
   * quick presses move two slides. Slides whose stops are clamped together at the end count as one.
   */
  go(action: CarouselAction): number | null {
    const stops = this.stops();
    const from = this.pending ?? this.current();
    let target: number | null = null;
    if (action === 'next') {
      const i = stops.findIndex((stop, j) => j > from && stop > stops[from]! + SLACK);
      if (i >= 0) target = i;
    } else if (from > 0) {
      target = stops.indexOf(stops[from - 1]!);
    }
    if (target === null) return null;
    this.pending = target;
    this.track.scrollTo({ left: stops[target]!, behavior: this.smooth() ? 'smooth' : 'auto' });
    return target;
  }

  /** Call on every scroll: once the track reaches the slide it was sent to, the next press counts from there. */
  settle(): void {
    if (this.pending === null) return;
    if (Math.abs(this.track.scrollLeft - this.stops()[this.pending]!) <= SLACK) this.pending = null;
  }

  /** Call when someone takes the track (a touch, a wheel): the next press counts from the slide in view. */
  release(): void {
    this.pending = null;
  }

  /**
   * Shows the ends on the buttons with aria-disabled. Never the disabled attribute: a disabled button drops the
   * keyboard focus of whoever just pressed it to reach the end.
   */
  sync(prev: ButtonLike, next: ButtonLike): void {
    const { start, end } = this.edges();
    prev.setAttribute('aria-disabled', String(start));
    next.setAttribute('aria-disabled', String(end));
  }
}
