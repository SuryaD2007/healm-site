// Checks the Cuff's image notes (src/lib/cuff-images.ts). Runs after every `npm run build` (postbuild) and at the end
// of npm test.
//   - The source rule always runs: every file under src/assets/home/photos/ and src/assets/cuff/ has a listed source,
//     a research photo crop or a model render.
//   - The page rules (every Cuff image on a built page sits in a <figure data-cuff-image> whose visible caption says
//     "Concept design", and "AI-generated image" for a photo) run only on a build newer than src/ and docs/COPY.md,
//     the same test as tests/copy-sync.test.ts. npm test runs before npm run build, in the gate and in
//     .github/workflows/deploy.yml on a fresh checkout, so an older build or none is skipped, never judged.
// CHECK_CUFF_IMAGES_ROOT points it at another repo root (tests/cuff-images.test.ts uses a stand-in one).
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkCuffImagePage, checkSources, guardedFiles } from '../src/lib/cuff-images.ts';

const root = process.env.CHECK_CUFF_IMAGES_ROOT
  ? resolve(process.env.CHECK_CUFF_IMAGES_ROOT)
  : fileURLToPath(new URL('../', import.meta.url));
const dist = join(root, 'dist');

/** The newest modification time of any file under `dir`, or 0 when it does not exist. */
const newest = (dir) =>
  existsSync(dir)
    ? Math.max(0, ...readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => statSync(join(e.parentPath, e.name)).mtimeMs))
    : 0;
const mtime = (file) => (existsSync(file) ? statSync(file).mtimeMs : 0);

const files = guardedFiles(root);
let count = 0;
for (const { snippet } of checkSources(files)) {
  console.log(`source: ${snippet}`);
  count += 1;
}

const built = join(dist, 'index.html');
const fresh = existsSync(built) && mtime(built) >= Math.max(newest(join(root, 'src')), mtime(join(root, 'docs/COPY.md')));

let pages = [];
if (fresh) {
  pages = readdirSync(dist, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile() && e.name.endsWith('.html'))
    .map((e) => relative(dist, join(e.parentPath, e.name)).split(sep).join('/'))
    .sort();
  for (const file of pages) {
    for (const { rule, snippet } of checkCuffImagePage(readFileSync(join(dist, file), 'utf8'), files)) {
      console.log(`${file}: ${rule}: ${snippet}`);
      count += 1;
    }
  }
}

if (count > 0) {
  const where = fresh ? `${pages.length} pages` : 'page rules skipped: no build newer than the sources';
  console.error(`check-cuff-images: ${count} problem(s) (${files.length} Cuff image files, ${where})`);
  process.exit(1);
}
console.log(
  fresh
    ? `check-cuff-images: ok: ${files.length} Cuff image files, ${pages.length} pages`
    : 'check-cuff-images: skipped page rules: no build newer than the sources (run npm run build)',
);
