// Features Healm has not launched may appear only inside a block marked data-future and labelled as coming later.
import { extractPage } from './words.ts';

export interface FutureProblem {
  rule: 'future';
  snippet: string;
}

const DOCTOR = '(?:doctor|clinician|physician)';

export const FUTURE_FEATURES: RegExp[] = [
  new RegExp(`\\bbook(?:ing)?\\s+(?:a|an|your)?\\s*(?:licensed\\s+)?${DOCTOR}s?\\b`, 'i'),
  new RegExp(`\\bvideo\\s+(?:visits?|calls?\\s+with\\s+(?:a\\s+)?${DOCTOR})`, 'i'),
  /\bprescriptions?\s+(?:delivered|delivery|sent)\b/i,
  /\bget\s+prescriptions?\b/i,
  new RegExp(`\\b${DOCTOR}\\s+who\\s+comes\\s+to\\s+your\\s+(?:home|house)\\b`, 'i'),
  /\bhome\s+visits?\b/i,
  /\bhouse\s+calls?\b/i,
  /\bhealm\s+cuff\b/i,
  /\bthe\s+cuff\b/i,
  new RegExp(`\\b${DOCTOR}\\s+reviews?\\b`, 'i'),
];

const FUTURE_LABEL = /coming next|later|coming soon|plans can change/i;
const FUTURE_LI = /<li\b(?=[^>]*\sdata-future(?=[\s=>]))[^>]*>[\s\S]*?<\/li\s*>/gi;

export function stripFuture(html: string): string {
  return html.replace(FUTURE_LI, ' ');
}

export function checkFuture(html: string): FutureProblem[] {
  const problems: FutureProblem[] = [];
  for (const m of html.matchAll(FUTURE_LI)) {
    if (!FUTURE_LABEL.test(extractPage(m[0]).text)) {
      problems.push({
        rule: 'future',
        snippet: 'a data-future block has no future label (Coming next, Later, Coming soon, Plans can change)',
      });
    }
  }
  const { text, attributes } = extractPage(stripFuture(html));
  for (const s of [text, ...attributes]) {
    const straight = s.replace(/[‘’]/g, "'");
    for (const re of FUTURE_FEATURES) {
      const hit = re.exec(straight);
      if (hit) {
        const from = Math.max(0, hit.index - 30);
        problems.push({ rule: 'future', snippet: straight.slice(from, hit.index + hit[0].length + 30).trim() });
      }
    }
  }
  return problems;
}
