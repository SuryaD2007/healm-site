// Every email address on a built page is the site's contact address (site.email in site.ts).
import { decodeEntities, extractPage } from './words.ts';

export interface ContactProblem {
  file: string;
  rule: 'mailto' | 'address' | 'footer';
  snippet: string;
}

/** Domains used for placeholders ('you@example.com', 'name@example.com'). */
export const PLACEHOLDER_DOMAINS = ['example.com', 'example.org'];

// Needs a local part right before the "@", so a handle like "@healm.health" never matches.
const EMAIL = /(?<![\w.%+-])[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g;
const MAILTO = /mailto:([^"'\s<>?#]*)/gi;

export function checkContact(pages: { file: string; html: string }[], email: string): ContactProblem[] {
  const problems: ContactProblem[] = [];
  const want = email.toLowerCase();
  for (const { file, html } of pages) {
    // Comments and non-JSON-LD scripts and styles are not shown; JSON-LD is kept.
    const body = html
      .replace(/<!--[\s\S]*?-->/g, ' ')
      .replace(/<(script|style)\b([^>]*)>[\s\S]*?<\/\1\s*>/gi, (all, _t, attrs: string) =>
        /application\/ld\+json/i.test(attrs) ? all : ' ');
    const decoded = decodeEntities(body);

    for (const m of decoded.matchAll(MAILTO)) {
      let addr = m[1]!;
      try {
        addr = decodeURIComponent(addr);
      } catch {
        // keep the raw text
      }
      if (addr.toLowerCase() !== want) problems.push({ file, rule: 'mailto', snippet: m[0] });
    }
    for (const m of decoded.matchAll(EMAIL)) {
      const addr = m[0].toLowerCase();
      const domain = addr.slice(addr.indexOf('@') + 1);
      if (addr === want || PLACEHOLDER_DOMAINS.includes(domain)) continue;
      problems.push({ file, rule: 'address', snippet: m[0] });
    }

    const footer = extractPage(html).footerText;
    if (footer !== null && !footer.toLowerCase().includes(want)) {
      problems.push({ file, rule: 'footer', snippet: `the footer does not contain ${email}` });
    }
  }
  return problems;
}
