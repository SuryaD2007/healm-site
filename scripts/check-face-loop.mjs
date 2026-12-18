// Checks the Scan chapter's AI face loop (docs/AI-FACE.md) before it ships:
//
//   node scripts/check-face-loop.mjs
//
// - public/media/ai-face.webm and ai-face.mp4 exist and are each under 1,500,000 bytes;
// - neither has an audio stream;
// - both are square (width equals height);
// - both are as long as the ring's timing table says the loop is (FACE_LOOP.seconds in src/lib/v3.ts, within a
//   frame), because the ring is drawn from the video's time: a table for another video would put it out of step;
// - the poster, src/assets/chapters/ai-face-first.png, exists.
//
// Exits 0 when all of them hold, 1 otherwise. Node's standard library and ffprobe only.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';

const root = new URL('../', import.meta.url).pathname;
const LIMIT = 1_500_000;
const videos = ['public/media/ai-face.webm', 'public/media/ai-face.mp4'];
const poster = 'src/assets/chapters/ai-face-first.png';

let failed = 0;
const check = (ok, what) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'}  ${what}`);
  if (!ok) failed += 1;
};

// The loop's length from the timing table, read as text so this needs no TypeScript loader.
const v3 = readFileSync(`${root}src/lib/v3.ts`, 'utf8');
const table = /export const FACE_LOOP = \{[\s\S]*?\bseconds:\s*([\d.]+)/.exec(v3);
const seconds = table ? Number(table[1]) : NaN;
check(Number.isFinite(seconds), `the ring's timing table gives the loop's length: FACE_LOOP.seconds = ${seconds}`);

const probe = (file) => {
  const out = execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type,codec_name,width,height,avg_frame_rate:format=duration', '-of', 'json', file], { encoding: 'utf8' });
  return JSON.parse(out);
};

for (const rel of videos) {
  const file = root + rel;
  if (!existsSync(file)) {
    check(false, `${rel} exists`);
    continue;
  }
  const size = statSync(file).size;
  check(size < LIMIT, `${rel} is ${size.toLocaleString('en-US')} bytes (under ${LIMIT.toLocaleString('en-US')})`);
  let info;
  try {
    info = probe(file);
  } catch (e) {
    check(false, `${rel} can be read by ffprobe (${e.message.split('\n')[0]})`);
    continue;
  }
  const streams = info.streams ?? [];
  const audio = streams.filter((s) => s.codec_type === 'audio');
  check(audio.length === 0, `${rel} has no audio stream${audio.length ? ` (has ${audio.map((s) => s.codec_name).join(', ')})` : ''}`);
  const video = streams.find((s) => s.codec_type === 'video');
  check(!!video && video.width === video.height, `${rel} is square (${video ? `${video.width} x ${video.height}` : 'no video stream'})`);
  const duration = Number(info.format?.duration);
  const [num, den] = String(video?.avg_frame_rate ?? '24/1').split('/').map(Number);
  const frame = num > 0 && den > 0 ? den / num : 1 / 24;
  check(
    Number.isFinite(duration) && Math.abs(duration - seconds) <= frame + 1e-6,
    `${rel} is ${duration.toFixed(3)} s long, the timing table's ${seconds} s (within a frame, ${frame.toFixed(3)} s)`,
  );
}

check(existsSync(root + poster) && statSync(root + poster).size > 0, `${poster} exists`);

console.log(failed ? `\n${failed} check(s) failed.` : '\nThe face loop is ready.');
process.exit(failed ? 1 : 0);
