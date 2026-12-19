/**
 * The homepage's motion kit (docs/superpowers/plans/2026-12-14-homepage-v4.md, Task 14): fade and rise for words,
 * numbers that count up, and subtle parallax for photos. The hero (Task 4), the lifestyle strip (Task 17), What the
 * Cuff tracks (Task 18) and the motion pass (Task 22) all move through here. tests/home-motion.test.ts holds the rules.
 *
 * How it runs:
 *   - ScrollTrigger decides when: as an element enters the view (reveal, countUp), or where the scroll is (parallax).
 *   - The site's lenis (src/scripts/smooth.ts) smooths the scroll with a mouse or trackpad and keeps ScrollTrigger in
 *     step with it. The kit starts it; it is one per page, and never under Reduce Motion or on touch.
 *   - FrameLoop (src/lib/motion.ts) runs the frames of each fade and count, so they pause off screen and in hidden tabs.
 *   - Only transform and opacity are ever set, as inline styles, so the browser can composite them: no layout, no paint.
 *
 * The rules it keeps:
 *   - With JavaScript off nothing is hidden. The HTML holds the final state (every line visible, every number as
 *     written); the script sets the starting state when it is called, never CSS.
 *   - Reduce Motion: each function leaves the final state and registers nothing.
 *   - No blink: an element already on screen after the first paint is left as it is, because hiding it then would
 *     flash it. Below the first screen, everything plays.
 *   - Prices never count: a number written as a price is left exactly as it is.
 *   - Each function returns a dispose() that kills its triggers, stops its loops and puts back the final state.
 *
 * For the sections that use it:
 *   - Call each function once its elements are in the page (a component's <script> runs after its markup).
 *   - Don't give one element both reveal and parallax: each owns the element's transform. Reveal the figure and
 *     parallax the image inside it. To scale an image so its edges stay hidden, use the CSS `scale` property, which
 *     composes with the transform.
 *   - parallax moves an element by at most depth × (view height + its height) either way: give it that much room.
 *   - countUp counts every number in the element except prices. Wrap just the fact ("1,000", "10 to 14 days") when
 *     the line has other numbers, and give it tabular figures (.tabular) so its width holds while it counts.
 */
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { FrameLoop, prefersReducedMotion, reveal as easeReveal, tokenNumber } from './motion.ts';
import { startSmoothScroll } from '../scripts/smooth.ts';

gsap.registerPlugin(ScrollTrigger);

export { prefersReducedMotion };

/** How far a line rises as it fades in, in px: the owner's plan (Task 14). The app's own small rise, --motion-rise, is 8. */
export const RISE_PX = 16;
/** Parallax depth at most: a photo moves by 6% of the scroll. */
export const MAX_DEPTH = 0.06;
/** Reveals and counts start once an element's top is a tenth of the way up the view. */
const START = 'top 90%';

type Dispose = () => void;
const noop: Dispose = () => {};
const clamp01 = (x: number) => Math.min(Math.max(x, 0), 1);
const round = (x: number, places: number) => {
  const f = 10 ** places;
  return Math.round(x * f) / f || 0; // || 0 turns -0 into 0
};

/** Whether the page has painted. A browser that can't say counts as painted, so nothing on screen can blink. */
function painted(): boolean {
  const types = typeof PerformanceObserver === 'undefined' ? [] : (PerformanceObserver.supportedEntryTypes ?? []);
  if (!types.includes('paint') || typeof performance === 'undefined') return true;
  return performance.getEntriesByType('paint').length > 0;
}

/** For each element: has the visitor already seen it (on screen, after the first paint)? Reads only, before any write. */
function alreadySeen(els: Element[]): boolean[] {
  if (!els.length || !painted()) return els.map(() => false);
  const view = innerHeight;
  return els.map((el) => {
    const r = el.getBoundingClientRect();
    return r.bottom > 0 && r.top < view && (r.width > 0 || r.height > 0);
  });
}

// ------------------------------------------------------------------------------------------------
// reveal
// ------------------------------------------------------------------------------------------------

type Styled = Element & ElementCSSInlineStyle;
const hasStyle = (el: Element): el is Styled => 'style' in el;

/**
 * A line part-way through its reveal: p from 0 (faded out, RISE_PX down) to 1 (where the page put it). Waiting at 0, it
 * holds a flat 2D translate, so a line further down the page is no compositor layer of its own for the whole scroll;
 * it takes one (translate3d) only for the frames it moves.
 */
function revealFrame(el: Styled, p: number) {
  if (p >= 1) {
    el.style.opacity = '';
    el.style.transform = '';
    return;
  }
  if (p <= 0) {
    el.style.opacity = '0';
    el.style.transform = `translate(0, ${RISE_PX}px)`;
    return;
  }
  const e = easeReveal(p);
  el.style.opacity = String(round(e, 3));
  el.style.transform = `translate3d(0, ${round((1 - e) * RISE_PX, 2)}px, 0)`;
}

/**
 * Fades each element in and rises it RISE_PX, on the app's reveal curve (--ease-reveal) over --dur-reveal, once,
 * as each enters the view. Elements that enter together follow each other by `stagger` seconds (the app's
 * --dur-stagger, 60 ms, unless given). One still faded out shows at once when keyboard focus lands in it.
 */
export function reveal(els: Element[], o: { stagger?: number } = {}): Dispose {
  if (prefersReducedMotion()) return noop;
  const targets = [...new Set(els)].filter(hasStyle);
  const seen = alreadySeen(targets);
  const waiting = targets.filter((_, i) => !seen[i]);
  if (!waiting.length) return noop;

  startSmoothScroll();
  const duration = tokenNumber('--dur-reveal', 400) / 1000;
  const stagger = Number.isFinite(o.stagger) ? Math.max(0, o.stagger!) : tokenNumber('--dur-stagger', 60) / 1000;
  const hidden = new Set<Styled>(waiting);
  const playing = new Set<Styled>();
  const loops = new Set<FrameLoop>();
  const triggers = new Map<Styled, ScrollTrigger>();
  let entering: Styled[] = [];
  let disposed = false;

  // Keyboard focus never waits for a fade: tabbing scrolls the focused element only just into view, which can leave it
  // short of its reveal line, so a line still faded out shows at once, with no animation, when focus lands in it.
  const onFocus = (e: Event) => {
    const target = e.target as Node | null;
    for (const el of hidden) {
      if (playing.has(el) || !el.contains(target)) continue;
      triggers.get(el)?.kill();
      hidden.delete(el);
      revealFrame(el, 1);
    }
    if (!hidden.size) stopFocus();
  };
  const stopFocus = () => document.removeEventListener('focusin', onFocus);

  const play = (el: Styled, delay: number) => {
    if (playing.has(el) || !hidden.has(el)) return;
    playing.add(el);
    const loop = new FrameLoop(el, (time) => {
      const p = duration > 0 ? clamp01((time - delay) / duration) : time >= delay ? 1 : 0;
      if (p <= 0) return;
      revealFrame(el, p);
      if (p < 1) return;
      hidden.delete(el);
      if (!hidden.size) stopFocus();
      loops.delete(loop);
      loop.destroy();
      return false;
    });
    loops.add(loop);
    loop.start();
  };

  // ScrollTrigger calls onEnter for everything that enters in one pass; play that batch in the caller's order.
  const flush = () => {
    const batch = waiting.filter((el) => entering.includes(el) && hidden.has(el));
    entering = [];
    if (disposed) return;
    batch.forEach((el, i) => play(el, i * stagger));
  };

  for (const el of waiting) revealFrame(el, 0);
  for (const el of waiting) {
    triggers.set(
      el,
      ScrollTrigger.create({
        trigger: el,
        start: START,
        once: true,
        onEnter: () => {
          if (!entering.length) queueMicrotask(flush);
          entering.push(el);
        },
      }),
    );
  }
  document.addEventListener('focusin', onFocus);

  return () => {
    if (disposed) return;
    disposed = true;
    stopFocus();
    for (const t of triggers.values()) t.kill();
    for (const loop of loops) loop.destroy();
    loops.clear();
    for (const el of hidden) revealFrame(el, 1);
    hidden.clear();
  };
}

// ------------------------------------------------------------------------------------------------
// countUp
// ------------------------------------------------------------------------------------------------

/** A number as written: "1,000", "14", "9.5". */
const NUMBER = /\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?/g;
/** A currency sign just before a number, or a currency just after it, makes it a price. */
const PRICE_BEFORE = /[$€£¥]\s?$/;
const PRICE_AFTER = /^\s?(?:¢|USD\b|EUR\b|GBP\b|dollars?\b)/i;
/** Part of a word or a name ("v4", "H2O"), not a quantity. */
const IN_WORD = /\p{L}$/u;
/** Widths that keep a counting number as wide as the written one, so nothing beside it moves. */
const FIGURE_SPACE = ' ';
const PUNCTUATION_SPACE = ' ';

interface Count {
  text: string;
  value: number;
  decimals: number;
  grouped: boolean;
  /** Digits before the point, kept when the number was written with leading zeros ("07"). */
  zeros: number;
}

/** A count's text at value v: its own separators and decimals, padded to the written width. */
function countText(c: Count, v: number): string {
  let [whole, fraction] = v.toFixed(c.decimals).split('.');
  whole = whole.padStart(c.zeros, '0');
  if (c.grouped) whole = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const s = fraction ? `${whole}.${fraction}` : whole;
  const missing = c.text.length - s.length;
  if (missing <= 0) return s;
  return c.text.slice(0, missing).replace(/\d/g, FIGURE_SPACE).replace(/[^ ]/g, PUNCTUATION_SPACE) + s;
}

/** The text nodes under an element, in order. */
function textNodes(node: Node, out: Text[] = []): Text[] {
  for (const child of Array.from(node.childNodes)) {
    if (child.nodeType === 3) out.push(child as Text);
    else if (child.nodeType === 1) textNodes(child, out);
  }
  return out;
}

/** Each text node that holds a number to count, as its pieces: words and units as strings, numbers as counts. */
function countable(el: HTMLElement): { node: Text; pieces: (string | Count)[] }[] {
  const nodes = textNodes(el);
  const all = nodes.map((n) => n.data).join('');
  const found: { node: Text; pieces: (string | Count)[] }[] = [];
  let offset = 0;
  for (const node of nodes) {
    const data = node.data;
    const pieces: (string | Count)[] = [];
    let last = 0;
    for (const m of data.matchAll(NUMBER)) {
      const at = offset + m.index;
      const before = all.slice(Math.max(0, at - 2), at);
      const after = all.slice(at + m[0].length, at + m[0].length + 8);
      if (PRICE_BEFORE.test(before) || PRICE_AFTER.test(after) || IN_WORD.test(before)) continue;
      const text = m[0];
      const [whole, fraction = ''] = text.split('.');
      const digits = whole.replace(/,/g, '');
      pieces.push(data.slice(last, m.index), {
        text,
        value: Number(text.replace(/,/g, '')),
        decimals: fraction.length,
        grouped: whole.includes(','),
        zeros: digits.length > 1 && digits.startsWith('0') ? digits.length : 0,
      });
      last = m.index + text.length;
    }
    if (pieces.length) {
      pieces.push(data.slice(last));
      found.push({ node, pieces });
    }
    offset += data.length;
  }
  return found;
}

/**
 * Counts every number in el from 0 up to the number already written there, as el enters the view, keeping its own
 * separators, decimals, words and units. It starts after the app's --dur-count-up-delay and takes `duration`
 * seconds (the app's --dur-count-up, 0.6 s, unless given), on the reveal curve, and ends on the written text exactly.
 *
 * `now`: count from 0 at once instead of when el enters the view, for a caller that brings el in itself on the scroll:
 * a pinned story stacks its steps in one place, so every step's number "enters the view" as the pin arrives, and the
 * story counts a step's number when that step comes in (What the Cuff tracks, Task 19). It still runs on el's own
 * FrameLoop, so it waits while el is off screen, and it counts even when el is on screen (the caller is showing it).
 */
export function countUp(el: HTMLElement, o: { duration?: number; now?: boolean } = {}): Dispose {
  if (prefersReducedMotion()) return noop;
  const slots = countable(el);
  if (!slots.length || (!o.now && alreadySeen([el])[0])) return noop;

  startSmoothScroll();
  const duration = Number.isFinite(o.duration) ? Math.max(0, o.duration!) : tokenNumber('--dur-count-up', 600) / 1000;
  const delay = tokenNumber('--dur-count-up-delay', 300) / 1000;
  const show = (p: number) => {
    for (const { node, pieces } of slots) {
      const text = pieces.map((x) => (typeof x === 'string' ? x : p >= 1 ? x.text : countText(x, x.value * p))).join('');
      if (node.data !== text) node.data = text;
    }
  };
  let loop: FrameLoop | null = null;
  let disposed = false;

  show(0);
  const count = () => {
    if (disposed || loop) return;
    const counting: FrameLoop = new FrameLoop(el, (time) => {
      const p = duration > 0 ? clamp01((time - delay) / duration) : time >= delay ? 1 : 0;
      if (p < 1) {
        show(easeReveal(p));
        return;
      }
      show(1);
      counting.destroy();
      return false;
    });
    loop = counting;
    loop.start();
  };
  const trigger = o.now ? null : ScrollTrigger.create({ trigger: el, start: START, once: true, onEnter: count });
  if (o.now) count();

  return () => {
    if (disposed) return;
    disposed = true;
    trigger?.kill();
    loop?.destroy();
    show(1);
  };
}

// ------------------------------------------------------------------------------------------------
// parallax
// ------------------------------------------------------------------------------------------------

/**
 * Moves el with the scroll by `depth` (at most MAX_DEPTH either way), as a transform, while it crosses the view: it
 * trails the page, so it reads as a little farther away. It sits exactly where the page put it at the moment the
 * visitor first sees it: as the page loads for an element on the first screen, else when its middle meets the
 * middle of the view.
 */
export function parallax(el: HTMLElement, depth: number): Dispose {
  const d = Number.isFinite(depth) ? Math.min(Math.max(depth, -MAX_DEPTH), MAX_DEPTH) : 0;
  if (!d || prefersReducedMotion()) return noop;

  startSmoothScroll();
  let rest = 0;
  let shown = el.style.transform;
  const set = (value: string) => {
    if (value === shown) return;
    el.style.transform = value;
    shown = value;
  };
  // A layer of its own (translate3d) only while it is on screen and moving; out of its range it keeps its place as a
  // flat translate, so it adds no layer to every frame of the rest of the page.
  const place = (self: ScrollTrigger) => {
    const y = round(d * (self.scroll() - rest), 2);
    set(!y ? '' : self.isActive ? `translate3d(0, ${y}px, 0)` : `translate(0, ${y}px)`);
  };
  const trigger = ScrollTrigger.create({
    trigger: el,
    start: 'top bottom',
    end: 'bottom top',
    // Measure the element where the page put it, then put it back where the scroll says.
    onRefreshInit: () => set(''),
    onRefresh: (self) => {
      rest = self.start <= 0 ? 0 : (self.start + self.end) / 2;
      place(self);
    },
    onUpdate: place,
  });

  return () => {
    trigger.kill();
    set('');
  };
}
