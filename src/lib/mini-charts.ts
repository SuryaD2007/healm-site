/**
 * The mini-charts of What the Cuff tracks (homepage v4, Task 19; docs/superpowers/plans/2026-12-14-homepage-v4.md):
 * one small chart beside each of the 14 steps, of its feature's `chart` kind (src/lib/cuff-features.ts, CHART_KINDS).
 * src/components/home/MiniChart.astro draws them as inline SVG; src/components/home/CuffTracks.astro plays them;
 * tests/cuff-tracks.test.ts holds the rules.
 *
 * Illustrations, not real data (the section says so once, in words people see):
 *   - Every chart is drawn from the fixed points below, written in this file: never random, and no time, date or
 *     reading goes in. chartPoints(kind) hands out a fresh copy, the same on every call.
 *   - No axis, no unit and no number a reader could take for their own, except the battery's "14 days" (the Cuff's
 *     own figure) and the dot clock's time.
 *   - The app's chart vocabulary on paper (tokens.css, light): the ink for the line, the second ink for the quieter
 *     part, the range band for "your normal", the neutral dot for the unlit, and the flag color, amber, only where the
 *     Sick Warning line leaves its band (as the Sick Warning story draws it, Task 6). Mint stays on night.
 *
 * How they move (chartFrame, chartMotion):
 *   - On the app's curves and springs: HealmMotion.reveal (--ease-reveal) for fades and slides, --spring-tick-fill
 *     for dots, bars and cells popping in, --spring-step and --spring-scan-settle for lines and areas growing.
 *   - Transform and opacity only, as inline styles, through FrameLoop (src/lib/motion.ts): no other clock, and a
 *     chart off screen or in a hidden tab doesn't move.
 *   - Only in answer to the scroll: CuffTracks plays a chart as its step comes in (pinned: chartCues; without the pin:
 *     as its row comes into view), and play() waits until the chart is half on screen.
 *   - The HTML is the end state: every part as drawn, no inline style. The script sets the start state when it plays,
 *     never CSS, so with no JavaScript every chart is whole. Under Reduce Motion nothing is ever written.
 */
import type { ChartKind } from './cuff-features.ts';
import { FrameLoop, prefersReducedMotion, reveal, spring, tokenNumber, tokenSpring } from './motion.ts';

/** The drawing box, in SVG user units: drawn at 1:1 (9rem by 2.75rem) on a phone, scaled up a little on wide screens. */
export const CHART_BOX = { width: 144, height: 44 } as const;

export type Point = [x: number, y: number];
type Series = readonly (readonly [number, number])[];

// ---------------------------------------------------------------------------------------------------------------
// The points: fixed illustrations, written here.
// ---------------------------------------------------------------------------------------------------------------

/** The baseline the beats rise from, the bottom the bars and the stress area stand on, the middle the waves swing about. */
const BEAT_BASE = 31;
const FLOOR = 40;
const MID = 22;

/** One pulse as the light sensor sees it: a quick rise, a peak, a small notch on the way down. */
const beat = (c: number, peak: number): [number, number][] => [
  [c - 7, BEAT_BASE],
  [c - 2.5, peak + 3],
  [c, peak],
  [c + 2.5, peak + 4],
  [c + 5, 22],
  [c + 7, 20.5],
  [c + 11, BEAT_BASE],
];
/** Six beats, the time between them shifting a little (22, 20, 23, 21, 23 units): heart rate and its variability. */
const BEATS: [number, number][] = [
  [14, 9],
  [36, 10.5],
  [56, 8.5],
  [79, 10],
  [100, 9],
  [123, 9.5],
];

/** Sleep stages, top to bottom: awake, REM, light and deep, as the top of each block. */
const LEVEL = { awake: 6, rem: 15, light: 24, deep: 33 } as const;
type Stage = keyof typeof LEVEL;
const STAGE_HEIGHT = 5;
const NIGHT: readonly [x: number, width: number, stage: Stage][] = [
  [4, 8, 'awake'],
  [12, 14, 'light'],
  [26, 16, 'deep'],
  [42, 12, 'light'],
  [54, 10, 'rem'],
  [64, 16, 'light'],
  [80, 10, 'deep'],
  [90, 16, 'light'],
  [106, 14, 'rem'],
  [120, 12, 'light'],
  [132, 8, 'awake'],
];

/** Steps through one day, as bar heights. */
const STEP_BARS = [6, 4, 10, 22, 30, 18, 26, 34, 20, 14, 28, 12];
const BAR = { x: 5, every: 11.5, width: 7 } as const;

/** A few spoken words, as half-heights of the bars of a voice wave. */
const VOICE = [2, 4, 7, 5, 10, 13, 8, 15, 11, 6, 9, 16, 12, 7, 14, 10, 5, 8, 12, 6, 4, 3, 2];
const VOICE_X = { x: 6, every: 6 } as const;

/** The hidden display showing 7:30 in a 5 by 7 dot font: 19 columns ("7", a gap, the colon, a gap, "3", a gap, "0"). */
const GLYPHS: Record<string, readonly string[]> = {
  '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  ':': ['0', '0', '1', '0', '1', '0', '0'],
  '3': ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  '0': ['01110', '10001', '10011', '10101', '11001', '10001', '01110'],
};
const CLOCK_TEXT = '7:30';
const CLOCK = { x: 18, y: 5.5, every: 6, rowEvery: 5.5, lit: 1.9, unlit: 1.3 } as const;
/** The display's rows, each a string of 19 columns, lit ("1") or not. */
const clockRows = (): string[] =>
  Array.from({ length: 7 }, (_, row) => [...CLOCK_TEXT].map((ch) => GLYPHS[ch]![row]).join('0'));

/** Buzz pulses: three sets of three, each set a little stronger, as pulse heights about the middle. */
const BUZZ = { x: [10, 58, 106], step: 10, width: 6, heights: [10, 14, 18] } as const;

/** Tap arcs: a dot (the Cuff) and three arcs going out on each side, at 45 degrees either way. */
const TAP = { cx: 72, cy: MID, dot: 3.5, radii: [9, 16, 23] } as const;
const COS45 = Math.SQRT1_2;

/** The battery: its outline, its cap, and 14 cells, one for each day of a full charge. */
const BATTERY = {
  body: { x: 4, y: 10, width: 76, height: 24, r: 6 },
  cap: { x: 82, y: 17, width: 3, height: 10, r: 1.5 },
  cell: { x: 8.4, every: 4.9, y: 14, width: 3.6, height: 16, r: 1.2 },
  days: 14,
  label: { x: 92, y: 27, text: '14 days' },
} as const;

/** The band of "your normal" behind the Sick Warning line, and the steady oxygen line's own band. */
const DRIFT_BAND = { y: 16, height: 14 } as const;
const OXYGEN_BAND = { y: 7, height: 10 } as const;
/** The Sick Warning line's point where it leaves its band (on the band's top edge). */
const DRIFT_EXIT = 9;

const POINTS: Record<ChartKind, readonly Series[]> = {
  // Inside the band of your normal for most of the night, then rising out of it.
  drift: [
    [
      [4, 24],
      [16, 22],
      [28, 25.5],
      [40, 23],
      [52, 21.5],
      [64, 24.5],
      [76, 23],
      [88, 25],
      [98, 22],
      [106, 16],
      [116, 11],
      [128, 8.5],
      [140, 7],
    ],
  ],
  // Each beat with the flat stretch before it; the last runs on to the edge.
  beats: BEATS.map(([c, peak], i) => {
    const from: [number, number] = i === 0 ? [4, BEAT_BASE] : [BEATS[i - 1]![0] + 11, BEAT_BASE];
    const points = [from, ...beat(c, peak)];
    return i === BEATS.length - 1 ? [...points, [140, BEAT_BASE] as [number, number]] : points;
  }),
  // Steady, night through: it moves by a unit and a half at most.
  oxygen: [
    [
      [4, 13],
      [22, 12],
      [40, 12.5],
      [58, 11.5],
      [76, 12],
      [94, 12.5],
      [112, 11.5],
      [130, 12],
      [140, 12],
    ],
  ],
  // One dot a night, a week of nights, close to the line of your normal (y 24).
  temperature: [
    [
      [10, 25],
      [31, 22.5],
      [52, 24],
      [73, 21],
      [94, 23.5],
      [115, 26],
      [136, 23],
    ],
  ],
  // Slow breaths: three and a half, in and out.
  breaths: [
    [
      [4, 22],
      [14, 12],
      [32, 32],
      [50, 11.5],
      [68, 32.5],
      [86, 12],
      [104, 31.5],
      [122, 12.5],
      [140, 22],
    ],
  ],
  // A night in stages: each block's two top corners.
  sleep: NIGHT.map(([x, width, stage]) => [
    [x, LEVEL[stage]],
    [x + width - 1, LEVEL[stage]],
  ]),
  // Each bar's top left and bottom right.
  steps: STEP_BARS.map((h, i) => [
    [BAR.x + i * BAR.every, FLOOR - h],
    [BAR.x + i * BAR.every + BAR.width, FLOOR],
  ]),
  // Stress building through the afternoon, then easing after a slow breath.
  stress: [
    [
      [4, 34],
      [20, 32.5],
      [36, 28.5],
      [52, 22],
      [64, 15.5],
      [74, 11],
      [84, 13],
      [96, 20.5],
      [110, 27.5],
      [124, 31],
      [140, 32],
    ],
  ],
  // Each bar's two ends.
  voice: VOICE.map((half, i) => [
    [VOICE_X.x + i * VOICE_X.every, MID - half],
    [VOICE_X.x + i * VOICE_X.every, MID + half],
  ]),
  // The display's dots: every place first (unlit), then the lit ones.
  clock: (() => {
    const rows = clockRows();
    const at = (col: number, row: number): [number, number] => [CLOCK.x + col * CLOCK.every, CLOCK.y + row * CLOCK.rowEvery];
    const all = rows.flatMap((line, row) => [...line].map((_, col) => at(col, row)));
    const lit = rows.flatMap((line, row) => [...line].flatMap((on, col) => (on === '1' ? [at(col, row)] : [])));
    return [all, lit];
  })(),
  // Each pulse's top left and bottom right.
  buzz: BUZZ.x.flatMap((x0, set) =>
    [0, 1, 2].map((k): Series => {
      const h = BUZZ.heights[set]!;
      const x = x0 + k * BUZZ.step;
      return [
        [x, MID - h / 2],
        [x + BUZZ.width, MID + h / 2],
      ];
    }),
  ),
  // A voice talking: a strand that swells in the middle, and a quieter one under it.
  talk: [
    [
      [4, 22],
      [16, 20],
      [28, 25],
      [40, 15],
      [52, 30],
      [64, 10],
      [76, 33],
      [88, 13],
      [100, 29],
      [112, 17],
      [124, 24.5],
      [136, 21],
      [140, 22],
    ],
    [
      [4, 22],
      [22, 25],
      [40, 18],
      [58, 28],
      [76, 14.5],
      [94, 27],
      [112, 19],
      [130, 23.5],
      [140, 22],
    ],
  ],
  // The dot, then each arc's two ends, right side then left.
  tap: [
    [[TAP.cx, TAP.cy]],
    ...TAP.radii.map((r) => {
      const d = round2(r * COS45);
      return [
        [TAP.cx + d, TAP.cy - d],
        [TAP.cx + d, TAP.cy + d],
        [TAP.cx - d, TAP.cy + d],
        [TAP.cx - d, TAP.cy - d],
      ] as [number, number][];
    }),
  ],
  // The 14 cells' top left corners.
  battery: [Array.from({ length: BATTERY.days }, (_, i) => [round2(BATTERY.cell.x + i * BATTERY.cell.every), BATTERY.cell.y] as [number, number])],
};

function round2(v: number): number {
  return Math.round(v * 100) / 100 || 0;
}

/** A chart's fixed points: a fresh copy, the same on every call. */
export function chartPoints(kind: ChartKind): Point[][] {
  const series = POINTS[kind];
  if (!series) throw new Error(`No chart "${kind}"`);
  return series.map((s) => s.map(([x, y]) => [x, y] as Point));
}

// ---------------------------------------------------------------------------------------------------------------
// The drawing: each chart's parts, their look and how each one comes in.
// ---------------------------------------------------------------------------------------------------------------

/** The app's chart colors on paper: ink, the second ink, the range band, the neutral dot, and amber for a flag. */
export type Tone = 'ink' | 'soft' | 'band' | 'faint' | 'flag';

export type Shape =
  | { type: 'path'; d: string; fill?: boolean; dash?: boolean }
  | { type: 'rect'; x: number; y: number; width: number; height: number; r: number; outline?: boolean }
  | { type: 'dot'; cx: number; cy: number; r: number }
  | { type: 'text'; x: number; y: number; text: string };

/** The app's springs (tokens.css): HealmMotion.step, .tickFill and .scanSettle. */
export type SpringName = 'step' | 'tick' | 'settle';

/**
 * How a part comes in, from its start state to the part as drawn. Delays are in seconds from the chart's start.
 *   fade   opacity, on the reveal curve over --dur-reveal
 *   slide  in from `dx` to the left, fading, on the reveal curve over --dur-reveal
 *   swell  from flat to its shape about the line y = `y`, on a spring, fading in over --dur-fade
 *   grow   from nothing along one axis about (x, y), on a spring: a bar from its foot, a block from its start
 *   pop    from half its size about (x, y), on a spring, fading in over --dur-fade (never from nothing)
 */
export type Motion =
  | { type: 'still' }
  | { type: 'fade'; delay: number }
  | { type: 'slide'; delay: number; dx: number }
  | { type: 'swell'; delay: number; y: number; spring: SpringName }
  | { type: 'grow'; delay: number; x: number; y: number; axis: 'x' | 'y'; spring: SpringName }
  | { type: 'pop'; delay: number; x: number; y: number; spring: SpringName };

export interface ChartPart {
  shape: Shape;
  tone: Tone;
  motion: Motion;
}

export interface MiniChartSpec {
  kind: ChartKind;
  /** What it shows, for screen readers: always "Illustration: ...". */
  label: string;
  parts: ChartPart[];
}

const fmt = (v: number) => String(round2(v));
const pt = ([x, y]: readonly [number, number]) => `${fmt(x)} ${fmt(y)}`;

/** A smooth line through every point (Catmull-Rom as cubic Béziers): one "C" segment for each pair of points. */
function curveSegments(ps: Series): string[] {
  const out: string[] = [];
  for (let i = 0; i < ps.length - 1; i++) {
    const p0 = ps[i - 1] ?? ps[i]!;
    const p1 = ps[i]!;
    const p2 = ps[i + 1]!;
    const p3 = ps[i + 2] ?? p2;
    const c1: [number, number] = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2: [number, number] = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    out.push(`C${pt(c1)} ${pt(c2)} ${pt(p2)}`);
  }
  return out;
}
const curve = (ps: Series) => `M${pt(ps[0]!)}${curveSegments(ps).join('')}`;
/** Solid dots as one path: each a circle of two arcs. */
const dots = (ps: Series, r: number) =>
  ps.map(([x, y]) => `M${fmt(x - r)} ${fmt(y)}a${r} ${r} 0 1 0 ${fmt(2 * r)} 0a${r} ${r} 0 1 0 ${fmt(-2 * r)} 0z`).join('');

const LABELS: Record<ChartKind, string> = {
  drift: 'Illustration: a line running inside a shaded band, your normal, then rising out of it',
  beats: 'Illustration: a pulse, beat by beat, with small shifts in the time between beats',
  oxygen: 'Illustration: a steady line that stays inside its band',
  temperature: 'Illustration: a dot for each night, each close to a line for your normal',
  breaths: 'Illustration: a slow wave of breaths, in and out',
  sleep: 'Illustration: one night of sleep in stages, from awake to deep sleep',
  steps: 'Illustration: bars of steps through the day',
  stress: 'Illustration: a curve of stress building up, then easing after a slow breath',
  voice: 'Illustration: the sound wave of a few spoken words',
  clock: 'Illustration: the time, 7:30, in lit dots',
  buzz: 'Illustration: three sets of gentle buzzes, each a little stronger',
  talk: 'Illustration: two soft waves of a voice talking',
  tap: 'Illustration: arcs going out from a tap',
  battery: 'Illustration: a battery filling up to 14 days',
};

const still: Motion = { type: 'still' };

/** Each chart's parts, drawn from its points. */
function partsOf(kind: ChartKind): ChartPart[] {
  const [first = [], second = []] = chartPoints(kind);
  switch (kind) {
    case 'drift': {
      // The band fades in, the line swells out of its middle (the part past the edge in amber), and a dot marks
      // where it left.
      const segments = curveSegments(first);
      const exit = first[DRIFT_EXIT]!;
      const y = DRIFT_BAND.y + DRIFT_BAND.height / 2;
      const swell: Motion = { type: 'swell', delay: 0.08, y, spring: 'settle' };
      return [
        { shape: { type: 'rect', x: 0, ...DRIFT_BAND, width: CHART_BOX.width, r: 4 }, tone: 'band', motion: { type: 'fade', delay: 0 } },
        { shape: { type: 'path', d: `M${pt(first[0]!)}${segments.slice(0, DRIFT_EXIT).join('')}` }, tone: 'soft', motion: swell },
        { shape: { type: 'path', d: `M${pt(exit)}${segments.slice(DRIFT_EXIT).join('')}` }, tone: 'flag', motion: swell },
        { shape: { type: 'dot', cx: exit[0], cy: exit[1], r: 3 }, tone: 'flag', motion: { type: 'pop', delay: 0.5, x: exit[0], y: exit[1], spring: 'tick' } },
      ];
    }
    case 'beats':
      // Each beat rises from the baseline in turn, one beat after another.
      return chartPoints(kind).map((s, i, all): ChartPart => {
        const [from, ...pulse] = s;
        const tail = i === all.length - 1 ? pulse.splice(-1) : [];
        const d = `M${pt(from!)}L${pt(pulse[0]!)}${curveSegments(pulse).join('')}${tail.map((p) => `L${pt(p)}`).join('')}`;
        return { shape: { type: 'path', d }, tone: 'ink', motion: { type: 'grow', delay: i * 0.09, x: 0, y: BEAT_BASE, axis: 'y', spring: 'tick' } };
      });
    case 'oxygen': {
      const end = first.at(-1)!;
      return [
        { shape: { type: 'rect', x: 0, ...OXYGEN_BAND, width: CHART_BOX.width, r: 4 }, tone: 'band', motion: { type: 'fade', delay: 0 } },
        { shape: { type: 'path', d: curve(first) }, tone: 'ink', motion: { type: 'slide', delay: 0.06, dx: 12 } },
        { shape: { type: 'dot', cx: end[0], cy: end[1], r: 3 }, tone: 'ink', motion: { type: 'pop', delay: 0.42, x: end[0], y: end[1], spring: 'tick' } },
      ];
    }
    case 'temperature':
      // The line of your normal holds still; a dot comes in for each night, then the line joining them.
      return [
        { shape: { type: 'path', d: `M4 24H${CHART_BOX.width - 4}`, dash: true }, tone: 'faint', motion: still },
        { shape: { type: 'path', d: curve(first) }, tone: 'soft', motion: { type: 'fade', delay: 0.3 } },
        ...first.map(([cx, cy], i): ChartPart => ({
          shape: { type: 'dot', cx, cy, r: 2.75 },
          tone: 'ink',
          motion: { type: 'pop', delay: i * 0.07, x: cx, y: cy, spring: 'tick' },
        })),
      ];
    case 'breaths':
      return [{ shape: { type: 'path', d: curve(first) }, tone: 'ink', motion: { type: 'swell', delay: 0.06, y: MID, spring: 'settle' } }];
    case 'sleep':
      // Each stage grows in from where it starts, in the order of the night.
      return chartPoints(kind).map(([[x, y], [x2]], i): ChartPart => ({
        shape: { type: 'rect', x: x!, y: y!, width: x2! - x!, height: STAGE_HEIGHT, r: STAGE_HEIGHT / 2 },
        tone: y === LEVEL.awake || y === LEVEL.light ? 'soft' : 'ink',
        motion: { type: 'grow', delay: i * 0.05, x: x!, y: y!, axis: 'x', spring: 'step' },
      }));
    case 'steps':
      // Each bar grows from the floor, morning to night.
      return chartPoints(kind).map(([[x, y], [x2, y2]], i): ChartPart => ({
        shape: { type: 'rect', x: x!, y: y!, width: x2! - x!, height: y2! - y!, r: 2 },
        tone: 'ink',
        motion: { type: 'grow', delay: i * 0.045, x: x!, y: FLOOR, axis: 'y', spring: 'tick' },
      }));
    case 'stress': {
      // The area and its edge rise from the floor together; a dot marks the top, where a slow breath turns it.
      const top = first.reduce((a, b) => (b[1] < a[1] ? b : a));
      const rise: Motion = { type: 'grow', delay: 0.05, x: 0, y: FLOOR, axis: 'y', spring: 'step' };
      return [
        { shape: { type: 'path', d: `M${pt([first[0]![0], FLOOR])}L${pt(first[0]!)}${curveSegments(first).join('')}L${pt([first.at(-1)![0], FLOOR])}Z`, fill: true }, tone: 'band', motion: rise },
        { shape: { type: 'path', d: curve(first) }, tone: 'ink', motion: rise },
        { shape: { type: 'dot', cx: top[0], cy: top[1], r: 3 }, tone: 'ink', motion: { type: 'pop', delay: 0.45, x: top[0], y: top[1], spring: 'tick' } },
      ];
    }
    case 'voice':
      // Each bar opens from the middle, left to right, as the words are said.
      return chartPoints(kind).map(([[x, y1], [, y2]], i): ChartPart => ({
        shape: { type: 'path', d: `M${pt([x!, y1!])}V${fmt(y2!)}` },
        tone: 'ink',
        motion: { type: 'grow', delay: i * 0.025, x: x!, y: MID, axis: 'y', spring: 'tick' },
      }));
    case 'clock': {
      // The unlit dots hold still; the lit ones glow in, column by column, as the display wakes.
      const columns = new Map<number, [number, number][]>();
      for (const [x, y] of second) columns.set(x, [...(columns.get(x) ?? []), [x, y]]);
      return [
        { shape: { type: 'path', d: dots(first, CLOCK.unlit), fill: true }, tone: 'faint', motion: still },
        ...[...columns].map(([x, lit]): ChartPart => ({
          shape: { type: 'path', d: dots(lit, CLOCK.lit), fill: true },
          tone: 'ink',
          motion: { type: 'fade', delay: ((x - CLOCK.x) / CLOCK.every) * 0.035 },
        })),
      ];
    }
    case 'buzz':
      // A quiet line through the middle; each pulse pops in, three by three, each set a little stronger.
      return [
        { shape: { type: 'path', d: `M4 ${MID}H${CHART_BOX.width - 4}` }, tone: 'faint', motion: still },
        ...chartPoints(kind).map(([[x, y], [x2, y2]], i): ChartPart => ({
          shape: { type: 'rect', x: x!, y: y!, width: x2! - x!, height: y2! - y!, r: BUZZ.width / 2 },
          tone: 'ink',
          motion: { type: 'pop', delay: Math.floor(i / 3) * 0.22 + (i % 3) * 0.06, x: (x! + x2!) / 2, y: MID, spring: 'tick' },
        })),
      ];
    case 'talk':
      return [
        { shape: { type: 'path', d: curve(first) }, tone: 'ink', motion: { type: 'swell', delay: 0.04, y: MID, spring: 'settle' } },
        { shape: { type: 'path', d: curve(second) }, tone: 'soft', motion: { type: 'swell', delay: 0.12, y: MID, spring: 'settle' } },
      ];
    case 'tap': {
      // The dot pops, then each arc goes out from it, inner first.
      const [, ...arcs] = chartPoints(kind);
      return [
        { shape: { type: 'dot', cx: TAP.cx, cy: TAP.cy, r: TAP.dot }, tone: 'ink', motion: { type: 'pop', delay: 0, x: TAP.cx, y: TAP.cy, spring: 'tick' } },
        ...arcs.flatMap(([a, b, c, d], i): ChartPart[] => {
          const r = TAP.radii[i]!;
          const tone: Tone = i < 2 ? 'ink' : 'soft';
          const motion: Motion = { type: 'pop', delay: 0.1 + i * 0.1, x: TAP.cx, y: TAP.cy, spring: 'tick' };
          return [
            { shape: { type: 'path', d: `M${pt(a!)}A${r} ${r} 0 0 1 ${pt(b!)}` }, tone, motion },
            { shape: { type: 'path', d: `M${pt(c!)}A${r} ${r} 0 0 1 ${pt(d!)}` }, tone, motion },
          ];
        }),
      ];
    }
    case 'battery': {
      // The outline and cap hold still; a cell fills for each day, at the scan ring's pace (15 a second, the
      // tick-fill spring), then "14 days" fades in.
      const each = 1 / 15;
      return [
        { shape: { type: 'rect', ...BATTERY.body, outline: true }, tone: 'ink', motion: still },
        { shape: { type: 'rect', ...BATTERY.cap }, tone: 'ink', motion: still },
        ...first.map(([x, y], i): ChartPart => ({
          shape: { type: 'rect', x, y, width: BATTERY.cell.width, height: BATTERY.cell.height, r: BATTERY.cell.r },
          tone: 'ink',
          motion: { type: 'pop', delay: round2(i * each), x: x + BATTERY.cell.width / 2, y: y + BATTERY.cell.height / 2, spring: 'tick' },
        })),
        { shape: { type: 'text', ...BATTERY.label }, tone: 'ink', motion: { type: 'fade', delay: round2(BATTERY.days * each) } },
      ];
    }
  }
}

/** A chart's drawing: its label and its parts. The same on every call. */
export function miniChart(kind: ChartKind): MiniChartSpec {
  if (!POINTS[kind]) throw new Error(`No chart "${kind}"`);
  return { kind, label: LABELS[kind], parts: partsOf(kind) };
}

// ---------------------------------------------------------------------------------------------------------------
// The motion: frames, and the driver CuffTracks uses
// ---------------------------------------------------------------------------------------------------------------

interface Timing {
  reveal: number;
  fade: number;
  lead: number;
  springs: Record<SpringName, ReturnType<typeof spring>>;
}
let timing: Timing | null = null;
/** The app's durations and springs, read once from tokens.css (their values here when there is no page). */
function timings(): Timing {
  if (timing) return timing;
  const page = typeof document !== 'undefined' && typeof getComputedStyle === 'function';
  const ms = (name: string, fallback: number) => (page ? tokenNumber(name, fallback) : fallback) / 1000;
  const springOf = (name: string, fallback: [number, number]) => (page ? tokenSpring(name, fallback) : spring(...fallback));
  timing = {
    reveal: ms('--dur-reveal', 400),
    fade: ms('--dur-fade', 200),
    lead: ms('--dur-arrival-delay', 150),
    springs: {
      step: springOf('--spring-step', [0.4, 1]),
      tick: springOf('--spring-tick-fill', [0.28, 0.72]),
      settle: springOf('--spring-scan-settle', [0.45, 0.8]),
    },
  };
  return timing;
}

export interface PartFrame {
  /** A CSS matrix(), or '' as drawn. */
  transform: string;
  /** Under 1, or '' as drawn. */
  opacity: string;
}
const AS_DRAWN: PartFrame = { transform: '', opacity: '' };
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const num = (v: number) => String(Math.round(v * 1000) / 1000 || 0);
const matrix = (a: number, d: number, e: number, f: number) => `matrix(${num(a)}, 0, 0, ${num(d)}, ${num(e)}, ${num(f)})`;
const opacityOf = (e: number) => (e >= 0.9995 ? '' : num(clamp01(e)));

/** How long a part takes, from the chart's start, to settle as drawn. */
function settles(m: Motion, t: Timing): number {
  switch (m.type) {
    case 'still':
      return 0;
    case 'fade':
    case 'slide':
      return m.delay + t.reveal;
    case 'grow':
      return m.delay + t.springs[m.spring].duration;
    case 'swell':
    case 'pop':
      return m.delay + Math.max(t.springs[m.spring].duration, t.fade);
  }
}

/** One part at `time` seconds into its chart's play. */
function partFrame(m: Motion, time: number, t: Timing): PartFrame {
  if (m.type === 'still' || time >= settles(m, t)) return AS_DRAWN;
  const local = time - m.delay;
  const faded = opacityOf(reveal(clamp01(local / t.fade)));
  switch (m.type) {
    case 'fade':
      return { transform: '', opacity: opacityOf(reveal(clamp01(local / t.reveal))) };
    case 'slide': {
      const e = reveal(clamp01(local / t.reveal));
      return { transform: matrix(1, 1, -m.dx * (1 - e), 0), opacity: opacityOf(e) };
    }
    case 'swell': {
      const v = t.springs[m.spring].value(local);
      return { transform: matrix(1, v, 0, m.y * (1 - v)), opacity: faded };
    }
    case 'grow': {
      const v = t.springs[m.spring].value(local);
      return { transform: m.axis === 'y' ? matrix(1, v, 0, m.y * (1 - v)) : matrix(v, 1, m.x * (1 - v), 0), opacity: '' };
    }
    case 'pop': {
      const k = 0.5 + 0.5 * t.springs[m.spring].value(local);
      return { transform: matrix(k, k, m.x * (1 - k), m.y * (1 - k)), opacity: faded };
    }
  }
}

/** How long a chart takes to play, in seconds: until its last part settles. */
export function chartDuration(kind: ChartKind): number {
  const t = timings();
  return Math.max(0, ...miniChart(kind).parts.map((p) => settles(p.motion, t)));
}

/** Every part of a chart at `time` seconds into its play (0, the start state, to chartDuration, as drawn). */
export function chartFrame(kind: ChartKind, time: number): PartFrame[] {
  const t = timings();
  const at = Number.isFinite(time) ? Math.max(0, time) : Number.POSITIVE_INFINITY;
  return miniChart(kind).parts.map((p) => partFrame(p.motion, at, t));
}

/**
 * What each chart does at a step of the story. Pinned, the current step's chart plays and the others rest as drawn
 * (each plays again when its step comes back). Without the pin each row's chart plays as it comes into view.
 */
export type ChartCue = 'play' | 'end' | 'view';
export function chartCues(count: number, step: number, pinned: boolean): ChartCue[] {
  return Array.from({ length: count }, (_, i): ChartCue => (pinned ? (i === step ? 'play' : 'end') : 'view'));
}

export interface ChartMotion {
  /** From its start, once at least half of it is on screen: its step has just come in on the scroll. */
  play(): void;
  /** As play, when it comes into view; a chart already on screen is left as drawn (never hidden after the fact). */
  playOnView(): void;
  /** As drawn, at once: stops a play. */
  end(): void;
}

/** A chart counts as in view when this much of it is on screen. */
const IN_VIEW = 0.5;

/** The driver for one <svg data-mini-chart> that MiniChart.astro drew. Under Reduce Motion it never writes. */
export function chartMotion(svg: Element): ChartMotion {
  const kind = (svg as SVGElement).dataset?.miniChart as ChartKind | undefined;
  const parts = [...svg.querySelectorAll<SVGElement>('[data-chart-part]')].map((el) => ({ el, at: Number(el.dataset.chartPart) }));
  const frames = kind && POINTS[kind] ? miniChart(kind).parts.map((p) => p.motion) : [];
  let loop: FrameLoop | null = null;
  let watch: IntersectionObserver | null = null;

  const draw = (time: number) => {
    const t = timings();
    for (const { el, at } of parts) {
      const m = frames[at];
      if (!m) continue;
      const f = partFrame(m, time, t);
      if (el.style.transform !== f.transform) el.style.transform = f.transform;
      if (el.style.opacity !== f.opacity) el.style.opacity = f.opacity;
    }
  };
  const stop = () => {
    watch?.disconnect();
    watch = null;
    loop?.destroy();
    loop = null;
  };
  // Runs on FrameLoop after the app's arrival delay, so the words beside it lead; it pauses off screen.
  const run = () => {
    stop();
    const t = timings();
    const end = Math.max(0, ...frames.map((m) => settles(m, t)));
    const playing: FrameLoop = new FrameLoop(svg, (time) => {
      const at = time - t.lead;
      draw(Math.max(0, Math.min(at, end)));
      if (at < end) return;
      playing.destroy();
      if (loop === playing) loop = null;
      return false;
    });
    loop = playing;
    playing.start();
  };
  const whenInView = () => {
    watch = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting && e.intersectionRatio >= IN_VIEW)) run();
      },
      { threshold: IN_VIEW },
    );
    watch.observe(svg);
  };
  const moves = () => frames.length > 0 && parts.length > 0 && !prefersReducedMotion();
  const onScreen = () => {
    const r = svg.getBoundingClientRect();
    return r.bottom > 0 && r.top < innerHeight;
  };

  return {
    play() {
      if (!moves()) return;
      stop();
      draw(0);
      whenInView();
    },
    playOnView() {
      if (!moves() || onScreen()) return;
      stop();
      draw(0);
      whenInView();
    },
    end() {
      stop();
      draw(Number.POSITIVE_INFINITY);
    },
  };
}
