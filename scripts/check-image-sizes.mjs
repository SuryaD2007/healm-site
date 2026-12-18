// Checks built pages for image width and height, loading hints, eager count and off-site src
// (rules: src/lib/image-sizes.ts). Run after `npm run build`.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkImages } from '../src/lib/image-sizes.ts';

export { checkImages };

const dist = fileURLToPath(new URL('../dist', import.meta.url));
if (!existsSync(dist)) {
  console.error('check-image-sizes: no dist/. Run `npm run build` first.');
  process.exit(1);
}

const files = readdirSync(dist, { recursive: true, withFileTypes: true })
  .filter((e) => e.isFile() && e.name.endsWith('.html'))
  .map((e) => relative(dist, join(e.parentPath, e.name)).split(sep).join('/'));

const findings = files.flatMap((file) => checkImages(file, readFileSync(join(dist, file), 'utf8')));
for (const { page, element, problem } of findings) console.log(`${page}: ${problem}: ${element}`);

if (findings.length > 0) {
  console.error(`check-image-sizes: ${findings.length} finding(s) on ${files.length} pages`);
  process.exit(1);
}
console.log(`check-image-sizes: ok: ${files.length} pages`);
