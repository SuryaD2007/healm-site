// Page-weight budget: for each built page, sums the bytes of the page, the local CSS/JS/fonts it references,
// the images it loads eagerly, the images it loads lazily, and its videos and posters. Each bucket is checked
// against scripts/page-weight.budget.json. Run after `npm run build`.
//   node scripts/check-page-weight.mjs [distDir] [budgetFile]
//   node scripts/check-page-weight.mjs --write [distDir] [budgetFile]   (re-measure and rewrite the budget)
// Bytes are file sizes on disk (not gzip). Each file counts once per page. For an image, one file is counted:
// the largest candidate of its first <source> (what a modern browser fetches at most), else the <img>'s own
// largest candidate. A video counts its first <source> (or src) and its poster.
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, extname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const BUCKETS = ['page', 'assets', 'eager', 'lazy', 'media'];
const BASE = '/healm-site';
const attr = (tag, name) =>
  tag.match(new RegExp(`(?:^|\\s)${name}\\s*=\\s*("([^"]*)"|'([^']*)')`, 'i'))?.slice(2).find((v) => v !== undefined);

function resolveLocal(dist, ref) {
  if (!ref || /^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(ref)) return null;
  let p = decodeURIComponent(ref.split(/[?#]/)[0]);
  if (p === BASE || p.startsWith(BASE + '/')) p = p.slice(BASE.length);
  const file = join(dist, p);
  if (!file.startsWith(dist + sep)) return null;
  return existsSync(file) && statSync(file).isFile() ? file : null;
}

const largest = (srcset) => {
  const parts = srcset.split(',').map((s) => s.trim().split(/\s+/)).filter((p) => p[0]);
  const w = (p) => parseFloat(p[1] ?? '0') || 0;
  return parts.sort((a, b) => w(b) - w(a))[0]?.[0];
};

export function measurePage(dist, pageFile) {
  const html = readFileSync(join(dist, pageFile), 'utf8');
  const seen = new Set();
  const out = { page: statSync(join(dist, pageFile)).size, assets: 0, eager: 0, lazy: 0, media: 0 };
  const add = (bucket, ref) => {
    const file = resolveLocal(dist, ref);
    if (!file || seen.has(file)) return file;
    seen.add(file);
    out[bucket] += statSync(file).size;
    return file;
  };
  for (const [tag] of html.matchAll(/<link\b[^>]*>/gi)) {
    const rel = (attr(tag, 'rel') ?? '').toLowerCase();
    const href = attr(tag, 'href');
    const as = attr(tag, 'as');
    if (rel === 'stylesheet' || rel === 'modulepreload' || (rel === 'preload' && ['font', 'style', 'script'].includes(as))) {
      const f = add('assets', href);
      if (f && extname(f) === '.css') {
        for (const m of readFileSync(f, 'utf8').matchAll(/url\(\s*["']?([^"')]+\.(?:woff2?|ttf|otf))["']?\s*\)/gi)) {
          const ref = m[1].startsWith('/') ? m[1] : '/' + relative(dist, resolve(dirname(f), m[1])).split(sep).join('/');
          add('assets', ref);
        }
      }
    }
  }
  for (const [tag] of html.matchAll(/<script\b[^>]*>/gi)) add('assets', attr(tag, 'src'));
  for (const [block] of html.matchAll(/<video\b[\s\S]*?<\/video>/gi)) {
    const video = block.match(/<video\b[^>]*>/i)[0];
    const first = block.match(/<source\b[^>]*>/i)?.[0];
    add('media', attr(video, 'poster'));
    add('media', attr(video, 'src') ?? (first && (attr(first, 'src') ?? attr(first, 'data-src'))));
  }
  const body = html.replace(/<video\b[\s\S]*?<\/video>/gi, '');
  for (const [block] of body.matchAll(/<picture\b[\s\S]*?<\/picture>|<img\b[^>]*>/gi)) {
    const img = block.match(/<img\b[^>]*>/i)?.[0];
    if (!img) continue;
    const firstSource = block.startsWith('<picture') ? block.match(/<source\b[^>]*>/i)?.[0] : undefined;
    const srcset = (firstSource && attr(firstSource, 'srcset')) || attr(img, 'srcset');
    const ref = (srcset && largest(srcset)) || attr(img, 'src');
    add((attr(img, 'loading') ?? '').toLowerCase() === 'lazy' ? 'lazy' : 'eager', ref);
  }
  return out;
}

export function listPages(dist) {
  return readdirSync(dist, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile() && e.name.endsWith('.html'))
    .map((e) => relative(dist, join(e.parentPath, e.name)).split(sep).join('/'))
    .sort();
}

const KB = 1024;
// The next 10 KB above the measured bytes (at least 10 KB), plus 10%, rounded up to a whole KB.
export const budgetFor = (bytes) => Math.ceil((Math.max(Math.ceil(bytes / (10 * KB)), 1) * 10 * KB * 1.1) / KB) * KB;

export function checkPageWeight(dist, budgetFile) {
  const failures = [];
  const budget = JSON.parse(readFileSync(budgetFile, 'utf8')).pages ?? {};
  const pages = listPages(dist);
  const measured = {};
  for (const page of pages) {
    const m = (measured[page] = measurePage(dist, page));
    if (!budget[page]) {
      failures.push(`${page}: no budget in the budget file`);
      continue;
    }
    for (const b of BUCKETS) {
      const limit = budget[page].budget?.[b];
      if (typeof limit !== 'number') failures.push(`${page}: no ${b} budget`);
      else if (m[b] > limit) failures.push(`${page}: ${b} is ${m[b]} bytes, budget ${limit}`);
    }
  }
  for (const page of Object.keys(budget)) {
    if (!pages.includes(page)) failures.push(`${page}: budget names a page that no longer exists`);
  }
  return { failures, measured, pages };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  const write = args[0] === '--write';
  if (write) args.shift();
  const dist = args[0] ? resolve(args[0]) : fileURLToPath(new URL('../dist', import.meta.url));
  const budgetFile = args[1] ? resolve(args[1]) : fileURLToPath(new URL('./page-weight.budget.json', import.meta.url));
  if (!existsSync(dist)) {
    console.error('check-page-weight: no dist/. Run `npm run build` first.');
    process.exit(1);
  }
  if (write) {
    const pages = {};
    for (const page of listPages(dist)) {
      const measured = measurePage(dist, page);
      pages[page] = { measured, budget: Object.fromEntries(BUCKETS.map((b) => [b, budgetFor(measured[b])])) };
    }
    const note = 'Bytes per page and bucket. budget = measured rounded up to the next 10 KB, plus 10%. Rewrite with: node scripts/check-page-weight.mjs --write';
    writeFileSync(budgetFile, JSON.stringify({ note, pages }, null, 2) + '\n');
    console.log(`check-page-weight: wrote ${budgetFile}`);
  } else {
    const { failures, pages } = checkPageWeight(dist, budgetFile);
    for (const f of failures) console.log(f);
    if (failures.length) {
      console.error(`check-page-weight: ${failures.length} failure(s) on ${pages.length} pages`);
      process.exit(1);
    }
    console.log(`check-page-weight: ok: ${pages.length} pages`);
  }
}
