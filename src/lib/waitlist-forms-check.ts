/**
 * Every waitlist form on a built page posts where site.ts says (waitlistUrl), says whether it is live the way
 * site.ts does (waitlistReady), and every "#waitlist" link has somewhere to land. Pure, with no file system access:
 * scripts/check-waitlist-forms.mjs reads dist/ and tests/waitlist-forms-check.test.ts feeds it samples.
 */
import { attributesOf, decodeEntities, TAG } from './words.ts';

export interface WaitlistFormProblem {
  file: string;
  rule: 'url' | 'ready' | 'outside' | 'action' | 'anchor' | 'none';
  reason: string;
}

/** The id the site's "Join the waitlist" links point at. */
export const WAITLIST_ANCHOR = 'waitlist';

const tagName = (tag: string) => /^<(\/?)([a-zA-Z][^\s/>]*)/.exec(tag);

/** The host of an address that names one ("https://x.io/a", "//x.io/a"), '' for "mailto:" and the like, null for a path on this site. */
function hostOf(address: string): string | null {
  const a = address.trim();
  const m = /^(?:[a-zA-Z][a-zA-Z\d+.-]*:)?\/\/([^/?#]*)/.exec(a);
  if (m) return m[1]!.toLowerCase();
  return /^[a-zA-Z][a-zA-Z\d+.-]*:/.test(a) ? '' : null;
}

export function checkWaitlistForms(
  pages: { file: string; html: string }[],
  expectedUrl: string,
  expectedReady: boolean,
): WaitlistFormProblem[] {
  const problems: WaitlistFormProblem[] = [];
  const wantReady = expectedReady ? 'true' : 'false';
  const wantHost = hostOf(expectedUrl);
  let waitlists = 0;

  for (const { file, html } of pages) {
    const markup = html.replace(/<!--[\s\S]*?-->|<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, ' ');
    let inWaitlist = 0;
    let form: { inside: boolean; reported: boolean } | null = null;
    let anchorLinked = false;
    let anchorFound = false;

    for (const [tag] of markup.matchAll(TAG)) {
      const t = tagName(tag);
      if (!t) continue;
      const closing = t[1] === '/';
      const name = t[2]!.toLowerCase();

      if (closing) {
        if (name === 'healm-waitlist') inWaitlist = Math.max(0, inWaitlist - 1);
        if (name === 'form') form = null;
        continue;
      }
      const attrs = attributesOf(tag);
      if (attrs.get('id') === WAITLIST_ANCHOR) anchorFound = true;

      if (name === 'a' || name === 'area') {
        if (decodeEntities(attrs.get('href') ?? '').trim() === `#${WAITLIST_ANCHOR}`) anchorLinked = true;
      } else if (name === 'healm-waitlist') {
        waitlists++;
        inWaitlist++;
        const url = attrs.get('data-url');
        if (url !== expectedUrl) {
          problems.push({
            file,
            rule: 'url',
            reason: `data-url is ${url === undefined ? 'missing' : JSON.stringify(url)}, site.waitlistUrl is ${expectedUrl}`,
          });
        }
        const ready = attrs.get('data-ready');
        if (ready !== 'true' && ready !== 'false') {
          problems.push({
            file,
            rule: 'ready',
            reason: `data-ready is ${ready === undefined ? 'missing' : JSON.stringify(ready)}, it must be "true" or "false"`,
          });
        } else if (ready !== wantReady) {
          problems.push({ file, rule: 'ready', reason: `data-ready is "${ready}", waitlistReady is ${expectedReady}` });
        }
      } else if (name === 'form') {
        form = { inside: inWaitlist > 0, reported: false };
        const action = attrs.get('action');
        if (action !== undefined) {
          const host = hostOf(decodeEntities(action));
          if (host !== null && host !== wantHost) {
            problems.push({ file, rule: 'action', reason: `form action ${JSON.stringify(action)} points to another host` });
          }
        }
      } else if (name === 'input' && form && !form.inside && !form.reported) {
        if ((attrs.get('type') ?? '').toLowerCase() === 'email') {
          form.reported = true;
          problems.push({ file, rule: 'outside', reason: 'a form with an email input sits outside a <healm-waitlist>' });
        }
      }
    }

    if (anchorLinked && !anchorFound) {
      problems.push({
        file,
        rule: 'anchor',
        reason: `links to #${WAITLIST_ANCHOR} but has no element with id="${WAITLIST_ANCHOR}"`,
      });
    }
  }

  if (waitlists === 0) {
    problems.push({ file: '(all pages)', rule: 'none', reason: 'no built page has a <healm-waitlist>' });
  }
  return problems;
}
