/**
 * The face scan demo on the homepage (What Healm does, the scans card; Task 21's FaceScanDemo.astro): the
 * AI-generated face video and the app's scan ring drawn round it in code, synced to the video's own time.
 * Pure: no DOM, no timers, no clock, no imports, so node's tests (tests/face-scan.test.ts) and the page both run it
 * as it is. The page asks ringAt(video time) on each video frame (requestVideoFrameCallback, else currentTime in
 * the FrameLoop), never a timer of its own.
 *
 * The video (scripts/encode-face-scan.mjs, from the owner's research/cuff-3d/face-circle.mp4): 10 s, 720 x 1280,
 * 24 fps, no sound, its last 0.4 s cross-faded into its first frame so it loops without a seam. Its names start
 * with "ai-face" on purpose: the words check (AI_FACE_FILE in src/lib/words.ts) then requires the label
 * "AI-generated face for demo" on any page that shows it.
 *
 * The ring is the app's 60 ticks (src/lib/scan.ts: tick 0 at 12 o'clock, 6 degrees apart, clockwise), 15 a side,
 * centered on 9, 12, 3 and 6 o'clock. It fills clockwise from the left: the left side while her head points left,
 * the top while it points up, then the right and the bottom, each side's ticks clockwise. All 60 are lit at 7 s,
 * then "Scan complete" holds until the video loops, which clears the ring. No side fills faster than 15 ticks a
 * second (the site's ring rule); a side her head holds for less than 1 s starts filling early by the difference.
 */

export const FACE_SCAN_VIDEO = {
  /** Under public/: pass through url() (src/lib/url.ts) for the site's base. */
  webm: 'media/ai-face-scan.webm',
  mp4: 'media/ai-face-scan.mp4',
  /** From the repo's root: the page imports it and makes AVIF and WebP with getImage, like ScreenPicture.astro. */
  poster: 'src/assets/home/ai-face-scan-poster.png',
  width: 720,
  height: 1280,
  fps: 24,
  frames: 240,
  /** Bytes: the WebM under 1.0 MB and the MP4 under 1.6 MB (Task 20). */
  limits: { webm: 1_000_000, mp4: 1_600_000 },
} as const;

/** In seconds of the video. Each head pose is [start, end]; the ring's top fills during `up`, its bottom during `down`. */
export interface FaceScanTiming {
  left: [number, number];
  up: [number, number];
  right: [number, number];
  down: [number, number];
  /** All 60 ticks lit, and "Scan complete" from here until the loop. */
  complete: number;
  /** The video's length: the ring clears as it starts over. */
  loop: number;
}

/** The lit ticks on each side (0 to 15), and whether the scan is complete. */
export interface RingState {
  left: number;
  top: number;
  right: number;
  bottom: number;
  complete: boolean;
}

/**
 * The frames (0 to 239, frame n starts at n / 24 s) where her head's pose changes, chosen by eye on the encoded
 * MP4's numbered contact sheets (node scripts/encode-face-scan.mjs --measure, December 17, 2026). A pose starts at
 * the first frame where her head is about halfway into it and ends where it is about halfway out. "Left" is the
 * viewer's left, the ring's left side.
 *
 * - 0 to 19: center (a blink at 8 to 10; the turn starts at 14).
 * - left 20 to 56: halfway left at 20, fully left about 28 to 50, then her chin rises; halfway to up at 56.
 * - up 56 to 90: chin up and facing front 66 to 83, then she turns right; halfway right at 90.
 * - right 90 to 116: fully right 96 to 112; halfway back to center at 116. Center 118 to 131.
 * - down 136 to 168: the clip has no straight look down. Here she turns to the left again, a three-quarter turn
 *   with her chin lowered (fully 140 to 161), the clip's fourth pose; halfway back to center at 168.
 * - 169 to 239: center (a blink at 187 to 190); the last 10 frames fade into frame 0.
 */
export const EDGE_FRAMES = {
  left: [20, 56],
  up: [56, 90],
  right: [90, 116],
  down: [136, 168],
} as const;

const seconds = ([a, b]: readonly [number, number]): [number, number] => [a / FACE_SCAN_VIDEO.fps, b / FACE_SCAN_VIDEO.fps];

/**
 * Measured on the encoded file: left 0.83 to 2.33 s, up 2.33 to 3.75 s, right 3.75 to 4.83 s, down 5.67 to 7.00 s.
 * The ring is complete at 7 s (the owner's guide) and the loop is 10 s (240 frames).
 */
export const TIMING: FaceScanTiming = {
  left: seconds(EDGE_FRAMES.left),
  up: seconds(EDGE_FRAMES.up),
  right: seconds(EDGE_FRAMES.right),
  down: seconds(EDGE_FRAMES.down),
  complete: 7,
  loop: FACE_SCAN_VIDEO.frames / FACE_SCAN_VIDEO.fps,
};

const SIDE_TICKS = 15;
/** The site's ring rule (CLAUDE.md; RING.ticksPerSecond in src/lib/scan.ts). */
const MAX_TICKS_PER_SECOND = 15;
const SIDES = ['left', 'top', 'right', 'bottom'] as const;
/** The head pose that fills each side, in the ring's clockwise order. */
const POSES = ['left', 'up', 'right', 'down'] as const;
/** Each side's middle tick: 9, 12, 3 and 6 o'clock. */
const SIDE_CENTER = { left: 45, top: 0, right: 15, bottom: 30 } as const;
/** Ticks round the ring; a side's first tick is 7 before its middle, clockwise. */
const RING_TICKS = 60;

/**
 * When each side fills, as [start, end] in seconds, clockwise from the left: its pose's window, ending by
 * `complete`, and starting early when it would be shorter than 15 ticks at 15 a second (1 s).
 */
export function sideWindows(timing: FaceScanTiming = TIMING): [number, number][] {
  const shortest = SIDE_TICKS / MAX_TICKS_PER_SECOND;
  return POSES.map((pose) => {
    const end = Math.min(timing[pose][1], timing.complete);
    return [Math.min(timing[pose][0], end - shortest), end];
  });
}

/** Ticks lit on one side at `t`: none at its start, one just after, all 15 at its end, at an even pace between. */
function sideTicks(t: number, [start, end]: [number, number]): number {
  if (t <= start) return 0;
  if (t >= end) return SIDE_TICKS;
  // The epsilon keeps a time that lands on a tick's edge (a whole frame) from rounding up past it.
  const ticks = Math.ceil((SIDE_TICKS * (t - start)) / (end - start) - 1e-9);
  return Math.min(SIDE_TICKS, Math.max(0, ticks));
}

/**
 * The ring at the video's time `t` (seconds; read modulo the loop, so pass the video's own currentTime or
 * mediaTime). Before the video has a time (NaN), the ring is empty.
 */
export function ringAt(t: number, timing: FaceScanTiming = TIMING): RingState {
  if (!Number.isFinite(t)) return { left: 0, top: 0, right: 0, bottom: 0, complete: false };
  const local = ((t % timing.loop) + timing.loop) % timing.loop;
  if (local >= timing.complete) return { left: 15, top: 15, right: 15, bottom: 15, complete: true };
  const [left, top, right, bottom] = sideWindows(timing).map((w) => sideTicks(local, w));
  return { left: left!, top: top!, right: right!, bottom: bottom!, complete: false };
}

/**
 * The lit ticks at `t` as indexes on the app's ring (0 at 12 o'clock, clockwise, as src/lib/scan.ts and
 * src/scripts/scan-ring.ts count them), in the order they lit: the left side from 38 up to 52, the top 53 to 7,
 * the right 8 to 22, the bottom 23 to 37.
 */
export function litTicks(t: number, timing: FaceScanTiming = TIMING): number[] {
  const ring = ringAt(t, timing);
  const ticks: number[] = [];
  for (const side of SIDES) {
    const first = SIDE_CENTER[side] - (SIDE_TICKS - 1) / 2 + RING_TICKS;
    for (let i = 0; i < ring[side]; i++) ticks.push((first + i) % RING_TICKS);
  }
  return ticks;
}
