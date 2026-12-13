// Checks that the built site loads nothing from other servers (rules: src/lib/third-party.ts). Reads files
// only; it makes no network request. Run after `npm run build`.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { extname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import config from '../astro.config.mjs';
import { findLoads, isAllowed, isSameSite } from '../src/lib/third-party.ts';

const dist = fileURLToPath(new URL('../dist', import.meta.url));
const types = { '.html': 'html', '.svg': 'html', '.css': 'css', '.js': 'js', '.mjs': 'js' };

const files = existsSync(dist)
  ? readdirSync(dist, { recursive: true, withFileTypes: true })
      .filter((e) => e.isFile() && Object.hasOwn(types, extname(e.name).toLowerCase()))
      .map((e) => relative(dist, join(e.parentPath, e.name)).split(sep).join('/'))
      .sort()
  : [];

if (!files.some((file) => file.endsWith('.html'))) {
  console.error('check-third-party: no built pages in dist/. Run `npm run build` first.');
  process.exit(1);
}

let refused = 0;
for (const file of files) {
  const type = types[extname(file).toLowerCase()];
  for (const load of findLoads(readFileSync(join(dist, file), 'utf8'), type)) {
    if (isSameSite(load.url, config.site)) continue;
    const allowed = isAllowed(load);
    console.log(`${file}: ${load.via}: ${load.url}${allowed ? ' (allowed)' : ''}`);
    if (!allowed) refused += 1;
  }
}

if (refused > 0) {
  console.error(`check-third-party: ${refused} outside load(s) in ${files.length} files`);
  process.exit(1);
}
console.log(`check-third-party: ok: ${files.length} files`);
