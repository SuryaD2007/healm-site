// A contact sheet of the Scan chapter's face loop and its ring at ten matching times, rendered from the real page
// of a local build (never the live site), and a check of the Reduce Motion version.
//
//   npm run build && node scripts/render-face-loop-sheet.mjs [--media <folder>]
//
// It starts `astro preview` on 127.0.0.1 itself and stops it when it is done. For each time it seeks the face
// video (paused), waits for the ring to settle, and screenshots the circle; the restart is played through the
// loop's end instead of seeked. The times come from the ring's table (FACE_LOOP in src/lib/v3.ts).
//
// --media <folder>: serve <folder>/ai-face.webm and ai-face.mp4 in place of the built ones (a dry run of an encode
// before it is copied into public/media), through Chrome's request interception, so dist/ is left alone.
//
// Writes reports/face-loop/contact-sheet.png, each frame in reports/face-loop/frames/, and the Reduce Motion
// render in reports/face-loop/reduced-motion.png (reports/ is gitignored). Exits 1 if anything fails.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { launch } from './cdp.mjs';
import { FACE_LOOP } from '../src/lib/v3.ts';

const root = new URL('../', import.meta.url).pathname;
const out = `${root}reports/face-loop/`;
mkdirSync(`${out}frames`, { recursive: true });
const arg = (name) => {
  const i = process.argv.indexOf(name);
  return i > 0 ? process.argv[i + 1] : undefined;
};
const media = arg('--media');
const PORT = 4329;
const base = `http://127.0.0.1:${PORT}/healm-site/`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

if (!existsSync(`${root}dist/index.html`)) {
  console.error('No build in dist/: run npm run build first.');
  process.exit(1);
}

// The ten moments, from the ring's own table, so the sheet follows it when the times are measured again.
const [left, up, right, down] = FACE_LOOP.sides;
const through = (s, share = 0.8) => s.from + (s.to - s.from) * share;
const shots = [
  { name: 'Front', t: 0 }, // the loop's first frame, the poster (she blinks just after it)
  { name: 'Left', t: through(left) },
  { name: 'Up', t: through(up) },
  { name: 'Right', t: through(right) },
  { name: 'Center', t: down.from - 0.125 }, // settled at center after her second look left, before down
  { name: 'Down', t: through(down, 0.3) }, // her look down peaks early in the side's second

  { name: 'Back to center: full', t: FACE_LOOP.done },
  { name: 'The pulse', t: FACE_LOOP.done + 0.2 },
  { name: 'The hold', t: (FACE_LOOP.done + FACE_LOOP.pulse + FACE_LOOP.clear) / 2 },
  { name: 'Restart: next loop', t: -1 }, // played through the loop's end
];

// Astro 7 runs the preview server as a background process; `astro preview stop` ends it.
const astro = (...args) => execFileSync(`${root}node_modules/.bin/astro`, args, { cwd: root, stdio: 'ignore' });
astro('preview', '--background', '--host', '127.0.0.1', '--port', String(PORT));
let stopped = false;
const stopPreview = () => {
  if (stopped) return;
  stopped = true;
  try {
    astro('preview', 'stop');
    console.log('Preview server stopped.');
  } catch {}
};
process.on('exit', stopPreview);
// Never hang: a stuck step fails the run (and the exit handler still stops the server).
setTimeout(() => {
  console.error('Timed out after 4 minutes.');
  process.exit(1);
}, 240000).unref();
const step = (what) => console.log(`... ${what}`);

const VIDEO = 'document.querySelector("[data-sc-video]")';
const frames = [];
let failed = false;

async function serveMedia(chrome) {
  if (!media) return;
  await chrome.send('Fetch.enable', { patterns: [{ urlPattern: '*ai-face.webm*' }, { urlPattern: '*ai-face.mp4*' }] });
  chrome.on('Fetch.requestPaused', async ({ requestId, request }) => {
    const name = /ai-face\.(webm|mp4)/.exec(request.url)[0];
    const body = readFileSync(`${media}/${name}`);
    const type = name.endsWith('webm') ? 'video/webm' : 'video/mp4';
    const range = /bytes=(\d+)-(\d*)/.exec(request.headers.Range ?? request.headers.range ?? '');
    const from = range ? Number(range[1]) : 0;
    const to = range && range[2] ? Math.min(Number(range[2]), body.length - 1) : body.length - 1;
    const part = body.subarray(from, to + 1);
    const headers = [
      { name: 'Content-Type', value: type },
      { name: 'Accept-Ranges', value: 'bytes' },
      { name: 'Content-Length', value: String(part.length) },
    ];
    if (range) headers.push({ name: 'Content-Range', value: `bytes ${from}-${to}/${body.length}` });
    await chrome.send('Fetch.fulfillRequest', { requestId, responseCode: range ? 206 : 200, responseHeaders: headers, body: part.toString('base64') }).catch(() => {});
  });
}

// The circle and its ring, with room for the pulse and the glow.
async function circleClip(chrome) {
  const r = await chrome.evaluate(`(() => { const b = document.querySelector('.sc-face-at').getBoundingClientRect();
    return { x: b.x + scrollX, y: b.y + scrollY, width: b.width, height: b.height }; })()`); // page coordinates
  const pad = r.width * 0.05;
  return { x: r.x - pad, y: r.y - pad, width: r.width + 2 * pad, height: r.height + 2 * pad };
}

async function showChapter(chrome) {
  // ?poster (no value): the chapter's plain layout, where the face plays once it is on screen.
  await chrome.goto(`${base}?poster`);
  await chrome.waitFor('document.querySelector(".sc-face-at") && customElements.get("healm-scan-ring")', 30000);
  await chrome.evaluate(`document.querySelector('[data-sc-device]').scrollIntoView({ block: 'center', behavior: 'instant' })`);
  await sleep(1200); // the plain layout's fade in
  await chrome.evaluate(`document.querySelector('[data-sc-device]').scrollIntoView({ block: 'center', behavior: 'instant' })`);
}

try {
  step('waiting for the preview server');
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(base)).ok) break;
    } catch {}
    await sleep(200);
  }

  // ---- The loop: ten moments. ----
  const chrome = await launch({ width: 1280, height: 900, scale: 2 });
  try {
    await serveMedia(chrome);
    step('opening the page');
    await showChapter(chrome);
    step('waiting for the face video to play');
    await chrome.waitFor(`${VIDEO}.readyState >= 3 && !${VIDEO}.paused && !${VIDEO}.hidden`, 30000);
    const duration = await chrome.evaluate(`${VIDEO}.duration`);
    console.log(`The face video plays: ${duration.toFixed(3)} s (the ring's table: ${FACE_LOOP.seconds} s).`);
    // Pause with the page's own button, so the page doesn't start it again.
    await chrome.evaluate(`document.querySelector('[data-sc-video-toggle]').click()`);
    await chrome.waitFor(`${VIDEO}.paused`);

    for (const [i, shot] of shots.entries()) {
      let t;
      if (shot.t >= 0) {
        t = await chrome.evaluate(`(async () => { const v = ${VIDEO};
          const done = new Promise((r) => v.addEventListener('seeked', r, { once: true }));
          v.currentTime = ${shot.t}; await done;
          await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
          return v.currentTime; })()`);
      } else {
        // Play through the loop's end, as a visitor sees it, and stop just after the restart.
        await chrome.evaluate(`(async () => { const v = ${VIDEO};
          const done = new Promise((r) => v.addEventListener('seeked', r, { once: true }));
          v.currentTime = ${FACE_LOOP.seconds - 0.6}; await done; })()`);
        await chrome.evaluate(`document.querySelector('[data-sc-video-toggle]').click()`);
        await chrome.waitFor(`!${VIDEO}.paused`);
        await chrome.waitFor(`${VIDEO}.currentTime > 0.02 && ${VIDEO}.currentTime < 1`, 10000);
        await chrome.evaluate(`document.querySelector('[data-sc-video-toggle]').click()`);
        await chrome.waitFor(`${VIDEO}.paused`);
        t = await chrome.evaluate(`${VIDEO}.currentTime`);
      }
      await sleep(1000); // each new tick's fill spring and glow, the fade, the ring back in
      const state = await chrome.evaluate(`(() => { const r = document.querySelector('.sc-face-ring');
        return { ticks: r.filledCount, transform: r.style.transform, clearing: r.classList.contains('is-clearing') }; })()`);
      const file = `${out}frames/${String(i + 1).padStart(2, '0')}.png`;
      await chrome.screenshot(file, await circleClip(chrome));
      frames.push({ ...shot, t, file, ...state });
      console.log(`${String(i + 1).padStart(2)}  ${t.toFixed(3)} s  ${shot.name.padEnd(22)} ${state.ticks} ticks${state.transform ? `, ${state.transform}` : ''}${state.clearing ? ', fading' : ''}`);
    }

    // ---- The sheet: the ten frames, five a row, each labelled with its time. ----
    const cells = frames
      .map((f) => `<figure><img src="data:image/png;base64,${readFileSync(f.file).toString('base64')}"><figcaption><b>${f.t.toFixed(2)} s</b> ${f.name}<br><span>${f.ticks} of 60 ticks${f.transform ? `, ${f.transform}` : ''}${f.clearing ? ', fading out' : ''}</span></figcaption></figure>`)
      .join('');
    const note = media ? `Stand-in video from ${media.replace(root, '')} (not the face)` : 'public/media/ai-face.*';
    await chrome.send('Fetch.disable').catch(() => {});
    await chrome.evaluate(`(() => { document.open(); document.write(${JSON.stringify(`<!doctype html><style>
      body { margin: 0; background: #0D1F22; color: #F2EDE4; font: 15px -apple-system, system-ui, sans-serif; }
      main { display: grid; grid-template-columns: repeat(5, 240px); gap: 16px; padding: 20px; width: max-content; }
      h1 { grid-column: 1 / -1; margin: 0; font-size: 15px; font-weight: 400; color: #A9B8B5; }
      figure { margin: 0; } img { width: 240px; height: 240px; display: block; }
      figcaption { margin-top: 6px; line-height: 1.35; } b { font-variant-numeric: tabular-nums; } span { color: #A9B8B5; font-size: 13px; }
    </style><main><h1>The face loop and its ring at ten times (FACE_LOOP, ${FACE_LOOP.seconds} s). ${note}.</h1>${cells}</main>`)}); document.close(); })()`);
    await sleep(300);
    const size = await chrome.evaluate(`(() => { const b = document.querySelector('main').getBoundingClientRect(); return { x: 0, y: 0, width: Math.ceil(b.width), height: Math.ceil(b.height) }; })()`);
    await chrome.send('Emulation.setDeviceMetricsOverride', { width: size.width, height: size.height, deviceScaleFactor: 2, mobile: false });
    await chrome.screenshot(`${out}contact-sheet.png`, size);
    console.log(`reports/face-loop/contact-sheet.png  ${size.width * 2} x ${size.height * 2}`);
  } catch (e) {
    failed = true;
    console.error('loop:', e.message, '\n', chrome.logs.join('\n'));
  } finally {
    await chrome.close();
  }

  // ---- Reduce Motion: the front-facing still, the ring drawn full, no video, no pulse. ----
  const calm = await launch({ width: 1280, height: 900, scale: 2, reducedMotion: true, port: 9334 });
  try {
    step('Reduce Motion');
    await showChapter(calm);
    await sleep(1500);
    const r = await calm.evaluate(`(() => { const v = ${VIDEO}; const ring = document.querySelector('.sc-face-ring');
      const arc = ring.querySelectorAll('circle')[1];
      return { reduce: matchMedia('(prefers-reduced-motion: reduce)').matches, videoHidden: v.hidden,
        sourcesLoaded: [...v.querySelectorAll('source')].filter((s) => s.getAttribute('src')).length,
        networkState: v.networkState, currentSrc: v.currentSrc, arc: arc && arc.getAttribute('stroke-dasharray'),
        ticks: ring.querySelectorAll('rect').length, transform: ring.style.transform,
        poster: document.querySelector('[data-sc-face-poster]').currentSrc.split('/').pop(),
        label: document.querySelector('.sc-ai-label').textContent.trim() }; })()`);
    await calm.screenshot(`${out}reduced-motion.png`, await circleClip(calm));
    const ok = r.reduce && r.videoHidden && r.sourcesLoaded === 0 && !r.currentSrc && r.arc === '1.0000 1' && r.ticks === 0 && !r.transform && r.label === 'AI-generated face for demo';
    console.log(`Reduce Motion: ${ok ? 'ok' : 'FAIL'}  ${JSON.stringify(r)}`);
    if (!ok) failed = true;
  } catch (e) {
    failed = true;
    console.error('reduce motion:', e.message, '\n', calm.logs.join('\n'));
  } finally {
    await calm.close();
  }
} finally {
  stopPreview();
}
process.exit(failed ? 1 : 0);
