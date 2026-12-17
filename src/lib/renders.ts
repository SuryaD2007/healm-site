/**
 * The Cuff's studio renders (homepage v4, Task 16; docs/superpowers/plans/2026-12-14-homepage-v4.md): the model
 * (src/lib/cuff3d/model.ts) shot like a brand shoot by scripts/render-cuff.mjs --renders (npm run renders), at 2400 x
 * 3000 (4:5) on the night ground, into src/assets/cuff/renders/:
 *   - <finish>-<size>.png: each finish at each width, from the front. The hero's first paint and fallback (Task 4),
 *     the lineup's stills (Task 8);
 *   - <finish>-display.png: close up on the hidden dot display showing the time (the stage's setDisplay('time'));
 *   - <finish>-sensor.png: close up on the inside, the sensor lit (setView('inside') with highlight(['sensor'])), the
 *     part-marked still for What the Cuff tracks (Task 18).
 * Other angles come after launch.
 *
 *   <CuffPicture src={render('black', 'pro')} kind="render" alt={renderAlt('black', 'pro')} sizes="90vw" eager />
 *
 * Plain data up front, so the render script reads RENDERS in Node; the files themselves load through Vite only when
 * render() or closeUp() is first called on a page.
 */
import type { ImageMetadata } from 'astro';
import { FINISHES, SIZES, type Finish, type Size } from './cuff3d/options.ts';

/** Where the renders live, from the repo's root. */
export const RENDER_DIR = 'src/assets/cuff/renders';

/** The parts each finish gets a close-up of. */
export const CLOSE_UP_PARTS = ['display', 'sensor'] as const;
export type CloseUpPart = (typeof CLOSE_UP_PARTS)[number];

/** One render: from the front at a width, or a close-up (drawn at Pro width). */
export type RenderShot =
  | { file: string; finish: Finish; size: Size; shot: 'front' }
  | { file: string; finish: Finish; size: 'pro'; shot: CloseUpPart };

const SIZE_KEYS = Object.keys(SIZES) as Size[];
const SIZE_NAMES: Record<Size, string> = { slim: 'Slim', pro: 'Pro', max: 'Max' };

export const renderFile = (finish: Finish, size: Size) => `${finish}-${size}.png`;
export const closeUpFile = (finish: Finish, part: CloseUpPart) => `${finish}-${part}.png`;

/** Every render, in the owner's order: gold, silver, black; Slim, Pro, Max; then the close-ups. */
export const RENDERS: readonly RenderShot[] = [
  ...FINISHES.flatMap((finish) => SIZE_KEYS.map((size) => ({ file: renderFile(finish, size), finish, size, shot: 'front' as const }))),
  ...FINISHES.flatMap((finish) => CLOSE_UP_PARTS.map((shot) => ({ file: closeUpFile(finish, shot), finish, size: 'pro' as const, shot }))),
];

/** Alt text: what the picture shows, never who. The caller's section carries "Coming 2027". */
export const renderAlt = (finish: Finish, size: Size) =>
  `A ${finish} Healm Cuff, ${SIZE_NAMES[size]} width, lying on a dark green surface`;
export const closeUpAlt = (finish: Finish, part: CloseUpPart) =>
  part === 'display'
    ? `Close up of a ${finish} Healm Cuff, the time, 9:41, glowing through the metal from its hidden dot display`
    : `The inside of a ${finish} Healm Cuff, close up, its heart and oxygen sensor lit in mint`;

// ---------------------------------------------------------------------------------------------------------------
// The files, for pages. Vite fills this in at build time; Node never calls it.
// ---------------------------------------------------------------------------------------------------------------
let files: Record<string, ImageMetadata> | undefined;

function file(name: string): ImageMetadata {
  files ??= import.meta.glob<ImageMetadata>('../assets/cuff/renders/*.png', { eager: true, import: 'default' });
  const meta = files[`../assets/cuff/renders/${name}`];
  if (!meta) throw new Error(`No render ${name} in ${RENDER_DIR}: run npm run renders`);
  return meta;
}

/** The front render of a finish at a width. */
export function render(finish: Finish, size: Size): ImageMetadata {
  if (!FINISHES.includes(finish) || !SIZE_KEYS.includes(size)) throw new Error(`No render for ${finish} ${size}`);
  return file(renderFile(finish, size));
}

/** The close-up of a finish on its hidden display (showing the time) or its inside sensor (lit). */
export function closeUp(finish: Finish, part: CloseUpPart): ImageMetadata {
  if (!FINISHES.includes(finish) || !CLOSE_UP_PARTS.includes(part)) throw new Error(`No close-up for ${finish} ${part}`);
  return file(closeUpFile(finish, part));
}
