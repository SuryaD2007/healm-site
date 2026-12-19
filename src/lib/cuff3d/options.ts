/**
 * The 3D Cuff's options (homepage v4, Task 3; docs/superpowers/plans/2026-12-14-homepage-v4.md). Plain data and
 * pure functions with no three.js, so the page can load this up front: src/scripts/cuff-stage.ts decides here
 * whether to download the 3D at all. The model is src/lib/cuff3d/model.ts, the live stage src/lib/cuff3d/stage.ts,
 * and the component src/components/home/CuffStage.astro.
 */

/** The three finishes, in the owner's order. */
export const FINISHES = ['gold', 'silver', 'black'] as const;
export type Finish = (typeof FINISHES)[number];

/** Band width in mm for each size (the owner's decision, December 14, 2026). */
export const SIZES = { slim: 4, pro: 6, max: 8 } as const;
export type Size = keyof typeof SIZES;

/**
 * Where the camera looks: the front of the band (its tick ring and hidden display), the inside of the band (the
 * sensor on the skin), or the band lying on its ceramic charging dish.
 */
export const VIEWS = ['front', 'inside', 'charging'] as const;
export type View = (typeof VIEWS)[number];

/** What the hidden dot display shows through the metal. Off, it is invisible. */
export const DISPLAY_MODES = ['off', 'time', 'alert', 'heart'] as const;
export type DisplayMode = (typeof DISPLAY_MODES)[number];

/**
 * The parts inside the Cuff, each a named mesh in model.ts (from the research files in research/cuff-3d/):
 * the optical sensor and its LEDs, the skin temperature sensor, the motion chip, the hidden dot display, the haptic
 * motor, the mic, the button, the NFC antenna, the battery and the charging coil.
 */
export const CUFF_PARTS = ['sensor', 'temp', 'motion', 'display', 'haptic', 'mic', 'button', 'nfc', 'battery', 'coil'] as const;
export type CuffPart = (typeof CUFF_PARTS)[number];

/**
 * How a Cuff spot shows the Cuff:
 *   - 'turn': the live model, turning slowly by itself;
 *   - 'still-3d': the live model, still (Reduce Motion: it changes only when the visitor picks something);
 *   - 'image': the still image only (no WebGL). Nothing of three.js is downloaded.
 */
export type StageMode = 'turn' | 'still-3d' | 'image';

export function shouldAnimate(reducedMotion: boolean, webgl: boolean): StageMode {
  if (!webgl) return 'image';
  return reducedMotion ? 'still-3d' : 'turn';
}

/** One whole turn takes this long: slow enough to read as a display turntable, not a spinner. */
export const TURN_SECONDS = 20;

/**
 * The still images in src/assets/cuff/ (still-<key>.png), rendered from the model by scripts/render-cuff.mjs at the
 * first frame of the live scene, so the 3D takes over without a jump. Each finish from the front at Pro width, the
 * three widths in gold, and gold Pro inside and on its dish. Task 16's studio renders add the rest.
 *
 * `open: 1` marks the cutaway, opened all the way (open(1): the lid off, the parts apart), from the front. It is the
 * inside story's first paint (Task 5), and what it shows under Reduce Motion, with no WebGL or with no JavaScript.
 */
export const STILLS = [
  { key: 'gold', finish: 'gold', size: 'pro', view: 'front' },
  { key: 'silver', finish: 'silver', size: 'pro', view: 'front' },
  { key: 'black', finish: 'black', size: 'pro', view: 'front' },
  { key: 'gold-slim', finish: 'gold', size: 'slim', view: 'front' },
  { key: 'gold-max', finish: 'gold', size: 'max', view: 'front' },
  { key: 'gold-inside', finish: 'gold', size: 'pro', view: 'inside' },
  { key: 'gold-charging', finish: 'gold', size: 'pro', view: 'charging' },
  { key: 'gold-open', finish: 'gold', size: 'pro', view: 'front', open: 1 },
] as const satisfies readonly { key: string; finish: Finish; size: Size; view: View; open?: 1 }[];
export type StillKey = (typeof STILLS)[number]['key'];
type Still = (typeof STILLS)[number];

/** The widths, in px, each still is encoded at (AVIF and WebP). The widest is 2x a 600 px stage. */
export const STILL_WIDTHS = [400, 800, 1200] as const;

/** From this far open (open(t), 0 to 1), a stage shows the opened still while the live Cuff isn't drawing. */
export const OPEN_STILL_AT = 0.5;

/** Whether a still shows the Cuff opened. */
export const isOpenStill = (s: Still): boolean => 'open' in s;

/**
 * The still closest to a finish, size and view, and how far open the Cuff is (only the front view opens): the
 * opened still from halfway open; else the exact one, else the view in this finish, else the finish from the front.
 */
export function stillFor(finish: Finish, size: Size, view: View, open = 0): StillKey {
  if (view === 'front' && open >= OPEN_STILL_AT) {
    const opened = STILLS.filter(isOpenStill);
    const pick = opened.find((s) => s.finish === finish) ?? opened[0];
    if (pick) return pick.key;
  }
  const closed = STILLS.filter((s) => !isOpenStill(s));
  const exact = closed.find((s) => s.finish === finish && s.size === size && s.view === view);
  if (exact) return exact.key;
  const sameView = closed.find((s) => s.view === view && s.finish === finish) ?? (view !== 'front' ? closed.find((s) => s.view === view) : undefined);
  if (sameView) return sameView.key;
  return closed.find((s) => s.finish === finish && s.view === 'front' && s.size === 'pro')!.key;
}

export const isFinish = (v: unknown): v is Finish => FINISHES.includes(v as Finish);
export const isSize = (v: unknown): v is Size => typeof v === 'string' && v in SIZES;
export const isView = (v: unknown): v is View => VIEWS.includes(v as View);
