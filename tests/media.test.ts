// The day section's media (src/components/chapters/DayChapter.astro): each loop stays under 800 KB, as the v3
// brief asks, and every poster and still the section shows is in place.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, statSync } from 'node:fs';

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
