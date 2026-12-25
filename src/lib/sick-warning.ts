/**
 * The Sick Warning story's words and numbers (homepage v4, Task 6; docs/superpowers/plans/2026-12-14-homepage-v4.md):
 * four steps in the owner's order, from a quiet change at 1 AM to a doctor video visit, each with one line and a
 * concept screen. src/components/home/SickWarningStory.astro shows them; docs/COPY.md ## SickWarningStory holds the
 * same words; tests/sick-warning-story.test.ts holds the rules. Every word the section shows lives here, so the test
 * can check them all.
 *
 * The Cuff and video visits are not launched: the section is a data-future block labelled "Coming 2027"
 * (src/lib/future.ts). Wellness words only: the section never says "sick" or "abnormal", never names a condition
 * as the reader's, and never says the Cuff finds one; it notices a drift from your own normal. The numbers are
 * examples, labelled "Example numbers" under every picture. No price: video visits have none yet.
 */
import type { PinStoryOptions } from './scroll-story.ts';

export const TITLE = 'An early warning, while you sleep';

export const LEDE =
  'The Cuff learns your normal, night by night. When your body drifts from it, Healm tells you calmly.';

/** The future label (src/lib/future.ts reads "Coming 2027"). */
export const LABEL = 'Coming 2027.';

/** Under every picture: its numbers are examples, and the screens are not in the app yet. */
export const NOTE = 'Example numbers. Concept design.';

/** Healm never talks anyone out of the ER (CLAUDE.md, Words). */
export const EMERGENCY_LINE =
  'Chest pain or trouble breathing? Don’t wait for an alert: call 911 now. Healm gives wellness information, not diagnosis or treatment, and it isn’t a doctor.';

export type SceneKind = 'night' | 'alert' | 'plan' | 'visit';

export interface WarningStep {
  /** The step's name, in the owner's words. */
  name: string;
  /** One line under it, in plain wellness words. */
  line: string;
  /** Which concept screen its picture shows. */
  scene: SceneKind;
  /** What that picture shows, for a screen reader (its aria-label). */
  picture: string;
}

/** Example numbers: last night against your normal range. Whole numbers, last night above the range. */
export const EXAMPLE = {
  breathing: { name: 'Breathing rate', last: 17, normal: [13, 15] as const, unit: 'breaths a minute' },
  heart: { name: 'Resting heart rate', last: 64, normal: [55, 59] as const, unit: 'beats a minute' },
} as const;

/** "Your normal 13 to 15". */
export const normalRange = (m: { normal: readonly [number, number] }) => `Your normal ${m.normal[0]} to ${m.normal[1]}`;

/** The morning alert (step 2): what changed, and why, in calm words. */
export const ALERT = {
  app: 'Healm',
  time: '7:02 AM',
  title: 'Breathing and resting heart rate are up',
  body: 'Both drifted above your normal overnight. That can happen when your body needs extra rest.',
} as const;

/** Today's plan (step 3): small, doable things, never a treatment. */
export const PLAN = {
  title: 'Today’s plan',
  items: ['Take it easy: a walk, not a hard workout', 'Water with every meal', 'Lights out by 10:30', 'Check in with Healm tomorrow morning'],
} as const;

/** The video visit (step 4): one tap from the plan, and you choose what to share. */
export const VISIT = {
  title: 'Want a doctor’s view?',
  body: 'Start a video visit and choose what to share.',
  shared: [
    `Last night: breathing ${EXAMPLE.breathing.last}, resting heart rate ${EXAMPLE.heart.last}`,
    'Today’s plan',
  ],
  button: 'Start a video visit',
} as const;

/**
 * The night chart (step 1): fixed illustrative points, never random. SVG units: 300 wide (11 PM to 5 AM, one point
 * every half hour) and 64 tall, y growing downward, so a reading above your normal has a y above the band's top.
 * Both lines stay inside their band until 1 AM, then rise out of it.
 */
export const NIGHT = {
  title: 'Last night',
  legend: 'Your normal',
  flag: 'Above your normal',
  width: 300,
  height: 64,
  band: { top: 24, bottom: 44 },
  hours: ['11 PM', '1 AM', '3 AM', '5 AM'],
  /** The point index of each hour on the axis. */
  hourAt: [0, 4, 8, 12],
  breathing: [36, 33, 35, 31, 26, 21, 18, 16, 14, 15, 13, 14, 13],
  heart: [39, 37, 38, 34, 28, 22, 19, 18, 16, 17, 15, 16, 15],
} as const;

/** The point where the change is noticed: 1 AM. */
export const NOTICED_AT = 4;

/** An SVG path through `ys` from point `from` to point `to`, inclusive. */
export function trace(ys: readonly number[], from = 0, to = ys.length - 1): string {
  const step = NIGHT.width / (ys.length - 1);
  return ys
    .slice(from, to + 1)
    .map((y, i) => `${i ? 'L' : 'M'}${+((from + i) * step).toFixed(2)} ${y}`)
    .join(' ');
}

export const STEPS: readonly WarningStep[] = [
  {
    name: '1 AM',
    line: 'While you sleep, the Cuff notices your breathing and resting heart rate drifting from your normal.',
    scene: 'night',
    picture:
      'A chart of last night: breathing rate and resting heart rate stay inside their shaded normal range until 1 AM, then rise above it.',
  },
  {
    name: 'Morning',
    line: 'A calm alert explains what changed and why, with your own numbers.',
    scene: 'alert',
    picture: `Healm’s morning alert: breathing rate ${EXAMPLE.breathing.last} breaths a minute, your normal ${EXAMPLE.breathing.normal[0]} to ${EXAMPLE.breathing.normal[1]}; resting heart rate ${EXAMPLE.heart.last} beats a minute, your normal ${EXAMPLE.heart.normal[0]} to ${EXAMPLE.heart.normal[1]}.`,
  },
  {
    name: 'A care plan',
    line: 'A plan for today in plain steps, and a check-in tomorrow morning if you ask for one.',
    scene: 'plan',
    picture: 'Today’s plan in Healm: take it easy, water with every meal, lights out by 10:30, and a check-in tomorrow morning.',
  },
  {
    name: 'A doctor video visit in one tap',
    line: 'If you want a doctor’s view, start a video visit right from your plan.',
    scene: 'visit',
    picture: 'A button to start a doctor video visit, sharing last night’s numbers and today’s plan if you choose.',
  },
];

/**
 * pinStory's options for this story (src/lib/scroll-story.ts, Task 5). No lead: 1 AM is there from the start of the
 * pin. `needs3d` asks for the pin only where the live 3D could run: this story has no 3D, but CLAUDE.md's rule for a
 * low-power phone or a browser without WebGL is "the static render and plain fades", so there it is the static
 * list, as under Reduce Motion.
 */
export const STORY_OPTIONS: PinStoryOptions = { lead: 0, needs3d: true };
