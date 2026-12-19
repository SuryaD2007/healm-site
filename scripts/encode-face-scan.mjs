// The face scan demo's video (homepage v4, Task 20), from the owner's AI-generated clip research/cuff-3d/face-circle.mp4
// (10 s, 720 x 1280, 24 fps, 240 frames, H.264 with an AAC track). Run from the repo, with ffmpeg and ffprobe:
//
//   node scripts/encode-face-scan.mjs             writes the three files below (about 3 minutes)
//   node scripts/encode-face-scan.mjs --measure   exports every frame of the encoded MP4 into reports/face-scan-frames/
//                                                 (git-ignored), with numbered contact sheets and a motion log
//
//   public/media/ai-face-scan.webm            VP9, under 1.0 MB
//   public/media/ai-face-scan.mp4             H.264 (+faststart), under 1.6 MB
//   src/assets/home/ai-face-scan-poster.png   the first frame (the page makes AVIF and WebP from it with getImage)
//
// Both videos are 720 x 1280, 24 fps, 10 s, with no sound (-an) and no metadata, and keep the source's color tags, so
// the poster (converted with the same tags) and the playing video match. The names start with "ai-face" on purpose:
// the words check (AI_FACE_FILE in src/lib/words.ts) finds any page showing them and requires the label
// "AI-generated face for demo" there.
//
// The loop: if the last frame doesn't meet the first (the step from last to first is bigger than any step in the
// last second), the last 10 frames (0.4 s) cross-fade into the first frame, 1/11 more each frame, so the step back
// to frame 0 is as small as the rest. The timeline is not shifted: TIMING in src/lib/face-scan.ts is measured on
// the encoded file, and if the source changes, run --measure and measure it again.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FACE_SCAN_VIDEO } from '../src/lib/face-scan.ts';

const root = new URL('../', import.meta.url).pathname;
const SOURCE = join(root, 'research/cuff-3d/face-circle.mp4');
const WEBM = join(root, 'public', FACE_SCAN_VIDEO.webm);
const MP4 = join(root, 'public', FACE_SCAN_VIDEO.mp4);
const POSTER = join(root, FACE_SCAN_VIDEO.poster);
const FRAMES_DIR = join(root, 'reports/face-scan-frames');

const SIZE = { width: FACE_SCAN_VIDEO.width, height: FACE_SCAN_VIDEO.height };
const FPS = FACE_SCAN_VIDEO.fps;
/** Size limits in bytes (Task 20: WebM under 1.0 MB, MP4 under 1.6 MB), and the share of each the encode aims under. */
const LIMIT = FACE_SCAN_VIDEO.limits;
const HEADROOM = 0.95;
/** The cross-fade into the first frame: the last 10 frames, about 0.4 s. */
const FADE_FRAMES = 10;
/**
 * Starting quality, chosen on this clip (December 17, 2026, against the lossless master): H.264 CRF 21 is about
 * 1.47 MB at VMAF 95.5, VP9 CRF 30 about 0.82 MB at VMAF 94.0. If a file lands over its limit, the CRF goes up by one.
 */
const CRF = { mp4: 21, webm: 32, max: 40 };
/**
 * The WebM is what the home page loads (main's page-weight budget, scripts/page-weight.budget.json: its media bucket is
 * 630,784 bytes for the poster, about 20 KB, plus the first video source), so it aims under 590,000 bytes, not just
 * under its 1.0 MB limit. The video shows in a circle about 180 px wide, so VP9 at CRF 32 and up still looks clean.
 */
const WEBM_PAGE_TARGET = 590_000;
/** The head and shoulders, for the contact sheets: 460 x 620 from (130, 80) of the 720 x 1280 frame. */
const HEAD = { w: 460, h: 620, x: 130, y: 80 };

function run(cmd, args, { quiet = false } = {}) {
  const r = spawnSync(cmd, args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (r.error) throw new Error(`${cmd} could not run (${r.error.code}): install it with Homebrew (brew install ffmpeg)`);
  if (r.status !== 0) throw new Error(`${cmd} ${args.join(' ')}\n${r.stderr}`);
  if (!quiet && r.stderr.trim()) process.stderr.write(r.stderr);
  return r.stdout;
}
const ffmpeg = (args) => run('ffmpeg', ['-hide_banner', '-v', 'error', '-y', ...args]);

function probe(file) {
  const out = run('ffprobe', [
    '-v', 'error', '-count_frames',
    '-show_entries', 'stream=codec_type,codec_name,width,height,r_frame_rate,nb_read_frames,color_range,color_space,color_transfer,color_primaries:format=duration',
    '-of', 'json', file,
  ]);
  const json = JSON.parse(out);
  const video = json.streams.find((s) => s.codec_type === 'video');
  const audio = json.streams.filter((s) => s.codec_type === 'audio');
  return { video, audio, frames: Number(video.nb_read_frames), duration: Number(json.format.duration) };
}

/** SSIM ("All") of each pair: frames [aFrom, aTo) of `a` against frames [bFrom, ...) of `b`, in a temp stats file. */
function ssim(work, a, [aFrom, aTo], b, bFrom) {
  const stats = join(work, `ssim-${aFrom}-${bFrom}.log`);
  const pick = (from, to) => `trim=start_frame=${from}${to === undefined ? '' : `:end_frame=${to}`},settb=1/${FPS},setpts=N`;
  ffmpeg([
    '-i', a, '-i', b,
    '-filter_complex', `[0:v]${pick(aFrom, aTo)}[a];[1:v]${pick(bFrom, bFrom + (aTo - aFrom))}[b];[a][b]ssim=stats_file=${stats}`,
    '-f', 'null', '-',
  ]);
  return readFileSync(stats, 'utf8').trim().split('\n').map((line) => Number(/All:([\d.]+)/.exec(line)[1]));
}

/** The step from the last frame back to the first, against the steps between frames in the last second. */
function seam(work, file, frames) {
  const last = frames - 1;
  const tail = ssim(work, file, [last - FPS + 1, last + 1], file, last - FPS);
  const [wrap] = ssim(work, file, [last, last + 1], file, 0);
  return { wrap, tailMin: Math.min(...tail), tailMedian: tail.sort((x, y) => x - y)[tail.length >> 1] };
}

const colorArgs = (v) => [
  '-color_range', v.color_range ?? 'tv',
  ...(v.color_space ? ['-colorspace', v.color_space] : []),
  ...(v.color_primaries ? ['-color_primaries', v.color_primaries] : []),
  ...(v.color_transfer ? ['-color_trc', v.color_transfer] : []),
];

/** Encodes with `encode(crf, out)` from CRF `start` up, until the file is under its limit (with headroom). */
function underLimit(label, limit, start, encode, out) {
  for (let crf = start; crf <= CRF.max; crf++) {
    encode(crf, out);
    const size = statSync(out).size;
    console.log(`  ${label} CRF ${crf}: ${size} bytes (limit ${limit})`);
    if (size < limit * HEADROOM) return { crf, size };
  }
  throw new Error(`${label} stays over ${limit * HEADROOM} bytes even at CRF ${CRF.max}`);
}

function encodeAll() {
  if (!existsSync(SOURCE)) throw new Error(`${SOURCE} is missing`);
  const src = probe(SOURCE);
  const v = src.video;
  if (v.width !== SIZE.width || v.height !== SIZE.height || v.r_frame_rate !== `${FPS}/1`) {
    throw new Error(`the source is ${v.width}x${v.height} at ${v.r_frame_rate}, not ${SIZE.width}x${SIZE.height} at ${FPS} fps`);
  }
  console.log(`source: ${v.width}x${v.height}, ${src.frames} frames, ${src.duration} s, ${src.audio.length} sound track(s)`);

  const work = mkdtempSync(join(tmpdir(), 'healm-face-scan-'));
  try {
    const s = seam(work, SOURCE, src.frames);
    const fade = s.wrap < s.tailMin;
    console.log(
      `seam: last to first SSIM ${s.wrap.toFixed(4)}, steps in the last second ${s.tailMin.toFixed(4)} to ` +
        `${s.tailMedian.toFixed(4)} (median): ${fade ? `cross-fading the last ${FADE_FRAMES} frames into the first` : 'seamless, no fade'}`,
    );

    // The lossless master: the source's frames, its last FADE_FRAMES mixed into a still of its first frame, so
    // frame (last - FADE_FRAMES + 1 + k) is (k + 1) / (FADE_FRAMES + 1) the first frame and the loop's wrap is the
    // last 1/11. xfade mixes "fully the clip" at its offset to "fully the still" one duration later.
    const master = join(work, 'master.mp4');
    const d = (FADE_FRAMES + 1) / FPS;
    const offset = src.frames / FPS - d;
    const graph = fade
      ? `[0:v]settb=1/${FPS},setpts=N,split[a][b];[b]trim=end_frame=1,loop=loop=${FADE_FRAMES}:size=1:start=0,setpts=N[still];` +
        `[a][still]xfade=transition=fade:duration=${d.toFixed(6)}:offset=${offset.toFixed(6)},format=yuv420p[v]`
      : `[0:v]settb=1/${FPS},setpts=N,format=yuv420p[v]`;
    ffmpeg(['-i', SOURCE, '-filter_complex', graph, '-map', '[v]', '-an', '-map_metadata', '-1', '-c:v', 'libx264', '-qp', '0', '-preset', 'veryfast', ...colorArgs(v), master]);
    const m = probe(master);
    if (m.frames !== src.frames) throw new Error(`the master has ${m.frames} frames, not ${src.frames}`);
    const ms = seam(work, master, m.frames);
    console.log(`master: ${m.frames} frames; last to first SSIM ${ms.wrap.toFixed(4)} (steps in the last second from ${ms.tailMin.toFixed(4)})`);

    mkdirSync(join(root, 'public/media'), { recursive: true });
    mkdirSync(join(root, 'src/assets/home'), { recursive: true });
    const common = ['-i', master, '-an', '-map_metadata', '-1', '-pix_fmt', 'yuv420p', ...colorArgs(v)];

    const mp4Tmp = join(work, 'out.mp4');
    const mp4 = underLimit('MP4 (H.264)', LIMIT.mp4, CRF.mp4, (crf, out) => {
      ffmpeg([...common, '-c:v', 'libx264', '-preset', 'veryslow', '-tune', 'film', '-crf', String(crf), '-profile:v', 'high', '-movflags', '+faststart', out]);
    }, mp4Tmp);

    const webmTmp = join(work, 'out.webm');
    const passlog = join(work, 'vp9');
    const webm = underLimit('WebM (VP9)', Math.min(LIMIT.webm, WEBM_PAGE_TARGET), CRF.webm, (crf, out) => {
      const vp9 = ['-c:v', 'libvpx-vp9', '-b:v', '0', '-crf', String(crf), '-row-mt', '1', '-deadline', 'good', '-cpu-used', '1', '-passlogfile', passlog];
      ffmpeg([...common, ...vp9, '-pass', '1', '-f', 'null', '-']);
      // bitexact: WebM IDs from the content, not random, so a re-run writes the same bytes (the MP4 already does).
      ffmpeg([...common, ...vp9, '-pass', '2', '-fflags', '+bitexact', out]);
    }, webmTmp);

    // The poster: the loop's first frame, which is also where it comes back to (the fade ends on it).
    const posterTmp = join(work, 'poster.png');
    ffmpeg(['-i', master, '-frames:v', '1', '-update', '1', posterTmp]);

    // Check before anything is replaced: the size, the frames, no sound.
    for (const [file, limit] of [[mp4Tmp, LIMIT.mp4], [webmTmp, LIMIT.webm]]) {
      const p = probe(file);
      if (p.video.width !== SIZE.width || p.video.height !== SIZE.height) throw new Error(`${file} is ${p.video.width}x${p.video.height}`);
      if (p.audio.length) throw new Error(`${file} has a sound track`);
      if (p.frames !== src.frames) throw new Error(`${file} has ${p.frames} frames, not ${src.frames}`);
      if (statSync(file).size >= limit) throw new Error(`${file} is over ${limit} bytes`);
    }
    renameOrCopy(mp4Tmp, MP4);
    renameOrCopy(webmTmp, WEBM);
    renameOrCopy(posterTmp, POSTER);

    const out = seam(work, MP4, src.frames);
    console.log(`\nwrote ${rel(MP4)}: ${mp4.size} bytes (CRF ${mp4.crf})`);
    console.log(`wrote ${rel(WEBM)}: ${webm.size} bytes (CRF ${webm.crf})`);
    console.log(`wrote ${rel(POSTER)}: ${statSync(POSTER).size} bytes`);
    console.log(`encoded MP4: last to first SSIM ${out.wrap.toFixed(4)} (steps in the last second from ${out.tailMin.toFixed(4)})`);
    console.log('\nNext: node scripts/encode-face-scan.mjs --measure, and check TIMING in src/lib/face-scan.ts against the frames.');
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

function renameOrCopy(from, to) {
  try {
    renameSync(from, to);
  } catch {
    writeFileSync(to, readFileSync(from));
  }
}
const rel = (file) => file.slice(root.length);

// --measure: a 5 x 7 pixel font for the frame labels (ffmpeg's drawtext needs libfreetype, which Homebrew's build
// leaves out), drawn into PGM files that ffmpeg stacks under each frame.
const GLYPHS = {
  0: ['01110', '10001', '10011', '10101', '11001', '10001', '01110'],
  1: ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  2: ['01110', '10001', '00001', '00010', '00100', '01000', '11111'],
  3: ['11111', '00010', '00100', '00010', '00001', '10001', '01110'],
  4: ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  5: ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  6: ['00110', '01000', '10000', '11110', '10001', '10001', '01110'],
  7: ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  8: ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  9: ['01110', '10001', '10001', '01111', '00001', '00010', '01100'],
  '.': ['00000', '00000', '00000', '00000', '00000', '01100', '01100'],
  s: ['00000', '00000', '01110', '10000', '01110', '00001', '11110'],
  ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000'],
};

/** A white label `width` x `height` with `text` in black, `scale` pixels per font pixel, as a binary PGM. */
function label(text, width, height, scale) {
  const px = new Uint8Array(width * height).fill(255);
  const top = Math.floor((height - 7 * scale) / 2);
  let x0 = Math.floor(scale * 2);
  for (const ch of text) {
    const rows = GLYPHS[ch];
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 5; c++) {
        if (rows[r][c] !== '1') continue;
        for (let dy = 0; dy < scale; dy++) {
          for (let dx = 0; dx < scale; dx++) {
            const x = x0 + c * scale + dx;
            const y = top + r * scale + dy;
            if (x < width && y < height) px[y * width + x] = 0;
          }
        }
      }
    }
    x0 += 6 * scale;
  }
  return Buffer.concat([Buffer.from(`P5\n${width} ${height}\n255\n`), Buffer.from(px)]);
}

function measure() {
  if (!existsSync(MP4)) throw new Error(`${MP4} is missing: run node scripts/encode-face-scan.mjs first`);
  const p = probe(MP4);
  const raw = join(FRAMES_DIR, 'frames');
  const labels = join(FRAMES_DIR, 'labels');
  for (const dir of [raw, labels]) mkdirSync(dir, { recursive: true });

  // Every frame of the encoded file, full size, numbered from 0 (frame n starts at n / 24 s).
  ffmpeg(['-i', MP4, '-vf', `fps=${FPS}`, '-q:v', '2', '-start_number', '0', join(raw, 'frame-%03d.jpg')]);

  // Labels: "frame  seconds", for the whole-clip sheet (small) and the per-second sheets (large).
  const SMALL = { w: 120, h: 162, label: 20, scale: 2 };
  const LARGE = { w: 230, h: 310, label: 30, scale: 3 };
  for (let n = 0; n < p.frames; n++) {
    const text = `${n}  ${(n / FPS).toFixed(2)} s`;
    writeFileSync(join(labels, `small-${String(n).padStart(3, '0')}.pgm`), label(text, SMALL.w, SMALL.label, SMALL.scale));
    writeFileSync(join(labels, `large-${String(n).padStart(3, '0')}.pgm`), label(text, LARGE.w, LARGE.label, LARGE.scale));
  }
  const sheet = (size, labelName, tile, out, frames) =>
    ffmpeg([
      '-framerate', String(FPS), '-start_number', '0', '-i', join(raw, 'frame-%03d.jpg'),
      '-framerate', String(FPS), '-start_number', '0', '-i', join(labels, `${labelName}-%03d.pgm`),
      '-filter_complex',
      `[0:v]crop=${HEAD.w}:${HEAD.h}:${HEAD.x}:${HEAD.y},scale=${size.w}:${size.h},format=rgb24[f];[1:v]format=rgb24[l];` +
        `[f][l]vstack,tile=${tile}:padding=4:margin=4:color=white`,
      ...(frames ? ['-frames:v', String(frames), '-update', '1'] : ['-start_number', '1']),
      out,
    ]);
  // The whole clip on one sheet, a row per half second; then one sheet per second, larger.
  sheet(SMALL, 'small', `12x${Math.ceil(p.frames / 12)}`, join(FRAMES_DIR, 'contact-sheet.png'), 1);
  sheet(LARGE, 'large', '6x4', join(FRAMES_DIR, 'second-%02d.png'));
  if (!existsSync(join(FRAMES_DIR, 'contact-sheet.png'))) throw new Error('the contact sheet was not written');

  // Motion: SSIM between each frame and the next (low while the head turns, near 1 while it holds).
  const work = mkdtempSync(join(tmpdir(), 'healm-face-scan-'));
  try {
    const steps = ssim(work, MP4, [1, p.frames], MP4, 0);
    const lines = steps.map((v, i) => `${i} -> ${i + 1}  ${(i / FPS).toFixed(2)} s  SSIM ${v.toFixed(4)}  ${'#'.repeat(Math.round((1 - v) * 400))}`);
    writeFileSync(join(FRAMES_DIR, 'motion.txt'), `${lines.join('\n')}\n`);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
  console.log(`${p.frames} frames of ${rel(MP4)} (${p.duration} s) in ${rel(raw)}/`);
  console.log(`contact sheets: ${rel(FRAMES_DIR)}/contact-sheet.png and second-01.png to second-${String(Math.ceil(p.frames / FPS)).padStart(2, '0')}.png`);
  console.log(`motion between frames: ${rel(FRAMES_DIR)}/motion.txt`);
}

if (process.argv.includes('--measure')) measure();
else encodeAll();
