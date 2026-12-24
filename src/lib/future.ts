// Features Healm has not launched (the Cuff, video visits, doctor reviews, booking a doctor, home visits) may appear
// only inside a block marked data-future and labelled as coming, in words people can see.
//   - <li data-future>: a roadmap item, labelled Coming next, Later, Coming soon or Plans can change.
//   - any other element, such as <section data-future> (homepage v4): labelled Coming 2027, Coming with the Cuff in
//     2027 (the owner's label for Cuff features, December 14, 2026), Coming later or Coming soon.
// A block without its label excuses nothing: the label is reported and the words inside are checked as usual.
import { attributesOf, extractPage } from './words.ts';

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
  // The Cuff by any name: Healm Cuff, the Cuff, Cuff Slim, Pro or Max.
  /\bcuffs?\b/i,
  new RegExp(`\\b${DOCTOR}[\\s-]+reviews?\\b`, 'i'),
  // The headline's promise, a video visit: "A doctor in one tap."
  new RegExp(`\\b${DOCTOR}s?\\s+in\\s+one\\s+tap\\b`, 'i'),
];

/** The labels a roadmap item (<li data-future>) may carry, lower case. CLAUDE.md names them (tests/words.test.ts). */
export const ITEM_LABELS: readonly string[] = ['coming next', 'later', 'coming soon', 'plans can change'];
/** The labels any other data-future block (a <section>, a card, a line) may carry, lower case. */
export const BLOCK_LABELS: readonly string[] = ['coming 2027', 'coming with the cuff in 2027', 'coming later', 'coming soon'];

const anyOf = (labels: readonly string[]) => new RegExp(labels.map((l) => l.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'i');
const ITEM_LABEL = anyOf(ITEM_LABELS);
const BLOCK_LABEL = anyOf(BLOCK_LABELS);

// Elements with no closing tag.
const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
// A start or end tag, allowing ">" inside quoted attribute values.
const ANY_TAG = /<(\/?)([a-zA-Z][\w-]*)\b(?:[^<>"']|"[^"]*"|'[^']*')*>/g;

// The element helpers below are shared with the Cuff image check (src/lib/cuff-images.ts).
export interface Block {
  name: string;
  start: number;
  end: number;
}

/** Blanks comments, scripts and styles to spaces of the same length, so positions still line up with the page. */
const mask = (html: string) =>
  html.replace(/<!--[\s\S]*?-->|<(script|style|template)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, (m) => ' '.repeat(m.length));

/** Every element in `html` whose start tag passes `wanted`, from its start tag to its own end tag (nesting counted). */
export function elements(html: string, wanted: (tag: string) => boolean): Block[] {
  const found: Block[] = [];
  const open: { name: string; start: number; wanted: boolean }[] = [];
  for (const m of mask(html).matchAll(ANY_TAG)) {
    const [tag, slash, raw] = m;
    const name = raw!.toLowerCase();
    if (!slash) {
      if (VOID.has(name) || tag.endsWith('/>')) {
        if (wanted(tag)) found.push({ name, start: m.index, end: m.index + tag.length });
      } else {
        open.push({ name, start: m.index, wanted: wanted(tag) });
      }
      continue;
    }
    const at = open.map((e) => e.name).lastIndexOf(name);
    if (at < 0) continue;
    // Elements left open inside this one (an unclosed <li> or <p>) end where it ends.
    for (const e of open.splice(at)) {
      if (e.wanted) found.push({ name: e.name, start: e.start, end: e.name === name ? m.index + tag.length : m.index });
    }
  }
  for (const e of open) if (e.wanted) found.push({ name: e.name, start: e.start, end: html.length });
  return found.sort((a, b) => a.start - b.start);
}

const isFuture = (tag: string) => attributesOf(tag).has('data-future');

/** Hidden from people: the hidden attribute, aria-hidden="true", or a screen-reader-only class. */
export const isHidden = (tag: string) => {
  const a = attributesOf(tag);
  return (
    a.has('hidden') ||
    a.get('aria-hidden')?.toLowerCase() === 'true' ||
    /(?:^|\s)(?:sr-only|visually-hidden)(?:\s|$)/.test(a.get('class') ?? '')
  );
};

/** Cuts the given blocks out of `html`, outermost first, each replaced by a space. */
export function cut(html: string, blocks: Block[]): string {
  let out = '';
  let from = 0;
  for (const b of blocks) {
    if (b.start < from) continue; // inside a block already cut
    out += `${html.slice(from, b.start)} `;
    from = b.end;
  }
  return out + html.slice(from);
}

/** The words a person sees in a block: its visible text, without hidden or screen-reader-only parts. */
const seenText = (html: string) => extractPage(cut(html, elements(html, isHidden))).text;

const labelled = (html: string, b: Block) => (b.name === 'li' ? ITEM_LABEL : BLOCK_LABEL).test(seenText(html.slice(b.start, b.end)));

/** The page without its labelled data-future blocks. */
export function stripFuture(html: string): string {
  return cut(html, elements(html, isFuture).filter((b) => labelled(html, b)));
}

export function checkFuture(html: string): FutureProblem[] {
  const problems: FutureProblem[] = [];
  for (const b of elements(html, isFuture)) {
    if (labelled(html, b)) continue;
    problems.push({
      rule: 'future',
      snippet:
        b.name === 'li'
          ? 'a data-future block has no future label (Coming next, Later, Coming soon, Plans can change)'
          : `a data-future <${b.name}> has no visible label (Coming 2027, Coming with the Cuff in 2027, Coming later, Coming soon)`,
    });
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
