// The day section's media (src/components/chapters/DayChapter.astro): each loop stays under 800 KB, as the v3
// brief asks, and every poster and still the section shows is in place.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';

const root = new URL('../', import.meta.url).pathname;
const LOOP_LIMIT = 800 * 1024;

for (const name of ['food', 'steps', 'breath']) {
  test(`day loop ${name}.mp4 is under 800 KB`, () => {
    const file = `${root}public/media/day/${name}.mp4`;
    assert.ok(existsSync(file), `${file} is missing`);
    assert.ok(statSync(file).size < LOOP_LIMIT, `${name}.mp4 is ${statSync(file).size} bytes`);
  });
}

for (const name of ['today', 'ask', 'food-first', 'steps-first', 'breath-first']) {
  test(`day image ${name}.png is in place`, () => {
    assert.ok(existsSync(`${root}src/assets/day/${name}.png`));
  });
}

// The Scan chapter's AI face (ScanChapter.astro, docs/AI-FACE.md): MP4 and WebM, each under 1.5 MB as the
// brief asks (1,500,000 bytes), no sound track, and the poster in place. scripts/check-face-loop.mjs checks
// the same with ffprobe, and that both are square and as long as the ring's timing table (src/lib/v3.ts).
const FACE_LIMIT = 1_500_000;
for (const name of ['ai-face.mp4', 'ai-face.webm']) {
  test(`${name} is under 1.5 MB and has no sound`, () => {
    const file = `${root}public/media/${name}`;
    assert.ok(existsSync(file), `${file} is missing`);
    assert.ok(statSync(file).size < FACE_LIMIT, `${name} is ${statSync(file).size} bytes`);
    // An MP4 sound track has an "mp4a" sample entry; a WebM one names its codec "A_OPUS" or "A_VORBIS".
    const bytes = readFileSync(file).toString('latin1');
    assert.ok(!/mp4a|A_OPUS|A_VORBIS|A_AAC/.test(bytes), `${name} has a sound track`);
  });
}
test('the AI face poster and the cleared scan screen are in place', () => {
  assert.ok(existsSync(`${root}src/assets/chapters/ai-face-first.png`));
  assert.ok(existsSync(`${root}src/assets/chapters/scan-screen-clear.png`));
});
