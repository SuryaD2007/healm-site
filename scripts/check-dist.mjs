// Checks the built site in dist/ (run `npm run build` first):
//   node scripts/check-dist.mjs
// Fails (exit 1) and lists every problem with its file and value. No dependencies, no network.
import { readdirSync, readFileSync, existsSync, statSync } from 'node:fs';
import { join, relative, resolve, posix } from 'node:path';

const DIST = resolve('dist');
const BASE = (process.env.SITE_BASE ?? '/healm-site').replace(/\/$/, '');

// Known problems in files whose words change only with the owner's approval. Each entry is
// "file|kind|value" and must have a reason. Keep this list short.
const ALLOW = [
  // (none)
];

if (!existsSync(DIST)) {
  console.error('dist/ not found. Run `npm run build` first.');
  process.exit(1);
}

const problems = [];
const warnings = [];
const problem = (file, kind, value) => {
  if (ALLOW.includes(`${file}|${kind}|${value}`)) return;
  problems.push(`${file}: ${kind}: ${value}`);
};

function walk(dir) {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

const all = walk(DIST);
const htmlFiles = all.filter((f) => f.endsWith('.html'));

for (const p of ['index.html', 'privacy.html', 'support.html', 'terms.html']) {
  if (!existsSync(join(DIST, p))) problem(`dist/${p}`, 'missing page', p);
}

// Tags and attributes, by a small scanner. Comments, script and style bodies are blanked first.
function strip(html) {
  return html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, (m) => m.slice(0, m.indexOf('>') + 1) + `</${/^<script/i.test(m) ? 'script' : 'style'}>`);
}
function tags(html, name) {
  const re = new RegExp(`<${name}(?=[\\s/>])((?:"[^"]*"|'[^']*'|[^>"'])*)>`, 'gi');
  return [...html.matchAll(re)].map((m) => ({ raw: m[0], attrs: attrsOf(m[1]), index: m.index }));
}
function attrsOf(s) {
  const out = {};
  for (const m of s.matchAll(/([^\s=/"'>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g)) {
    out[m[1].toLowerCase()] = m[2] ?? m[3] ?? m[4] ?? '';
  }
  return out;
}

let links = 0;
function resolves(fileAbs, value) {
  let v = value.trim().replace(/[?#].*$/, '');
  if (v === '') return true; // same-page hash or query
  let path;
  if (v.startsWith('/')) {
    if (v === BASE || v.startsWith(BASE + '/')) v = v.slice(BASE.length);
    else if (BASE !== '') return false; // root path outside the base
    path = posix.normalize(decodeURIComponent(v));
  } else {
    const dirRel = relative(DIST, join(fileAbs, '..')).split('\\').join('/');
    // Pages are files at the site root or in a folder; relative paths resolve from the page's own address.
    path = posix.normalize('/' + posix.join(dirRel, decodeURIComponent(v)));
  }
  path = path.replace(/^\/+/, '');
  if (path === '' || path.endsWith('/')) path += 'index.html';
  const abs = join(DIST, path);
  if (existsSync(abs) && statSync(abs).isFile()) return true;
  if (existsSync(abs + '.html')) return true;
  return false;
}

for (const file of htmlFiles) {
  const name = 'dist/' + relative(DIST, file).split('\\').join('/');
  const html = strip(readFileSync(file, 'utf8'));

  // links and sources
  for (const tag of tags(html, '[a-z][a-z0-9-]*')) {
    for (const attr of ['href', 'src']) {
      const v = tag.attrs[attr];
      if (v === undefined) continue;
      if (/^(mailto:|tel:|data:|javascript:|#)/i.test(v) || v.trim() === '') continue;
      if (/^http:\/\//i.test(v)) {
        problem(name, 'external link uses http://', v);
        continue;
      }
      if (/^(https:)?\/\//i.test(v)) continue;
      links++;
      if (!resolves(file, v)) problem(name, `broken ${attr}`, v);
    }
  }

  // images
  for (const img of tags(html, 'img')) {
    if (!('alt' in img.attrs)) problem(name, 'img without alt', img.attrs.src ?? img.raw.slice(0, 80));
  }

  // exactly one h1
  const h1 = (html.match(/<h1(?=[\s>])/gi) ?? []).length;
  if (h1 !== 1) problem(name, 'expected exactly one <h1>', `found ${h1}`);

  // waitlist form
  if (/data-form\b|class="[^"]*waitlist-form/.test(html)) {
    const inputs = tags(html, 'input');
    const labels = tags(html, 'label');
    const email = inputs.find((i) => i.attrs.type === 'email' || i.attrs.name === 'email');
    if (!email) problem(name, 'waitlist form', 'no email input');
    else {
      const id = email.attrs.id;
      const labelled =
        email.attrs['aria-label']?.trim() ||
        (id && labels.some((l) => l.attrs.for === id)) ||
        wrappedByLabel(html, email.index);
      if (!labelled) problem(name, 'waitlist email input has no label', email.raw.slice(0, 80));
    }
    const hp = inputs.find((i) => 'data-honeypot' in i.attrs || i.attrs.name === 'website');
    if (!hp) problem(name, 'waitlist form', 'no honeypot field');
    else {
      const hidden =
        'aria-hidden' in hp.attrs || 'hidden' in hp.attrs || hp.attrs.tabindex === '-1' || hp.attrs.type === 'hidden';
      if (!hidden) problem(name, 'honeypot not hidden from people', hp.raw.slice(0, 80));
    }
  }
}

function wrappedByLabel(html, idx) {
  const before = html.slice(0, idx);
  return before.lastIndexOf('<label') > before.lastIndexOf('</label>');
}

// The waitlist URL placeholder is the owner's to fill in later: warn only.
for (const f of all.filter((f) => /\.(html|js|mjs)$/.test(f))) {
  if (readFileSync(f, 'utf8').includes('REPLACE-WITH')) {
    warnings.push(`waitlist URL is still the REPLACE-WITH placeholder (in dist/${relative(DIST, f)})`);
    break;
  }
}

for (const w of warnings) console.warn('warning: ' + w);
for (const p of problems) console.error('problem: ' + p);
console.log(`check-dist: ${htmlFiles.length} pages checked, ${links} links checked, ${problems.length} problems`);
process.exit(problems.length ? 1 : 0);
