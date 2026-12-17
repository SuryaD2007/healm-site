// The Cuff's image notes (homepage v4, Task 13; the owner, December 14, 2026: "No stock photos. Every image of the
// Cuff gets a small 'Concept design' note."). Rules in src/lib/cuff-images.ts, run by scripts/check-cuff-images.mjs
// after every npm run build (postbuild) and at the end of npm test, where the page rules wait for a fresh build:
//   (a) note:   every figure[data-cuff-image] has a visible figcaption with "Concept design"; a photo's also says
//               "AI-generated image" (the people in the photos are AI-generated, not customers).
//   (b) figure: every <img> or <picture> whose file is under src/assets/home/photos/ or src/assets/cuff/ sits in such
//               a figure, and a photo sits in a photo figure, so it carries the AI note.
//   (c) source: every file under those folders is in IMAGE_SOURCES, as a crop of one of the three research photos
//               or a render of the model.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  checkFigures,
  checkNotes,
  checkSources,
  CUFF_NOTES,
  GUARDED,
  guardedFiles,
  IMAGE_SOURCES,
  MODEL,
  RESEARCH_PHOTOS,
  type ImageSource,
} from '../src/lib/cuff-images.ts';
import { STILLS } from '../src/lib/cuff3d/options.ts';

const root = fileURLToPath(new URL('../', import.meta.url));
const page = (body: string) => `<html><body><main>${body}</main></body></html>`;

// --- (a) The note ---------------------------------------------------------------------------------------------------

const render = (caption: string, extra = '') =>
  `<figure data-cuff-image data-kind="render"${extra}><img src="/healm-site/_astro/slim-gold.Ab12Cd34_Z1x2y3.webp" alt="The Healm Cuff, Slim width, in gold">${caption}</figure>`;
const photo = (caption: string) =>
  `<figure data-cuff-image data-kind="photo"><picture><source type="image/avif" srcset="/healm-site/_astro/gold-pro.Ab12Cd34_Z1x2y3.avif 480w"><img src="/healm-site/_astro/gold-pro.Ab12Cd34_Q9w8e7.png" alt="A gold Healm Cuff, Pro width, on a wrist holding an iced coffee"></picture>${caption}</figure>`;

test('note: a render with "Concept design" and a photo with "Concept design. AI-generated image." pass', () => {
  assert.deepEqual(checkNotes(page(render('<figcaption class="home-note">Concept design</figcaption>'))), []);
  assert.deepEqual(checkNotes(page(photo('<figcaption>Concept design. AI-generated image.</figcaption>'))), []);
  assert.deepEqual(checkNotes(page(photo('<figcaption>Gold, Pro width. <span>Concept design.</span> <em>AI-generated image.</em></figcaption>'))), []);
  assert.deepEqual(checkNotes(page('<p>No figures here.</p>')), []);
});

// CuffPicture.astro (Task 16) writes CUFF_NOTES[kind] as the whole figcaption: the rule must take each as it is.
test('note: each of CUFF_NOTES passes as the whole caption for its kind, and a render\'s note is not enough for a photo', () => {
  assert.deepEqual(CUFF_NOTES, { render: 'Concept design', photo: 'Concept design. AI-generated image.' });
  assert.deepEqual(checkNotes(page(render(`<figcaption class="cuff-picture-note">${CUFF_NOTES.render}</figcaption>`))), []);
  assert.deepEqual(checkNotes(page(photo(`<figcaption class="cuff-picture-note">${CUFF_NOTES.photo}</figcaption>`))), []);
  assert.equal(checkNotes(page(photo(`<figcaption>${CUFF_NOTES.render}</figcaption>`))).length, 1);
});

test('note: a figure with no figcaption, or a caption without "Concept design", fails', () => {
  for (const html of [
    render(''),
    render('<figcaption>Gold, Slim width.</figcaption>'),
    render('<p>Concept design</p>'),
    render('<figcaption>Renders are concept designs.</figcaption>'),
    photo('<figcaption>AI-generated image.</figcaption>'),
  ]) {
    const problems = checkNotes(page(html));
    assert.equal(problems.length, 1, html);
    assert.equal(problems[0]!.rule, 'note');
    assert.match(problems[0]!.snippet, /Concept design/);
  }
});

test('note: a photo without "AI-generated image" fails; a render does not need it', () => {
  const problems = checkNotes(page(photo('<figcaption>Concept design</figcaption>')));
  assert.equal(problems.length, 1);
  assert.match(problems[0]!.snippet, /AI-generated image/);
  assert.match(problems[0]!.snippet, /gold-pro/, 'names the image it is about');
  assert.deepEqual(checkNotes(page(render('<figcaption>Concept design</figcaption>'))), []);
});

test('note: a caption people cannot see does not count', () => {
  for (const caption of [
    '<figcaption class="sr-only">Concept design</figcaption>',
    '<figcaption hidden>Concept design</figcaption>',
    '<figcaption aria-hidden="true">Concept design</figcaption>',
    '<figcaption><span class="visually-hidden">Concept design</span></figcaption>',
    '<figcaption aria-label="Concept design"></figcaption>',
  ]) {
    assert.equal(checkNotes(page(render(caption))).length, 1, caption);
  }
  assert.equal(checkNotes(page(render('<figcaption>Concept design</figcaption>', ' aria-hidden="true"'))).length, 1, 'a hidden figure');
});

test('note: the kind is photo or render', () => {
  const caption = '<figcaption>Concept design. AI-generated image.</figcaption>';
  for (const open of ['<figure data-cuff-image>', '<figure data-cuff-image data-kind="sketch">']) {
    const problems = checkNotes(page(`${open}<img src="a.webp" alt="">${caption}</figure>`));
    assert.equal(problems.length, 1, open);
    assert.match(problems[0]!.snippet, /data-kind/);
  }
});

test('note: a nested figure\'s caption belongs to it, not to the figure around it', () => {
  const inner = '<figure><img src="b.webp" alt=""><figcaption>Concept design. AI-generated image.</figcaption></figure>';
  const outer = `<figure data-cuff-image data-kind="photo"><img src="a.webp" alt="">${inner}</figure>`;
  assert.equal(checkNotes(page(outer)).length, 1);
});

test('note: a figure in a script, a template or a comment is not on the page', () => {
  const bad = render('');
  assert.deepEqual(checkNotes(page(`<!-- ${bad} --><script>const s = '${bad}';</script><template>${bad}</template>`)), []);
});

// --- (b) The figure -------------------------------------------------------------------------------------------------

const files = ['src/assets/home/photos/gold-pro.png', 'src/assets/cuff/renders/slim-gold.png', 'src/assets/cuff/still-gold.png'];
const sources: Record<string, ImageSource> = {
  'src/assets/home/photos/gold-pro.png': { kind: 'photo', from: 'research/cuff-3d/images/cuff-gold-trio.png', by: 'scripts/crop-photos.mjs' },
  'src/assets/cuff/renders/slim-gold.png': { kind: 'render', from: MODEL, by: 'scripts/render-cuff.mjs --renders' },
  'src/assets/cuff/still-gold.png': { kind: 'render', from: MODEL, by: 'scripts/render-cuff.mjs' },
};

test('figure: Cuff images inside their noted figures pass', () => {
  const html = page(
    render('<figcaption>Concept design</figcaption>') + photo('<figcaption>Concept design. AI-generated image.</figcaption>'),
  );
  assert.deepEqual(checkFigures(html, files, sources), []);
});

test('figure: a Cuff image outside a figure[data-cuff-image] fails, by its img or its picture\'s source', () => {
  for (const html of [
    '<img src="/healm-site/_astro/slim-gold.Ab12Cd34_Z1x2y3.webp" alt="">',
    '<img src="/healm-site/_astro/still-gold.Ab12Cd34.png" alt="">',
    '<img src="x.png" srcset="/healm-site/_astro/still-gold.Ab12Cd34_Z1x2y3.webp 480w, /healm-site/_astro/still-gold.Ab12Cd34_Z1x2y4.webp 768w" alt="">',
    '<picture><source srcset="/healm-site/_astro/gold-pro.Ab12Cd34_Z1x2y3.avif 480w"><img src="other.png" alt=""></picture>',
    '<figure><img src="/healm-site/_astro/gold-pro.Ab12Cd34_Z1x2y3.webp" alt=""><figcaption>Concept design. AI-generated image.</figcaption></figure>',
    '<div data-cuff-image><img src="/healm-site/_astro/gold-pro.Ab12Cd34_Z1x2y3.webp" alt=""></div>',
    // While the dev server runs, Astro serves the source file by its path.
    '<img src="/healm-site/_image?href=%2Fhealm-site%2F%40fs%2FUsers%2Fx%2Fsite%2Fsrc%2Fassets%2Fcuff%2Fstill-gold.png%3ForigWidth%3D2400&w=480" alt="">',
  ]) {
    const problems = checkFigures(page(html), files, sources);
    assert.equal(problems.length, 1, html);
    assert.equal(problems[0]!.rule, 'figure');
  }
});

test('figure: a photo in a render figure fails, so it never loses its AI note', () => {
  const html = page(
    '<figure data-cuff-image data-kind="render"><img src="/healm-site/_astro/gold-pro.Ab12Cd34_Z1x2y3.webp" alt=""><figcaption>Concept design</figcaption></figure>',
  );
  const problems = checkFigures(html, files, sources);
  assert.equal(problems.length, 1);
  assert.match(problems[0]!.snippet, /photo/);
});

// Task 16's renders are renders/<finish>-<size>.png and Task 15's photo crops home/photos/<finish>-<size>.png: one
// built name, gold-pro.<hash>.webp, can be either. Such an image still needs its noted figure, of either kind; a name
// only a photo has still needs a photo figure (the test above).
test('figure: a built name that a render and a photo share needs a noted figure of either kind', () => {
  const both = [...files, 'src/assets/cuff/renders/gold-pro.png'];
  const shared = {
    ...sources,
    'src/assets/cuff/renders/gold-pro.png': { kind: 'render', from: MODEL, by: 'scripts/render-cuff.mjs --renders' } as ImageSource,
  };
  const img = '<img src="/healm-site/_astro/gold-pro.Ab12Cd34_Z1x2y3.webp" alt="">';
  for (const kind of ['render', 'photo']) {
    const html = page(`<figure data-cuff-image data-kind="${kind}">${img}<figcaption>${CUFF_NOTES[kind as 'render' | 'photo']}</figcaption></figure>`);
    assert.deepEqual(checkFigures(html, both, shared), [], kind);
  }
  assert.equal(checkFigures(page(img), both, shared).length, 1, 'still needs a figure');
});

test('figure: other images, and names that only start like a Cuff file, need no figure', () => {
  const html = page(
    '<img src="/healm-site/_astro/today.Ab12Cd34_Z1x2y3.webp" alt="">' +
      '<img src="/healm-site/_astro/gold-pro-old.Ab12Cd34_Z1x2y3.webp" alt="">' +
      '<img src="/healm-site/_astro/x-gold-pro.Ab12Cd34_Z1x2y3.webp" alt="">' +
      '<img src="/healm-site/_astro/gold.Ab12Cd34_Z1x2y3.webp" alt="">',
  );
  assert.deepEqual(checkFigures(html, files, sources), []);
});

test('figure: a Cuff image in a script or comment is not on the page', () => {
  const img = '<img src="/healm-site/_astro/still-gold.Ab12Cd34.png" alt="">';
  assert.deepEqual(checkFigures(page(`<!-- ${img} --><script>const s = '${img}';</script>`), files, sources), []);
});

// --- (c) The source -------------------------------------------------------------------------------------------------

test('source: every listed file passes', () => {
  assert.deepEqual(checkSources(files, sources), []);
});

test('source: an unlisted file fails', () => {
  const problems = checkSources([...files, 'src/assets/cuff/stock-wrist.jpg'], sources);
  assert.equal(problems.length, 1);
  assert.equal(problems[0]!.rule, 'source');
  assert.match(problems[0]!.snippet, /src\/assets\/cuff\/stock-wrist\.jpg/);
});

test('source: a source that is neither a research photo nor the model fails (no stock photos)', () => {
  for (const source of [
    { kind: 'photo', from: 'stock/wrist-1234.jpg', by: 'a download' },
    { kind: 'render', from: 'research/cuff-3d/images/cuff-gold-trio.png', by: 'scripts/render-cuff.mjs' },
    { kind: 'drawing', from: MODEL, by: 'scripts/render-cuff.mjs' },
  ]) {
    const problems = checkSources(files, { ...sources, 'src/assets/cuff/still-gold.png': source as unknown as ImageSource });
    assert.equal(problems.length, 1, JSON.stringify(source));
    assert.match(problems[0]!.snippet, /still-gold/);
  }
});

test('source: an entry outside the two folders fails', () => {
  const problems = checkSources(files, { ...sources, 'src/assets/day/today.png': { kind: 'render', from: MODEL, by: 'scripts/render-cuff.mjs' } });
  assert.equal(problems.length, 1);
  assert.match(problems[0]!.snippet, /src\/assets\/day\/today\.png/);
});

// --- The real repo --------------------------------------------------------------------------------------------------

test('the three research photos and the model path are what the sources name', () => {
  assert.deepEqual([...RESEARCH_PHOTOS], [
    'research/cuff-3d/images/cuff-gold-trio.png',
    'research/cuff-3d/images/cuff-silver-trio.png',
    'research/cuff-3d/images/cuff-black-trio.png',
  ]);
  for (const p of RESEARCH_PHOTOS) assert.ok(existsSync(join(root, p)), `${p} is missing`);
  assert.equal(MODEL, 'src/lib/cuff3d/model.ts');
  assert.deepEqual([...GUARDED], ['src/assets/home/photos/', 'src/assets/cuff/']);
});

test('guardedFiles lists every file under the two folders, and nothing else', () => {
  const expected = GUARDED.flatMap((dir) =>
    existsSync(join(root, dir))
      ? readdirSync(join(root, dir), { recursive: true, withFileTypes: true })
          .filter((e) => e.isFile() && !e.name.startsWith('.'))
          .map((e) => relative(root, join(e.parentPath, e.name)).split(sep).join('/'))
      : [],
  ).sort();
  assert.deepEqual(guardedFiles(root), expected);
});

test('every Cuff image in the repo is listed in IMAGE_SOURCES', () => {
  assert.deepEqual(checkSources(guardedFiles(root), IMAGE_SOURCES), []);
});

// Task 3's stills are rendered from the model by scripts/render-cuff.mjs, one per entry in STILLS: a still added
// there is listed as a model render with no second edit, and a file in src/assets/cuff/ that no still names is not.
test('every still in STILLS (src/lib/cuff3d/options.ts) is listed as a render of the model', () => {
  for (const { key } of STILLS) {
    const source = IMAGE_SOURCES[`src/assets/cuff/still-${key}.png`];
    assert.equal(source?.kind, 'render', `still-${key}.png`);
    assert.equal(source?.from, MODEL, `still-${key}.png`);
  }
  assert.equal(IMAGE_SOURCES['src/assets/cuff/still-unknown.png'], undefined);
});

// --- The script -----------------------------------------------------------------------------------------------------
// .github/workflows/deploy.yml runs npm test on a fresh checkout before npm run build, so with no build the script
// runs the source rule and skips the page rules; it reads the page rules only from a build newer than src/ and
// docs/COPY.md, so it never judges a leftover page. CHECK_CUFF_IMAGES_ROOT points it at a stand-in repo.

const script = fileURLToPath(new URL('../scripts/check-cuff-images.mjs', import.meta.url));

function runCheck(at: string): { code: number; out: string } {
  try {
    const out = execFileSync(process.execPath, [script], {
      env: { ...process.env, CHECK_CUFF_IMAGES_ROOT: at },
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    return { code: 0, out };
  } catch (e) {
    const failed = e as { status: number | null; stdout: string; stderr: string };
    return { code: failed.status ?? -1, out: `${failed.stdout}${failed.stderr}` };
  }
}

/** A stand-in repo in a temporary folder: `files` maps paths from its root to their contents. Removed after the test. */
function standIn(t: { after: (fn: () => void) => void }, files: Record<string, string>): string {
  const at = mkdtempSync(join(tmpdir(), 'healm-cuff-images-'));
  t.after(() => rmSync(at, { recursive: true, force: true }));
  for (const [path, body] of Object.entries(files)) {
    mkdirSync(join(at, path, '..'), { recursive: true });
    writeFileSync(join(at, path), body);
  }
  return at;
}

const unnoted = page('<figure data-cuff-image data-kind="photo"><img src="a.webp" alt=""><figcaption>Concept design</figcaption></figure>');

test('script: with no build it skips the page rules and passes, as on a fresh checkout', (t) => {
  const { code, out } = runCheck(standIn(t, { 'src/pages/index.astro': '<p>Hi</p>', 'docs/COPY.md': '# Words\n' }));
  assert.equal(code, 0, out);
  assert.match(out, /check-cuff-images: skipped page rules: no build newer than the sources \(run npm run build\)/);
});

test('script: with no build it still fails an unlisted Cuff image', (t) => {
  const { code, out } = runCheck(standIn(t, { 'src/assets/cuff/stock-wrist.jpg': 'jpeg', 'docs/COPY.md': '# Words\n' }));
  assert.equal(code, 1, out);
  assert.match(out, /src\/assets\/cuff\/stock-wrist\.jpg is not in IMAGE_SOURCES/);
});

test('script: it judges the pages of a build newer than the sources, and skips an older one', (t) => {
  const at = standIn(t, { 'src/pages/index.astro': '<p>Hi</p>', 'docs/COPY.md': '# Words\n', 'dist/index.html': unnoted });
  const sources = new Date('2026-12-17T10:00:00Z');
  for (const p of ['src/pages/index.astro', 'docs/COPY.md']) utimesSync(join(at, p), sources, sources);

  const later = new Date('2026-12-17T11:00:00Z');
  utimesSync(join(at, 'dist/index.html'), later, later);
  const fresh = runCheck(at);
  assert.equal(fresh.code, 1, fresh.out);
  assert.match(fresh.out, /index\.html: note: .*AI-generated image/);

  const earlier = new Date('2026-12-17T09:00:00Z');
  utimesSync(join(at, 'dist/index.html'), earlier, earlier);
  const stale = runCheck(at);
  assert.equal(stale.code, 0, stale.out);
  assert.match(stale.out, /skipped page rules/);
});
