/**
 * The hero's words and plain rules (homepage v4, Task 4; docs/superpowers/plans/2026-12-14-homepage-v4.md), with no
 * DOM and nothing heavy, so the hero's first-load script can import it and tests/home-hero.test.ts can check it.
 * The component is src/components/home/HomeHero.astro; its words are also in docs/COPY.md ## HomeHero.
 */
import type { Finish, Size } from './cuff3d/options.ts';

/** The owner's headline (December 14, 2026): the page's one h1. Written here once; the hero sets each sentence on its own line. */
export const HERO_HEADLINE = 'Know before you feel it. A doctor in one tap.';

/** The line under the headline: the Cuff and the doctor are not launched (src/lib/future.ts needs this label). */
export const HERO_LABEL = 'Coming 2027. Renders are concept designs.';

/** What the hero shows first: Task 16's black render, Pro width (the owner, December 16). */
export const HERO_START: { finish: Finish; size: Size } = { finish: 'black', size: 'pro' };

/** The pickers' names, in the owner's order (FINISHES and SIZES in src/lib/cuff3d/options.ts). */
export const FINISH_NAMES: Readonly<Record<Finish, string>> = { gold: 'Gold', silver: 'Silver', black: 'Black' };
export const SIZE_NAMES: Readonly<Record<Size, string>> = { slim: 'Slim', pro: 'Pro', max: 'Max' };

/** A finish and size's render, as the hero names it: "black-pro" (src/lib/renders.ts renderFile, without ".png"). */
export const renderKey = (finish: Finish, size: Size) => `${finish}-${size}`;

/** A new pick swaps the still with a crossfade this long (the owner, Task 4). */
export const CROSSFADE_MS = 300;

/**
 * Each finish's round swatch is this square of its display close-up (src/assets/cuff/renders/<finish>-display.png,
 * 2400 x 3000): the band's face under its top edge, where the metal catches the light. One place for all three, so
 * gold, silver and black compare honestly.
 */
export const SWATCH_CROP = { x: 1900, y: 1540, size: 460 } as const;

/**
 * Where the live Cuff's square canvas sits in the 4:5 frame, as shares of the frame's width (left, size) and height
 * (top): the size and place of the Cuff in the studio render, so the live Cuff takes over from it without a jump in
 * scale. The stage's camera frames the band across about 87% of a square (src/assets/cuff/still-*.png); the renders
 * show it across about 56% of the frame, its middle about 59% of the way down.
 */
export const LIVE_BOX = { left: 0.178, top: 0.342, size: 0.644 } as const;

/**
 * Where an arrow key moves the focus in a radio group of `count` options (WAI-ARIA radio group): Right and Down to
 * the next, Left and Up to the one before, round at either end; Home and End to the ends. Null for any other key, so
 * Tab, Space and Enter keep the browser's own behaviour.
 */
export function pickerStep(key: string, index: number, count: number): number | null {
  if (count <= 0) return null;
  const at = index < 0 || index >= count ? -1 : index;
  switch (key) {
    case 'ArrowRight':
    case 'ArrowDown':
      return (at + 1) % count;
    case 'ArrowLeft':
    case 'ArrowUp':
      return at < 0 ? count - 1 : (at - 1 + count) % count;
    case 'Home':
      return 0;
    case 'End':
      return count - 1;
    default:
      return null;
  }
}
