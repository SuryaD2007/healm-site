// The price guard. Every price the site shows comes from PRICING.md through src/lib/pricing.ts (the owner approved
// showing prices on December 14, 2026; CLAUDE.md, "Prices only from PRICING.md"). Two checks share this file:
//   - findPrices, on the built pages (scripts/check-words.mjs): a money amount passes only when it is one of
//     PRICING.md's prices (pricedAmounts) or one of the two sourced figures (ALLOWED). When a period follows it
//     ("a month", "/yr"), it must be a price charged for that period. "Free trial" and "% off" always fail.
//   - checkPriceSources, on the source (tests/prices.test.ts and scripts/check-words.mjs): a dollar sign (or its HTML
//     entity) followed by a digit, in any src/**/*.{astro,ts,tsx,mdx} other than src/lib/pricing.ts, fails unless it
//     is one of the two sourced figures. Prices are never typed by hand: write formatUsd(pricing...).
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { pricedAmounts, pricedAmountsPer } from './pricing.ts';

/** Sourced statistics that may stay. An amount passes only as exactly this figure, and never with a period. */
export const ALLOWED: readonly string[] = [
  // The urgent care average: ProblemChapter.astro and investors.astro (docs/SOURCES.md P1).
  '$220',
  // The founder's own story: StoryChapter.astro.
  '$300',
];

const PRICED = { all: pricedAmounts(), month: pricedAmountsPer('month'), year: pricedAmountsPer('year') };

// An amount, and the period right after it when there is one.
const AMOUNT =
  /(?<amount>(?:[$₹]|\b(?:USD|INR)\b)\s?\d[\d,]*(?:\.\d+)?)(?<per>\s*(?:\/\s?(?:mo|month|yr|year)\b|per\s+(?:month|year)\b|(?:a|each|every)\s+(?:month|year)\b|monthly\b|yearly\b|annually\b))?/gi;
const YEARLY = /(?:yr|year)\b|yearly|annually/i;
// A number with a period but no currency: still price wording.
const PERIOD =
  /\d[\d,]*(?:\.\d+)?\s?(?:\/\s?(?:mo|month|yr|year)\b|per\s+(?:month|year)\b|a\s+(?:month|year)\b)/gi;
const WORDING = /\bfree trial\b|%\s?off\b/gi;

export function findPrices(text: string): { snippet: string }[] {
  const hits: string[] = [];
  for (const m of text.matchAll(AMOUNT)) {
    const amount = (m.groups?.amount ?? '').replace(/,+$/, '');
    const per = m.groups?.per;
    if (per) {
      if (!PRICED[YEARLY.test(per) ? 'year' : 'month'].includes(amount)) hits.push(m[0].trim());
    } else if (!ALLOWED.includes(amount) && !PRICED.all.includes(amount)) {
      hits.push(amount);
    }
  }
  for (const m of text.replace(AMOUNT, ' ').matchAll(PERIOD)) hits.push(m[0]);
  for (const m of text.matchAll(WORDING)) hits.push(m[0]);
  return [...new Set(hits)].map((snippet) => ({ snippet }));
}

/** The one file that may write a price: it reads them from PRICING.md. */
export const PRICING_MODULE = 'src/lib/pricing.ts';

/** A dollar sign, or its HTML entity, followed by a digit. */
const TYPED = /(?:\$|&#0*36;|&#x0*24;|&dollar;)[  ]?\d[\d,]*(?:\.\d+)?/gi;

/** Whether the source check reads `path` (relative to the project, forward slashes). */
export function isPriceSource(path: string): boolean {
  return /^src\/.+\.(?:astro|ts|tsx|mdx)$/.test(path) && path !== PRICING_MODULE;
}

/** Every price typed by hand in one file's text, with its line number. */
export function findTypedPrices(source: string): { line: number; snippet: string }[] {
  return source.split('\n').flatMap((text, i) =>
    [...text.matchAll(TYPED)]
      .map((m) => m[0].replace(/,+$/, ''))
      .filter((amount) => !ALLOWED.includes(amount))
      .map((snippet) => ({ line: i + 1, snippet })),
  );
}

/** Every price typed by hand in the files the source check reads. */
export function checkPriceSources(files: { path: string; text: string }[]): { file: string; line: number; snippet: string }[] {
  return files.filter((f) => isPriceSource(f.path)).flatMap((f) => findTypedPrices(f.text).map((p) => ({ file: f.path, ...p })));
}

/** The files under `root`/src that the source check reads, with their text. */
export function readPriceSources(root: string): { path: string; text: string }[] {
  return readdirSync(join(root, 'src'), { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile())
    .map((e) => relative(root, join(e.parentPath, e.name)).split(sep).join('/'))
    .filter(isPriceSource)
    .sort()
    .map((path) => ({ path, text: readFileSync(join(root, path), 'utf8') }));
}
