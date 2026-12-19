// Judges the phone speed numbers of scripts/page-audit.mjs against Lighthouse's "good" lines. Kept apart from the audit
// so a test can import it without launching a browser.
export const GOOD = { fcp: 1800, lcp: 2500, cls: 0.1, tbt: 200 };

/**
 * What `--strict-speed` fails on: the loading numbers (first contentful paint, largest contentful paint, layout shift),
 * each the median of the phone loads. Total blocking time is not judged: it climbs with the machine's load, so it is
 * printed and written to the report only. Returns one sentence per miss; empty means the run passes.
 * @param {{ fcp: number, lcp: number, cls: number, tbt?: number }} medians
 * @returns {string[]}
 */
export function judgeSpeed({ fcp, lcp, cls }) {
  const fails = [];
  if (fcp > GOOD.fcp) fails.push(`first contentful paint ${fcp} ms, over Lighthouse's good line ${GOOD.fcp} ms`);
  if (lcp > GOOD.lcp) fails.push(`largest contentful paint ${lcp} ms, over Lighthouse's good line ${GOOD.lcp} ms`);
  if (cls > GOOD.cls) fails.push(`cumulative layout shift ${cls}, over Lighthouse's good line ${GOOD.cls}`);
  return fails;
}
