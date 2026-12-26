// Keyboard focus follows "Skip to content" and every other in-page link. Runs after a build; no browser, no network.
//
// Checked in headless Chrome on December 26, 2026 (Lenis 1.3.27): after such a link the next Tab lands inside the
// target, with and without Reduce Motion. The browser does that itself when it follows the link: it moves the place
// Tab starts from to the target, sets the hash and adds the Back entry. Lenis (src/scripts/smooth.ts, anchors: true)
// only smooths the scroll on top. So this holds as long as nobody cancels the click, which is what is tested here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const root = join(import.meta.dirname, '..');
const DIST = join(root, 'dist');
const BASE = '/healm-site/';

type Tag = { name: string; attrs: Map<string, string>; raw: string };

/** The opening tags of a page's body, without comments and the bodies of scripts, styles and templates. */
function bodyTags(html: string): Tag[] {
  const clean = html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/(<(script|style|template)\b[^>]*>)[\s\S]*?(<\/\2\s*>)/gi, '$1$3');
  const start = clean.search(/<body\b/i);
  assert.ok(start >= 0, 'the page has a body');
  return [...clean.slice(start).matchAll(/<([a-z][^\s/>]*)((?:"[^"]*"|'[^']*'|[^>"'])*)>/gi)].map((m) => {
    const attrs = new Map<string, string>();
    for (const a of m[2]!.matchAll(/([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g)) {
      attrs.set(a[1]!.toLowerCase(), a[2] ?? a[3] ?? a[4] ?? '');
    }
    return { name: m[1]!.toLowerCase(), attrs, raw: m[0] };
  });
}

/** Can Tab stop here? */
function tabStop({ name, attrs }: Tag): boolean {
  const tabindex = attrs.get('tabindex');
  if (tabindex !== undefined && Number(tabindex) < 0) return false;
  if (tabindex !== undefined && tabindex.trim() !== '') return true;
  if (name === 'a' || name === 'area') return attrs.has('href');
  if (name === 'input') return attrs.get('type') !== 'hidden' && !attrs.has('disabled');
  if (['button', 'select', 'textarea'].includes(name)) return !attrs.has('disabled');
  if (name === 'audio' || name === 'video') return attrs.has('controls');
  return ['summary', 'iframe'].includes(name) || (attrs.has('contenteditable') && attrs.get('contenteditable') !== 'false');
}

const pages = new Map(
  readdirSync(DIST, { recursive: true, encoding: 'utf8' })
    .filter((f) => f.endsWith('.html'))
    .map((f) => [f.replaceAll('\\', '/'), bodyTags(readFileSync(join(DIST, f), 'utf8'))] as const),
);

/** The built page and id that a link with a hash points at; null for a link off the site or without a hash. */
function targetOf(page: string, href: string): { page: string; id: string } | null {
  const origin = 'https://site.invalid';
  const u = new URL(href, `${origin}${BASE}${page}`);
  if (u.origin !== origin || u.hash.length < 2) return null;
  const path = u.pathname.startsWith(BASE) ? u.pathname.slice(BASE.length) : u.pathname;
  return { page: path === '' || path.endsWith('/') ? `${path}index.html` : path, id: decodeURIComponent(u.hash.slice(1)) };
}

test('every link with a hash points at one element that exists and is not hidden', () => {
  const problems: string[] = [];
  const seen = new Set<string>();
  for (const [page, tags] of pages) {
    for (const link of tags.filter((t) => t.name === 'a' && t.attrs.has('href'))) {
      const target = targetOf(page, link.attrs.get('href')!);
      if (!target) continue;
      seen.add(target.id);
      const found = pages.get(target.page)?.filter((t) => t.attrs.get('id') === target.id) ?? [];
      const where = `${page}: ${link.raw} -> ${target.page}#${target.id}`;
      if (found.length !== 1) problems.push(`${where}: ${found.length} elements have that id`);
      for (const t of found) {
        // Tab cannot start from an element that is not rendered.
        if (t.attrs.has('hidden') || t.attrs.has('inert')) problems.push(`${where}: the target is hidden or inert`);
      }
    }
  }
  assert.deepEqual(problems, [], problems.join('\n'));
  for (const id of ['main', 'waitlist']) assert.ok(seen.has(id), `no link to #${id} was found: the scan is broken`);
});

test('"Skip to content" is the first Tab stop in the body and points at <main>', () => {
  assert.ok(pages.size >= 6, `only ${pages.size} pages found`);
  for (const [page, tags] of pages) {
    const first = tags.find(tabStop);
    assert.equal(first?.attrs.get('class'), 'skip-link', `${page}: the first Tab stop is ${first?.raw}`);
    assert.equal(first.attrs.get('href'), '#main', page);
    assert.equal(tags.find((t) => t.attrs.get('id') === 'main')?.name, 'main', page);
    const positive = tags.filter((t) => Number(t.attrs.get('tabindex') ?? 0) > 0).map((t) => t.raw);
    assert.deepEqual(positive, [], `${page}: a positive tabindex comes before the skip link`);
  }
});

test('Lenis scrolls to the target but leaves the click to the browser', async () => {
  // The installed Lenis, with just enough of a page around it to click a link.
  class FakeAnchor { href = 'https://site.invalid/healm-site/#main'; }
  class FakeWindow {}
  const listeners = new Map<string, (event: unknown) => void>();
  const element = { classList: { add() {}, remove() {}, toggle() {} }, className: '', scrollTop: 0, scrollHeight: 5000, scrollWidth: 1000 };
  const win = Object.assign(new FakeWindow(), {
    addEventListener: (type: string, fn: (event: unknown) => void) => { listeners.set(type, fn); },
    removeEventListener() {},
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
    location: { href: 'https://site.invalid/healm-site/' },
    innerWidth: 1000, innerHeight: 800, scrollX: 0, scrollY: 0,
  });
  const fakes = {
    window: win, Window: FakeWindow, document: { documentElement: element }, navigator: { userAgent: 'test' }, HTMLAnchorElement: FakeAnchor,
  };
  const before = Object.keys(fakes).map((k) => [k, Object.getOwnPropertyDescriptor(globalThis, k)] as const);
  for (const [k, value] of Object.entries(fakes)) Object.defineProperty(globalThis, k, { value, configurable: true, writable: true });
  try {
    const { default: Lenis } = await import('lenis');
    const lenis = new Lenis({ anchors: true, autoRaf: false, autoResize: false });
    const scrolledTo: unknown[] = [];
    lenis.scrollTo = (target: unknown) => { scrolledTo.push(target); };
    const cancelled: string[] = [];
    const click = listeners.get('click');
    assert.ok(click, 'Lenis listens for clicks on in-page links');
    click({
      composedPath: () => [new FakeAnchor()],
      preventDefault: () => cancelled.push('preventDefault'),
      stopPropagation: () => cancelled.push('stopPropagation'),
      stopImmediatePropagation: () => cancelled.push('stopImmediatePropagation'),
    });
    assert.deepEqual(scrolledTo, ['#main'], 'Lenis handled the link');
    assert.deepEqual(cancelled, [],
      'this Lenis cancels the click, so the browser no longer moves focus: move it in src/scripts/smooth.ts');
  } finally {
    for (const [k, descriptor] of before) {
      if (descriptor) Object.defineProperty(globalThis, k, descriptor);
      else Reflect.deleteProperty(globalThis, k);
    }
  }
});

/** The text of each addEventListener('click', ...) call, up to its closing bracket. */
function clickListeners(code: string): string[] {
  return [...code.matchAll(/addEventListener\(\s*['"]click['"]/g)].map((m) => {
    let depth = 0;
    for (let i = m.index + 'addEventListener'.length; i < code.length; i++) {
      if (code[i] === '(') depth++;
      else if (code[i] === ')' && --depth === 0) return code.slice(m.index, i + 1);
    }
    return code.slice(m.index);
  });
}

test("no click listener of the site's own cancels an in-page link", () => {
  assert.deepEqual(
    clickListeners(`a.addEventListener('click', (e) => { e.preventDefault(); go(1); }); b();`),
    [`addEventListener('click', (e) => { e.preventDefault(); go(1); })`],
  );
  const cancelling = readdirSync(join(root, 'src'), { recursive: true, encoding: 'utf8' })
    .filter((f) => /\.(ts|tsx|astro)$/.test(f))
    .map((f) => join(root, 'src', f))
    .filter((f) => clickListeners(readFileSync(f, 'utf8')).some((c) => c.includes('preventDefault')))
    .map((f) => relative(root, f).replaceAll('\\', '/'));
  // The old Scan chapter cancels links to #scan to land inside its pinned scroll. No built page has such a link.
  assert.deepEqual(cancelling, ['src/scripts/chapters/scan.ts'],
    'a click listener here cancels clicks: if it can catch an in-page link, it must move focus to the target too');
  for (const [page, tags] of pages) {
    const toScan = tags.filter((t) => t.name === 'a' && t.attrs.get('href')?.endsWith('#scan')).map((t) => t.raw);
    assert.deepEqual(toScan, [], `${page} links to #scan, which src/scripts/chapters/scan.ts cancels without moving focus`);
  }
});
