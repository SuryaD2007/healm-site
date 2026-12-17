// Renders the Cuff's still images from the live model (src/lib/cuff3d/), frozen at the live scene's first frame, so
// the page's first paint is exactly what the 3D then draws. No dev server or build needed: Vite serves a small page
// (scripts/render-cuff.html) and headless Chrome draws it with software WebGL (scripts/cdp.mjs).
//
//   node scripts/render-cuff.mjs           every still in STILLS (src/lib/cuff3d/options.ts) into src/assets/cuff/
//   node scripts/render-cuff.mjs gold      only these keys
//   node scripts/render-cuff.mjs --qa      a check sheet of views, finishes, the cutaway, glows and the display,
//                                          into reports/cuff-qa/ (gitignored), for looking at, not for the site
//
// Each still is 1200 x 1200 (a 600 px stage at 2x) on a clear background, so it sits on the night hero and on paper
// alike. Astro encodes it to AVIF and WebP at build time (src/components/home/CuffStage.astro).
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { createServer } from 'vite';
import { launch } from './cdp.mjs';
import { STILLS } from '../src/lib/cuff3d/options.ts';

const root = fileURLToPath(new URL('..', import.meta.url));
const args = process.argv.slice(2);
const qa = args.includes('--qa');
const only = args.filter((a) => !a.startsWith('--'));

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

const server = await createServer({
  configFile: false,
  root,
  appType: 'mpa',
  logLevel: 'error',
  resolve: { alias: { '@': `${root}src` } },
  server: { host: '127.0.0.1', port: 5199, strictPort: false },
  optimizeDeps: { entries: ['scripts/render-cuff.html'] },
});
await server.listen();
const base = server.resolvedUrls.local[0];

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
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
} finally {
  await chrome.close();
  await server.close();
}
