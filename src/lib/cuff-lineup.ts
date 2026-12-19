/**
 * The Cuff lineup (homepage v4, Task 8; docs/superpowers/plans/2026-12-14-homepage-v4.md): the three cards' words, and
 * the one live Cuff that moves to the card in view. src/components/home/CuffLineup.astro shows them;
 * tests/cuff-lineup.test.ts holds the rules.
 *
 * The words: Slim, Pro and Max in the owner's order, each at its band width (SIZES: 4, 6 and 8 mm), with its price and
 * its year of a plan. Prices come in from the caller (`lineupCards({ pricing, formatUsd })`, src/lib/pricing.ts), so
 * this file types none and a browser script may import it: pricing.ts reads PRICING.md from disk, at build time only.
 *
 * The live Cuff: every card shows Task 16's studio render of its width (CuffPicture). Only the card in view gets the 3D
 * (src/lib/cuff3d/stage.ts): one stage, mounted once and moved from card to card, taking each card's width, so the
 * lineup never holds more than one, and the page never more than one live renderer (stage.ts puts the last holder to
 * sleep). Which card: the one most in view; between cards equally in view (a desktop row), the one nearest the middle.
 * The 3D loads only once the lineup is near the view and the browser is idle. Reduce Motion, no WebGL, a slow phone
 * or a failed download keep the renders, and nothing of three.js downloads.
 *
 * The browser's pieces come in as `deps` (src/components/home/CuffLineup.astro), and IntersectionObserver from the
 * page, so the test drives it without a browser. Nothing here imports three.js: the stage arrives through
 * deps.loadStage().
 */
import type { CuffHandle, StageOptions } from './cuff3d/stage.ts';
import { SIZES, shouldAnimate, type Finish, type Size, type StageMode } from './cuff3d/options.ts';

/** The cards, in the owner's order. */
export const LINEUP_SIZES = ['slim', 'pro', 'max'] as const satisfies readonly Size[];

/** Every card shows the Cuff in one finish, so the three widths compare side by side. */
export const LINEUP_FINISH: Finish = 'gold';

const NAMES: Record<Size, string> = { slim: 'Cuff Slim', pro: 'Cuff Pro', max: 'Cuff Max' };

/** What lineupCards needs from src/lib/pricing.ts. */
export interface LineupPricing {
  pricing: { cuff: Record<Size, { cents: number; includes: string }> };
  formatUsd(cents: number): string;
}

export interface LineupCard {
  size: Size;
  /** "Cuff Slim" */
  name: string;
  /** The Cuff's price, formatted from PRICING.md: never typed here. */
  price: string;
  /** "Includes 1 year of Plus", the plan from PRICING.md. */
  includes: string;
  /** The band width in mm (SIZES). */
  mm: number;
  /** "4 mm wide" */
  width: string;
}

/** The three cards' words, from the caller's pricing. */
export function lineupCards({ pricing, formatUsd }: LineupPricing): LineupCard[] {
  return LINEUP_SIZES.map((size) => {
    const bundle = pricing.cuff[size];
    if (!bundle) throw new Error(`lineupCards: no pricing.cuff.${size}`);
    return {
      size,
      name: NAMES[size],
      price: formatUsd(bundle.cents),
      includes: `Includes 1 year of ${bundle.includes}`,
      mm: SIZES[size],
      width: `${SIZES[size]} mm wide`,
    };
  });
}

// ---------------------------------------------------------------------------------------------------------------
// The row of cards and the keyboard
// ---------------------------------------------------------------------------------------------------------------

/** The parts of the row railFocus reads and writes. */
export type Rail = Pick<HTMLElement, 'scrollWidth' | 'clientWidth' | 'setAttribute' | 'removeAttribute'>;

/**
 * The row takes keyboard focus (tabindex 0, in the HTML too) only while it scrolls sideways, so a keyboard can scroll
 * a phone's row of cards; once all three fit (desktop) it is no extra tab stop. `watch` calls back on each resize and
 * returns its own stop.
 */
export function railFocus(rail: Rail, watch: (fn: () => void) => () => void): () => void {
  const update = () => {
    if (rail.scrollWidth > rail.clientWidth + 1) rail.setAttribute('tabindex', '0');
    else rail.removeAttribute('tabindex');
  };
  update();
  return watch(update);
}

// ---------------------------------------------------------------------------------------------------------------
// Which card is in view
// ---------------------------------------------------------------------------------------------------------------

/** A card counts as in view from half of it on screen. */
export const SHOW_AT = 0.5;
/** The shares the observer reports at. */
export const THRESHOLDS = [0, 0.25, 0.5, 0.75, 1];
/** Shares this close count as equal (a desktop row in full view). */
const TIE = 0.02;

/** How much of each card is on screen (0 to 1), and how far its middle is from the view's middle, in px. */
export type Seen = Map<Size, { ratio: number; center: number }>;

/** The card most in view; between cards equally in view, the one nearest the middle; null when none is half in view. */
export function pickCard(seen: Seen): Size | null {
  const shown = [...seen].filter(([, s]) => s.ratio >= SHOW_AT);
  if (!shown.length) return null;
  const most = Math.max(...shown.map(([, s]) => s.ratio));
  const best = shown.filter(([, s]) => most - s.ratio <= TIE).sort((a, b) => a[1].center - b[1].center);
  return best[0]![0];
}

// ---------------------------------------------------------------------------------------------------------------
// The one live Cuff
// ---------------------------------------------------------------------------------------------------------------

/** A card on the page: its element, the empty slot over its render where the live Cuff goes, its width and finish. */
export interface LineupSpot {
  el: HTMLElement;
  slot: HTMLElement;
  size: Size;
  finish: Finish;
}

export interface LineupDeps {
  reducedMotion(): boolean;
  /** Whether WebGL works here. Asked only once the lineup is near, never at first paint. */
  webgl(): boolean;
  /** Save-Data, two cores or less, or under 2 GB of memory: keep the renders. */
  lowPower(): boolean;
  idle(fn: () => void): void;
  /**
   * Runs `fn` once the page and the row have stopped scrolling (src/lib/scroll-rest.ts). Mounting or moving the live
   * Cuff is a long task on a phone, so the cards keep their renders mid-scroll (Task 12).
   */
  rest(fn: () => void): void;
  /** Runs `fn` once the stage has drawn at its new place (two animation frames in the browser). */
  frames(fn: () => void): void;
  /** The live Cuff's element, made once; it moves into the slot of the card in view. */
  createStage(): HTMLElement;
  loadStage(): Promise<{ mountCuff(el: HTMLElement, options: StageOptions): Promise<CuffHandle> }>;
}

export interface LineupControl {
  /** The card holding the live Cuff, or null. */
  readonly active: Size | null;
  /** 'pending' until the lineup has come near; 'image' where every card keeps its render. */
  readonly mode: StageMode | 'pending';
  dispose(): void;
}

export function startLineup(root: HTMLElement, spots: readonly LineupSpot[], deps: LineupDeps): LineupControl {
  const bySize = new Map(spots.map((s) => [s.size, s]));
  const byEl = new Map(spots.map((s) => [s.el, s]));
  const seen: Seen = new Map();

  let mode: StageMode | 'pending' = 'pending';
  let decided = false;
  let disposed = false;
  let stage: Awaited<ReturnType<LineupDeps['loadStage']>> | null = null;
  let host: HTMLElement | null = null;
  let handle: CuffHandle | null = null;
  let mounting = false;
  /** The card holding the stage, and the one the visitor is looking at now. */
  let active: LineupSpot | null = null;
  let wanted: LineupSpot | null = null;
  /** Each move gets a number, so a late frame from an earlier move never shows the stage too soon. */
  let move = 0;

  const keepRenders = () => {
    mode = 'image';
    stop();
  };

  /** Shows the stage once it has drawn a frame where it now is. */
  const showWhenDrawn = (token: number) =>
    deps.frames(() => {
      if (token === move && host) delete host.dataset.lineupSettling;
    });

  /** Puts the live Cuff in a card: mounts it the first time, then moves it and gives it the card's width. */
  const arrive = (spot: LineupSpot) => {
    if (!stage || disposed || mounting) return;
    host ??= deps.createStage();
    const token = ++move;
    host.dataset.lineupSettling = '';
    if (active !== spot) spot.slot.append(host);
    active = spot;
    if (!handle) {
      mounting = true;
      stage
        .mountCuff(host, { finish: spot.finish, size: spot.size, view: 'front', turn: true })
        .then((h) => {
          mounting = false;
          if (disposed) {
            h.dispose();
            return;
          }
          handle = h;
          showWhenDrawn(token);
          // The visitor may have moved on while it mounted.
          if (wanted && wanted !== active) arrive(wanted);
        })
        .catch(() => {
          mounting = false;
          host?.remove();
          active = null;
          keepRenders();
        });
      return;
    }
    handle.setFinish(spot.finish);
    handle.setSize(spot.size);
    if (handle.state === 'asleep') void handle.wake().then(() => showWhenDrawn(token));
    else showWhenDrawn(token);
  };

  const decide = () => {
    if (decided || disposed) return;
    decided = true;
    // Reduce Motion keeps the renders: the live Cuff turns, and the lineup has no 3D without it.
    mode = deps.reducedMotion() ? 'image' : shouldAnimate(false, !deps.lowPower() && deps.webgl());
    if (mode === 'image') {
      keepRenders();
      return;
    }
    deps
      .loadStage()
      .then((m) => {
        if (disposed) return;
        stage = m;
        if (wanted) deps.rest(() => settle(false));
      })
      .catch(keepRenders);
  };

  /**
   * Once the scroll rests: the live Cuff goes to the card in view then (a card passed by mid-scroll never gets it).
   * `rose`: the card holding the stage came back into view, so it takes the renderer back from another Cuff.
   */
  const settle = (rose: boolean) => {
    if (disposed || mode === 'image') return;
    const pick = pickCard(seen);
    wanted = pick ? (bySize.get(pick) ?? null) : null;
    if (!wanted) return;
    if (wanted !== active || !handle) arrive(wanted);
    else if (rose && handle.state === 'asleep') arrive(wanted);
  };

  const near = new IntersectionObserver((entries) => {
    if (entries.some((e) => e.isIntersecting) && !decided) deps.idle(decide);
  }, { rootMargin: '100% 0px' });
  near.observe(root);

  const inView = new IntersectionObserver((entries) => {
    let rose = false;
    for (const e of entries) {
      const spot = byEl.get(e.target as HTMLElement);
      if (!spot) continue;
      const r = e.boundingClientRect;
      const view = e.rootBounds ?? { left: 0, width: typeof innerWidth === 'number' ? innerWidth : r.width };
      const before = seen.get(spot.size)?.ratio ?? 0;
      const ratio = e.isIntersecting ? e.intersectionRatio : 0;
      seen.set(spot.size, { ratio, center: Math.abs(r.left + r.width / 2 - (view.left + view.width / 2)) });
      if (spot === active && ratio >= SHOW_AT && ratio > before) rose = true;
    }
    const pick = pickCard(seen);
    if (!pick) return;
    wanted = bySize.get(pick) ?? null;
    if (!wanted || mode === 'image') return;
    deps.rest(() => settle(rose));
  }, { threshold: THRESHOLDS });
  for (const s of spots) inView.observe(s.el);

  function stop() {
    near.disconnect();
    inView.disconnect();
  }

  return {
    get active() {
      return active?.size ?? null;
    },
    get mode() {
      return mode;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      stop();
      handle?.dispose();
      handle = null;
      host?.remove();
      active = null;
    },
  };
}
