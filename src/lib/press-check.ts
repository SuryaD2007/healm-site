/**
 * The press kit zip's checks (scripts/check-press-kit.mjs, tests/press-check.test.ts): every listed file is inside
 * and unchanged, and the README keeps to the site's words. Pure: the script reads the files.
 */
import { MEDICAL_CLAIMS, NEGATED, SOCIAL_PROOF } from './words.ts';

export type PressRule =
  | 'missing-file' | 'changed-file' | 'extra-file' | 'readme' | 'safety-line'
  | 'medical-claim' | 'social-proof' | 'price' | 'wellness' | 'contact';

export interface PressProblem {
  rule: PressRule;
  detail: string;
}

export const README_PATH = 'healm-press-kit/README.txt';

const PRICE = /[$₹]\s?\d|\b(?:USD|INR)\s?\d|\d\s?(?:USD|INR)\b/;
const WELLNESS = /\babnormal\b|\byou have\b|\byou're sick\b/i;
const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;

const same = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((x, i) => x === b[i]);

export function checkPressKit(
  entries: { name: string; data: Uint8Array }[],
  expected: { files: [string, Uint8Array][]; email: string },
): PressProblem[] {
  const problems: PressProblem[] = [];
  const add = (rule: PressRule, detail: string) => problems.push({ rule, detail });
  const byName = new Map(entries.map((e) => [e.name, e.data]));

  for (const [name, bytes] of expected.files) {
    const got = byName.get(name);
    if (!got) add('missing-file', name);
    else if (!same(got, bytes)) add('changed-file', name);
  }
  const listed = new Set([README_PATH, ...expected.files.map(([n]) => n)]);
  for (const e of entries) if (!listed.has(e.name)) add('extra-file', e.name);

  const readmeBytes = byName.get(README_PATH);
  if (!readmeBytes) {
    add('readme', `${README_PATH} is missing`);
    return problems;
  }
  const text = new TextDecoder().decode(readmeBytes);
  const straight = text.replace(/[‘’]/g, "'");

  if (!text.includes('not diagnosis or treatment')) add('safety-line', 'the README is missing "not diagnosis or treatment"');

  const claimed: [number, number][] = [];
  for (const pattern of MEDICAL_CLAIMS) {
    for (const m of straight.matchAll(pattern)) {
      const end = m.index + m[0].length;
      if (claimed.some(([from, to]) => m.index < to && end > from)) continue;
      if (NEGATED.test(straight.slice(0, m.index))) continue;
      claimed.push([m.index, end]);
      add('medical-claim', m[0]);
    }
  }
  for (const pattern of SOCIAL_PROOF) for (const m of straight.matchAll(pattern)) add('social-proof', m[0]);

  const price = straight.match(PRICE);
  if (price) add('price', price[0]);
  const wellness = straight.match(WELLNESS);
  if (wellness) add('wellness', wellness[0]);
  for (const email of straight.match(EMAIL) ?? []) {
    if (email !== expected.email) add('contact', `${email} is not ${expected.email}`);
  }
  return problems;
}
