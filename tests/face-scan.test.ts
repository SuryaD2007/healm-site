// The face scan demo (homepage v4, Task 20): the video public/media/ai-face-scan.{webm,mp4} and its poster
// src/assets/home/ai-face-scan-poster.png (scripts/encode-face-scan.mjs), and src/lib/face-scan.ts: TIMING, when her
// head points left, up, right and down, measured frame by frame on the encoded file, and ringAt(t), the ring's lit
// ticks on each side at the video's time t. Task 21 (FaceScanDemo.astro) plays the video and draws the ring from them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { basename } from 'node:path';
import {
  EDGE_FRAMES,
  FACE_SCAN_VIDEO,
  TIMING,
  litTicks,
  ringAt,
  sideWindows,
  type FaceScanTiming,
  type RingState,
} from '../src/lib/face-scan.ts';
import { extractPage } from '../src/lib/words.ts';

const root = new URL('../', import.meta.url).pathname;
const SIDES = ['left', 'top', 'right', 'bottom'] as const;
/** TIMING's name for each side: the ring's left, top, right and bottom fill while her head points left, up, right, down. */
const HEAD = ['left', 'up', 'right', 'down'] as const;
const EMPTY = { left: 0, top: 0, right: 0, bottom: 0, complete: false };
const FULL = { left: 15, top: 15, right: 15, bottom: 15, complete: true };
const lit = (r: RingState) => r.left + r.top + r.right + r.bottom;
/** Sampling step for the pace checks: a 2 kHz scan of the loop. */
const STEP = 1 / 2000;

// ---------------------------------------------------------------------------------------------------------------
// TIMING

test('TIMING is in order, complete at 7 s, and loops at the encoded length (240 frames at 24 fps)', () => {
  const edges = HEAD.flatMap((k) => TIMING[k]);
  for (let i = 1; i < edges.length; i++) assert.ok(edges[i]! >= edges[i - 1]!, `edge ${i} (${edges[i]} s) is before edge ${i - 1}`);
  for (const k of HEAD) assert.ok(TIMING[k][1] > TIMING[k][0], `${k} has no length`);
  assert.ok(TIMING.left[0] > 0, 'her head starts at center');
  assert.ok(TIMING.down[1] <= TIMING.complete, 'the last side is done by complete');
  assert.equal(TIMING.complete, 7);
  assert.equal(TIMING.loop, 240 / 24);
  assert.ok(TIMING.complete < TIMING.loop);
});

test('every TIMING edge is a frame of the encoded video (the frame numbers chosen on the contact sheet)', () => {
  for (const k of HEAD) {
    const frames = EDGE_FRAMES[k];
    for (const f of frames) assert.ok(Number.isInteger(f) && f >= 0 && f < 240, `${k}: frame ${f}`);
    assert.deepEqual(TIMING[k], frames.map((f) => f / FACE_SCAN_VIDEO.fps), k);
  }
});

// ---------------------------------------------------------------------------------------------------------------
// ringAt

test('nothing is lit before her head turns left', () => {
  for (const t of [0, 0.25, TIMING.left[0] - 0.01, TIMING.left[0]]) assert.deepEqual(ringAt(t), EMPTY, `${t} s`);
});

test('mid-side: the side her head points to is part lit, the sides before it full, the sides after it empty', () => {
  SIDES.forEach((side, i) => {
    const [start, end] = TIMING[HEAD[i]!];
    const r = ringAt((start + end) / 2);
    assert.ok(r[side] > 0 && r[side] < 15, `${side} mid-way: ${r[side]}`);
    assert.ok(Math.abs(r[side] - 7.5) <= 1, `${side} mid-way is about half: ${r[side]}`);
    for (const before of SIDES.slice(0, i)) assert.equal(r[before], 15, `${before} while ${side} fills`);
    for (const after of SIDES.slice(i + 1)) assert.equal(r[after], 0, `${after} while ${side} fills`);
    assert.equal(r.complete, false);
  });
});

test("at each side's edges: empty as her head arrives, a first tick right after, full as it leaves", () => {
  SIDES.forEach((side, i) => {
    const [start, end] = TIMING[HEAD[i]!];
    assert.equal(ringAt(start)[side], 0, `${side} at ${start} s`);
    assert.equal(ringAt(start + 0.01)[side], 1, `${side} at ${start + 0.01} s`);
    assert.equal(ringAt(end)[side], 15, `${side} at ${end} s`);
    assert.ok(ringAt(end - 0.15)[side] < 15, `${side} is not full before her head has been there long enough`);
    // Nothing more on this side once her head has left; nothing on the next side before her head gets there.
    const next = SIDES[i + 1];
    if (next) assert.equal(ringAt(TIMING[HEAD[i + 1]!][0])[next], 0, `${next} before her head gets there`);
  });
});

test('all 60 are lit at TIMING.complete, then "Scan complete" until the loop', () => {
  assert.deepEqual(ringAt(TIMING.complete), FULL);
  const before = ringAt(TIMING.complete - 0.001);
  assert.equal(before.complete, false, 'not complete a moment before');
  for (let t = TIMING.complete; t < TIMING.loop; t += 0.05) assert.deepEqual(ringAt(t), FULL, `${t.toFixed(2)} s`);
  assert.deepEqual(ringAt(TIMING.loop - 0.001), FULL);
});

test('the loop clears the ring as the video restarts (t is read modulo TIMING.loop)', () => {
  assert.deepEqual(ringAt(TIMING.loop), EMPTY);
  assert.deepEqual(ringAt(TIMING.loop + 0.001), EMPTY);
  for (const t of [0.5, 1.4, 2.9, 4.2, 6.1, 6.99, 8.5]) {
    assert.deepEqual(ringAt(TIMING.loop + t), ringAt(t), `${t} s into the second loop`);
    assert.deepEqual(ringAt(5 * TIMING.loop + t), ringAt(t), `${t} s into the sixth loop`);
    assert.deepEqual(ringAt(t - TIMING.loop), ringAt(t), `${t} s, one loop back`);
  }
  // Before the video has a time (NaN, Infinity), the ring is empty.
  for (const t of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) assert.deepEqual(ringAt(t), EMPTY, String(t));
});

/** Checks the site's ring rule on a timing: no side, and so no ring, fills faster than 15 ticks a second. */
function assertPace(timing?: FaceScanTiming) {
  const at = (t: number) => (timing ? ringAt(t, timing) : ringAt(t));
  const loop = (timing ?? TIMING).loop;
  let prev = at(0);
  let lastTick = Number.NEGATIVE_INFINITY;
  const lastSideTick = { left: lastTick, top: lastTick, right: lastTick, bottom: lastTick };
  for (let t = STEP; t < loop; t += STEP) {
    const now = at(t);
    for (const side of SIDES) {
      const gained = now[side] - prev[side];
      assert.ok(gained === 0 || gained === 1, `${side} jumps by ${gained} at ${t.toFixed(4)} s`);
      if (gained === 1) {
        assert.ok(t - lastSideTick[side] >= 1 / 15 - STEP, `${side}: two ticks ${(t - lastSideTick[side]).toFixed(4)} s apart at ${t.toFixed(4)} s`);
        assert.ok(t - lastTick >= 1 / 15 - STEP, `ring: two ticks ${(t - lastTick).toFixed(4)} s apart at ${t.toFixed(4)} s`);
        lastSideTick[side] = t;
        lastTick = t;
      }
    }
    prev = now;
  }
  // Over any second, at most 15 new ticks.
  for (let t = 0; t + 1 < loop; t += 0.01) assert.ok(lit(at(t + 1)) - lit(at(t)) <= 15, `more than 15 ticks between ${t.toFixed(2)} and ${(t + 1).toFixed(2)} s`);
}

test('no side fills faster than 15 ticks a second, sampled every half millisecond', () => {
  assertPace();
});

test('the ring takes at least 4 s from its first tick to full (the site ring rule)', () => {
  let first = -1;
  for (let t = 0; t < TIMING.loop; t += STEP) {
    const n = lit(ringAt(t));
    if (first < 0 && n > 0) first = t;
    if (n === 60) {
      assert.ok(t - first >= 4, `full ${(t - first).toFixed(2)} s after the first tick`);
      return;
    }
  }
  assert.fail('the ring never fills');
});

test('sides fill in order, clockwise from the left: left, top, right, bottom, and never go back within a loop', () => {
  let prev = ringAt(0);
  for (let t = STEP; t < TIMING.loop; t += STEP) {
    const r = ringAt(t);
    if (r.top > 0) assert.equal(r.left, 15, `top before left is full at ${t.toFixed(4)} s`);
    if (r.right > 0) assert.equal(r.top, 15, `right before top is full at ${t.toFixed(4)} s`);
    if (r.bottom > 0) assert.equal(r.right, 15, `bottom before right is full at ${t.toFixed(4)} s`);
    for (const side of SIDES) assert.ok(r[side] >= prev[side], `${side} goes back at ${t.toFixed(4)} s`);
    if (r.complete) assert.equal(lit(r), 60, `complete with ${lit(r)} lit`);
    prev = r;
  }
});

test('each side lights only while her head points that way (its measured window, at least 1 s, none overlapping)', () => {
  const windows = sideWindows();
  SIDES.forEach((side, i) => {
    const [start, end] = TIMING[HEAD[i]!];
    // The measured sides are all 1 s or longer, so each fills over exactly its measured window.
    assert.ok(end - start >= 1, `${HEAD[i]} is ${end - start} s`);
    assert.deepEqual(windows[i], [start, end], side);
    for (let t = 0; t < TIMING.loop; t += 0.01) {
      const r = ringAt(t);
      if (t <= start) assert.equal(r[side], 0, `${side} lit at ${t.toFixed(2)} s, before her head points ${HEAD[i]}`);
      if (t >= end) assert.equal(r[side], 15, `${side} not full at ${t.toFixed(2)} s, after her head pointed ${HEAD[i]}`);
    }
  });
  for (let i = 1; i < windows.length; i++) assert.ok(windows[i]![0] >= windows[i - 1]![1], `window ${i} overlaps the one before`);
});

test('a side shorter than 1 s starts early by the difference, so it still fills at 15 a second or slower', () => {
  // Made-up timing: up is 0.4 s (starts 0.6 s early, at 1.6), down is 0.7 s (starts 0.3 s early, at 5.8).
  const short: FaceScanTiming = { left: [0.5, 1.6], up: [2.2, 2.6], right: [3.6, 4.8], down: [6.1, 6.8], complete: 7, loop: 10 };
  assert.deepEqual(sideWindows(short), [[0.5, 1.6], [1.6, 2.6], [3.6, 4.8], [5.8, 6.8]]);
  assert.equal(ringAt(1.6, short).top, 0);
  assert.equal(ringAt(1.61, short).top, 1, 'top starts early, at 1.6 s, not 2.2');
  assert.equal(ringAt(2.6, short).top, 15, 'and is full as her head leaves');
  assert.equal(ringAt(5.8, short).bottom, 0);
  assert.equal(ringAt(5.81, short).bottom, 1, 'bottom starts early, at 5.8 s, not 6.1');
  assert.deepEqual(ringAt(7, short), FULL);
  assertPace(short);
  // The last side is full by complete, even if her head is still down.
  const late: FaceScanTiming = { ...TIMING, down: [5.7, 7.4] };
  assert.deepEqual(ringAt(7, late), FULL);
  assert.equal(ringAt(6.99, late).complete, false);
  assertPace(late);
});

test('ringAt is pure: the same answer every time, a fresh object, no DOM, timers or clock', () => {
  for (const t of [0, 1.2, 3, 5.9, 7.5]) {
    const a = ringAt(t);
    a.left = 99;
    assert.notEqual(ringAt(t).left, 99);
    assert.deepEqual(ringAt(t), ringAt(t));
  }
  const source = readFileSync(`${root}src/lib/face-scan.ts`, 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
  assert.doesNotMatch(source, /\b(?:document|window|setTimeout|setInterval|requestAnimationFrame|Date|performance|Math\.random)\b/);
  assert.doesNotMatch(source, /^\s*import\b/m, 'no imports, so node and the page both run it as it is');
});

// ---------------------------------------------------------------------------------------------------------------
// litTicks: the same state as tick indexes on the app's ring (src/lib/scan.ts: 60 ticks, 0 at 12 o'clock, 6 degrees
// apart, clockwise), for Task 21 to draw.

test("litTicks: 15 ticks a side centered on 9, 12, 3 and 6 o'clock, lit clockwise from the left side's bottom", () => {
  assert.deepEqual(litTicks(0), []);
  assert.deepEqual(litTicks(TIMING.left[0] + 0.01), [38]);
  const range = (a: number, n: number) => Array.from({ length: n }, (_, i) => (a + i) % 60);
  assert.deepEqual(litTicks(TIMING.left[1]), range(38, 15), 'the left side: 38 to 52, centered on 45 (9 o\'clock)');
  assert.deepEqual(litTicks(TIMING.up[1]), range(38, 30), 'then the top: 53 to 7, centered on 0 (12 o\'clock)');
  assert.deepEqual(litTicks(TIMING.right[1]), range(38, 45), 'then the right: 8 to 22, centered on 15 (3 o\'clock)');
  assert.deepEqual(litTicks(TIMING.complete), range(38, 60), 'then the bottom: 23 to 37, centered on 30 (6 o\'clock)');
  // Each side's middle tick sits on its clock position.
  const full = litTicks(TIMING.complete);
  assert.deepEqual([7, 22, 37, 52].map((i) => full[i]), [45, 0, 15, 30]);
  for (let t = 0; t < TIMING.loop; t += 0.01) assert.equal(litTicks(t).length, lit(ringAt(t)), `${t.toFixed(2)} s`);
});

// ---------------------------------------------------------------------------------------------------------------
// The files

const files = {
  webm: `${root}public/${FACE_SCAN_VIDEO.webm}`,
  mp4: `${root}public/${FACE_SCAN_VIDEO.mp4}`,
  poster: `${root}${FACE_SCAN_VIDEO.poster}`,
};

test('the video and poster names start with ai-face, so the words check asks for the AI face label', () => {
  assert.equal(FACE_SCAN_VIDEO.webm, 'media/ai-face-scan.webm');
  assert.equal(FACE_SCAN_VIDEO.mp4, 'media/ai-face-scan.mp4');
  assert.equal(FACE_SCAN_VIDEO.poster, 'src/assets/home/ai-face-scan-poster.png');
  for (const file of Object.values(files)) assert.match(basename(file), /^ai-face/);
  // What the built page will carry: the public files, and the poster as Astro renames it (AVIF and WebP).
  for (const html of [
    '<video><source data-src="/healm-site/media/ai-face-scan.webm" type="video/webm"></video>',
    '<video><source src="/healm-site/media/ai-face-scan.mp4" type="video/mp4"></video>',
    '<video poster="/healm-site/_astro/ai-face-scan-poster.Ab12_x.webp"></video>',
    '<picture><source srcset="/healm-site/_astro/ai-face-scan-poster.a1.avif 1x"></picture>',
  ]) {
    assert.equal(extractPage(html).aiFace, true, html);
  }
});

test('the WebM is under 1.0 MB and the MP4 under 1.6 MB, both without sound', () => {
  const limits = { webm: 1_000_000, mp4: 1_600_000 };
  assert.deepEqual(FACE_SCAN_VIDEO.limits, limits);
  for (const kind of ['webm', 'mp4'] as const) {
    const file = files[kind];
    assert.ok(existsSync(file), `${file} is missing: run node scripts/encode-face-scan.mjs`);
    const size = statSync(file).size;
    assert.ok(size < limits[kind], `${basename(file)} is ${size} bytes`);
    // An MP4 sound track has an "mp4a" sample entry; a WebM one names its codec "A_OPUS", "A_VORBIS" or "A_AAC".
    const bytes = readFileSync(file).toString('latin1');
    assert.doesNotMatch(bytes, /mp4a|A_OPUS|A_VORBIS|A_AAC/, `${basename(file)} has a sound track`);
  }
  const webm = readFileSync(files.webm).toString('latin1');
  assert.ok(webm.startsWith('\x1a\x45\xdf\xa3') && webm.includes('V_VP9'), 'the WebM is VP9');
  const mp4 = readFileSync(files.mp4).toString('latin1');
  assert.ok(mp4.includes('avc1'), 'the MP4 is H.264');
  assert.ok(mp4.indexOf('moov') < mp4.indexOf('mdat'), 'the MP4 is +faststart: its index comes before the frames');
});

test('the poster is a 720 x 1280 PNG', () => {
  assert.ok(existsSync(files.poster), `${files.poster} is missing: run node scripts/encode-face-scan.mjs`);
  const png = readFileSync(files.poster);
  assert.equal(png.subarray(1, 4).toString('latin1'), 'PNG');
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [FACE_SCAN_VIDEO.width, FACE_SCAN_VIDEO.height]);
  assert.deepEqual([FACE_SCAN_VIDEO.width, FACE_SCAN_VIDEO.height, FACE_SCAN_VIDEO.fps], [720, 1280, 24]);
});

const has = (cmd: string) => !spawnSync(cmd, ['-version'], { stdio: 'ignore' }).error;
const noFfprobe = has('ffprobe') ? false : 'ffprobe is not installed';
const noFfmpeg = has('ffmpeg') ? false : 'ffmpeg is not installed';

test('ffprobe: both videos are 720 x 1280, 240 frames, as long as TIMING.loop, with no audio stream', { skip: noFfprobe }, () => {
  for (const [kind, codec] of [['webm', 'vp9'], ['mp4', 'h264']] as const) {
    const r = spawnSync('ffprobe', [
      '-v', 'error', '-count_frames',
      '-show_entries', 'stream=codec_type,codec_name,width,height,nb_read_frames:format=duration',
      '-of', 'json', files[kind],
    ], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    const { streams, format } = JSON.parse(r.stdout);
    assert.equal(streams.filter((s: { codec_type: string }) => s.codec_type === 'audio').length, 0, `${kind} has an audio stream`);
    const video = streams.filter((s: { codec_type: string }) => s.codec_type === 'video');
    assert.equal(video.length, 1, kind);
    assert.equal(video[0].codec_name, codec, kind);
    assert.deepEqual([video[0].width, video[0].height], [720, 1280], kind);
    assert.equal(Number(video[0].nb_read_frames), 240, kind);
    assert.ok(Math.abs(Number(format.duration) - TIMING.loop) < 1 / 24, `${kind} lasts ${format.duration} s`);
  }
});

test("ffmpeg: the poster is the video's first frame, so nothing jumps when it starts", { skip: noFfmpeg }, () => {
  const r = spawnSync('ffmpeg', [
    '-hide_banner', '-i', files.mp4, '-i', files.poster,
    '-filter_complex', '[0:v]trim=end_frame=1,format=rgb24[a];[1:v]format=rgb24[b];[a][b]ssim',
    '-f', 'null', '-',
  ], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const all = Number(/All:([\d.]+)/.exec(r.stderr)?.[1]);
  assert.ok(all > 0.97, `the poster against the first frame: SSIM ${all}`);
});
