// The share and search tag rules for the built pages (src/lib/head-check.ts). No build needed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  checkPage, checkRobots, checkSite, readHead, SITE_ROOT, sitemapUrls, type Built, type RuleId,
} from '../src/lib/head-check.ts';

const DESCRIPTION = 'Healm’s app icon, logo, screenshots, and a short description, ready to download.';
const IMAGE = `${SITE_ROOT}share/healm.png`;

const tags = {
  title: '<title>Healm press kit</title>',
  description: `<meta name="description" content="${DESCRIPTION}">`,
  canonical: `<link rel="canonical" href="${SITE_ROOT}press.html">`,
  ogTitle: '<meta property="og:title" content="Healm press kit">',
  ogDescription: `<meta property="og:description" content="${DESCRIPTION}">`,
  ogUrl: `<meta property="og:url" content="${SITE_ROOT}press.html">`,
  ogImage: `<meta property="og:image" content="${IMAGE}">`,
  card: '<meta name="twitter:card" content="summary_large_image">',
};
const NOINDEX = '<meta name="robots" content="noindex, nofollow">';

/** A good page, with some head tags replaced ('' drops one) and more added. Minified, like the build. */
function page(
  replaced: Partial<typeof tags> = {},
  { head = '', body = '', html = 'lang="en" class="theme-auto"' } = {},
): string {
  const all = Object.values({ ...tags, ...replaced }).join('');
  return `<!DOCTYPE html><html ${html}><head><meta charset="utf-8">${all}${head}</head><body><header></header>${body}</body></html>`;
}
const hidden = () => page({ canonical: '' }, { head: NOINDEX });

const built: Built = {
  files: new Set(['index.html', 'press.html', 'investors.html', '404.html', 'share/healm.png', 'sitemap-index.xml']),
  sitemap: new Set([SITE_ROOT, `${SITE_ROOT}press.html`]),
};
const check = (html: string, file = 'press.html', site = built) => checkPage(file, html, site);
const rules = (html: string, file?: string, site?: Built): RuleId[] => check(html, file, site).map((f) => f.rule);

test('a page with every tag passes', () => {
  assert.deepEqual(check(page()), []);
});

test('exactly one non-empty title, counted in the head only', () => {
  assert.deepEqual(rules(page({ title: '' })), ['title']);
  assert.deepEqual(rules(page({ title: '<title>  </title>' })), ['title']);
  assert.deepEqual(rules(page({}, { head: '<title>Again</title>' })), ['title']);
  assert.deepEqual(rules(page({ title: '' }, { body: '<svg><title>Ring</title></svg>' })), ['title']);
  assert.deepEqual(check(page({}, { body: '<svg><title>Ring</title></svg>' })), []);
  assert.deepEqual(check(page({}, { head: '<!-- <title>old</title> --><script>"<title>"</script>' })), []);
});

test('<html lang="en">, whatever else the tag carries', () => {
  assert.deepEqual(check(page({}, { html: 'class="theme-dark" lang="en"' })), []);
  assert.deepEqual(rules(page({}, { html: 'class="theme-dark"' })), ['lang']);
  assert.deepEqual(rules(page({}, { html: 'lang="fr"' })), ['lang']);
});

test('one meta description of 50 to 170 characters, measured after decoding', () => {
  const of = (content: string) => rules(page({ description: `<meta name="description" content="${content}">` }));
  assert.deepEqual(rules(page({ description: '' })), ['description']);
  assert.deepEqual(rules(page({}, { head: tags.description })), ['description']);
  assert.deepEqual(of('a'.repeat(49)), ['description']);
  assert.deepEqual(of('a'.repeat(50)), []);
  assert.deepEqual(of('a'.repeat(170)), []);
  assert.deepEqual(of('a'.repeat(171)), ['description']);
  assert.deepEqual(of('&amp;'.repeat(49)), ['description']);
  assert.deepEqual(of(`${'a'.repeat(169)}&#39;`), []);
});

test('apostrophes, entities and ">" inside attribute values are read whole', () => {
  const content = (html: string) => readHead(html).metas[0]!.get('content');
  assert.equal(content('<head><meta content="Healm\'s > &quot;kit&quot; &amp; more"></head>'), 'Healm\'s > "kit" & more');
  assert.equal(content("<head><meta content='a \"b\" c'></head>"), 'a "b" c');
});

test('an indexable page has one absolute canonical to a page in dist', () => {
  const of = (href: string) => rules(page({ canonical: `<link rel="canonical" href="${href}">` }));
  assert.deepEqual(rules(page({ canonical: '' })), ['canonical']);
  assert.deepEqual(rules(page({}, { head: tags.canonical })), ['canonical']);
  assert.deepEqual(of('/healm-site/press.html'), ['canonical']);
  assert.deepEqual(of('https://example.com/healm-site/press.html'), ['canonical']);
  assert.deepEqual(of(`${SITE_ROOT}gone.html`), ['canonical']);
  assert.deepEqual(of(IMAGE), ['canonical']);
});

test("the home page's canonical is the site root", () => {
  const home = (href: string) => rules(page({ canonical: `<link rel="canonical" href="${href}">` }), 'index.html');
  assert.deepEqual(home(SITE_ROOT), []);
  assert.deepEqual(home(`${SITE_ROOT}index.html`), ['canonical']);
});

test('a noindex page has no canonical and is not in the sitemap', () => {
  assert.deepEqual(check(hidden(), 'investors.html'), []);
  assert.deepEqual(rules(page({}, { head: NOINDEX }), 'investors.html'), ['canonical']);
  assert.deepEqual(rules(hidden(), 'press.html'), ['sitemap']);
  const extensionless = { ...built, sitemap: new Set([`${SITE_ROOT}investors`]) };
  assert.deepEqual(rules(hidden(), 'investors.html', extensionless), ['sitemap']);
});

test('every indexable page is in the sitemap', () => {
  assert.deepEqual(rules(page(), 'press.html', { ...built, sitemap: new Set([SITE_ROOT]) }), ['sitemap']);
  assert.deepEqual(
    sitemapUrls(`<urlset><url><loc>${SITE_ROOT}</loc></url><url><loc>${SITE_ROOT}a&amp;b.html</loc></url></urlset>`),
    [SITE_ROOT, `${SITE_ROOT}a&b.html`],
  );
});

test('404.html must be noindex', () => {
  assert.deepEqual(check(hidden(), '404.html'), []);
  const site = { ...built, sitemap: new Set([`${SITE_ROOT}404.html`]) };
  const indexable = page({ canonical: `<link rel="canonical" href="${SITE_ROOT}404.html">` });
  assert.deepEqual(rules(indexable, '404.html', site), ['noindex']);
});

test('the four Open Graph tags are present', () => {
  for (const key of ['ogTitle', 'ogDescription', 'ogUrl', 'ogImage'] as const) {
    assert.deepEqual(rules(page({ [key]: '' })), ['open-graph'], key);
  }
  assert.deepEqual(rules(page({ ogTitle: '<meta property="og:title" content="">' })), ['open-graph']);
});

test('og:image is absolute and names a file in dist', () => {
  const of = (content: string) => rules(page({ ogImage: `<meta property="og:image" content="${content}">` }));
  assert.deepEqual(of('/healm-site/share/healm.png'), ['og-image']);
  assert.deepEqual(of(`${SITE_ROOT}share/gone.png`), ['og-image']);
  assert.deepEqual(of('https://example.com/share/healm.png'), ['og-image']);
});

test('twitter:card is summary_large_image', () => {
  assert.deepEqual(rules(page({ card: '' })), ['twitter-card']);
  assert.deepEqual(rules(page({ card: '<meta name="twitter:card" content="summary">' })), ['twitter-card']);
});

const ld = (json: string) => `<script type="application/ld+json">${json}</script>`;

test('JSON-LD parses and carries no ratings or reviews, in head or body', () => {
  const fine = ld('[{"@type":"MobileApplication","offers":{"price":"0"},"description":"a review"}]');
  assert.deepEqual(check(page({}, { head: fine, body: fine })), []);
  assert.deepEqual(rules(page({}, { head: ld('{"a":') })), ['json-ld']);
  assert.deepEqual(rules(page({}, { body: ld('{"aggregateRating":{}}') })), ['json-ld']);
  const [deep] = check(page({}, { head: ld('[{"mainEntity":[{"review":[]}]}]') }));
  assert.equal(deep!.found, 'the site has no ratings to show, found "0.mainEntity.0.review"');
  assert.deepEqual(check(page({}, { body: `<!-- ${ld('nope')} --><script>const a = 'review';</script>` })), []);
});

const robots = `User-agent: *\nAllow: /\n\nSitemap: ${SITE_ROOT}sitemap-index.xml\n`;

test('robots.txt exists and names the sitemap index', () => {
  assert.deepEqual(checkRobots(robots, built.files), []);
  assert.equal(checkRobots(null, built.files).length, 1);
  assert.equal(checkRobots('User-agent: *\n', built.files).length, 1);
  assert.equal(checkRobots(`Sitemap: ${SITE_ROOT}sitemap-0.xml\n`, built.files).length, 1);
  assert.equal(checkRobots(robots, new Set()).length, 1);
});

test('tool pages are skipped, failures name their page, and no pages is a failure', () => {
  const tools: [string, string][] = [['styleguide.html', ''], ['share-card.html', '']];
  assert.deepEqual(checkSite(new Map([['press.html', page()], ...tools]), built, robots), { checked: 1, failures: [] });
  assert.deepEqual(
    checkSite(new Map([['press.html', page({ card: '' })]]), built, robots).failures.map((f) => [f.page, f.rule]),
    [['press.html', 'twitter-card']],
  );
  assert.deepEqual(checkSite(new Map(tools), built, robots).failures.map((f) => f.rule), ['pages']);
});
