/**
 * How the Cuff knows: its words and drawings (homepage v4, Task 10; docs/superpowers/plans/2026-12-14-homepage-v4.md).
 * Three beats, in our own words: a green light shines into the skin, every heartbeat is timed, and breathing is read
 * from the small gaps between beats. src/components/home/HowItKnows.astro shows them; docs/COPY.md ## HowItKnows
 * holds the same words; tests/students-how.test.ts holds the rules. Every word the section shows lives here, so the
 * test can check them all.
 *
 * The Cuff is not launched: the section is a data-future block labelled "Coming 2027. Renders are concept designs."
 * (src/lib/future.ts). Wellness words only: the Cuff follows your pulse and breathing; it never finds, names or scores
 * a condition, and the footnote says Healm is not a doctor and gives wellness information. The drawings are
 * illustrations of the idea, drawn from the fixed numbers below (never random), and each says so under it.
 */
export const TITLE = 'How the Cuff knows';

export const LEDE =
  'A little light, careful timing and your body’s own rhythm: that’s how the Cuff follows your pulse and breathing from your wrist.';

/** The future label, word for word wherever the Cuff is shown (docs/COPY.md; src/lib/future.ts reads "Coming 2027"). */
export const LABEL = 'Coming 2027. Renders are concept designs.';

/** Under every drawing: an illustration of the idea, not a reading from anyone. */
export const NOTE = 'Illustration, not a real reading.';

/** What Healm makes of it: wellness information, and how soon to see a clinician. */
export const FOOTNOTE = 'Healm is not a doctor. It turns these readings into wellness information and says how soon to see a clinician.';

export type BeatKind = 'light' | 'timed' | 'breath';

export interface Beat {
  /** The beat, in the owner's words. */
  name: string;
  /** One line under it, in plain words. */
  line: string;
  /** Which drawing it shows. */
  kind: BeatKind;
  /** What that drawing shows, for a screen reader (its aria-label). */
  picture: string;
}

export const BEATS: readonly Beat[] = [
  {
    name: 'A green light shines into the skin',
    line: 'With each beat, a little more blood passes under the light and soaks some of it up, so less bounces back.',
    kind: 'light',
    picture:
      'Illustration: a green light on the underside of the band shines into the skin, and curves of light bounce back up to a sensor beside it.',
  },
  {
    name: 'Every heartbeat is timed',
    line: 'The Cuff marks the peak of each pulse and the time from one beat to the next.',
    kind: 'timed',
    picture: 'Illustration: a pulse wave with a mark on the peak of each beat, and the time between two beats bracketed below.',
  },
  {
    name: 'Breathing is read from the small gaps between beats',
    line: 'Your heart quickens a touch as you breathe in and eases as you breathe out, so the gaps follow each breath.',
    kind: 'breath',
    picture:
      'Illustration: a row of heartbeats whose gaps narrow and widen, and below them a slow wave, rising and falling twice, that traces two breaths.',
  },
];

/** Every drawing's frame, in SVG units. */
export const VIEW = { width: 320, height: 240 } as const;

const r1 = (n: number) => Math.round(n * 10) / 10;

// ---------------------------------------------------------------------------------------------------------------
// Beat 1: the light. The band seen side on, its light and its sensor, the skin, and the light's path through it.
// ---------------------------------------------------------------------------------------------------------------
const SKIN = 72;
/** How deep each curve of light reaches; the deepest meets the vessel. */
const DEPTHS = [108, 140, 172] as const;
const LED_X = 120;
const SENSOR_X = 200;

export const LIGHT = {
  band: { x: 40, y: 32, width: 240, height: 28, radius: 14 },
  led: { x: LED_X - 9, y: 60, width: 18, height: 8, radius: 2 },
  sensor: { x: SENSOR_X - 9, y: 60, width: 18, height: 8, radius: 2 },
  skin: { y: SKIN, from: 16, to: 304 },
  layers: [112, 148] as const,
  vessel: { x: 40, y: 176, width: 240, height: 24, radius: 12 },
  /**
   * A cubic from the light to the sensor whose two handles sit at the same depth reaches three quarters of the way
   * to them, so each handle sits a third further down than the depth it reaches.
   */
  paths: DEPTHS.map((depth) => {
    const handle = r1(SKIN + ((depth - SKIN) * 4) / 3);
    return `M${LED_X} ${SKIN} C${LED_X} ${handle} ${SENSOR_X} ${handle} ${SENSOR_X} ${SKIN}`;
  }),
} as const;

// ---------------------------------------------------------------------------------------------------------------
// Beat 2: the timing. A pulse wave of four beats, a mark on each peak, and the time between two beats bracketed.
// ---------------------------------------------------------------------------------------------------------------
const BEAT_W = 72;
const PULSE_X = 16;
const BASE = 148;
const TOP = 60;
const BEATS_SHOWN = 4;
/** Where each peak falls inside its beat: a quick rise, then a slower fall with a small second bump. */
const PEAK_AT = 0.25;

function pulseBeat(x0: number): string {
  const at = (f: number) => r1(x0 + f * BEAT_W);
  const up = (f: number) => r1(BASE - f * (BASE - TOP));
  const notch = up(0.58);
  const bump = up(0.64);
  return [
    `C${at(0.1)} ${BASE} ${at(0.15)} ${TOP} ${at(PEAK_AT)} ${TOP}`,
    `C${at(0.33)} ${TOP} ${at(0.4)} ${notch} ${at(0.48)} ${notch}`,
    `C${at(0.52)} ${notch} ${at(0.55)} ${bump} ${at(0.6)} ${bump}`,
    `C${at(0.72)} ${bump} ${at(0.85)} ${BASE} ${at(1)} ${BASE}`,
  ].join(' ');
}

const pulseStarts = Array.from({ length: BEATS_SHOWN }, (_, i) => PULSE_X + i * BEAT_W);
const peaks = pulseStarts.map((x0) => ({ x: r1(x0 + PEAK_AT * BEAT_W), y: TOP }));

export const PULSE = {
  path: `M${PULSE_X} ${BASE} ${pulseStarts.map(pulseBeat).join(' ')}`,
  peaks,
  /** The time line the marks drop onto. */
  axis: { y: 188, from: PULSE_X, to: PULSE_X + BEATS_SHOWN * BEAT_W },
  /** The bracket under it: from one peak to the next. */
  span: [peaks[1]!.x, peaks[2]!.x] as const,
  bracketY: 212,
} as const;

// ---------------------------------------------------------------------------------------------------------------
// Beat 3: the breath. Eleven heartbeats, their gaps a touch shorter as you breathe in and longer as you breathe out
// (two breaths of five beats each), and one dot per gap, lower for a longer gap, joined into the breath's wave.
// ---------------------------------------------------------------------------------------------------------------
const GAP = 28;
/** How much the gaps change with the breath: up to about a sixth either way. */
const SWAY = 0.18;
const PER_BREATH = 5;
const GAPS = 10;
const BREATH_X = 20;
const DOT_MID = 156;
/** How far a dot moves for each unit of gap. */
const DOT_SCALE = 5;

const gaps = Array.from({ length: GAPS }, (_, i) => GAP * (1 + SWAY * Math.cos((2 * Math.PI * (i + 0.25)) / PER_BREATH)));
const beatXs = gaps.reduce<number[]>((xs, g) => [...xs, xs[xs.length - 1]! + g], [BREATH_X]).map(r1);
const dots = gaps.map((g, i) => ({ x: r1((beatXs[i]! + beatXs[i + 1]!) / 2), y: r1(DOT_MID + (g - GAP) * DOT_SCALE) }));

/** A smooth path through `points` (Catmull-Rom, as cubic Béziers). */
export function smooth(points: readonly { x: number; y: number }[]): string {
  const p = (i: number) => points[Math.max(0, Math.min(points.length - 1, i))]!;
  let d = `M${p(0).x} ${p(0).y}`;
  for (let i = 0; i < points.length - 1; i += 1) {
    const [a, b, c, e] = [p(i - 1), p(i), p(i + 1), p(i + 2)];
    d += ` C${r1(b.x + (c.x - a.x) / 6)} ${r1(b.y + (c.y - a.y) / 6)} ${r1(c.x - (e.x - b.x) / 6)} ${r1(c.y - (e.y - b.y) / 6)} ${c.x} ${c.y}`;
  }
  return d;
}

export const BREATH = {
  /** Where each heartbeat falls, left to right. */
  beats: beatXs,
  /** The row the heartbeats sit on. */
  row: { top: 48, bottom: 84 },
  /** One dot per gap: over its middle, lower for a longer gap. */
  dots,
  path: smooth(dots),
  /** The breath's middle: where a dot for an average gap sits. */
  mid: DOT_MID,
} as const;

/** pinStory's options for this story, kept in their own small module for the browser script (see there). */
export { STORY_OPTIONS } from './how-it-knows-story.ts';
