// The Cuff's studio renders and the picture that shows them (homepage v4, Task 16;
// docs/superpowers/plans/2026-12-14-homepage-v4.md, and docs/design-direction-v4.md section 5):
//   - every render (nine finish and size pairs from the front, and a display and a sensor close-up in each finish) is
//     in src/assets/cuff/renders/, 4:5, 2400 px wide or wider before encoding, and listed in IMAGE_SOURCES as a model
//     render (src/lib/cuff-images.ts);
//   - one backdrop for all: the front renders sit on the night ground, identical to it across the frame's outer 5%,
//     the Cuff 45 to 65% of the frame's width, centered, touching down in the bottom third;
//   - the hero stills stay light: under 120 KB as WebP at the widest size CuffPicture serves;
//   - render() and closeUp() (src/lib/renders.ts) return the right file for every finish, size and part;
//   - CuffPicture (src/components/home/CuffPicture.astro): AVIF and WebP at four widths, lazy unless asked, and the
//     right note for each kind ("Concept design"; a photo of a person adds "AI-generated image").
// The component and render() run for real, through Astro's own Vite setup and its container renderer.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import sharp from 'sharp';
import { createServer, type ViteDevServer } from 'vite';
import { getViteConfig } from 'astro/config';
import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import type { ImageMetadata } from 'astro';
import { FINISHES, SIZES, type Finish, type Size } from '../src/lib/cuff3d/options.ts';
import { CLOSE_UP_PARTS, RENDERS, RENDER_DIR, closeUpAlt, renderAlt } from '../src/lib/renders.ts';
import { CUFF_NOTES, IMAGE_SOURCES } from '../src/lib/cuff-images.ts';
import { checkPage } from '../src/lib/words.ts';

const root = new URL('../', import.meta.url).pathname;
const SIZE_KEYS = Object.keys(SIZES) as Size[];
const FRONT_FILES = FINISHES.flatMap((f) => SIZE_KEYS.map((s) => `${f}-${s}.png`));
const CLOSE_UP_FILES = FINISHES.flatMap((f) => ['display', 'sensor'].map((p) => `${f}-${p}.png`));
const ALL_FILES = [...FRONT_FILES, ...CLOSE_UP_FILES];
/** The night ground, #0D1F22 (src/styles/home.css --night, the app's dark ground). */
const NIGHT = [0x0d, 0x1f, 0x22] as const;
/** The widths CuffPicture encodes. */
const WIDTHS = [480, 768, 1080, 1600];

const exists = (file: string) => existsSync(`${root}${RENDER_DIR}/${file}`);
const pixels = async (file: string) => {
  const { data, info } = await sharp(`${root}${RENDER_DIR}/${file}`).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
};
/** How far a pixel is from the night ground: the largest difference over the three channels. */
const offNight = (data: Buffer, i: number) =>
  Math.max(Math.abs(data[i]! - NIGHT[0]), Math.abs(data[i + 1]! - NIGHT[1]), Math.abs(data[i + 2]! - NIGHT[2]));

// ---------------------------------------------------------------------------------------------------------------
// 1. The files
// ---------------------------------------------------------------------------------------------------------------
test('RENDERS lists the nine front renders and the two close-ups in each finish, nothing else', () => {
  assert.deepEqual([...CLOSE_UP_PARTS], ['display', 'sensor']);
  assert.deepEqual(RENDERS.map((r) => r.file).sort(), [...ALL_FILES].sort());
  assert.equal(RENDER_DIR, 'src/assets/cuff/renders');
  for (const r of RENDERS) {
    if (r.shot === 'front') assert.equal(r.file, `${r.finish}-${r.size}.png`);
    else assert.equal(r.file, `${r.finish}-${r.shot}.png`);
  }
});

test('every render is in src/assets/cuff/renders, and the folder holds nothing else', () => {
  for (const file of ALL_FILES) assert.ok(exists(file), `${RENDER_DIR}/${file} is missing: run npm run renders`);
  const found = readdirSync(`${root}${RENDER_DIR}`).filter((f) => !f.startsWith('.'));
  assert.deepEqual(found.sort(), [...ALL_FILES].sort(), 'only the listed renders');
});

test('every render is 4:5 and 2400 px wide or wider before encoding', async () => {
  for (const file of ALL_FILES) {
    const meta = await sharp(`${root}${RENDER_DIR}/${file}`).metadata();
    assert.equal(meta.format, 'png', `${file} is a PNG`);
    assert.ok((meta.width ?? 0) >= 2400, `${file} is ${meta.width} px wide`);
    assert.equal((meta.width ?? 0) * 5, (meta.height ?? 0) * 4, `${file} is 4:5 (${meta.width} x ${meta.height})`);
  }
});

// ---------------------------------------------------------------------------------------------------------------
// 2. Where they come from (Task 13's rule: "No stock photos")
// ---------------------------------------------------------------------------------------------------------------
test('IMAGE_SOURCES lists every render as a model render', () => {
  for (const file of readdirSync(`${root}${RENDER_DIR}`).filter((f) => !f.startsWith('.'))) {
    const source = IMAGE_SOURCES[`${RENDER_DIR}/${file}`];
    assert.ok(source, `${RENDER_DIR}/${file} is not in IMAGE_SOURCES`);
    assert.equal(source.kind, 'render', `${file} is a model render`);
    assert.equal(source.from, 'src/lib/cuff3d/model.ts', `${file} is rendered from the model`);
  }
  for (const file of ALL_FILES) assert.equal(IMAGE_SOURCES[`${RENDER_DIR}/${file}`]?.kind, 'render', `${file} is listed`);
});

test('IMAGE_SOURCES lists every image under src/assets/cuff, and each listed file exists', () => {
  const walk = (dir: string): string[] =>
    readdirSync(`${root}${dir}`)
      .filter((f) => !f.startsWith('.'))
      .flatMap((f) => (statSync(`${root}${dir}/${f}`).isDirectory() ? walk(`${dir}/${f}`) : [`${dir}/${f}`]));
  for (const path of walk('src/assets/cuff')) assert.ok(IMAGE_SOURCES[path], `${path} is not in IMAGE_SOURCES`);
  for (const path of Object.keys(IMAGE_SOURCES)) assert.ok(existsSync(`${root}${path}`), `${path} is listed but missing`);
});

// ---------------------------------------------------------------------------------------------------------------
// 3. One backdrop, one framing (docs/design-direction-v4.md section 5)
// ---------------------------------------------------------------------------------------------------------------
test('every render sits on the night ground: its corners are #0D1F22, and the front renders are night all round their outer 5%', async () => {
  for (const file of ALL_FILES) {
    const { data, width, height } = await pixels(file);
    for (const [x, y] of [[2, 2], [width - 3, 2], [2, height - 3], [width - 3, height - 3]] as const) {
      const i = (y * width + x) * 3;
      assert.ok(offNight(data, i) <= 2, `${file}: the corner at ${x},${y} is night (it is ${data[i]},${data[i + 1]},${data[i + 2]})`);
    }
    if (!FRONT_FILES.includes(file)) continue;
    const bx = Math.ceil(width * 0.05);
    const by = Math.ceil(height * 0.05);
    let worst = 0;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (x >= bx && x < width - bx && y >= by && y < height - by) continue;
        worst = Math.max(worst, offNight(data, (y * width + x) * 3));
      }
    }
    assert.ok(worst <= 2, `${file}: the outer 5% is night, within 2 levels (the worst pixel is ${worst} off)`);
  }
});

test('the front renders frame the Cuff alike: 45 to 65% of the width, centered, touching down in the bottom third', async () => {
  for (const file of FRONT_FILES) {
    const { data, width, height } = await pixels(file);
    // The Cuff: whatever stands well clear of the night (the floor's light and its shadow stay within a few levels).
    const cols = new Uint32Array(width);
    const rows = new Uint32Array(height);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (offNight(data, (y * width + x) * 3) > 28) {
          cols[x]! += 1;
          rows[y]! += 1;
        }
      }
    }
    const left = cols.findIndex((n) => n >= 4);
    const right = width - 1 - [...cols].reverse().findIndex((n) => n >= 4);
    const bottom = height - 1 - [...rows].reverse().findIndex((n) => n >= 4);
    const share = (right - left + 1) / width;
    assert.ok(share >= 0.45 && share <= 0.65, `${file}: the Cuff is ${(share * 100).toFixed(1)}% of the width`);
    const center = (left + right) / 2 / width;
    assert.ok(Math.abs(center - 0.5) <= 0.03, `${file}: the Cuff is centered (its middle is at ${(center * 100).toFixed(1)}%)`);
    assert.ok(bottom > (height * 2) / 3, `${file}: it touches down in the bottom third (at ${((bottom / height) * 100).toFixed(1)}%)`);
  }
});

test('the hero stills are each under 120 KB as WebP at the widest size CuffPicture serves', async () => {
  for (const file of FRONT_FILES) {
    // What Astro's image service does (astro/dist/assets/services/sharp.js), at CuffPicture's WebP quality.
    const webp = await sharp(`${root}${RENDER_DIR}/${file}`).rotate().resize({ width: 1600, withoutEnlargement: true }).webp({ quality: 80 }).toBuffer();
    assert.ok(webp.length < 120 * 1024, `${file} is ${(webp.length / 1024).toFixed(1)} KB as WebP at 1600 px`);
  }
});

test('the alt text says what is shown, in plain words, never who', () => {
  for (const f of FINISHES) {
    for (const s of SIZE_KEYS) {
      const alt = renderAlt(f, s);
      assert.match(alt, new RegExp(`^A ${f} Healm Cuff, ${s[0]!.toUpperCase()}${s.slice(1)} width, `), alt);
    }
    assert.match(closeUpAlt(f, 'display'), new RegExp(`${f} Healm Cuff.*time.*9:41`), closeUpAlt(f, 'display'));
    assert.match(closeUpAlt(f, 'sensor'), new RegExp(`inside of a ${f} Healm Cuff.*sensor`), closeUpAlt(f, 'sensor'));
  }
  const all = FINISHES.flatMap((f) => [...SIZE_KEYS.map((s) => renderAlt(f, s)), closeUpAlt(f, 'display'), closeUpAlt(f, 'sensor')]);
  for (const alt of all) {
    assert.doesNotMatch(alt, /\b(you|your|her|his|she|he|person|woman|man|model|user|customer)\b/i, `never who: ${alt}`);
    assert.deepEqual(checkPage('alt', { text: '', attributes: [alt], footerText: null }), [], `the words check passes: ${alt}`);
  }
});

test('npm run renders draws them', () => {
  const pkg = JSON.parse(readFileSync(`${root}package.json`, 'utf8'));
  assert.equal(pkg.scripts.renders, 'node scripts/render-cuff.mjs --renders');
});

// ---------------------------------------------------------------------------------------------------------------
// 4. render(), closeUp() and CuffPicture, run for real through Astro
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
type Renders = { render(f: Finish, s: Size): ImageMetadata; closeUp(f: Finish, p: 'display' | 'sensor'): ImageMetadata };

test('render() returns the front render of every finish and size', async () => {
  const { render } = await load<Renders>('/src/lib/renders.ts');
  for (const f of FINISHES) {
    for (const s of SIZE_KEYS) {
      const meta = render(f, s);
      assert.match(meta.src, new RegExp(`/src/assets/cuff/renders/${f}-${s}\\.png`), `render(${f}, ${s}): ${meta.src}`);
      assert.ok(meta.width >= 2400 && meta.width * 5 === meta.height * 4, `render(${f}, ${s}) is 4:5 and 2400 px or wider`);
    }
  }
  assert.throws(() => render('bronze' as Finish, 'pro'), /bronze/);
});

test('closeUp() returns the display and the sensor close-up of every finish', async () => {
  const { closeUp } = await load<Renders>('/src/lib/renders.ts');
  for (const f of FINISHES) {
    for (const p of ['display', 'sensor'] as const) {
      const meta = closeUp(f, p);
      assert.match(meta.src, new RegExp(`/src/assets/cuff/renders/${f}-${p}\\.png`), `closeUp(${f}, ${p}): ${meta.src}`);
      assert.ok(meta.width >= 2400 && meta.width * 5 === meta.height * 4, `closeUp(${f}, ${p}) is 4:5 and 2400 px or wider`);
    }
  }
  assert.throws(() => closeUp('gold', 'battery' as 'sensor'), /battery/);
});

/** CuffPicture, rendered to HTML with these props. */
async function picture(props: Record<string, unknown>): Promise<string> {
  const mod = await load<{ default: Parameters<AstroContainer['renderToString']>[0] }>('/src/components/home/CuffPicture.astro');
  return container.renderToString(mod.default, { props });
}
const attr = (tag: string, name: string) => tag.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1];
const tagsOf = (html: string, name: string) => html.match(new RegExp(`<${name}\\b[^>]*>`, 'g')) ?? [];
const widthsOf = (srcset: string | undefined) => (srcset ?? '').split(',').map((c) => Number(c.trim().split(/\s+/)[1]?.replace('w', '')));

test('CuffPicture: a render is a figure with AVIF and WebP at four widths, lazy, with its "Concept design" note', async () => {
  const { render } = await load<Renders>('/src/lib/renders.ts');
  const src = render('gold', 'pro');
  const html = await picture({ src, kind: 'render', alt: renderAlt('gold', 'pro'), sizes: '(min-width: 900px) 40vw, 90vw' });

  const [figure] = tagsOf(html, 'figure');
  assert.ok(figure, 'a figure');
  assert.match(figure, /\sdata-cuff-image(\s|=|>)/, 'the figure is a Cuff image (Task 13\'s figure[data-cuff-image])');
  assert.equal(attr(figure, 'data-kind'), 'render');

  const sources = tagsOf(html, 'source');
  assert.deepEqual(sources.map((s) => attr(s, 'type')), ['image/avif', 'image/webp'], 'AVIF first, then WebP');
  for (const s of sources) {
    const format = attr(s, 'type')!.split('/')[1]!;
    assert.deepEqual(widthsOf(attr(s, 'srcset')), WIDTHS, `${format} at ${WIDTHS.join(', ')}`);
    for (const url of attr(s, 'srcset')!.split(',')) assert.match(url, new RegExp(`f=${format}`), `each ${format} file is ${format}`);
    assert.equal(attr(s, 'sizes'), '(min-width: 900px) 40vw, 90vw', 'the caller\'s sizes');
  }

  const [img] = tagsOf(html, 'img');
  assert.ok(img, 'a fallback img');
  assert.equal(attr(img, 'alt'), renderAlt('gold', 'pro'));
  assert.equal(attr(img, 'loading'), 'lazy', 'lazy by default');
  assert.equal(attr(img, 'decoding'), 'async');
  assert.notEqual(attr(img, 'fetchpriority'), 'high');
  assert.equal(attr(img, 'width'), String(src.width), 'a size, so nothing shifts');
  assert.equal(attr(img, 'height'), String(src.height));
  assert.match(attr(img, 'src') ?? '', /f=jpe?g/, 'the fallback is a JPEG every browser reads');

  const caption = html.match(/<figcaption\b[^>]*>([\s\S]*?)<\/figcaption>/)?.[1]?.trim();
  assert.equal(caption, CUFF_NOTES.render);
  assert.equal(CUFF_NOTES.render, 'Concept design');
  assert.ok(html.indexOf('</picture>') < html.indexOf('<figcaption'), 'the note sits under the picture');
});

test('CuffPicture: eager only when asked, then at high priority', async () => {
  const { render } = await load<Renders>('/src/lib/renders.ts');
  const html = await picture({ src: render('black', 'pro'), kind: 'render', alt: renderAlt('black', 'pro'), sizes: '100vw', eager: true });
  const [img] = tagsOf(html, 'img');
  assert.equal(attr(img!, 'loading'), 'eager');
  assert.equal(attr(img!, 'fetchpriority'), 'high');
});

test('CuffPicture: a photo carries "Concept design. AI-generated image."', async () => {
  const { render } = await load<Renders>('/src/lib/renders.ts');
  // Any 4:5 picture will do: the note follows the kind.
  const html = await picture({ src: render('silver', 'slim'), kind: 'photo', alt: 'A silver Healm Cuff on a wrist', sizes: '90vw' });
  assert.equal(attr(tagsOf(html, 'figure')[0]!, 'data-kind'), 'photo');
  assert.equal(html.match(/<figcaption\b[^>]*>([\s\S]*?)<\/figcaption>/)?.[1]?.trim(), 'Concept design. AI-generated image.');
  assert.equal(CUFF_NOTES.photo, 'Concept design. AI-generated image.');
});

test('CuffPicture: never wider than the source (a small photo stops at its own width)', async () => {
  const small = { src: '/src/assets/cuff/renders/gold-pro.png', width: 724, height: 905, format: 'png' } as ImageMetadata;
  const html = await picture({ src: small, kind: 'photo', alt: 'A gold Healm Cuff on a wrist', sizes: '90vw' });
  for (const s of tagsOf(html, 'source')) assert.deepEqual(widthsOf(attr(s, 'srcset')), [480, 724]);
});

test('CuffPicture: no alt text, an unknown kind, or a picture that is not 4:5 fails the build', async () => {
  const { render } = await load<Renders>('/src/lib/renders.ts');
  const src = render('gold', 'pro');
  await assert.rejects(picture({ src, kind: 'render', alt: '  ', sizes: '90vw' }), /alt/);
  await assert.rejects(picture({ src, kind: 'sketch', alt: 'A gold Healm Cuff', sizes: '90vw' }), /kind/);
  const square = { ...src, width: 2400, height: 2400 } as ImageMetadata;
  await assert.rejects(picture({ src: square, kind: 'render', alt: 'A gold Healm Cuff', sizes: '90vw' }), /4:5/);
});
