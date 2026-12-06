/**
 * Pure math for the v3 sections, tested in tests/v3.test.ts. No imports, so node can run the tests as they are.
 *
 * - countFrame: the problem numbers' count-up (src/scripts/chapters/problem.ts). The caller eases the progress
 *   with the app's reveal curve; this keeps the value on the number's own decimals and lands exactly on it.
 * - ticksFilled: how many of a tick rule's ticks are filled for a scroll progress (src/scripts/tick-rule.ts).
 * - activeStop: which stop of "A day with Healm" a progress through the strip is at (src/scripts/chapters/day.ts).
 * - FACE_LOOP, faceTicks, faceRing: which of the scan ring's ticks are filled round the AI face in the Scan
 *   chapter at each moment of its video, and when it pulses (src/scripts/chapters/scan-video.ts).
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
 * The AI face loop in the Scan chapter (public/media/ai-face.*, docs/AI-FACE.md). She looks ahead, turns her
 * head left, up, right, back to center, down, and back to center; the ring follows her, side by side:
 *
 * - each side has 15 of the ring's 60 ticks (6 degrees apart, clockwise from the top, as in scan-ring.ts). Left
 *   and right are as seen on screen. A side's ticks fill in a line, clockwise, while she turns that way;
 * - where she is back at center between right and down, the ring holds;
 * - the last bottom tick fills as she is back at center after looking down: the ring is full (`done`), pulses
 *   once (0.75 s, the app's ringPulse), holds, fades out from `clear`, and the loop starts over empty.
 *
 * Times are seconds of the loop (the video's currentTime), not of the source. The ring is a pure function of
 * them, so it can never drift from the face: not after a stall, a hidden tab, a seek or a loop.
 *
 * The loop (scripts/encode-face-loop.sh) is the source's 0 to 10 s turned round to start at 0.875 s, the last
 * front-facing frame before her first turn: loop time = source time - 0.875. So the ring is full for 1.4 s
 * (pulse, then hold) before it empties, and empties just before she turns again.
 *
 * PROVISIONAL: these times are the owner's rough timings of ai-face-source/face-circle.mp4 (front to 1.2 s, left
 * 1.5 to 2.5, up 3 to 3.8, right 4.3 to 5.2, center 5.5 to 6.3, down 7.8 to 8.8, front from 9), each turn
 * taken from leaving the last pose to the end of its own; down from 7.4 s, when she would start to tip. They were
 * not measured on the frames, because the worker that wrote this could not read the source (docs/AI-FACE.md).
 * Measure them when the loop is encoded; `node scripts/check-face-loop.mjs` fails until the video's length
 * matches `seconds`.
 */
export const FACE_LOOP = {
  /** The loop's length: the encoded video's duration. */
  seconds: 9.5,
  /** Each turn, in the order she makes them. `first` is the side's first tick; 15 fill from it, clockwise. */
  sides: [
    { side: 'left', from: 0.325, to: 1.625, first: 38 },
    { side: 'up', from: 1.625, to: 2.925, first: 53 },
    { side: 'right', from: 2.925, to: 4.325, first: 8 },
    { side: 'down', from: 6.525, to: 8.125, first: 23 },
  ],
  /** Ticks per side, and in the ring. */
  perSide: 15,
  ticks: 60,
  /** Back at center after looking down: the end of the last turn. The ring is full and pulses. */
  done: 8.125,
  /** The app's ring pulse (HealmMotion.ringPulse): out to 1.06 and back in 0.75 s. */
  pulse: 0.75,
  /** The ring fades out over its last 250 ms, so the restart is empty rather than a jump. */
  clear: 9.25,
} as const;

export type FaceSide = (typeof FACE_LOOP.sides)[number]['side'];

/** The ticks of one side, in the order they fill (clockwise). */
export function faceSideTicks(side: FaceSide): number[] {
  const s = FACE_LOOP.sides.find((x) => x.side === side)!;
  return Array.from({ length: FACE_LOOP.perSide }, (_, i) => (s.first + i) % FACE_LOOP.ticks);
}

/** The loop time for a video time: wrapped past the end (the next loop); before the start is the start. */
function loopTime(t: number): number {
  if (!(t > 0)) return 0;
  return t % FACE_LOOP.seconds;
}

/**
 * The ticks filled at video time `t`, in the order they filled. A side's ticks fill evenly over its turn (15 in
 * at least 1.2 s, under the app's 15 a second) and stay filled until the loop starts over.
 */
export function faceTicks(t: number): number[] {
  const at = loopTime(t);
  const out: number[] = [];
  for (const s of FACE_LOOP.sides) {
    const n = Math.floor(clamp01((at - s.from) / (s.to - s.from)) * FACE_LOOP.perSide + 1e-9);
    const ticks = faceSideTicks(s.side);
    for (let i = 0; i < n; i++) out.push(ticks[i]);
  }
  return out;
}

/**
 * Everything the ring shows at video time `t`: its ticks; `pulse`, the seconds since it completed while the
 * pulse runs (otherwise -1); and whether it is fading out for the restart.
 */
export function faceRing(t: number): { ticks: number[]; pulse: number; clearing: boolean } {
  const at = loopTime(t);
  const since = at - FACE_LOOP.done;
  return {
    ticks: faceTicks(at),
    pulse: since >= 0 && since < FACE_LOOP.pulse ? since : -1,
    clearing: at >= FACE_LOOP.clear,
  };
}
