/**
 * The share and search tags every built page must carry: title, description, canonical, Open Graph, JSON-LD
 * without ratings, the sitemap and robots.txt. Pure, with no file system access: scripts/check-head.mjs reads
 * dist/ and tests/head.test.ts feeds it samples.
 */
import { attributesOf, decodeEntities, TAG } from './words.ts';

/** Where the built site is served (astro.config.mjs: site and base). */
export const SITE_ROOT = 'https://suryad2007.github.io/healm-site/';
export const SITEMAP_INDEX = 'sitemap-index.xml';
/** Tools, not pages. */
export const SKIPPED = new Set(['styleguide.html', 'share-card.html']);
export const DESCRIPTION_LENGTH = { min: 50, max: 170 };

export type RuleId =
  | 'title'
  | 'lang'
  | 'description'
  | 'canonical'
  | 'noindex'
  | 'sitemap'
  | 'open-graph'
  | 'og-image'
  | 'twitter-card'
  | 'json-ld'
  | 'robots'
  | 'pages';

export interface Failure {
  rule: RuleId;
  found: string;
}

export interface PageFailure extends Failure {
  page: string;
}

export interface Built {
  /** Every file in dist/, as a path inside it with "/" separators. */
  files: ReadonlySet<string>;
  /** Every <loc> in dist/sitemap-*.xml. */
  sitemap: ReadonlySet<string>;
}

export interface Head {
  /** The lang of <html>, or null. */
  lang: string | null;
  titles: string[];
  /** The attributes of each <meta> and <link> in <head>, values decoded. */
  metas: Map<string, string>[];
  links: Map<string, string>[];
}

const decoded = (tag: string) => new Map([...attributesOf(tag)].map(([k, v]) => [k, decodeEntities(v)]));

export function readHead(html: string): Head {
  // Scripts, styles and comments can hold text that looks like tags.
  const markup = html.replace(/<!--[\s\S]*?-->|<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, ' ');

  const head: Head = { lang: null, titles: [], metas: [], links: [] };
  let inHead = false;
  for (const m of markup.matchAll(TAG)) {
    const tag = m[0];
    const name = /^<(\/?[a-zA-Z][^\s/>]*)/.exec(tag)?.[1]?.toLowerCase();
    if (name === 'html') head.lang = decoded(tag).get('lang') ?? null;
    else if (name === 'head') inHead = true;
    // Only <head> counts: an inline SVG in the body may have its own <title>.
    else if (name === '/head') break;
    else if (!inHead) continue;
    else if (name === 'meta') head.metas.push(decoded(tag));
    else if (name === 'link') head.links.push(decoded(tag));
    else if (name === 'title') {
      const rest = markup.slice(m.index + tag.length);
      const end = rest.search(/<\/title\s*>/i);
      head.titles.push(decodeEntities(end < 0 ? rest : rest.slice(0, end)).trim());
    }
  }
  return head;
}

/** The text of every application/ld+json block, wherever it is in the page. */
export function jsonLdBlocks(html: string): string[] {
  const blocks = /<!--[\s\S]*?-->|<(script|style)\b((?:[^<>"']|"[^"]*"|'[^']*')*)>([\s\S]*?)<\/\1\s*>/gi;
  return [...html.matchAll(blocks)]
    .filter((m) => m[1]?.toLowerCase() === 'script')
    .filter((m) => decoded(`<script${m[2]}>`).get('type')?.trim().toLowerCase() === 'application/ld+json')
    .map((m) => m[3]!);
}

/** The path to every rating or review key, at any depth. */
function ratingKeys(value: unknown, path = ''): string[] {
  if (value === null || typeof value !== 'object') return [];
  return Object.entries(value).flatMap(([key, child]) => {
    const at = path ? `${path}.${key}` : key;
    return [...(key === 'aggregateRating' || key === 'review' ? [at] : []), ...ratingKeys(child, at)];
  });
}

export function sitemapUrls(xml: string): string[] {
  return [...xml.matchAll(/<loc>([\s\S]*?)<\/loc>/g)].map((m) => decodeEntities(m[1]!).trim());
}

/** The addresses a page could be listed under; the first is the one the site uses. */
const addresses = (file: string) =>
  file === 'index.html'
    ? [SITE_ROOT, `${SITE_ROOT}index.html`]
    : [`${SITE_ROOT}${file}`, `${SITE_ROOT}${file.replace(/\.html$/, '')}`];

/** The path inside dist/ that an address on the site names, or null for an address elsewhere. */
const distPath = (address: string) =>
  address.startsWith(SITE_ROOT) ? address.slice(SITE_ROOT.length) || 'index.html' : null;

const contents = (metas: Map<string, string>[], key: 'name' | 'property', wanted: string) =>
  metas.filter((m) => m.get(key)?.toLowerCase() === wanted).map((m) => (m.get('content') ?? '').trim());

const listed = (found: string[]) =>
  found.length === 0 ? 'none' : `${found.length}: ${found.map((v) => JSON.stringify(v)).join(', ')}`;

/** Every failure on one page. `file` is its name inside dist/. */
export function checkPage(file: string, html: string, { files, sitemap }: Built): Failure[] {
  const { lang, titles, metas, links } = readHead(html);
  const failures: Failure[] = [];
  const fail = (rule: RuleId, found: string) => failures.push({ rule, found });

  if (titles.length !== 1 || !titles[0]) fail('title', `want one non-empty <title>, found ${listed(titles)}`);
  if (lang !== 'en') fail('lang', `want <html lang="en">, found ${lang === null ? 'no lang' : `lang="${lang}"`}`);

  const descriptions = contents(metas, 'name', 'description');
  if (descriptions.length !== 1) {
    fail('description', `want one meta description, found ${listed(descriptions)}`);
  } else {
    const length = [...descriptions[0]!].length;
    const { min, max } = DESCRIPTION_LENGTH;
    if (length < min || length > max) {
      fail('description', `want ${min} to ${max} characters, found ${length}: ${JSON.stringify(descriptions[0])}`);
    }
  }

  const noindex = contents(metas, 'name', 'robots').some((v) => /\b(?:noindex|none)\b/i.test(v));
  const canonicals = links
    .filter((l) => (l.get('rel') ?? '').toLowerCase().split(/\s+/).includes('canonical'))
    .map((l) => l.get('href') ?? '');

  if (file === '404.html' && !noindex) fail('noindex', '404.html must be noindex, found no robots noindex');

  if (noindex) {
    if (canonicals.length > 0) fail('canonical', `a noindex page has no canonical, found ${listed(canonicals)}`);
    for (const address of addresses(file)) {
      if (sitemap.has(address)) fail('sitemap', `a noindex page is listed: ${address}`);
    }
  } else {
    if (canonicals.length !== 1) {
      fail('canonical', `want one canonical, found ${listed(canonicals)}`);
    } else {
      const canonical = canonicals[0]!;
      const target = distPath(canonical);
      if (target === null) {
        fail('canonical', `want an address under ${SITE_ROOT}, found "${canonical}"`);
      } else if (!target.endsWith('.html') || !files.has(target)) {
        fail('canonical', `no such page in dist: "${canonical}"`);
      } else if (file === 'index.html' && !canonical.endsWith('/healm-site/')) {
        fail('canonical', `the home page's ends in /healm-site/, found "${canonical}"`);
      }
    }
    const address = addresses(file)[0]!;
    if (!sitemap.has(address)) fail('sitemap', `an indexable page is not listed: ${address}`);
  }

  for (const property of ['og:title', 'og:description', 'og:url', 'og:image']) {
    if (!contents(metas, 'property', property).some(Boolean)) fail('open-graph', `${property} is missing or empty`);
  }
  for (const image of contents(metas, 'property', 'og:image').filter(Boolean)) {
    const target = distPath(image);
    if (!/^https?:\/\//i.test(image)) fail('og-image', `want an absolute address, found "${image}"`);
    else if (target === null || !files.has(target)) fail('og-image', `no such file in dist: "${image}"`);
  }

  const cards = contents(metas, 'name', 'twitter:card');
  if (cards.length === 0 || cards.some((c) => c !== 'summary_large_image')) {
    fail('twitter-card', `want summary_large_image, found ${listed(cards)}`);
  }

  for (const block of jsonLdBlocks(html)) {
    let data: unknown;
    try {
      data = JSON.parse(block);
    } catch (error) {
      fail('json-ld', `does not parse: ${(error as Error).message}`);
      continue;
    }
    for (const key of ratingKeys(data)) fail('json-ld', `the site has no ratings to show, found "${key}"`);
  }

  return failures;
}

/** robots.txt must exist and name the sitemap index, which must exist too. `robots` is its text, or null. */
export function checkRobots(robots: string | null, files: ReadonlySet<string>): Failure[] {
  if (robots === null) return [{ rule: 'robots', found: 'the file is missing from dist/' }];
  const address = `${SITE_ROOT}${SITEMAP_INDEX}`;
  const named = [...robots.matchAll(/^[ \t]*sitemap:[ \t]*(\S+)/gim)].map((m) => m[1]!);
  const failures: Failure[] = [];
  if (!named.includes(address)) {
    failures.push({ rule: 'robots', found: `want "Sitemap: ${address}", found ${listed(named)}` });
  }
  if (!files.has(SITEMAP_INDEX)) failures.push({ rule: 'robots', found: `${SITEMAP_INDEX} is missing from dist/` });
  return failures;
}

/** The whole build. `pages` holds the top-level .html files of dist/ by name. */
export function checkSite(
  pages: ReadonlyMap<string, string>,
  built: Built,
  robots: string | null,
): { checked: number; failures: PageFailure[] } {
  const checked = [...pages.keys()].filter((file) => !SKIPPED.has(file)).sort();
  const failures: PageFailure[] = checked.flatMap((page) =>
    checkPage(page, pages.get(page)!, built).map((f) => ({ page, ...f })),
  );
  if (checked.length === 0) failures.push({ page: 'dist', rule: 'pages', found: 'no built pages to check' });
  failures.push(...checkRobots(robots, built.files).map((f) => ({ page: 'robots.txt', ...f })));
  return { checked: checked.length, failures };
}
