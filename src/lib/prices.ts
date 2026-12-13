// Price guard for the built pages. Healm's prices (plans, Cuff bundles, the doctor-review add-on, video
// visits) live in the app and the App Store only, never on the site. Pure, so the tests and
// scripts/check-words.mjs share it.

/** Sourced statistics that may stay. An amount passes only as exactly this figure. */
export const ALLOWED: readonly string[] = [
  // The urgent care average: CompareChapter.astro, ProblemChapter.astro and investors.astro.
  '$220',
  // The founder's own story: StoryChapter.astro.
  '$300',
];

const AMOUNT = /(?:[$₹]|\b(?:USD|INR)\b)\s?\d[\d,]*(?:\.\d+)?/gi;
const PERIOD =
  /\d[\d,]*(?:\.\d+)?\s?(?:\/\s?(?:mo|month|yr|year)\b|per\s+(?:month|year)\b|a\s+(?:month|year)\b)/gi;
const WORDING = /\bfree trial\b|%\s?off\b/gi;

export function findPrices(text: string): { snippet: string }[] {
  const hits: string[] = [];
  for (const m of text.matchAll(AMOUNT)) {
    if (!ALLOWED.includes(m[0])) hits.push(m[0]);
  }
  for (const re of [PERIOD, WORDING]) {
    for (const m of text.matchAll(re)) hits.push(m[0]);
  }
  return [...new Set(hits)].map((snippet) => ({ snippet }));
}
