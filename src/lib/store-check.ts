// Checks that built pages offer an App Store download only when there is an App Store ID.
import { attributesOf, decodeEntities, extractPage, TAG } from './words.ts';

export interface StoreProblem {
  file: string;
  rule: string;
  snippet: string;
}

const norm = (s: string) => decodeEntities(s).replace(/[‘’]/g, "'").replace(/\s+/g, ' ').toLowerCase();
const DOWNLOAD = 'download on the app store';

export function checkStore(pages: { file: string; html: string }[], appStoreId: string | null): StoreProblem[] {
  const out: StoreProblem[] = [];
  for (const { file, html } of pages) {
    const add = (rule: string, snippet: string) => out.push({ file, rule, snippet: snippet.slice(0, 120) });
    const words = extractPage(html);
    if (!appStoreId) {
      if (norm(words.text).includes(DOWNLOAD)) add('download-text', 'Download on the App Store');
      for (const a of words.attributes) if (norm(a).includes(DOWNLOAD)) add('download-alt', a);
    }
    for (const tag of html.match(TAG) ?? []) {
      const name = /^<([a-zA-Z0-9]+)/.exec(tag)?.[1]?.toLowerCase();
      const attrs = attributesOf(tag);
      const src = decodeEntities(attrs.get('src') ?? '');
      const href = decodeEntities(attrs.get('href') ?? '');
      const badge = (name === 'img' && src.includes('badges/app-store')) || href.includes('badges/app-store');
      const store = /apps\.apple\.com|itms-apps:/i.test(href);
      if (!appStoreId) {
        if (badge) add('badge', tag);
        if (store) add('store-link', tag);
        if (name === 'meta' && attrs.get('name')?.toLowerCase() === 'apple-itunes-app') add('smart-banner', tag);
      } else {
        if (name === 'img' && badge && !(Number(attrs.get('height')) >= 40)) add('badge-height', tag);
        if (/apps\.apple\.com/i.test(href) && !href.includes(`id${appStoreId}`)) add('store-id', tag);
      }
    }
  }
  return out;
}
