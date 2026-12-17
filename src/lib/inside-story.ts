/**
 * The inside story's words and pacing (homepage v4, Task 5; docs/superpowers/plans/2026-12-14-homepage-v4.md): the
 * Cuff opens as you scroll and four parts are named in turn, in the owner's order and in plain words, each with one
 * line in wellness words. src/components/home/InsideStory.astro shows them; docs/COPY.md ## InsideStory holds the same
 * words; tests/inside-story.test.ts holds the rules.
 *
 * The Cuff is not launched: the section is a data-future block labelled "Coming 2027. Renders are concept designs."
 * Wellness words only: the parts read, learn and gather; they never diagnose, detect or name a condition.
 */
import type { CuffPart } from './cuff3d/options.ts';

export interface InsidePart {
  /** The label, in the owner's words. */
  name: string;
  /** One line under it: what the part does for you, in plain words. */
  caption: string;
  /** The model's mesh for it (src/lib/cuff3d/model.ts): a CuffPart, or 'chip', the main chip. */
  mesh: CuffPart | 'chip';
}

export const INSIDE_PARTS: readonly InsidePart[] = [
  { name: 'Heart and oxygen sensor', caption: 'Uses light to read your pulse and blood oxygen.', mesh: 'sensor' },
  { name: 'Temperature sensor', caption: 'Learns your normal skin temperature, night by night.', mesh: 'temp' },
  { name: 'Main chip', caption: 'Gathers every reading and hands it to Healm.', mesh: 'chip' },
  // No-break spaces keep the range "10 to 14" on one line.
  { name: 'Battery', caption: 'Curves around the band and lasts 10 to 14 days.', mesh: 'battery' },
];

/** The pin's first fifth opens the Cuff before the first label comes; then each label holds an equal share. */
export const STORY_LEAD = 0.2;

/** How far through the pin the Cuff is fully open: by the second label, so every part has room to be named. */
export const OPEN_BY = 0.4;

/**
 * The part to mark on the Cuff (a ring at the Cuff module's anchor() for it), or null: only while the story is
 * pinned, a label is in view, and the live Cuff is drawing. Without the pin all four labels show at once, so no one
 * part is marked; on the still image there is nothing to measure.
 */
export function markedPart(step: number, pinned: boolean, live: boolean): InsidePart['mesh'] | null {
  if (!pinned || !live) return null;
  return INSIDE_PARTS[step]?.mesh ?? null;
}

/** How far open the Cuff is (open(t), 0 to 1) at a point in the pin (0 to 1): steadily, with the scroll. */
export function openAt(progress: number): number {
  if (!Number.isFinite(progress)) return 0;
  return Math.min(1, Math.max(0, progress / OPEN_BY));
}
