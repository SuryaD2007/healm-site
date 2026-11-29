/**
 * Pure math for the v3 sections, tested in tests/v3.test.ts. No imports, so node can run the tests as they are.
 *
 * - countFrame: the problem numbers' count-up (src/scripts/chapters/problem.ts). The caller eases the progress
 *   with the app's reveal curve; this keeps the value on the number's own decimals and lands exactly on it.
 * - ticksFilled: how many of a tick rule's ticks are filled for a scroll progress (src/scripts/tick-rule.ts).
 * - activeStop: which stop of "A day with Healm" a progress through the strip is at (src/scripts/chapters/day.ts).
 */

const clamp01 = (x: number) => Math.min(Math.max(x, 0), 1);

/** The value shown at eased progress `eased` (0 to 1) of a count up to `target`, with `decimals` places. */
export function countFrame(target: number, decimals: number, eased: number): number {
  const e = clamp01(eased);
  if (e === 1) return target;
  const scale = 10 ** decimals;
  // Floor, so a frame never rounds past the number before the count is done.
  return Math.floor(target * e * scale) / scale;
}

/** Ticks filled, out of `count`, for a progress from 0 to 1 (outside values are clamped). */
export function ticksFilled(progress: number, count: number): number {
  return Math.round(clamp01(progress) * count);
}

/** The stop (0 to stops - 1) whose equal slot of the strip holds `progress`. */
export function activeStop(progress: number, stops: number): number {
  return Math.min(stops - 1, Math.floor(clamp01(progress) * stops));
}
