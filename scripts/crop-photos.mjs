// Cuts the lifestyle photos (homepage v4, Task 15) from the owner's three research photos
// (research/cuff-3d/images/cuff-{gold,silver,black}-trio.png) into src/assets/home/photos/: one crop per kept panel and
// one thumbnail per finish, each graded the same way. The rectangles, the verdicts and the grade live in
// src/lib/photos.ts; tests/photos.test.ts checks the files against them.
//
//   node scripts/crop-photos.mjs            cut all twelve (needs ffmpeg; reads only local files)
//   node scripts/crop-photos.mjs --dry-run  print each job as one line of JSON ({ from, to, filter }) and cut nothing
//
// ffmpeg crops at the source's own pixels (never a scale, so never upscaled) and reads only the file protocol, so
// nothing is fetched. A dropped panel gets no file; if one is left over from an earlier run, the script stops and
// names it, so it can be removed by hand.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { PHOTOS, PHOTO_DIR, THUMBS, cropFilter } from '../src/lib/photos.ts';

const root = new URL('../', import.meta.url).pathname;
const dry = process.argv.includes('--dry-run');

const jobs = [...PHOTOS.filter((p) => p.verdict.kept), ...THUMBS].map((p) => ({
  from: p.from,
  to: `${PHOTO_DIR}/${p.file}`,
  filter: cropFilter(p.crop),
}));

if (dry) {
  for (const job of jobs) console.log(JSON.stringify(job));
  process.exit(0);
}

const out = join(root, PHOTO_DIR);
mkdirSync(out, { recursive: true });
const wanted = new Set(jobs.map((j) => j.to.split('/').pop()));
const stale = readdirSync(out).filter((f) => !f.startsWith('.') && !wanted.has(f));
if (stale.length > 0) {
  console.error(`crop-photos: ${PHOTO_DIR} holds files no kept panel makes: ${stale.join(', ')}. Remove them by hand, then run again.`);
  process.exit(1);
}

for (const job of jobs) {
  const from = join(root, job.from);
  if (!existsSync(from)) throw new Error(`crop-photos: ${job.from} is missing`);
  execFileSync(
    'ffmpeg',
    ['-v', 'error', '-nostdin', '-y', '-protocol_whitelist', 'file', '-i', from, '-vf', job.filter, '-frames:v', '1', '-pix_fmt', 'rgb24', '-map_metadata', '-1', join(root, job.to)],
    { stdio: 'inherit' },
  );
  console.log(`crop-photos: ${job.to}`);
}
