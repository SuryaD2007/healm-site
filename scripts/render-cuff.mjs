// Renders the Cuff from the live model (src/lib/cuff3d/). No dev server or build needed: Vite serves a small page and
// headless Chrome draws it with software WebGL (scripts/cdp.mjs).
//
// The stills (Task 3): frozen at the live scene's first frame, so the page's first paint is exactly what the 3D then
// draws. Each is 1200 x 1200 (a 600 px stage at 2x) on a clear background, for night and paper alike
// (scripts/render-cuff.html; Astro encodes them in src/components/home/CuffStage.astro).
//   node scripts/render-cuff.mjs           every still in STILLS (src/lib/cuff3d/options.ts) into src/assets/cuff/
//   node scripts/render-cuff.mjs gold      only these keys
//   node scripts/render-cuff.mjs --qa      a check sheet of views, finishes, the cutaway, glows and the display,
//                                          into reports/cuff-qa/ (gitignored), for looking at, not for the site
//
// The studio renders (Task 16; npm run renders): the Cuff shot like a brand shoot (scripts/render-studio.html), 2400 x
// 3000 (4:5, a 1200 x 1500 frame at 2x) on the night ground, every one in RENDERS (src/lib/renders.ts), into
// src/assets/cuff/renders/. Each takes a few minutes: software WebGL draws every frame many times over for the depth of
// field and the clean edges.
//   node scripts/render-cuff.mjs --renders                 all fifteen
//   node scripts/render-cuff.mjs --renders gold-pro black  only the files whose names hold one of these
//   ... --samples=64                                       lens samples (default 128 from the front, 192 close up)
//   ... --preview                                          a quick small look into reports/cuff-renders/ instead
//   ... --set=elev=28&aperture=4                           look-development overrides for the studio page
//   ... --sheet                                            also a contact sheet, reports/cuff-renders/sheet.png
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { createServer } from 'vite';
import { launch } from './cdp.mjs';
import { STILLS } from '../src/lib/cuff3d/options.ts';
import { RENDERS, RENDER_DIR } from '../src/lib/renders.ts';

const root = fileURLToPath(new URL('..', import.meta.url));
const args = process.argv.slice(2);
const flag = (name) => args.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const qa = args.includes('--qa');
const studio = args.includes('--renders');
const preview = args.includes('--preview');
const only = args.filter((a) => !a.startsWith('--'));

const server = await createServer({
  configFile: false,
  root,
  appType: 'mpa',
  logLevel: 'error',
  resolve: { alias: { '@': `${root}src` } },
  server: { host: '127.0.0.1', port: 5199, strictPort: false },
  optimizeDeps: { entries: ['scripts/render-cuff.html', 'scripts/render-studio.html'] },
});
await server.listen();
const base = server.resolvedUrls.local[0];

try {
  if (studio) await renders();
  else await stills();
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
} finally {
  await server.close();
}

async function stills() {
  /** [file, query] pairs. With --qa, other arguments keep only the sheet's names that contain one of them. */
  const jobs = qa
    ? /** @type {[string, string][]} */ ([
        ...['gold', 'silver', 'black'].map((f) => [`front-${f}`, `finish=${f}&size=pro&view=front`]),
        ...['slim', 'max'].map((s) => [`front-gold-${s}`, `finish=gold&size=${s}&view=front`]),
        ['inside-silver', 'finish=silver&size=pro&view=inside'],
        ['charging-black', 'finish=black&size=pro&view=charging'],
        ...[0.2, 0.45, 0.7, 1].map((t) => [`open-${t}`, `finish=silver&size=pro&view=front&open=${t}`]),
        ['open-1-slim', 'finish=gold&size=slim&view=front&open=1'],
        ['glow-sensor-temp', 'finish=gold&size=pro&view=front&highlight=sensor,temp'],
        ['glow-coil-battery', 'finish=black&size=pro&view=front&highlight=coil,battery'],
        ['glow-inside-sensor', 'finish=gold&size=pro&view=inside&highlight=sensor'],
        ...['time', 'alert', 'heart'].map((d) => [`display-${d}`, `finish=black&size=pro&view=front&display=${d}`]),
      ]).filter(([name]) => !only.length || only.some((o) => name.includes(o)))
    : STILLS.filter((s) => !only.length || only.includes(s.key)).map((s) => [
        `still-${s.key}`,
        `finish=${s.finish}&size=${s.size}&view=${s.view}${'open' in s ? `&open=${s.open}` : ''}`,
      ]);
  const out = qa ? `${root}reports/cuff-qa/` : `${root}src/assets/cuff/`;
  mkdirSync(out, { recursive: true });

  const SIZE = 600;
  const chrome = await launch({ width: SIZE, height: SIZE, scale: 2 });
  try {
    await chrome.send('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } });
    for (const [name, query] of jobs) {
      await chrome.goto(`${base}scripts/render-cuff.html?${query}`);
      await chrome.waitFor('/^cuff-(ready|failed)/.test(document.title)', 120000);
      const title = await chrome.evaluate('document.title');
      if (title !== 'cuff-ready') throw new Error(`${name}: ${title}\n${chrome.logs.join('\n')}`);
      const shot = await chrome.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
      // Chrome's PNG, losslessly squeezed.
      const png = await sharp(Buffer.from(shot.data, 'base64')).png({ compressionLevel: 9, adaptiveFiltering: true }).toBuffer();
      writeFileSync(`${out}${name}.png`, png);
      const webp = await sharp(png).webp({ quality: 80 }).toBuffer();
      console.log(`${name}.png  ${(png.length / 1024).toFixed(0)} KB png, ${(webp.length / 1024).toFixed(1)} KB as WebP`);
    }
  } finally {
    await chrome.close();
  }
}

async function renders() {
  const jobs = RENDERS.filter((r) => !only.length || only.some((o) => r.file.includes(o)));
  if (!jobs.length) throw new Error(`no render matches ${only.join(', ')}`);
  const out = preview ? `${root}reports/cuff-renders/` : `${root}${RENDER_DIR}/`;
  mkdirSync(out, { recursive: true });
  // Lens samples: the close-ups' deeper soft focus needs more to stay smooth.
  const samplesFor = (r) => Number(flag('samples') ?? (preview ? 16 : r.shot === 'front' ? 128 : 192));
  // A preview prefilters the studio's light at a quarter of the size: the slowest step in software WebGL.
  const extra = `${preview ? '&env=256' : ''}${flag('set') ? `&${flag('set')}` : ''}`;
  // The frame: 1200 x 1500 at 2x is 2400 x 3000. A preview draws a quarter as wide, once.
  const [width, height, scale] = preview ? [480, 600, 1] : [1200, 1500, 2];
  const chrome = await launch({ width, height, scale });
  const made = [];
  try {
    for (const r of jobs) {
      const started = Date.now();
      await chrome.goto(`${base}scripts/render-studio.html?finish=${r.finish}&size=${r.size}&shot=${r.shot}&samples=${samplesFor(r)}${extra}`);
      await chrome.waitFor('/^studio-(ready|failed)/.test(document.title)', 60 * 60 * 1000);
      const title = await chrome.evaluate('document.title');
      if (title !== 'studio-ready') throw new Error(`${r.file}: ${title}\n${chrome.logs.join('\n')}`);
      const url = await chrome.evaluate('window.__png');
      // The canvas's own pixels (no screenshot, so nothing between the frame and the file), losslessly squeezed.
      const png = await sharp(Buffer.from(url.slice(url.indexOf(',') + 1), 'base64'))
        .removeAlpha()
        .png({ compressionLevel: 9, adaptiveFiltering: true })
        .toBuffer();
      // A preview can carry a tag, so look-development variants sit side by side.
      const name = preview && flag('tag') ? r.file.replace('.png', `-${flag('tag')}.png`) : r.file;
      writeFileSync(`${out}${name}`, png);
      made.push(`${out}${name}`);
      if (args.includes('--times')) console.log(chrome.logs.splice(0).join('\n'));
      const meta = await sharp(png).metadata();
      const webp = await sharp(png).resize({ width: 1600, withoutEnlargement: true }).webp({ quality: 80 }).toBuffer();
      console.log(
        `${name}  ${meta.width} x ${meta.height}  ${(png.length / 1024).toFixed(0)} KB png, ` +
          `${(webp.length / 1024).toFixed(1)} KB as WebP at 1600  (${((Date.now() - started) / 1000).toFixed(0)} s)`,
      );
    }
  } finally {
    await chrome.close();
  }
  if (args.includes('--sheet')) await contactSheet(made);
}

/** Every render side by side, small, for looking over the set. */
async function contactSheet(files) {
  const w = 360;
  const h = 450;
  const cols = Math.min(files.length, 6);
  const rows = Math.ceil(files.length / cols);
  const tiles = await Promise.all(files.map((f) => sharp(f).resize(w, h).toBuffer()));
  const sheet = sharp({ create: { width: cols * w, height: rows * h, channels: 3, background: '#0d1f22' } }).composite(
    tiles.map((input, i) => ({ input, left: (i % cols) * w, top: Math.floor(i / cols) * h })),
  );
  mkdirSync(`${root}reports/cuff-renders/`, { recursive: true });
  await sheet.png().toFile(`${root}reports/cuff-renders/sheet.png`);
  console.log('reports/cuff-renders/sheet.png');
}
