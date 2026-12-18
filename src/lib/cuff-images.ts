// Every image of the Healm Cuff on the site, where it comes from, and the note it carries (homepage v4; Tasks 13, 15
// and 16). The owner, December 14, 2026: "No stock photos. Every image of the Cuff gets a small 'Concept design' note."
// The only images of the Cuff are stills rendered from the three.js model and crops of the three research photos
// (research/cuff-3d/images/). The people in the photos are AI-generated, not customers, and the site labels any
// AI-generated person as one, so a photo's note reads "Concept design. AI-generated image." and a render's reads
// "Concept design" (CUFF_NOTES, which src/components/home/CuffPicture.astro puts in its figcaption).
//
//   - IMAGE_SOURCES: each file under src/assets/cuff/ and src/assets/home/photos/, from the repo's root, with its
//     source. tests/renders.test.ts holds every render to it.
//   - The rules, run by scripts/check-cuff-images.mjs (after every build, and at the end of npm test) and tested in
//     tests/cuff-images.test.ts. A Cuff image is <figure data-cuff-image data-kind="photo|render"> with the note in its
//     <figcaption>:
//       (a) note:   every figure[data-cuff-image] has a visible figcaption containing "Concept design", and for a
//                   photo "AI-generated image" too.
//       (b) figure: every <img> or <picture> whose file is under assets/home/photos/ or assets/cuff/ sits in such a
//                   figure; a photo sits in a photo figure, so it always carries the AI note.
//       (c) source: every file under src/assets/home/photos/ and src/assets/cuff/ is listed in IMAGE_SOURCES with its
//                   source: a crop of one of the three research photos, or a render of the model.
import { existsSync, readdirSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { STILLS } from './cuff3d/options.ts';
import { cut, elements, isHidden, type Block } from './future.ts';
import { RENDERS, RENDER_DIR } from './renders.ts';
import { PHOTOS, PHOTO_DIR, THUMBS } from './photos.ts';
import { attributesOf, extractPage } from './words.ts';

export type ImageKind = 'render' | 'photo';

/** The note under each kind of Cuff image: the owner's words ("Concept design"; Rulings, 1, for photos). */
export const CUFF_NOTES: Readonly<Record<ImageKind, string>> = {
  render: 'Concept design',
  photo: 'Concept design. AI-generated image.',
};

/** What every Cuff image's caption must contain. */
export const NOTE = 'Concept design';
/** What a photo's caption must contain too: the person in it is AI-generated. */
export const PHOTO_NOTE = 'AI-generated image';

/** The folders that hold images of the Cuff, from the repo root. */
export const GUARDED = ['src/assets/home/photos/', 'src/assets/cuff/'] as const;

/** The owner's three lifestyle photos (the evening seed, December 14, 2026): each a trio of one finish. */
export const RESEARCH_PHOTOS = [
  'research/cuff-3d/images/cuff-gold-trio.png',
  'research/cuff-3d/images/cuff-silver-trio.png',
  'research/cuff-3d/images/cuff-black-trio.png',
] as const;
export type ResearchPhoto = (typeof RESEARCH_PHOTOS)[number];

/** The three.js model every render comes from (Task 3). */
export const MODEL = 'src/lib/cuff3d/model.ts';

export type ImageSource =
  /** Rendered from the model by the script that drew it. */
  | { kind: 'render'; from: typeof MODEL; by: string }
  /** A crop of one of the owner's three photos: it shows a person, so its note says "AI-generated image" too. */
  | { kind: 'photo'; from: ResearchPhoto; by: string };

const model = (by: string): ImageSource => ({ kind: 'render', from: MODEL, by });

/**
 * Where each file under GUARDED came from, keyed by its path from the repo root. A file is listed in the same commit
 * that adds it (Task 15 adds the photo crops); anything else is a stock photo, and fails the check.
 */
export const IMAGE_SOURCES: Readonly<Record<string, ImageSource>> = {
  // Task 3: the live stage's first frames (CuffStage.astro), on a clear background: one still-<key>.png per STILLS.
  ...Object.fromEntries(STILLS.map((s) => [`src/assets/cuff/still-${s.key}.png`, model('scripts/render-cuff.mjs')])),
  // Task 16: the studio renders, on the night ground.
  ...Object.fromEntries(RENDERS.map((r) => [`${RENDER_DIR}/${r.file}`, model('scripts/render-cuff.mjs --renders')])),
  // Task 15: the lifestyle photos, crops of the research trios (src/lib/photos.ts). A dropped panel has no file and
  // no entry; the three thumbnails come from the Pro panels.
  ...Object.fromEntries(
    [...PHOTOS.filter((p) => p.verdict.kept), ...THUMBS].map((p) => [
      `${PHOTO_DIR}/${p.file}`,
      { kind: 'photo', from: p.from, by: 'scripts/crop-photos.mjs' } satisfies ImageSource,
    ]),
  ),
};

export interface CuffImageProblem {
  rule: 'note' | 'figure' | 'source';
  snippet: string;
}

const KINDS = new Set(['photo', 'render']);

// The start tag of an element, allowing ">" inside quoted attribute values.
const tagAt = (html: string, b: Block) => /^<(?:[^<>"']|"[^"]*"|'[^']*')*>/.exec(html.slice(b.start))?.[0] ?? '';
const isCuffFigure = (tag: string) => /^<figure\b/i.test(tag) && attributesOf(tag).has('data-cuff-image');

const decode = (s: string) => {
  try {
    return decodeURIComponent(s);
  } catch {
    return s; // not encoded: read it as it is
  }
};

/** Names an image for a message: its file name, or its alt text. */
function describe(html: string): string {
  for (const m of html.matchAll(/<(?:img|source)\b(?:[^<>"']|"[^"]*"|'[^']*')*>/gi)) {
    const a = attributesOf(m[0]);
    const url = a.get('src') || a.get('srcset')?.trim().split(/\s+/)[0];
    if (url) return decode(url).split(/[?#]/)[0]!.split('/').pop() || url;
    if (a.get('alt')) return `"${a.get('alt')}"`;
  }
  return 'with no image';
}

/** The visible text of a figure's own figcaptions: not a nested figure's, and not a hidden one's. */
function captionOf(figure: string): string {
  const nested = elements(figure, (t) => /^<figure\b/i.test(t)).filter((b) => b.start > 0);
  const own = cut(figure, nested);
  const seen = cut(own, elements(own, isHidden));
  return elements(seen, (t) => /^<figcaption\b/i.test(t))
    .map((b) => extractPage(seen.slice(b.start, b.end)).text)
    .join(' ');
}

/** Rule (a): every figure[data-cuff-image] on the page carries its note. */
export function checkNotes(html: string): CuffImageProblem[] {
  const problems: CuffImageProblem[] = [];
  for (const b of elements(html, isCuffFigure)) {
    const figure = html.slice(b.start, b.end);
    const what = `figure[data-cuff-image] (${describe(figure)})`;
    const kind = attributesOf(tagAt(html, b)).get('data-kind') ?? '';
    if (!KINDS.has(kind)) {
      problems.push({ rule: 'note', snippet: `${what}: data-kind is "${kind}", not "photo" or "render"` });
      continue;
    }
    const caption = captionOf(figure);
    const missing = [NOTE, ...(kind === 'photo' ? [PHOTO_NOTE] : [])].filter((n) => !caption.includes(n));
    if (missing.length > 0) {
      problems.push({
        rule: 'note',
        snippet: `${what}: its visible figcaption needs "${missing.join('" and "')}"${caption ? ` (it says "${caption.slice(0, 60)}")` : ' (it has none)'}`,
      });
    }
  }
  return problems;
}

// A built image: Astro names it <source name>.<hash>[_<options hash>].<ext> in _astro/.
const BUILT = /^(.+)\.[\w-]{8}(?:_[\w-]+)?\.[a-z0-9]+$/i;
// A source path in a URL, as the dev server serves it: /@fs/.../src/assets/cuff/still-gold.png.
const GUARDED_PATH = /(?:^|\/)assets\/(?:home\/photos|cuff)\/[^?&#\s]+/;
const stem = (file: string) => file.split('/').pop()!.replace(/\.[^.]+$/, '');

/** The Cuff files a URL may show: the guarded files with its built name, or the guarded path it names. */
export function guardedFilesOf(url: string, files: readonly string[]): string[] {
  const decoded = decode(url);
  const path = GUARDED_PATH.exec(decoded)?.[0];
  if (path) {
    const named = files.filter((f) => path.endsWith(f.replace(/^src\//, '')));
    return named.length > 0 ? named : [path.replace(/^\//, '')];
  }
  const name = BUILT.exec(decoded.split(/[?#]/)[0]!.split('/').pop() ?? '')?.[1];
  return name ? files.filter((f) => stem(f) === name) : [];
}

/** Every URL an <img> or <source> tag loads. */
function urlsOf(tag: string): string[] {
  const a = attributesOf(tag);
  const sets = [a.get('srcset'), a.get('data-srcset')].flatMap((s) => (s ? s.split(/,\s+/).map((c) => c.trim().split(/\s+/)[0]!) : []));
  return [a.get('src'), a.get('data-src'), ...sets].filter((u): u is string => Boolean(u));
}

/**
 * Rule (b): every <img> or <picture> that shows a Cuff file (files: the paths under GUARDED, from the repo root)
 * sits in a figure[data-cuff-image], and one showing a photo sits in a data-kind="photo" figure.
 */
export function checkFigures(
  html: string,
  files: readonly string[],
  sources: Readonly<Record<string, ImageSource>> = IMAGE_SOURCES,
): CuffImageProblem[] {
  const figures = elements(html, isCuffFigure).map((b) => ({ ...b, kind: attributesOf(tagAt(html, b)).get('data-kind') }));
  const pictures = elements(html, (t) => /^<picture\b/i.test(t));
  const inside = (b: Block, outer: Block) => outer.start <= b.start && b.end <= outer.end;
  // Each picture, and each img that is not in a picture: the units the rule speaks of.
  const units = [
    ...pictures,
    ...elements(html, (t) => /^<img\b/i.test(t)).filter((img) => !pictures.some((p) => inside(img, p))),
  ].sort((a, b) => a.start - b.start);

  const problems: CuffImageProblem[] = [];
  for (const unit of units) {
    const part = html.slice(unit.start, unit.end);
    const tags = elements(part, (t) => /^<(?:img|source)\b/i.test(t)).map((b) => tagAt(part, b));
    const traced = tags.flatMap(urlsOf).map((u) => guardedFilesOf(u, files)).filter((f) => f.length > 0);
    const shown = [...new Set(traced.flat())];
    if (shown.length === 0) continue;
    // A photo for certain: a URL whose every possible file is a photo. A built name a render shares (renders/gold-pro.png
    // and home/photos/gold-pro.png) can't be told apart, so it needs a noted figure of either kind.
    const photo = traced.some((f) => f.every((file) => sources[file]?.kind === 'photo'));
    const what = `<${unit.name}> showing ${shown.join(', ')}`;
    // The innermost figure around it is the one whose caption it takes.
    const figure = figures.filter((f) => inside(unit, f)).at(-1);
    if (!figure) {
      problems.push({ rule: 'figure', snippet: `${what} is not in a <figure data-cuff-image> with its "${NOTE}" note` });
    } else if (photo && figure.kind !== 'photo') {
      problems.push({
        rule: 'figure',
        snippet: `${what} is a photo in a data-kind="${figure.kind ?? ''}" figure: use data-kind="photo", so its note says "${PHOTO_NOTE}"`,
      });
    }
  }
  return problems;
}

/** Rule (c): every file under GUARDED has a listed source: a research photo crop or a model render. */
export function checkSources(
  files: readonly string[],
  sources: Readonly<Record<string, ImageSource>> = IMAGE_SOURCES,
): CuffImageProblem[] {
  const problems: CuffImageProblem[] = [];
  for (const file of files) {
    if (!(file in sources)) {
      problems.push({
        rule: 'source',
        snippet: `${file} is not in IMAGE_SOURCES (src/lib/cuff-images.ts): list it as a crop of a research photo or a render of the model. No stock photos.`,
      });
    }
  }
  for (const [file, source] of Object.entries(sources)) {
    if (!GUARDED.some((dir) => file.startsWith(dir))) {
      problems.push({ rule: 'source', snippet: `IMAGE_SOURCES lists ${file}, which is not under ${GUARDED.join(' or ')}` });
    }
    const ok =
      (source.kind === 'photo' && (RESEARCH_PHOTOS as readonly string[]).includes(source.from)) ||
      (source.kind === 'render' && source.from === MODEL);
    if (!ok) {
      problems.push({
        rule: 'source',
        snippet: `${file}: its source (${JSON.stringify(source)}) is neither a crop of ${RESEARCH_PHOTOS.join(', ')} nor a render of ${MODEL}. No stock photos.`,
      });
    }
  }
  return problems;
}

/** Every file under GUARDED in the repo at `root`, as paths from the root, sorted. Dotfiles (.DS_Store) aside. */
export function guardedFiles(root: string): string[] {
  return GUARDED.flatMap((dir) =>
    existsSync(join(root, dir))
      ? readdirSync(join(root, dir), { recursive: true, withFileTypes: true })
          .filter((e) => e.isFile() && !e.name.startsWith('.'))
          .map((e) => relative(root, join(e.parentPath, e.name)).split(sep).join('/'))
      : [],
  ).sort();
}

/** Rules (a) and (b) on one built page. */
export function checkCuffImagePage(
  html: string,
  files: readonly string[],
  sources: Readonly<Record<string, ImageSource>> = IMAGE_SOURCES,
): CuffImageProblem[] {
  return [...checkNotes(html), ...checkFigures(html, files, sources)];
}
