// Keeps three.js and its libraries off the critical path.
// Run after `npm run build`: node scripts/check-bundle.mjs
//
// Eager = every script dist/index.html loads up front (module script src,
// modulepreload, static imports of inline module scripts), plus the static
// `import ... from "./x.js"` chains inside them. Dynamic import() is lazy.
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { join, dirname, resolve, basename } from 'node:path';
import { fileURLToPath } from 'node:url';

// Budget for total gzip size of eager JS, in KB. Measured on the main build
// (see summary line when run) plus about 15% headroom, rounded up.
// Measured on main at 2026-12-06: 16.0 KB gzip eager. 16.0 * 1.15 = 18.4, so 19.
const BUDGET_KB = 19;

// three.js marker: "WebGLRenderer" appears (5 times) only in the lazy HeadScene
// chunk of the current build, where three's renderer class is bundled. It is a
// public class name, so minifiers keep it as a string (e.g. in error messages).
const THREE_MARKER = 'WebGLRenderer';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
const astroDir = join(dist, '_astro');
const htmlPath = join(dist, 'index.html');
if (!existsSync(htmlPath)) {
  console.error('check-bundle: dist/index.html not found. Run npm run build first.');
  process.exit(1);
}
const html = readFileSync(htmlPath, 'utf8');

// Map a URL or specifier to a file in dist/_astro (or null).
function toFile(spec, fromDir = astroDir) {
  const clean = spec.split(/[?#]/)[0];
  if (!clean.endsWith('.js') && !clean.endsWith('.mjs')) return null;
  let p;
  if (/^https?:/.test(clean)) return null;
  if (clean.startsWith('/')) {
    const i = clean.indexOf('/_astro/');
    p = i >= 0 ? join(astroDir, clean.slice(i + 8)) : join(dist, clean);
  } else p = resolve(fromDir, clean);
  return existsSync(p) && statSync(p).isFile() ? p : null;
}

const staticImport = /(?:^|[;}\s])(?:import|export)\s*(?:[^'"()]*?\sfrom\s*)?["']([^"']+)["']/g;
function staticImports(src) {
  return [...src.matchAll(staticImport)].map((m) => m[1]);
}

const roots = new Set();
for (const m of html.matchAll(/<script\b[^>]*\btype=["']module["'][^>]*>([\s\S]*?)<\/script>/g)) {
  const src = m[0].match(/\bsrc=["']([^"']+)["']/);
  if (src) {
    const f = toFile(src[1]);
    if (f) roots.add(f);
  } else {
    for (const spec of staticImports(m[1])) {
      const f = toFile(spec);
      if (f) roots.add(f);
    }
  }
}
for (const m of html.matchAll(/<link\b[^>]*\brel=["']modulepreload["'][^>]*>/g)) {
  const href = m[0].match(/\bhref=["']([^"']+)["']/);
  const f = href && toFile(href[1]);
  if (f) roots.add(f);
}

const eager = new Set();
const queue = [...roots];
while (queue.length) {
  const f = queue.pop();
  if (eager.has(f)) continue;
  eager.add(f);
  for (const spec of staticImports(readFileSync(f, 'utf8'))) {
    if (!spec.startsWith('.')) continue;
    const dep = toFile(spec, dirname(f));
    if (dep) queue.push(dep);
  }
}

let failed = false;
let gz = 0;
for (const f of eager) {
  const buf = readFileSync(f);
  gz += gzipSync(buf).length;
  if (buf.toString('utf8').includes(THREE_MARKER)) {
    console.error(`check-bundle: FAIL ${basename(f)} loads before first paint and contains three.js ("${THREE_MARKER}").`);
    failed = true;
  }
}
const gzKB = gz / 1024;
if (gzKB > BUDGET_KB) {
  console.error(`check-bundle: FAIL eager JS is ${gzKB.toFixed(1)} KB gzip, over the ${BUDGET_KB} KB budget.`);
  failed = true;
}

let largest = { name: 'none', kb: 0 };
for (const n of readdirSync(astroDir)) {
  if (!n.endsWith('.js')) continue;
  const f = join(astroDir, n);
  if (eager.has(f)) continue;
  const kb = gzipSync(readFileSync(f)).length / 1024;
  if (kb > largest.kb) largest = { name: n, kb };
}

console.log(
  `check-bundle: ${failed ? 'FAIL' : 'ok'}: ${eager.size} eager files, ${gzKB.toFixed(1)} KB gzip eager, ` +
    `budget ${BUDGET_KB} KB, largest lazy chunk ${largest.name} ${largest.kb.toFixed(1)} KB gzip`
);
process.exit(failed ? 1 : 0);
