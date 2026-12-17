/**
 * Every image of the Healm Cuff on the site, and where it comes from (homepage v4; the owner's evening additions,
 * December 14, 2026: "No stock photos. Every image of the Cuff gets a small 'Concept design' note."). The only images
 * of the Cuff are stills rendered from the three.js model and, after launch, crops of the three research photos.
 *
 *   - IMAGE_SOURCES: each file under src/assets/cuff/ (and later src/assets/home/photos/), from the repo's root, with
 *     its source. tests/renders.test.ts holds every render to it; Task 13's check holds the built pages to it.
 *   - CUFF_NOTES: the note each kind of image carries in its figcaption (src/components/home/CuffPicture.astro). A
 *     photo shows a person who is not real, so it says so (CLAUDE.md: any AI-generated person is labelled as one).
 *
 * Task 16 wrote this file ahead of Task 13 (which writes the built-page check): keep both when they meet.
 */
import { STILLS } from './cuff3d/options.ts';
import { RENDERS, RENDER_DIR } from './renders.ts';

export type ImageKind = 'render' | 'photo';

export type ImageSource =
  /** Rendered from the model by the script that drew it. */
  | { kind: 'render'; from: 'src/lib/cuff3d/model.ts'; by: string }
  /** A crop of one of the owner's three photos (research/cuff-3d/images/). */
  | { kind: 'photo'; from: `research/cuff-3d/images/cuff-${'gold' | 'silver' | 'black'}-trio.png`; by: string };

const model = (by: string): ImageSource => ({ kind: 'render', from: 'src/lib/cuff3d/model.ts', by });

export const IMAGE_SOURCES: Readonly<Record<string, ImageSource>> = {
  // Task 3: the live stage's first frames (CuffStage.astro), on a clear background.
  ...Object.fromEntries(STILLS.map((s) => [`src/assets/cuff/still-${s.key}.png`, model('scripts/render-cuff.mjs')])),
  // Task 16: the studio renders, on the night ground.
  ...Object.fromEntries(RENDERS.map((r) => [`${RENDER_DIR}/${r.file}`, model('scripts/render-cuff.mjs --renders')])),
};

/** The note under each kind of Cuff image: the owner's words ("Concept design"; Rulings, 1, for photos). */
export const CUFF_NOTES: Readonly<Record<ImageKind, string>> = {
  render: 'Concept design',
  photo: 'Concept design. AI-generated image.',
};
