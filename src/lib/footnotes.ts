// Footnote honesty check for built pages (run by scripts/check-footnotes.mjs). Pure: no file access.
// Every mark must point at a footnote on its own page whose source name and link match SOURCES.
import { decodeEntities } from './words.ts';

export type FootnoteProblem = { rule: string; snippet: string };
type SourceLike = { name: string; href: string; rest: string };

const clean = (s: string) => decodeEntities(s).replace(/[­​]/g, '').replace(/\s+/g, ' ').trim();
const text = (html: string) => clean(html.replace(/<[^>]*>/g, ''));
const attr = (tag: string, name: string) => {
  const m = tag.match(new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i'));
  return m ? decodeEntities(m[1] ?? m[2] ?? '') : null;
};
const hasClass = (tag: string, cls: string) => (attr(tag, 'class') ?? '').split(/\s+/).includes(cls);

export function countMarks(html: string): number {
  return [...html.matchAll(/<a\b[^>]*>/gi)].filter((m) => hasClass(m[0], 'fn-ref')).length;
}

export function checkFootnotes(html: string, sources: readonly SourceLike[]): FootnoteProblem[] {
  const problems: FootnoteProblem[] = [];
  const add = (rule: string, snippet: string) => problems.push({ rule, snippet: snippet.slice(0, 160) });

  // Footnote items: <li id> inside <ol class="fn-list">.
  const items = new Map<string, string>();
  const seen = new Set<string>();
  for (const ol of html.matchAll(/<ol\b[^>]*>([\s\S]*?)<\/ol>/gi)) {
    if (!hasClass(ol[0].match(/^<ol\b[^>]*>/i)![0], 'fn-list')) continue;
    for (const li of ol[1].matchAll(/<li\b([^>]*)>([\s\S]*?)<\/li>/gi)) {
      const id = attr(` ${li[1]}`, 'id');
      if (id === null) continue;
      if (seen.has(id)) add('duplicate-id', id);
      seen.add(id);
      items.set(id, li[2]);
    }
  }

  const pointed = new Set<string>();
  for (const m of html.matchAll(/<a\b[^>]*>/gi)) {
    const tag = m[0];
    if (!hasClass(tag, 'fn-ref')) continue;
    const href = attr(tag, 'href') ?? '';
    const id = href.startsWith('#') ? href.slice(1) : '';
    const body = items.get(id);
    if (body === undefined) {
      add('missing-target', `${href} is not a fn-list item on this page`);
      continue;
    }
    pointed.add(id);
    const markName = clean(attr(tag, 'aria-label') ?? '').replace(/^Source \d+:\s*/, '');
    const link = body.match(/<a\b([^>]*)>([\s\S]*?)<\/a>/i);
    if (!link) {
      add('name-mismatch', `${id} has no link`);
      continue;
    }
    const linkText = text(link[2]);
    if (markName !== linkText) add('name-mismatch', `${href}: "${markName}" vs "${linkText}"`);
    const linkHref = attr(` ${link[1]}`, 'href') ?? '';
    const source = sources.find((s) => s.href === linkHref);
    if (!source) add('href-not-in-sources', `${id}: ${linkHref}`);
    else if (clean(source.name) !== linkText) add('source-name-mismatch', `${id}: "${linkText}" vs "${source.name}"`);
  }

  for (const id of items.keys()) if (!pointed.has(id)) add('orphan-footnote', id);
  return problems;
}

export function checkSources(sources: Record<string, SourceLike> | readonly SourceLike[]): FootnoteProblem[] {
  const problems: FootnoteProblem[] = [];
  for (const [key, s] of Object.entries(sources)) {
    if (!s.href.startsWith('https://')) problems.push({ rule: 'source-https', snippet: `${key}: ${s.href}` });
    if (!s.name.trim()) problems.push({ rule: 'source-name', snippet: `${key}: empty name` });
    if (!/\b\d{4}\b/.test(s.rest) || !s.rest.trimEnd().endsWith('.'))
      problems.push({ rule: 'source-rest', snippet: `${key}: ${s.rest}` });
  }
  return problems;
}
