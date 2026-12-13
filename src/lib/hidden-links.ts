/**
 * No public page may link to a page meant to be reached only by a shared link, or to a tool. Hidden pages are the
 * built pages whose <meta name="robots"> says noindex or none (404.html aside). Pure, with no file system access:
 * scripts/check-hidden-links.mjs reads dist/ and tests/hidden-links.test.ts feeds it samples.
 */
import { readHead, SITE_ROOT } from './head-check.ts';
import { attributesOf, decodeEntities, TAG } from './words.ts';

export interface HiddenLinkFailure {
  page: string;
  href: string;
  hidden: string;
}

const isNoindex = (html: string) =>
  readHead(html).metas.some(
    (m) => m.get('name')?.toLowerCase() === 'robots' && /\b(?:noindex|none)\b/i.test(m.get('content') ?? ''),
  );

/** The built pages that are noindex, except 404.html (noindex by design, and it may be linked). */
export function hiddenPages(pages: ReadonlyMap<string, string>): Set<string> {
  return new Set([...pages].filter(([file, html]) => file !== '404.html' && isNoindex(html)).map(([file]) => file));
}

/** Every href of an <a> or <area>, outside comments, scripts and styles. */
function hrefs(html: string): string[] {
  const markup = html.replace(/<!--[\s\S]*?-->|<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, ' ');
  const found: string[] = [];
  for (const [tag] of markup.matchAll(TAG)) {
    const name = /^<([a-zA-Z][^\s/>]*)/.exec(tag)?.[1]?.toLowerCase();
    if (name !== 'a' && name !== 'area') continue;
    const href = attributesOf(tag).get('href');
    if (href !== undefined) found.push(decodeEntities(href).trim());
  }
  return found;
}

/** The file inside dist/ that an href on `page` reaches, or null for an address outside the site. */
function target(page: string, href: string): string | null {
  let url: URL;
  try {
    url = new URL(href, `${SITE_ROOT}${page}`);
  } catch {
    return null;
  }
  const root = new URL(SITE_ROOT);
  if (url.origin !== root.origin || !url.pathname.startsWith(root.pathname)) return null;
  let path: string;
  try {
    path = decodeURIComponent(url.pathname).slice(root.pathname.length);
  } catch {
    return null;
  }
  return path === '' || path.endsWith('/') ? `${path}index.html` : path;
}

export function checkHiddenLinks(pages: ReadonlyMap<string, string>): HiddenLinkFailure[] {
  const hidden = hiddenPages(pages);
  const failures: HiddenLinkFailure[] = [];
  for (const [page, html] of [...pages].sort(([a], [b]) => a.localeCompare(b))) {
    if (hidden.has(page)) continue;
    for (const href of hrefs(html)) {
      const path = target(page, href);
      if (path === null) continue;
      const reached = [path, `${path}.html`].find((p) => hidden.has(p));
      if (reached) failures.push({ page, href, hidden: reached });
    }
  }
  return failures;
}
