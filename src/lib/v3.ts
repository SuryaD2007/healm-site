/**
 * Pure math for the v3 sections, tested in tests/v3.test.ts. No imports, so node can run the tests as they are.
 *
 * - countFrame: the problem numbers' count-up (src/scripts/chapters/problem.ts). The caller eases the progress
 *   with the app's reveal curve; this keeps the value on the number's own decimals and lands exactly on it.
 * - ticksFilled: how many of a tick rule's ticks are filled for a scroll progress (src/scripts/tick-rule.ts).
 * - activeStop: which stop of "A day with Healm" a progress through the strip is at (src/scripts/chapters/day.ts).
 * - faceTicks: how much of the scan ring is filled round the AI face in the Scan chapter (scan-video.ts).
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

/**
 * The day rail: 8 AM to 11 PM is 60 quarter hours, so the rail has the ring's 60 ticks. Each stop's tick:
 * 8 AM, 12 PM, 4 PM, 9 PM, 11 PM.
 */
export const DAY_STOP_TICKS = [0, 16, 32, 52, 60] as const;

/** The nearest stop (0 to stops - 1); stop i is centred at progress i / (stops - 1). */
export function activeStop(progress: number, stops: number): number {
  return Math.round(clamp01(progress) * (stops - 1));
}

/** How far the rail is filled (in ticks) at a progress: each stop's tick when it is centred, a line between. */
export function railTick(progress: number, stopTicks: readonly number[]): number {
  const span = clamp01(progress) * (stopTicks.length - 1);
  const i = Math.min(Math.floor(span), stopTicks.length - 2);
  return stopTicks[i] + (stopTicks[i + 1] - stopTicks[i]) * (span - i);
}

/**
 * The AI face loop in the Scan chapter (public/media/ai-face.*, docs/AI-FACE.md): 3.25 s, front, a turn
 * to profile and back between 0.55 and 2.6 s, front again. `loops` is the ring's cycle: it fills over two turns,
 * holds for one loop, then starts over.
 */
export const FACE_LOOP = { seconds: 3.25, turn: [0.55, 2.6] as const, loops: 3, done: 51 } as const;

/**
 * Ticks filled round the face at time `t` (seconds) of loop number `loop` (0, 1, 2, ...). The ring fills only
 * while the head turns, clockwise, at 51 / 4.1 s = 12.4 a second (the app allows 15), so it is done (51 of 60,
 * the app's 85%) exactly as the head comes back on the second turn, 5.2 s after its first tick (the app needs
 * 4). It holds through the third loop and starts over on the fourth.
 */
export function faceTicks(loop: number, t: number): number {
  const [a, b] = FACE_LOOP.turn;
  const span = b - a;
  const cycle = ((Math.floor(loop) % FACE_LOOP.loops) + FACE_LOOP.loops) % FACE_LOOP.loops;
  if (cycle >= 2) return FACE_LOOP.done;
  const turned = cycle * span + Math.min(Math.max(t - a, 0), span);
  return Math.min(Math.floor((turned / (2 * span)) * FACE_LOOP.done), FACE_LOOP.done);
}
