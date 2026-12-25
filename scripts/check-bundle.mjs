// Keeps three.js and its libraries off the critical path.
// Run after `npm run build`: node scripts/check-bundle.mjs
// tests/cuff3d.test.ts runs the same check on a homepage v4 build in dist/, and on small samples.
//
// Eager = every script a built page loads up front (module script src, modulepreload, static imports of inline
// module scripts), plus the static `import ... from "./x.js"` chains inside them (minified or not). Dynamic import()
// is lazy.
//   - No page's eager JavaScript may contain three.js.
//   - A page that shows a Cuff stage (data-cuff-stage, src/components/home/CuffStage.astro) must reach three.js
//     through a dynamic import: the 3D loads lazily, behind the still.
//   - The home page's eager JavaScript stays under its gzip budget.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { join, relative, sep, posix } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

// Budget for total gzip size of eager JS on the home page, in KB. Measured on the main build plus about 15%
// headroom, rounded up. Measured on main at 2026-12-06: 16.0 KB gzip eager. 16.0 * 1.15 = 18.4, so 19.
// Measured on December 25, 2026: 15.9 KB gzip eager (16,293 bytes, 22 files), down from 19.0 KB (18.998) once the scan
// ring's code (scan-ring.ts and src/lib/scan.ts) loads after first paint (ScanRing.astro, tests/lazy-scan-ring.test.ts).
export const BUDGET_KB = 19;

// three.js marker: "WebGLRenderer" appears only in chunks where three's renderer class is bundled. It is a public
// class name, so minifiers keep it as a string (e.g. in error messages). Keep it out of the site's own scripts.
export const THREE_MARKER = 'WebGLRenderer';

/** A static import or re-export: `import x from "a"`, `import{a as b}from"./a.js"`, `import "a"`, `export * from "a"`. */
const staticImport = /(?:^|[;}\s])(?:import|export)\s*(?:[^'"();]*?from\s*)?["']([^"']+)["']/g;
/** A dynamic import with a plain string: `import("./a.js")`, as the bundler writes it. */
const dynamicImport = /\bimport\(\s*["'`]([^"'`]+)["'`]\s*\)/g;

const specs = (src, re) => [...src.matchAll(re)].map((m) => m[1]);

/**
 * Pure: checks built pages against their scripts. `pages` maps a page's path in dist to its HTML; `files` maps a
 * script's path inside dist/_astro to its text. Returns the problems and a summary line.
 */
export function analyzeBundle({ pages, files }) {
  /** A URL or specifier as a key of `files` (or null when it is not one of the site's scripts). */
  const toKey = (spec, fromKey = '') => {
    const clean = spec.split(/[?#]/)[0];
    if (!/\.m?js$/.test(clean) || /^[a-z]+:/i.test(clean) || clean.startsWith('//')) return null;
    let key;
    if (clean.startsWith('/')) {
      const i = clean.indexOf('/_astro/');
      if (i < 0) return null;
      key = clean.slice(i + '/_astro/'.length);
    } else {
      key = posix.normalize(posix.join(posix.dirname(fromKey), clean));
    }
    return key in files ? key : null;
  };
  const closure = (start, follow) => {
    const seen = new Set();
    const queue = [...start];
    while (queue.length) {
      const key = queue.pop();
      if (seen.has(key)) continue;
      seen.add(key);
      for (const re of follow) {
        for (const spec of specs(files[key], re)) {
          const dep = toKey(spec, key);
          if (dep) queue.push(dep);
        }
      }
    }
    return seen;
  };
  const hasThree = (key) => files[key].includes(THREE_MARKER);

  const problems = [];
  const summary = [];
  for (const [page, html] of Object.entries(pages).sort()) {
    const roots = new Set();
    for (const m of html.matchAll(/<script\b[^>]*\btype=["']?module["']?[^>]*>([\s\S]*?)<\/script>/g)) {
      const src = /\bsrc=["']?([^"'\s>]+)/.exec(m[0].slice(0, m[0].indexOf('>') + 1));
      if (src) {
        const key = toKey(src[1]);
        if (key) roots.add(key);
      } else {
        for (const spec of specs(m[1], staticImport)) {
          const key = toKey(spec);
          if (key) roots.add(key);
        }
      }
    }
    for (const m of html.matchAll(/<link\b[^>]*\brel=["']?modulepreload["']?[^>]*>/g)) {
      const href = /\bhref=["']?([^"'\s>]+)/.exec(m[0]);
      const key = href && toKey(href[1]);
      if (key) roots.add(key);
    }

    const eager = closure(roots, [staticImport]);
    for (const key of eager) {
      if (hasThree(key)) problems.push(`${page}: ${key} loads before first paint and contains three.js ("${THREE_MARKER}")`);
    }

    // Everything reachable through import() from the eager scripts, and what those chunks import in turn.
    const lazyRoots = [];
    for (const key of eager) for (const spec of specs(files[key], dynamicImport)) {
      const dep = toKey(spec, key);
      if (dep && !eager.has(dep)) lazyRoots.push(dep);
    }
    const lazy = [...closure(lazyRoots, [staticImport, dynamicImport])].filter((k) => !eager.has(k));
    const threeLazy = lazy.filter(hasThree);
    if (/\sdata-cuff-stage\b/.test(html) && threeLazy.length === 0) {
      problems.push(`${page}: shows a Cuff stage, but no lazy chunk reached through import() holds three.js`);
    }

    const gzKB = [...eager].reduce((n, key) => n + gzipSync(files[key]).length, 0) / 1024;
    if (page === 'index.html') {
      if (gzKB > BUDGET_KB) problems.push(`index.html: eager JS is ${gzKB.toFixed(1)} KB gzip, over the ${BUDGET_KB} KB budget`);
      summary.unshift(`index.html ${eager.size} eager files, ${gzKB.toFixed(1)} KB gzip eager (budget ${BUDGET_KB} KB)`);
    }
    if (threeLazy.length) {
      const kb = threeLazy.reduce((n, key) => n + gzipSync(files[key]).length, 0) / 1024;
      summary.push(`${page} loads three.js lazily (${threeLazy.join(', ')}, ${kb.toFixed(1)} KB gzip)`);
    }
  }
  return { problems, summary: summary.join('; ') };
}

/** Reads every built page and every script in dist/_astro, for analyzeBundle. */
export function readDist(dist) {
  const pages = {};
  const files = {};
  for (const e of readdirSync(dist, { recursive: true, withFileTypes: true })) {
    if (!e.isFile()) continue;
    const path = relative(dist, join(e.parentPath, e.name)).split(sep).join('/');
    if (path.endsWith('.html')) pages[path] = readFileSync(join(dist, path), 'utf8');
    else if (path.startsWith('_astro/') && /\.m?js$/.test(path)) files[path.slice('_astro/'.length)] = readFileSync(join(dist, path), 'utf8');
  }
  return { pages, files };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const dist = fileURLToPath(new URL('../dist', import.meta.url));
  if (!existsSync(join(dist, 'index.html'))) {
    console.error('check-bundle: dist/index.html not found. Run npm run build first.');
    process.exit(1);
  }
  const { problems, summary } = analyzeBundle(readDist(dist));
  for (const p of problems) console.error(`check-bundle: FAIL ${p}`);
  console.log(`check-bundle: ${problems.length ? 'FAIL' : 'ok'}: ${summary}`);
  process.exit(problems.length ? 1 : 0);
}
