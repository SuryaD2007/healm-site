/**
 * What the Cuff tracks (homepage v4, Tasks 18 and 19; docs/superpowers/plans/2026-12-14-homepage-v4.md): the owner's
 * 14 features, in the owner's order, each with the parts of the Cuff that light up for it, the chart Task 19 draws
 * for it, its icon and one plain line. src/components/home/CuffTracks.astro shows them; docs/COPY.md ## CuffTracks
 * holds the same words; tests/cuff-tracks.test.ts holds the rules. Every word the section shows lives here.
 *
 * Also CUFF_GRID_NAMES, the owner's December 16 list of 18 names for Task 19's grid: the pinned story keeps 14 steps
 * (the plan's ruling 0), so tap to pay, Find My, SOS and friend sync share a step, and so do ceramic charging and the
 * battery. Each grid name maps to its step (CUFF_GRID, gridFeature), whose icon and line it shows.
 *
 * Plain data, no three.js and no DOM: the section's script imports it to drive the stage (stageFor).
 *
 * The Cuff is not launched: the section is a data-future block labelled "Coming with the Cuff in 2027"
 * (src/lib/future.ts). Wellness words only: the Cuff notices, follows, counts and learns; it never detects or
 * diagnoses, and no line names a condition as the reader's. Blood oxygen says "for your wellness", and the section
 * says it once for every reading (TRACKS.wellness), with 911 for an emergency.
 */
import type { CuffPart, DisplayMode, Finish, Size } from './cuff3d/options.ts';

/** The charts Task 19 draws, one per step, in the plan's order (Task 19: "the drift for Sick Warning ..."). */
export const CHART_KINDS = [
  'drift',
  'beats',
  'oxygen',
  'temperature',
  'breaths',
  'sleep',
  'steps',
  'stress',
  'voice',
  'clock',
  'buzz',
  'talk',
  'tap',
  'battery',
] as const;
export type ChartKind = (typeof CHART_KINDS)[number];

export type FeatureId =
  | 'sick-warning'
  | 'heart'
  | 'oxygen'
  | 'temperature'
  | 'breathing'
  | 'sleep'
  | 'activity'
  | 'stress'
  | 'voice'
  | 'display'
  | 'alerts'
  | 'talk'
  | 'everyday'
  | 'charging';

export interface CuffFeature {
  id: FeatureId;
  /** The owner's name for it. */
  name: string;
  /** One plain sentence: what it does for you. The owner's own words where the owner gave them. */
  line: string;
  /** The parts of the Cuff that light up for it (the stage's highlight(parts)). */
  parts: readonly CuffPart[];
  /** The chart Task 19 draws beside it. */
  chart: ChartKind;
}

// No-break spaces ( ) keep a range such as "10 to 14" together on one line.
export const CUFF_FEATURES: readonly CuffFeature[] = [
  {
    id: 'sick-warning',
    name: 'Sick Warning',
    line: 'Notices when your body drifts from your normal, 1 to 2 days before you feel it.',
    parts: ['sensor', 'temp'],
    chart: 'drift',
  },
  {
    id: 'heart',
    name: 'Heart rate and HRV',
    line: 'Follows your heart rate and the tiny shifts between beats, day and night.',
    parts: ['sensor'],
    chart: 'beats',
  },
  {
    id: 'oxygen',
    name: 'Blood oxygen',
    line: 'Reads your blood oxygen while you sleep, for your wellness.',
    parts: ['sensor'],
    chart: 'oxygen',
  },
  {
    id: 'temperature',
    name: 'Skin temperature',
    line: 'Tracks small changes in your skin temperature from night to night.',
    parts: ['temp'],
    chart: 'temperature',
  },
  {
    id: 'breathing',
    name: 'Breathing rate',
    line: 'Counts your breaths a minute while you sleep, so Healm knows your normal.',
    parts: ['sensor'],
    chart: 'breaths',
  },
  {
    id: 'sleep',
    name: 'Sleep and recovery',
    line: 'Shows how well you slept and how ready you are for the day.',
    parts: ['motion', 'sensor'],
    chart: 'sleep',
  },
  {
    id: 'activity',
    name: 'Steps and activity',
    line: 'Counts your steps and active minutes, all day long.',
    parts: ['motion'],
    chart: 'steps',
  },
  {
    id: 'stress',
    name: 'Stress',
    line: 'Notices when stress builds up and nudges you to take a slow breath.',
    parts: ['sensor'],
    chart: 'stress',
  },
  {
    id: 'voice',
    name: 'Voice Check',
    line: 'Say a few words, and Healm listens for how rested or tired you sound.',
    parts: ['mic'],
    chart: 'voice',
  },
  {
    id: 'display',
    name: 'Hidden dot display',
    line: 'Time, alerts and heart rate show through the metal, invisible when off.',
    parts: ['display'],
    chart: 'clock',
  },
  {
    id: 'alerts',
    name: 'Silent alarm and buzz alerts',
    line: 'A gentle buzz wakes you up and taps your wrist when something needs you.',
    parts: ['haptic'],
    chart: 'buzz',
  },
  {
    id: 'talk',
    name: 'Talk to Healm',
    line: 'Hold the Cuff and ask.',
    parts: ['button', 'mic'],
    chart: 'talk',
  },
  {
    id: 'everyday',
    name: 'Tap to pay, Find My, SOS hold, friend sync',
    line: 'Pay with a tap, find it if it’s lost, hold to call for help, and sync with friends.',
    parts: ['nfc', 'button'],
    chart: 'tap',
  },
  {
    id: 'charging',
    name: 'Ceramic charging dish',
    line: 'A full charge on its dish gives you 10 to 14 days of battery.',
    parts: ['coil', 'battery'],
    chart: 'battery',
  },
];

const byId = new Map(CUFF_FEATURES.map((f) => [f.id, f]));
/** A feature by its id. */
export function feature(id: FeatureId): CuffFeature {
  const f = byId.get(id);
  if (!f) throw new Error(`No feature "${id}"`);
  return f;
}

// ---------------------------------------------------------------------------------------------------------------
// The grid (Task 19): the owner's December 16 list of 18 names, each on its step.
// ---------------------------------------------------------------------------------------------------------------
export const CUFF_GRID: readonly { name: string; feature: FeatureId }[] = [
  { name: 'Sick Warning', feature: 'sick-warning' },
  { name: 'Heart rate and HRV', feature: 'heart' },
  { name: 'Blood oxygen', feature: 'oxygen' },
  { name: 'Skin temperature', feature: 'temperature' },
  { name: 'Breathing rate', feature: 'breathing' },
  { name: 'Sleep and recovery', feature: 'sleep' },
  { name: 'Steps and activity', feature: 'activity' },
  { name: 'Stress', feature: 'stress' },
  { name: 'Voice Check', feature: 'voice' },
  { name: 'Hidden dot display', feature: 'display' },
  { name: 'Silent alarm and buzz alerts', feature: 'alerts' },
  { name: 'Talk to Healm', feature: 'talk' },
  { name: 'Tap to pay', feature: 'everyday' },
  { name: 'Find My', feature: 'everyday' },
  { name: 'SOS', feature: 'everyday' },
  { name: 'Friend sync', feature: 'everyday' },
  { name: 'Ceramic charging', feature: 'charging' },
  { name: '10 to 14 day battery', feature: 'charging' },
];

/** The 18 names, in the owner's order. */
export const CUFF_GRID_NAMES: readonly string[] = CUFF_GRID.map((g) => g.name);

/** The step a grid name belongs to: its icon and line are that step's. */
export function gridFeature(name: string): CuffFeature {
  const entry = CUFF_GRID.find((g) => g.name === name);
  if (!entry) throw new Error(`"${name}" is not in the grid`);
  return feature(entry.feature);
}

// ---------------------------------------------------------------------------------------------------------------
// The section's own words.
// ---------------------------------------------------------------------------------------------------------------
export const TRACKS = {
  title: 'What the Cuff tracks',
  lede: 'Each part inside the band has a job, from reading your heartbeat at night to paying with a tap.',
  /** The future label (src/lib/future.ts reads "Coming with the Cuff in 2027"). */
  label: 'Coming with the Cuff in 2027.',
  /** Said once for every reading, under the list. */
  wellness: 'Every reading is for your wellness, not a diagnosis. In an emergency, call 911.',
  /** Said once, beside the charts (Task 19): every chart is drawn from fixed points in src/lib/mini-charts.ts. */
  charts: 'Illustrations, not real data.',
  /** The grid of the owner's 18 names that ends the section (Task 19). */
  glance: 'At a glance',
} as const;

/** The pinned stage's Cuff: one finish for the whole story, held still so the lit part stays in view. */
export const TRACKS_STAGE = { finish: 'silver', size: 'pro' } as const satisfies { finish: Finish; size: Size };

// ---------------------------------------------------------------------------------------------------------------
// What the stage shows at each step
// ---------------------------------------------------------------------------------------------------------------
/**
 * What the pinned 3D Cuff shows at a step: the step's parts lit (the stage's highlight(parts)) and, for the hidden
 * display, the time (setDisplay('time')). Without the pin the stage is not shown (each row has its own still), so
 * nothing is lit; before the first step and past the last, nothing is lit either.
 */
export function stageFor(step: number, pinned: boolean): { parts: CuffPart[] | null; display: DisplayMode } {
  const f = pinned ? CUFF_FEATURES[step] : undefined;
  if (!f) return { parts: null, display: 'off' };
  return { parts: [...f.parts], display: f.parts.includes('display') ? 'time' : 'off' };
}

/**
 * The parts a ring marks on the live Cuff (at the stage's anchor() for each): every lit part but the charging coil,
 * which runs all the way round the band, so its middle is the hole in it. The coil is lit, not ringed.
 */
export function ringedParts(parts: readonly CuffPart[] | null): CuffPart[] {
  return (parts ?? []).filter((p) => p !== 'coil');
}

// ---------------------------------------------------------------------------------------------------------------
// The icons: drawn here, on a 24 px grid, as plain path data (stroked at 1.5 in the ink; `fill` paths are solid).
// ---------------------------------------------------------------------------------------------------------------
export interface IconShape {
  d: string;
  /** Solid, not stroked (a dot). */
  fill?: boolean;
}

/** A solid dot as path data (two arcs). */
const dot = (cx: number, cy: number, r: number) => `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`;

export const FEATURE_ICONS: Record<FeatureId, readonly IconShape[]> = {
  // Your normal (a band) and a line leaving it, upward, a dot where it leaves.
  'sick-warning': [
    { d: 'M3 14h18M3 19h18' },
    { d: 'M3 16.5h6.5c2 0 3-1.2 4.2-3.6 1.3-2.6 2.6-5.4 5.8-5.9' },
    { d: dot(19.5, 7, 1.5), fill: true },
  ],
  // A heart, and the beat inside it.
  heart: [
    { d: 'M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.2a4.3 4.3 0 0 1 7.5 2.6C19.5 15.4 12 20 12 20z' },
    { d: 'M7.5 12h2.5l1.2-2.2 1.8 4.4 1.2-2.2h2.3' },
  ],
  // A drop.
  oxygen: [{ d: 'M12 3.5s-6 6.4-6 10.6a6 6 0 0 0 12 0C18 9.9 12 3.5 12 3.5z' }, { d: 'M9.2 14.6a2.9 2.9 0 0 0 2.4 2.6' }],
  // A thermometer.
  temperature: [{ d: 'M10 13.6V5.5a2 2 0 0 1 4 0v8.1a4 4 0 1 1-4 0z' }, { d: 'M12 10v6.2' }],
  // Breath: three soft lines of air.
  breathing: [{ d: 'M3 9h9.5a2.5 2.5 0 1 0-2.5-2.5' }, { d: 'M3 13h14a3 3 0 1 1-3 3' }, { d: 'M3 17h6' }],
  // A crescent moon and a small star of rest.
  sleep: [{ d: 'M19 14.6A7.5 7.5 0 1 1 9.4 5a6 6 0 0 0 9.6 9.6z' }, { d: dot(17.5, 5.5, 1), fill: true }],
  // Two footprints, one step apart.
  activity: [
    { d: 'M8 3.5c1.8 0 2.8 2 2.8 4.4S9.8 12 8 12s-2.8-1.7-2.8-4.1S6.2 3.5 8 3.5z' },
    { d: 'M5.8 14.5h4.4v1.2a2.2 2.2 0 0 1-4.4 0z' },
    { d: 'M16 7.5c1.8 0 2.8 2 2.8 4.4S17.8 16 16 16s-2.8-1.7-2.8-4.1 1-4.4 2.8-4.4z' },
    { d: 'M13.8 18.5h4.4v1.2a2.2 2.2 0 0 1-4.4 0z' },
  ],
  // A dial, its needle easing back.
  stress: [{ d: 'M4 16.5a8 8 0 1 1 16 0' }, { d: 'M12 16.5l-3.6-4.4' }, { d: dot(12, 16.5, 1.3), fill: true }],
  // A microphone.
  voice: [
    { d: 'M12 3.5a2.5 2.5 0 0 0-2.5 2.5v5a2.5 2.5 0 0 0 5 0V6A2.5 2.5 0 0 0 12 3.5z' },
    { d: 'M6.5 11a5.5 5.5 0 0 0 11 0' },
    { d: 'M12 16.5v3.5' },
  ],
  // A strip of metal with its dots lit.
  display: [
    { d: 'M5 7h14a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2z' },
    { d: `${dot(7.5, 10.5, 0.9)}${dot(10.5, 10.5, 0.9)}${dot(13.5, 13.5, 0.9)}${dot(16.5, 10.5, 0.9)}${dot(7.5, 13.5, 0.9)}${dot(16.5, 13.5, 0.9)}`, fill: true },
  ],
  // A bell that buzzes instead of rings.
  alerts: [
    { d: 'M7 16v-4.5a5 5 0 0 1 10 0V16l1.5 1.8h-13z' },
    { d: 'M10.5 20a1.6 1.6 0 0 0 3 0' },
    { d: 'M3 10v4M21 10v4' },
  ],
  // A speech bubble.
  talk: [
    { d: 'M5 4.5h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-7.5L7 20v-3.5H5a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2z' },
    { d: `${dot(8.5, 10.5, 0.9)}${dot(12, 10.5, 0.9)}${dot(15.5, 10.5, 0.9)}`, fill: true },
  ],
  // A tap: arcs going out.
  everyday: [
    { d: dot(5.5, 12, 1.5), fill: true },
    { d: 'M9 8.5a5 5 0 0 1 0 7' },
    { d: 'M12.5 6a8.5 8.5 0 0 1 0 12' },
    { d: 'M16 3.5a12 12 0 0 1 0 17' },
  ],
  // A battery, nearly full.
  charging: [
    { d: 'M4 8h13a1.5 1.5 0 0 1 1.5 1.5v5A1.5 1.5 0 0 1 17 16H4a1.5 1.5 0 0 1-1.5-1.5v-5A1.5 1.5 0 0 1 4 8z' },
    { d: 'M21 10.5v3' },
    { d: 'M5 10.5h9.5v3H5z', fill: true },
  ],
};

// ---------------------------------------------------------------------------------------------------------------
// Without the pin: each feature's row shows one of Task 16's studio renders (src/lib/renders.ts) with its part marked
// ---------------------------------------------------------------------------------------------------------------
/** The render a row shows: a front view at a width, or a close-up (drawn at Pro width). */
export type StillShot = 'front' | 'display' | 'sensor';

export interface FeatureStill {
  shot: StillShot;
  finish: Finish;
  size: Size;
  /**
   * Each marked part's center in the render, as a share of the frame from its top left. Projected through the studio
   * render's own camera (scripts/render-studio-page.ts); tests/cuff-tracks.test.ts checks each against it.
   */
  marks: readonly { part: CuffPart; x: number; y: number }[];
  /** How far the row's picture is drawn in on its marks (1 shows the whole render). */
  zoom: number;
}

/**
 * The stills, chosen so each row shows its part at its best: the inside close-up for what the sensor and the
 * temperature sensor read, the display close-up for the display, and the front for the rest, drawn in close. The
 * finish turns from row to row, so the list reads as a set and no two rows show the same picture.
 */
export const FEATURE_STILLS: Record<FeatureId, FeatureStill> = {
  'sick-warning': { shot: 'sensor', finish: 'gold', size: 'pro', marks: [{ part: 'sensor', x: 0.5, y: 0.5 }, { part: 'temp', x: 0.748, y: 0.532 }], zoom: 1 },
  heart: { shot: 'sensor', finish: 'silver', size: 'pro', marks: [{ part: 'sensor', x: 0.5, y: 0.5 }], zoom: 1.6 },
  oxygen: { shot: 'sensor', finish: 'black', size: 'pro', marks: [{ part: 'sensor', x: 0.5, y: 0.5 }], zoom: 1.25 },
  temperature: { shot: 'sensor', finish: 'gold', size: 'pro', marks: [{ part: 'temp', x: 0.748, y: 0.532 }], zoom: 1.8 },
  breathing: { shot: 'sensor', finish: 'silver', size: 'pro', marks: [{ part: 'sensor', x: 0.5, y: 0.5 }], zoom: 1 },
  sleep: { shot: 'front', finish: 'black', size: 'pro', marks: [{ part: 'motion', x: 0.574, y: 0.681 }], zoom: 2.2 },
  activity: { shot: 'front', finish: 'gold', size: 'max', marks: [{ part: 'motion', x: 0.574, y: 0.676 }], zoom: 2.2 },
  stress: { shot: 'sensor', finish: 'black', size: 'pro', marks: [{ part: 'sensor', x: 0.5, y: 0.5 }], zoom: 2 },
  voice: { shot: 'front', finish: 'silver', size: 'slim', marks: [{ part: 'mic', x: 0.426, y: 0.686 }], zoom: 2.4 },
  display: { shot: 'display', finish: 'black', size: 'pro', marks: [{ part: 'display', x: 0.514, y: 0.557 }], zoom: 1.8 },
  alerts: { shot: 'front', finish: 'gold', size: 'slim', marks: [{ part: 'haptic', x: 0.606, y: 0.682 }], zoom: 2.2 },
  // The button only: at a row's size the mic sits too close to it for two rings. The live Cuff rings both.
  talk: { shot: 'front', finish: 'black', size: 'max', marks: [{ part: 'button', x: 0.381, y: 0.675 }], zoom: 2.2 },
  everyday: { shot: 'front', finish: 'silver', size: 'pro', marks: [{ part: 'nfc', x: 0.5, y: 0.688 }, { part: 'button', x: 0.381, y: 0.68 }], zoom: 2 },
  charging: { shot: 'front', finish: 'gold', size: 'pro', marks: [{ part: 'battery', x: 0.662, y: 0.666 }], zoom: 1.8 },
};

/**
 * How a row's picture is drawn: scaled by `zoom` about `origin` (the middle of its marks), and where each mark lands
 * once it is, as shares of the frame. Scaling about a point inside the frame always fills the frame.
 */
export function markView(still: FeatureStill): { origin: { x: number; y: number }; marks: { part: CuffPart; x: number; y: number }[] } {
  const n = still.marks.length || 1;
  const r = (v: number) => Math.round(v * 1000) / 1000;
  const origin = {
    x: r(still.marks.reduce((s, m) => s + m.x, 0) / n),
    y: r(still.marks.reduce((s, m) => s + m.y, 0) / n),
  };
  return {
    origin,
    marks: still.marks.map((m) => ({
      part: m.part,
      x: r(origin.x + (m.x - origin.x) * still.zoom),
      y: r(origin.y + (m.y - origin.y) * still.zoom),
    })),
  };
}

/** Each part in plain words, for alt text. */
export const PART_NAMES: Record<CuffPart, string> = {
  sensor: 'heart and oxygen sensor',
  temp: 'temperature sensor',
  motion: 'motion sensor',
  display: 'hidden dot display',
  haptic: 'buzz motor',
  mic: 'microphone',
  button: 'button',
  nfc: 'tap antenna',
  battery: 'battery',
  coil: 'charging coil',
};

const SIZE_NAMES: Record<Size, string> = { slim: 'Slim', pro: 'Pro', max: 'Max' };
const list = (items: string[]) => (items.length < 2 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`);

/** A row's alt text: what the picture shows and which part is marked, never who. */
export function stillAlt(f: CuffFeature): string {
  const still = FEATURE_STILLS[f.id];
  const marked = list(still.marks.map((m) => PART_NAMES[m.part]));
  if (still.shot === 'sensor') return `The inside of a ${still.finish} Healm Cuff, close up, its ${marked} marked`;
  if (still.shot === 'display') return `Close up of a ${still.finish} Healm Cuff, the time glowing through the metal from its ${marked}`;
  return `A ${still.finish} Healm Cuff, ${SIZE_NAMES[still.size]} width, close up, the spot of its ${marked} marked`;
}
