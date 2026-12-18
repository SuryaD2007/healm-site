// The lifestyle photos (homepage v4, Task 15; docs/superpowers/plans/2026-12-14-homepage-v4.md): crops of the owner's
// three research photos (research/cuff-3d/images/cuff-{gold,silver,black}-trio.png), cut and graded by
// scripts/crop-photos.mjs from the data in src/lib/photos.ts.
//   - the files: nine crops (one per finish and size) and three thumbnails in src/assets/home/photos/, nothing else;
//     each a PNG, 4:5, exactly as many pixels as its crop of the source (never upscaled), listed in IMAGE_SOURCES as a
//     photo cropped from its own trio;
//   - one whole panel each: the gutters between a trio's three panels are found in the source, and every crop sits
//     inside one panel, clear of its edges and of any face (no full faces); the file is that crop of the source;
//   - the sizes: each panel's band is measured down a column of the source, matches the height photos.ts records,
//     and Slim < Pro < Max in every trio (the order was checked by eye first);
//   - one grade on all twelve, toward the renders' night ground: shadows lifted into green blue, colour calmed;
//   - the script: a dry run shows it reads only the research trios and writes only into src/assets/home/photos/,
//     with the crop and the grade from photos.ts;
//   - the alt text says what is shown, in plain words, never who; each photo stays light as WebP;
//   - heroCrop(), stripCrops() and thumb() return the right files, and CuffPicture shows a photo as AVIF and WebP at
//     every width up to its own, lazy, with "Concept design. AI-generated image." under it ("Concept design" for a
//     render).
// The component and the functions run for real, through Astro's own Vite setup and its container renderer.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import sharp from 'sharp';
import { createServer, type ViteDevServer } from 'vite';
import { getViteConfig } from 'astro/config';
import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import type { ImageMetadata } from 'astro';
import { FINISHES, SIZES, type Finish, type Size } from '../src/lib/cuff3d/options.ts';
import { GRADE, PHOTOS, PHOTO_DIR, THUMBS, cropFilter, photoAlt, type Rect } from '../src/lib/photos.ts';
import { CUFF_NOTES, IMAGE_SOURCES, RESEARCH_PHOTOS } from '../src/lib/cuff-images.ts';
import { checkPage } from '../src/lib/words.ts';

const root = new URL('../', import.meta.url).pathname;
const SIZE_KEYS = Object.keys(SIZES) as Size[];
const SIZE_NAMES: Record<Size, string> = { slim: 'Slim', pro: 'Pro', max: 'Max' };
const KEPT = PHOTOS.filter((p) => p.verdict.kept);
const FILES = [...KEPT, ...THUMBS].map((p) => p.file);
/** The widths CuffPicture encodes, when the source is wide enough. */
const WIDTHS = [480, 768, 1080, 1600];

const trio = (f: Finish) => RESEARCH_PHOTOS.find((p) => p.includes(`-${f}-`))!;
const inside = (a: Rect, b: Rect) => a.x >= b.x && a.y >= b.y && a.x + a.w <= b.x + b.w && a.y + a.h <= b.y + b.h;
const overlaps = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const luma = (r: number, g: number, b: number) => 0.299 * r + 0.587 * g + 0.114 * b;

/** Raw RGB of a file, or of a rectangle of it. */
async function rgb(path: string, rect?: Rect) {
  let img = sharp(`${root}${path}`).removeAlpha();
  if (rect) img = img.extract({ left: rect.x, top: rect.y, width: rect.w, height: rect.h });
  const { data, info } = await img.raw().toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}

// ---------------------------------------------------------------------------------------------------------------
// 1. The files
// ---------------------------------------------------------------------------------------------------------------
test('PHOTOS has one panel per finish and size, three per trio left to right; THUMBS one per finish', () => {
  assert.equal(PHOTO_DIR, 'src/assets/home/photos');
  assert.deepEqual(
    PHOTOS.map((p) => `${p.finish}-${p.size}`).sort(),
    FINISHES.flatMap((f) => SIZE_KEYS.map((s) => `${f}-${s}`)).sort(),
  );
  for (const p of PHOTOS) {
    assert.equal(p.file, `${p.finish}-${p.size}.png`);
    assert.equal(p.from, trio(p.finish), `${p.file} is cut from the ${p.finish} trio`);
    assert.ok(p.verdict.why.length > 20, `${p.file} has a verdict with its reason`);
  }
  for (const f of FINISHES) {
    assert.deepEqual(PHOTOS.filter((p) => p.finish === f).map((p) => p.index).sort(), [0, 1, 2], `${f}: three panels`);
  }
  assert.deepEqual(THUMBS.map((t) => t.file), FINISHES.map((f) => `thumb-${f}.png`));
  for (const t of THUMBS) assert.equal(t.from, trio(t.finish));
});

test('src/assets/home/photos holds every kept crop and the three thumbnails, and nothing else', () => {
  for (const file of FILES) assert.ok(existsSync(`${root}${PHOTO_DIR}/${file}`), `${PHOTO_DIR}/${file} is missing: run node scripts/crop-photos.mjs`);
  const found = readdirSync(`${root}${PHOTO_DIR}`).filter((f) => !f.startsWith('.'));
  assert.deepEqual(found.sort(), [...FILES].sort(), 'only the kept crops and the thumbnails (a dropped panel has no file)');
});

test('every photo is a PNG, 4:5, exactly its crop of the source: never upscaled', async () => {
  for (const p of [...KEPT, ...THUMBS]) {
    const meta = await sharp(`${root}${PHOTO_DIR}/${p.file}`).metadata();
    const source = await sharp(`${root}${p.from}`).metadata();
    assert.equal(meta.format, 'png', `${p.file} is a PNG`);
    assert.equal(p.crop.w * 5, p.crop.h * 4, `${p.file}: the crop is 4:5 (${p.crop.w} x ${p.crop.h})`);
    assert.deepEqual([meta.width, meta.height], [p.crop.w, p.crop.h], `${p.file} has its crop's pixels, one for one`);
    assert.ok(inside(p.crop, { x: 0, y: 0, w: source.width!, h: source.height! }), `${p.file}: the crop is inside ${p.from}`);
  }
});

// ---------------------------------------------------------------------------------------------------------------
// 2. Where they come from (Task 13's rule: "No stock photos")
// ---------------------------------------------------------------------------------------------------------------
test('IMAGE_SOURCES lists every photo as a crop of its own research trio, made by scripts/crop-photos.mjs', () => {
  for (const p of [...KEPT, ...THUMBS]) {
    assert.deepEqual(IMAGE_SOURCES[`${PHOTO_DIR}/${p.file}`], { kind: 'photo', from: p.from, by: 'scripts/crop-photos.mjs' }, p.file);
  }
  for (const file of readdirSync(`${root}${PHOTO_DIR}`).filter((f) => !f.startsWith('.'))) {
    assert.equal(IMAGE_SOURCES[`${PHOTO_DIR}/${file}`]?.kind, 'photo', `${PHOTO_DIR}/${file} is listed as a photo`);
  }
  const listed = Object.keys(IMAGE_SOURCES).filter((k) => k.startsWith(`${PHOTO_DIR}/`));
  assert.deepEqual(listed.map((k) => k.slice(PHOTO_DIR.length + 1)).sort(), [...FILES].sort(), 'a dropped panel is not listed');
});

// ---------------------------------------------------------------------------------------------------------------
// 3. One whole panel each, no faces
// ---------------------------------------------------------------------------------------------------------------
/** The gutters of a trio: runs of columns that are flat from top to bottom (greyscale standard deviation under 5). */
async function gutters(path: string): Promise<{ from: number; to: number }[]> {
  const { data, info } = await sharp(`${root}${path}`).removeAlpha().greyscale().raw().toBuffer({ resolveWithObject: true });
  const runs: { from: number; to: number }[] = [];
  for (let x = 0; x < info.width; x++) {
    let s = 0;
    let s2 = 0;
    for (let y = 0; y < info.height; y++) {
      const l = data[y * info.width + x]!;
      s += l;
      s2 += l * l;
    }
    const mean = s / info.height;
    const flat = Math.sqrt(Math.max(0, s2 / info.height - mean * mean)) < 5;
    if (!flat) continue;
    const last = runs.at(-1);
    if (last && last.to === x - 1) last.to = x;
    else runs.push({ from: x, to: x });
  }
  return runs;
}

test('each trio has two gutters, and every crop sits inside one whole panel between them: no panel edge inside', async () => {
  for (const f of FINISHES) {
    const path = trio(f);
    const meta = await sharp(`${root}${path}`).metadata();
    const runs = await gutters(path);
    assert.equal(runs.length, 2, `${f}: two gutters (found ${JSON.stringify(runs)})`);
    const [a, b] = runs as [{ from: number; to: number }, { from: number; to: number }];
    // The panels, left to right: from the edge to the first gutter, between the two, from the second to the edge.
    const bounds = [
      [0, a.from - 1],
      [a.to + 1, b.from - 1],
      [b.to + 1, meta.width! - 1],
    ];
    for (const p of PHOTOS.filter((q) => q.finish === f)) {
      const [left, right] = bounds[p.index]!;
      assert.ok(p.panel.x >= left! && p.panel.x + p.panel.w - 1 <= right!, `${f} panel ${p.index + 1} lies between its gutters`);
      assert.deepEqual([p.panel.y, p.panel.h], [0, meta.height], `${f} panel ${p.index + 1} runs the full height`);
      assert.ok(inside(p.crop, p.panel), `${p.file}: the crop is inside panel ${p.index + 1}`);
    }
    const pro = PHOTOS.find((q) => q.finish === f && q.size === 'pro')!;
    const thumb = THUMBS.find((t) => t.finish === f)!;
    assert.ok(inside(thumb.crop, pro.panel), `${thumb.file} is cut from the Pro panel`);
  }
});

test('no crop shows a face: each stays clear of the faces recorded in its panel', () => {
  for (const p of PHOTOS) {
    if (p.face) assert.ok(!overlaps(p.crop, p.face), `${p.file}: the crop misses the face at ${JSON.stringify(p.face)}`);
    if (p.face) assert.ok(inside(p.face, p.panel), `${p.file}: the face is recorded inside its panel`);
  }
  for (const t of THUMBS) {
    for (const p of PHOTOS.filter((q) => q.finish === t.finish && q.face)) {
      assert.ok(!overlaps(t.crop, p.face!), `${t.file}: the thumbnail misses the face in panel ${p.index + 1}`);
    }
  }
  // The gold trio's panels show the lower half of a face at the top: recorded, so the crops above are tested.
  for (const p of PHOTOS.filter((q) => q.finish === 'gold')) assert.ok(p.face, `${p.file}: the face in the gold panel is recorded`);
});

test('each file is its crop of the source: the picture matches that rectangle, after the grade', async () => {
  for (const p of [...KEPT, ...THUMBS]) {
    const file = await sharp(`${root}${PHOTO_DIR}/${p.file}`).removeAlpha().greyscale().raw().toBuffer();
    const source = await sharp(`${root}${p.from}`)
      .removeAlpha()
      .extract({ left: p.crop.x, top: p.crop.y, width: p.crop.w, height: p.crop.h })
      .greyscale()
      .raw()
      .toBuffer();
    assert.equal(file.length, source.length);
    let sa = 0, sb = 0, saa = 0, sbb = 0, sab = 0;
    for (let i = 0; i < file.length; i++) {
      const x = source[i]!, y = file[i]!;
      sa += x; sb += y; saa += x * x; sbb += y * y; sab += x * y;
    }
    const n = file.length;
    const r = (sab - (sa * sb) / n) / Math.sqrt((saa - (sa * sa) / n) * (sbb - (sb * sb) / n));
    assert.ok(r >= 0.98, `${p.file} matches its crop of ${p.from} (correlation ${r.toFixed(4)})`);
  }
});

// ---------------------------------------------------------------------------------------------------------------
// 4. The sizes: each band as wide as its size
// ---------------------------------------------------------------------------------------------------------------
/** A pixel of the band's lit face, per finish: bright gold, pale steel, or near-black. */
const BAND_FACE: Record<Finish, (r: number, g: number, b: number) => boolean> = {
  gold: (r, g, b) => {
    const l = luma(r, g, b);
    const s = Math.max(r, g, b) ? (Math.max(r, g, b) - Math.min(r, g, b)) / Math.max(r, g, b) : 0;
    return (l > 205 && s < 0.35) || (s > 0.6 && l > 110);
  },
  silver: (r, g, b) => {
    const s = Math.max(r, g, b) ? (Math.max(r, g, b) - Math.min(r, g, b)) / Math.max(r, g, b) : 0;
    return s < 0.14 && luma(r, g, b) > 120;
  },
  black: (r, g, b) => luma(r, g, b) < 50,
};

test('each panel\'s band is as wide as its size: measured down the source, Slim < Pro < Max in every trio', async () => {
  for (const f of FINISHES) {
    const { data, width } = await rgb(trio(f));
    const measured = {} as Record<Size, number>;
    for (const p of PHOTOS.filter((q) => q.finish === f)) {
      let best = 0;
      let run = 0;
      for (let y = p.band.y0; y <= p.band.y1; y++) {
        const i = (y * width + p.band.x) * 3;
        run = BAND_FACE[f](data[i]!, data[i + 1]!, data[i + 2]!) ? run + 1 : 0;
        best = Math.max(best, run);
      }
      measured[p.size] = best;
      assert.ok(Math.abs(best - p.band.px) <= 2, `${p.file}: the band measures ${best} px, photos.ts says ${p.band.px}`);
      assert.ok(inside({ x: p.band.x, y: p.band.y0, w: 1, h: p.band.y1 - p.band.y0 + 1 }, p.crop), `${p.file}: the measured band is in the crop`);
    }
    assert.ok(measured.pro >= measured.slim * 1.2, `${f}: Pro (${measured.pro} px) is wider than Slim (${measured.slim} px)`);
    assert.ok(measured.max >= measured.pro * 1.2, `${f}: Max (${measured.max} px) is wider than Pro (${measured.pro} px)`);
  }
});

// ---------------------------------------------------------------------------------------------------------------
// 5. One grade on all twelve, toward the night ground of the renders
// ---------------------------------------------------------------------------------------------------------------
test('one grade on every photo: shadows lifted toward green blue, colour calmed, the same on all twelve', async () => {
  const lifts: number[] = [];
  for (const p of [...KEPT, ...THUMBS]) {
    const before = await rgb(p.from, p.crop);
    const after = await rgb(`${PHOTO_DIR}/${p.file}`);
    // Shadows: what was near black in the source.
    const shadow = [0, 0, 0];
    let ns = 0;
    // Colour: the spread between channels across the midtones, before and after.
    let chromaBefore = 0;
    let chromaAfter = 0;
    let nm = 0;
    for (let i = 0; i < before.data.length; i += 3) {
      const [r, g, b] = [before.data[i]!, before.data[i + 1]!, before.data[i + 2]!];
      const l = luma(r, g, b);
      if (l < 24) {
        for (let c = 0; c < 3; c++) shadow[c]! += after.data[i + c]! - before.data[i + c]!;
        ns++;
      } else if (l > 60 && l < 200) {
        chromaBefore += Math.max(r, g, b) - Math.min(r, g, b);
        chromaAfter += Math.max(after.data[i]!, after.data[i + 1]!, after.data[i + 2]!) - Math.min(after.data[i]!, after.data[i + 1]!, after.data[i + 2]!);
        nm++;
      }
    }
    if (ns > 200) {
      const [dr, dg, db] = shadow.map((v) => v / ns) as [number, number, number];
      assert.ok(dg - dr >= 4 && db - dr >= 4, `${p.file}: the shadows lift toward green blue (r +${dr.toFixed(1)}, g +${dg.toFixed(1)}, b +${db.toFixed(1)})`);
      lifts.push(db - dr);
    }
    assert.ok(nm > 1000, `${p.file} has midtones to compare`);
    assert.ok(chromaAfter / chromaBefore <= 0.95, `${p.file}: colour is calmed (${((chromaAfter / chromaBefore) * 100).toFixed(1)}% of the source's)`);
  }
  assert.ok(lifts.length >= 6, `most photos have shadows to compare (${lifts.length})`);
  assert.ok(Math.max(...lifts) - Math.min(...lifts) <= 6, `the same lift on all of them (${lifts.map((l) => l.toFixed(1)).join(', ')})`);
});

test('the script reads only the research trios and writes only into src/assets/home/photos, with the crop and the grade', () => {
  const out = execFileSync(process.execPath, [`${root}scripts/crop-photos.mjs`, '--dry-run'], { cwd: root, encoding: 'utf8' });
  const jobs = out.trim().split('\n').map((line) => JSON.parse(line) as { from: string; to: string; filter: string });
  assert.deepEqual(jobs.map((j) => j.to).sort(), FILES.map((f) => `${PHOTO_DIR}/${f}`).sort());
  for (const job of jobs) {
    const p = [...KEPT, ...THUMBS].find((q) => `${PHOTO_DIR}/${q.file}` === job.to)!;
    assert.ok((RESEARCH_PHOTOS as readonly string[]).includes(job.from), `${job.to} is cut from a research trio (${job.from})`);
    assert.equal(job.from, p.from);
    assert.equal(job.filter, cropFilter(p.crop), `${job.to}: the crop from photos.ts, then the grade`);
    assert.ok(job.filter.endsWith(`,${GRADE}`), `${job.to}: the one grade`);
    assert.doesNotMatch(job.filter, /scale|zoompan|upscale/, `${job.to}: never scaled`);
  }
});

// ---------------------------------------------------------------------------------------------------------------
// 6. Words and weight
// ---------------------------------------------------------------------------------------------------------------
test('the alt text says what is shown, in plain words, never who', () => {
  const all = [...PHOTOS.map((p) => p.alt), ...THUMBS.map((t) => t.alt)];
  for (const p of PHOTOS) {
    assert.equal(photoAlt(p.finish, p.size), p.alt);
    assert.match(p.alt, new RegExp(`^A ${p.finish} Healm Cuff, ${SIZE_NAMES[p.size]} width, `), p.alt);
  }
  for (const t of THUMBS) assert.match(t.alt, new RegExp(`^A ${t.finish} Healm Cuff, Pro width, `), t.alt);
  assert.equal(new Set(all).size, all.length, 'each photo has its own alt text');
  for (const alt of all) {
    assert.ok(alt.length <= 125, `short enough to listen to: ${alt}`);
    assert.doesNotMatch(alt, /\b(you|your|her|his|she|he|person|woman|man|model|user|customer|image of|photo of|picture of)\b/i, `never who: ${alt}`);
    assert.deepEqual(checkPage('alt', { text: '', attributes: [alt], footerText: null }), [], `the words check passes: ${alt}`);
  }
});

test('every photo stays light: under 80 KB as WebP at the widest size CuffPicture serves it', async () => {
  for (const p of [...KEPT, ...THUMBS]) {
    // What Astro's image service does (astro/dist/assets/services/sharp.js), at CuffPicture's WebP quality.
    const webp = await sharp(`${root}${PHOTO_DIR}/${p.file}`).rotate().webp({ quality: 80 }).toBuffer();
    assert.ok(webp.length < 80 * 1024, `${p.file} is ${(webp.length / 1024).toFixed(1)} KB as WebP at ${p.crop.w} px`);
  }
});

// ---------------------------------------------------------------------------------------------------------------
// 7. heroCrop(), stripCrops(), thumb() and CuffPicture, run for real through Astro
// ---------------------------------------------------------------------------------------------------------------
let server: ViteDevServer;
let container: AstroContainer;
before(async () => {
  const config = await getViteConfig(
    { server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'silent' },
    { root, logLevel: 'silent' },
  )({ mode: 'test', command: 'serve' });
  server = await createServer({ ...config, configFile: false });
  container = await AstroContainer.create();
});
after(async () => {
  await server?.close();
});

const load = async <T>(path: string): Promise<T> => (await server.ssrLoadModule(path)) as T;
type Photos = {
  heroCrop(f: Finish, s: Size): ImageMetadata;
  stripCrops(): { finish: Finish; size: Size; src: ImageMetadata; alt: string }[];
  thumb(f: Finish): ImageMetadata;
};
const photoSrc = (file: string) => new RegExp(`/src/assets/home/photos/${file.replace('.', '\\.')}`);

test('heroCrop() returns the crop of every finish and size, at its own pixels', async () => {
  const { heroCrop } = await load<Photos>('/src/lib/photos.ts');
  for (const p of KEPT) {
    const meta = heroCrop(p.finish, p.size);
    assert.match(meta.src, photoSrc(p.file), `heroCrop(${p.finish}, ${p.size}): ${meta.src}`);
    assert.deepEqual([meta.width, meta.height], [p.crop.w, p.crop.h]);
  }
  assert.throws(() => heroCrop('bronze' as Finish, 'pro'), /bronze/);
  assert.throws(() => heroCrop('gold', 'huge' as Size), /huge/);
});

test('stripCrops() returns every kept crop, gold then silver then black, Slim then Pro then Max', async () => {
  const { stripCrops } = await load<Photos>('/src/lib/photos.ts');
  const strip = stripCrops();
  const order = FINISHES.flatMap((f) => SIZE_KEYS.map((s) => `${f}-${s}`)).filter((k) => KEPT.some((p) => `${p.finish}-${p.size}` === k));
  assert.deepEqual(strip.map((c) => `${c.finish}-${c.size}`), order);
  for (const c of strip) {
    assert.match(c.src.src, photoSrc(`${c.finish}-${c.size}.png`));
    assert.equal(c.alt, photoAlt(c.finish, c.size));
  }
});

test('thumb() returns each finish\'s thumbnail', async () => {
  const { thumb } = await load<Photos>('/src/lib/photos.ts');
  for (const t of THUMBS) {
    const meta = thumb(t.finish);
    assert.match(meta.src, photoSrc(t.file));
    assert.deepEqual([meta.width, meta.height], [t.crop.w, t.crop.h]);
  }
  assert.throws(() => thumb('bronze' as Finish), /bronze/);
});

/** CuffPicture, rendered to HTML with these props. */
async function picture(props: Record<string, unknown>): Promise<string> {
  const mod = await load<{ default: Parameters<AstroContainer['renderToString']>[0] }>('/src/components/home/CuffPicture.astro');
  return container.renderToString(mod.default, { props });
}
const attr = (tag: string, name: string) => tag.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1];
const tagsOf = (html: string, name: string) => html.match(new RegExp(`<${name}\\b[^>]*>`, 'g')) ?? [];
const widthsOf = (srcset: string | undefined) => (srcset ?? '').split(',').map((c) => Number(c.trim().split(/\s+/)[1]?.replace('w', '')));
const captionOf = (html: string) => html.match(/<figcaption\b[^>]*>([\s\S]*?)<\/figcaption>/)?.[1]?.trim();

test('CuffPicture: a photo is AVIF and WebP at every width up to its own, lazy, with "Concept design. AI-generated image."', async () => {
  const { heroCrop, thumb } = await load<Photos>('/src/lib/photos.ts');
  for (const [src, alt] of [
    [heroCrop('gold', 'pro'), photoAlt('gold', 'pro')],
    [heroCrop('silver', 'max'), photoAlt('silver', 'max')],
    [thumb('black'), THUMBS.find((t) => t.finish === 'black')!.alt],
  ] as const) {
    const html = await picture({ src, kind: 'photo', alt, sizes: '(min-width: 900px) 30vw, 80vw' });
    const [figure] = tagsOf(html, 'figure');
    assert.ok(figure, 'a figure');
    assert.match(figure, /\sdata-cuff-image(\s|=|>)/, 'the figure is a Cuff image (Task 13\'s figure[data-cuff-image])');
    assert.equal(attr(figure, 'data-kind'), 'photo');

    // Four widths for a source 1600 px or wider; a smaller photo stops at its own width, never upscaled.
    const widths = src.width >= 1600 ? WIDTHS : [...WIDTHS.filter((w) => w < src.width), src.width];
    const sources = tagsOf(html, 'source');
    assert.deepEqual(sources.map((s) => attr(s, 'type')), ['image/avif', 'image/webp'], 'AVIF first, then WebP');
    for (const s of sources) {
      const format = attr(s, 'type')!.split('/')[1]!;
      assert.deepEqual(widthsOf(attr(s, 'srcset')), widths, `${format} at ${widths.join(', ')}`);
      assert.ok(Math.max(...widthsOf(attr(s, 'srcset'))) <= src.width, 'never wider than the photo');
      for (const url of attr(s, 'srcset')!.split(',')) assert.match(url, new RegExp(`f=${format}`), `each ${format} file is ${format}`);
    }

    const [img] = tagsOf(html, 'img');
    assert.ok(img, 'a fallback img');
    assert.equal(attr(img, 'alt'), alt);
    assert.equal(attr(img, 'loading'), 'lazy', 'lazy by default');
    assert.equal(attr(img, 'decoding'), 'async');
    assert.equal(attr(img, 'width'), String(src.width), 'a size, so nothing shifts');
    assert.equal(attr(img, 'height'), String(src.height));

    assert.equal(captionOf(html), CUFF_NOTES.photo);
    assert.equal(CUFF_NOTES.photo, 'Concept design. AI-generated image.');
  }
});

test('CuffPicture: the note follows the kind ("Concept design" for a render, beside the photos)', async () => {
  const { render } = await load<{ render(f: Finish, s: Size): ImageMetadata }>('/src/lib/renders.ts');
  const html = await picture({ src: render('black', 'slim'), kind: 'render', alt: 'A black Healm Cuff, Slim width', sizes: '90vw' });
  assert.equal(attr(tagsOf(html, 'figure')[0]!, 'data-kind'), 'render');
  assert.equal(captionOf(html), 'Concept design');
  assert.equal(CUFF_NOTES.render, 'Concept design');
});
