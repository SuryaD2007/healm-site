// The scan ring's code (src/scripts/scan-ring.ts, about 3.3 KB gzip with src/lib/scan.ts) is off the home page's
// first load (December 25, 2026): on the home page the ring shows only after a waitlist sign-up and in the face scan
// demo far below the fold, so ScanRing.astro loads it after first paint (src/lib/idle.ts). Whatever drives a ring
// waits for its code: the waitlist's thank-you ring imports it before it fills, the face scan demo waits for the
// element, and the pages and chapters that drive a ring from the start import it up front themselves.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const scripts = (astro: string) => [...astro.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]).join('\n');
const staticRing = /^\s*import\s+['"]@\/scripts\/scan-ring(?:\.ts)?['"];?\s*$/m;
const lazyRing = /import\(\s*['"]@\/scripts\/scan-ring(?:\.ts)?['"]\s*\)/;

test('ScanRing.astro loads the ring code after first paint, not up front', () => {
  const script = scripts(read('src/components/ScanRing.astro'));
  assert.doesNotMatch(script, staticRing, 'no static import of scan-ring: it would put the ring in every page\'s first load');
  assert.match(script, /import\s*\{\s*afterPaint\s*\}\s*from\s*['"]@\/lib\/idle['"]/);
  assert.match(script, /afterPaint\(/);
  assert.match(script, lazyRing);
});

test('the waitlist thank-you ring waits for its code before it fills', () => {
  const src = read('src/scripts/waitlist.ts');
  assert.doesNotMatch(src, staticRing);
  const done = src.slice(src.indexOf('private showDone()'));
  assert.ok(done.length > 0 && src.includes('private showDone()'));
  assert.match(done, lazyRing, 'showDone loads the ring code (at once if it is already there)');
  // The form's own states never wait for the ring: it hides the form, shows the thank-you and moves focus first.
  assert.ok(done.indexOf('done.hidden = false') < done.search(lazyRing));
  assert.ok(done.indexOf('.focus()') < done.search(lazyRing));
  assert.match(done, /setProgress\(1\)/, 'Reduce Motion still shows the ring full');
  assert.match(done, /\.play\(\)/);
});

test('the face scan demo waits for the ring element before it drives it', () => {
  assert.match(read('src/scripts/face-scan-demo.ts'), /customElements\.whenDefined\('healm-scan-ring'\)/);
});

test('scripts that drive a ring from the start import its code up front', () => {
  for (const path of ['src/pages/share-card.astro', 'src/pages/styleguide.astro']) {
    assert.match(scripts(read(path)), staticRing, path);
  }
  for (const path of ['src/scripts/hero.ts', 'src/scripts/chapters/download.ts']) {
    assert.match(read(path), staticRing, path);
  }
});
