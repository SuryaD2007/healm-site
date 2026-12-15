// Checks the Cuff's image notes (src/lib/cuff-images.ts): every Cuff image on a built page sits in a
// <figure data-cuff-image> whose visible caption says "Concept design" (and "AI-generated image" for a photo), and
// every file under src/assets/home/photos/ and src/assets/cuff/ has a listed source, a research photo crop or a model
// render. Runs at the end of npm test, on the last build: run `npm run build` first.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkCuffImagePage, checkSources, guardedFiles } from '../src/lib/cuff-images.ts';

const root = fileURLToPath(new URL('../', import.meta.url));
const dist = join(root, 'dist');

const files = guardedFiles(root);
let count = 0;
for (const { snippet } of checkSources(files)) {
  console.log(`source: ${snippet}`);
  count += 1;
}

const pages = existsSync(dist)
  ? readdirSync(dist, { recursive: true, withFileTypes: true })
      .filter((e) => e.isFile() && e.name.endsWith('.html'))
      .map((e) => relative(dist, join(e.parentPath, e.name)).split(sep).join('/'))
      .sort()
  : [];

if (pages.length === 0) {
  console.error('check-cuff-images: no built pages in dist/. Run `npm run build` first.');
  process.exit(1);
}

for (const file of pages) {
  for (const { rule, snippet } of checkCuffImagePage(readFileSync(join(dist, file), 'utf8'), files)) {
    console.log(`${file}: ${rule}: ${snippet}`);
    count += 1;
  }
}
if (count > 0) {
  console.error(`check-cuff-images: ${count} problem(s) (${files.length} Cuff image files, ${pages.length} pages)`);
  process.exit(1);
}
console.log(`check-cuff-images: ok: ${files.length} Cuff image files, ${pages.length} pages`);
