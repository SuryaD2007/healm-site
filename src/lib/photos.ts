// The lifestyle photos (homepage v4, Task 15; docs/superpowers/plans/2026-12-14-homepage-v4.md): crops of the owner's
// three research photos (research/cuff-3d/images/cuff-{gold,silver,black}-trio.png). Each trio is one finish in three
// panels, one panel per size. scripts/crop-photos.mjs cuts each crop and grades it into src/assets/home/photos/ from
// the rectangles and the grade here; tests/photos.test.ts holds the files to them. The people in them are
// AI-generated, so wherever one shows it sits in CuffPicture with kind="photo": "Concept design. AI-generated image."
//
// Plain data first, for Node (the script, the tests and src/lib/cuff-images.ts read it). The image files come through
// Vite only when heroCrop(), stripCrops() or thumb() is called, as in src/lib/renders.ts.
import type { ImageMetadata } from 'astro';
import { FINISHES, isFinish, isSize, SIZES, type Finish, type Size } from './cuff3d/options.ts';
import type { ResearchPhoto } from './cuff-images.ts';

/** Where the crops live, from the repo root. */
export const PHOTO_DIR = 'src/assets/home/photos';

/** A rectangle in a trio's own pixels: left, top, width, height. */
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** What inspecting the panel at full size found (Task 15, Step 2): kept, or dropped and why. */
export interface Verdict {
  kept: boolean;
  why: string;
}

export interface Panel {
  /** The file in PHOTO_DIR: <finish>-<size>.png. */
  file: string;
  finish: Finish;
  /** Which size the panel shows, by eye and by its band's measured width. */
  size: Size;
  from: ResearchPhoto;
  /** The panel's place in its trio, left to right. */
  index: 0 | 1 | 2;
  /** The whole panel, between the trio's gutters. */
  panel: Rect;
  /** What the file is: 4:5, inside the panel, tight on the wrist and hand, at the source's own pixels. */
  crop: Rect;
  /** Where a face shows in the panel, kept out of every crop; null when the panel shows none. */
  face: Rect | null;
  /** A column across the band's lit face (x, from y0 to y1), and how many pixels of band it crosses. */
  band: { x: number; y0: number; y1: number; px: number };
  verdict: Verdict;
  alt: string;
}

export interface Thumb {
  /** The file in PHOTO_DIR: thumb-<finish>.png. */
  file: string;
  finish: Finish;
  /** Cut from the Pro panel: the band and the wrist, close. */
  size: 'pro';
  from: ResearchPhoto;
  crop: Rect;
  alt: string;
}

const SIZE_NAMES: Readonly<Record<Size, string>> = { slim: 'Slim', pro: 'Pro', max: 'Max' };

/** What each trio shows around the band (the alt text's second half): what, never who. */
const SCENES: Readonly<Record<Finish, string>> = {
  gold: 'stacked with two fine gold chains on a wrist in a café',
  silver: 'on a wrist resting on a wooden desk beside a laptop',
  black: 'on a wrist, the hand gripping a black water bottle at the gym',
};

/** The alt text of a crop: what is shown, in plain words. */
export const photoAlt = (finish: Finish, size: Size): string => `A ${finish} Healm Cuff, ${SIZE_NAMES[size]} width, ${SCENES[finish]}`;

const TRIO: Readonly<Record<Finish, ResearchPhoto>> = {
  gold: 'research/cuff-3d/images/cuff-gold-trio.png',
  silver: 'research/cuff-3d/images/cuff-silver-trio.png',
  black: 'research/cuff-3d/images/cuff-black-trio.png',
};

const panel = (finish: Finish, index: 0 | 1 | 2, size: Size, p: Omit<Panel, 'file' | 'finish' | 'size' | 'from' | 'index' | 'alt'>): Panel => ({
  file: `${finish}-${size}.png`,
  finish,
  size,
  from: TRIO[finish],
  index,
  ...p,
  alt: photoAlt(finish, size),
});

/**
 * The nine panels. The sizes were read by eye first, then measured (band.px, run down the source by
 * tests/photos.test.ts): the gold trio runs Pro, Max, Slim from the left; silver and black run Slim, Pro, Max.
 * The gold panels show the lower half of a face at the top left (the chin ends near y 128), so their crops start at
 * y 150, below the face boxes recorded here, and share one size.
 */
export const PHOTOS: readonly Panel[] = [
  panel('gold', 0, 'pro', {
    panel: { x: 0, y: 0, w: 716, h: 724 },
    crop: { x: 200, y: 150, w: 456, h: 570 },
    face: { x: 100, y: 0, w: 281, h: 141 },
    band: { x: 393, y0: 320, y1: 520, px: 27 },
    verdict: { kept: true, why: 'Kept. At full size the hand on the iced coffee has four natural fingers with the thumb behind the glass; knuckles, skin, both chains and the band\'s ends are clean. The crop keeps the wrist and the back of the hand, and leaves the chin at the top out.' },
  }),
  panel('gold', 1, 'max', {
    panel: { x: 729, y: 0, w: 713, h: 724 },
    crop: { x: 915, y: 150, w: 456, h: 570 },
    face: { x: 830, y: 0, w: 271, h: 141 },
    band: { x: 1118, y0: 325, y1: 525, px: 39 },
    verdict: { kept: true, why: 'Kept. The hand and the glass read as one natural grip; knuckles, skin and the two chains are clean at full size, and the wide band sits flat on the wrist with crisp ends, its tick ring even. The crop leaves the chin at the top out.' },
  }),
  panel('gold', 2, 'slim', {
    panel: { x: 1455, y: 0, w: 717, h: 724 },
    crop: { x: 1681, y: 150, w: 456, h: 570 },
    face: { x: 1554, y: 0, w: 297, h: 146 },
    band: { x: 1859, y0: 343, y1: 543, px: 10 },
    verdict: { kept: true, why: 'Kept. At full size the narrow band and the two chains stay distinct, the hand on the glass is natural and the skin is even. The crop leaves the chin at the top out.' },
  }),
  panel('silver', 0, 'slim', {
    panel: { x: 0, y: 0, w: 583, h: 887 },
    crop: { x: 60, y: 236, w: 520, h: 650 },
    face: null,
    band: { x: 240, y0: 359, y1: 559, px: 13 },
    verdict: { kept: true, why: 'Kept. No face in the panel. The hand rests naturally on the desk: fingers, knuckles and the fine hair on the wrist hold up at twice the size, and the band\'s edges are clean.' },
  }),
  panel('silver', 1, 'pro', {
    panel: { x: 596, y: 0, w: 582, h: 887 },
    crop: { x: 652, y: 236, w: 520, h: 650 },
    face: null,
    band: { x: 829, y0: 353, y1: 553, px: 21 },
    verdict: { kept: true, why: 'Kept. No face in the panel. Natural fingers and knuckles beside the laptop, the white T-shirt at the top is plain cloth, and the band reads as brushed steel with clean ends.' },
  }),
  panel('silver', 2, 'max', {
    panel: { x: 1190, y: 0, w: 584, h: 887 },
    crop: { x: 1244, y: 236, w: 520, h: 650 },
    face: null,
    band: { x: 1422, y0: 348, y1: 548, px: 33 },
    verdict: { kept: true, why: 'Kept. No face in the panel. The widest band sits flush on the wrist with clean edges; the hand, nails and skin hold up at twice the size.' },
  }),
  panel('black', 0, 'slim', {
    panel: { x: 0, y: 0, w: 586, h: 887 },
    crop: { x: 60, y: 60, w: 520, h: 650 },
    face: null,
    band: { x: 237, y0: 391, y1: 591, px: 31 },
    verdict: { kept: true, why: 'Kept. No face in the panel. The grip on the bottle is natural: back of the hand, veins and knuckles hold up at full size, and the band\'s edges against the ribbed sleeve are clean.' },
  }),
  panel('black', 1, 'pro', {
    panel: { x: 597, y: 0, w: 581, h: 887 },
    crop: { x: 651, y: 60, w: 520, h: 650 },
    face: null,
    band: { x: 828, y0: 391, y1: 591, px: 50 },
    verdict: { kept: true, why: 'Kept. No face in the panel. Hand, veins and knuckles hold up at full size; the band\'s tick ring is a little ragged only at twice the size, clean at the size the site shows it.' },
  }),
  panel('black', 2, 'max', {
    panel: { x: 1189, y: 0, w: 585, h: 887 },
    crop: { x: 1245, y: 60, w: 520, h: 650 },
    face: null,
    band: { x: 1422, y0: 393, y1: 593, px: 71 },
    verdict: { kept: true, why: 'Kept. No face in the panel. The widest band covers the wrist with clean edges; the hand around the bottle\'s cap, its veins and knuckles read naturally at full size.' },
  }),
];

/** One close thumbnail per finish, from its Pro panel: the band and the wrist (4:5, at the source's own pixels). */
export const THUMBS: readonly Thumb[] = [
  { file: 'thumb-gold.png', finish: 'gold', size: 'pro', from: TRIO.gold, crop: { x: 197, y: 310, w: 256, h: 320 }, alt: 'A gold Healm Cuff, Pro width, close up beside two fine gold chains' },
  { file: 'thumb-silver.png', finish: 'silver', size: 'pro', from: TRIO.silver, crop: { x: 739, y: 330, w: 256, h: 320 }, alt: 'A silver Healm Cuff, Pro width, close up on a wrist' },
  { file: 'thumb-black.png', finish: 'black', size: 'pro', from: TRIO.black, crop: { x: 749, y: 365, w: 256, h: 320 }, alt: 'A black Healm Cuff, Pro width, close up on a wrist above a ribbed black sleeve' },
];

/** How much colour the grade keeps (Rec. 601 weights, so greys stay grey). */
const SATURATION = 0.86;
const W = [0.299, 0.587, 0.114] as const;
const mix = [0, 1, 2]
  .flatMap((row) => [0, 1, 2].map((col) => W[col]! * (1 - SATURATION) + (row === col ? SATURATION : 0)))
  .map((v, i) => `${'rgb'[Math.floor(i / 3)]}${'rgb'[i % 3]}=${v.toFixed(4)}`)
  .join(':');

/**
 * The one grade on every photo, in RGB only (ffmpeg filters, applied by scripts/crop-photos.mjs; nothing site-side):
 * colour calmed a little, a touch of contrast, and the shadows lifted toward the night ground the renders sit on
 * (#0D1F22), so the photos and the Task 16 renders read as one shoot.
 */
export const GRADE = [
  `colorchannelmixer=${mix}`,
  "curves=r='0/0.035 0.25/0.247 0.5/0.483 0.75/0.735 1/0.97'" +
    ":g='0/0.07 0.25/0.27 0.5/0.494 0.75/0.745 1/0.98'" +
    ":b='0/0.08 0.25/0.276 0.5/0.494 0.75/0.74 1/0.97'",
].join(',');

/** The ffmpeg filter for one file: its crop, then the grade. Never a scale. */
export const cropFilter = (crop: Rect): string => `crop=${crop.w}:${crop.h}:${crop.x}:${crop.y},${GRADE}`;

// The files, through Vite, only when asked for (Node never calls these).
let files: Record<string, ImageMetadata> | undefined;
function file(name: string): ImageMetadata {
  files ??= import.meta.glob<ImageMetadata>('../assets/home/photos/*.png', { eager: true, import: 'default' });
  const meta = files[`../assets/home/photos/${name}`];
  if (!meta) throw new Error(`No photo ${name} in ${PHOTO_DIR}: run node scripts/crop-photos.mjs`);
  return meta;
}

/** The crop of one finish and size, for a hero or a card. Throws for an unknown pair or a dropped panel. */
export function heroCrop(finish: Finish, size: Size): ImageMetadata {
  if (!isFinish(finish)) throw new Error(`No photo in the finish "${finish}": ${FINISHES.join(', ')}`);
  if (!isSize(size)) throw new Error(`No photo in the size "${size}": ${Object.keys(SIZES).join(', ')}`);
  const p = PHOTOS.find((q) => q.finish === finish && q.size === size)!;
  if (!p.verdict.kept) throw new Error(`The ${finish} ${size} photo was dropped: ${p.verdict.why}`);
  return file(p.file);
}

/** Every kept crop for the lifestyle strip (Task 17): gold, silver, black; Slim, Pro, Max within each. */
export function stripCrops(): { finish: Finish; size: Size; src: ImageMetadata; alt: string }[] {
  const order = Object.keys(SIZES) as Size[];
  return FINISHES.flatMap((finish) =>
    order
      .map((size) => PHOTOS.find((p) => p.finish === finish && p.size === size)!)
      .filter((p) => p.verdict.kept)
      .map((p) => ({ finish: p.finish, size: p.size, src: file(p.file), alt: p.alt })),
  );
}

/** One finish's thumbnail: its Pro band, close. */
export function thumb(finish: Finish): ImageMetadata {
  const t = THUMBS.find((q) => q.finish === finish);
  if (!t) throw new Error(`No thumbnail in the finish "${finish}": ${FINISHES.join(', ')}`);
  return file(t.file);
}
