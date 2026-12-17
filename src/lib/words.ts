/**
 * The words every built page must keep to (CLAUDE.md, "Words" and "App footage"): no medical claims, no fake
 * social proof, no emoji, no competitor names, the safety line in the footer, and the AI face labelled as one
 * wherever it is shown. Pure, with no file system access: scripts/check-words.mjs reads dist/ and
 * tests/words.test.ts feeds it samples.
 */

export type RuleId =
  | 'medical-claim'
  | 'social-proof'
  | 'emoji'
  | 'safety-line'
  | 'ai-label'
  | 'wellness-wording'
  | 'retired-wording'
  | 'free-offer'
  | 'competitor';

export interface Problem {
  rule: RuleId;
  snippet: string;
}

export interface PageWords {
  /** The visible text. */
  text: string;
  /** Descriptions, titles, alt and aria-label values: read or shown to people, outside the visible text. */
  attributes: string[];
  /** The visible text of the site footer, or null when the page has none. */
  footerText: string | null;
  /** True when the page's JSON-LD has a `price` of 0 (a free offer: paid plans are coming). */
  zeroPrice?: boolean;
  /**
   * True when the page shows an AI-generated face: a file named ai-face* (the loops ai-face.* and the face scan
   * demo's ai-face-scan.*, and their posters ai-face-first.png and ai-face-scan-poster.png).
   */
  aiFace?: boolean;
}

export const AI_LABEL = 'AI-generated face for demo';

/**
 * A file of an AI face: the loops in public/media (ai-face.*, and the face scan demo's ai-face-scan.*) and their
 * posters, which Astro renames ai-face-first.<hash>.webp and ai-face-scan-poster.<hash>.webp.
 */
const AI_FACE_FILE = /(?:^|[\s/,("'])ai-face[\w.-]*\.(?:mp4|webm|mov|m4v|png|jpe?g|webp|avif|gif)\b/i;

const CONTEXT = 40;

const ENTITIES: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ensp: ' ', emsp: ' ', thinsp: ' ',
  shy: '­', num: '#', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', ndash: '–', mdash: '—',
  hellip: '…', middot: '·', bull: '•', times: '×', deg: '°', copy: '©', reg: '®', trade: '™', larr: '←',
  rarr: '→', star: '☆', starf: '★', hearts: '♥',
};

export function decodeEntities(s: string): string {
  return s.replace(/&(#[xX][0-9a-fA-F]+|#\d+|[a-zA-Z]+);/g, (whole, body: string) => {
    if (body[0] !== '#') return ENTITIES[body] ?? whole;
    const code = /^#x/i.test(body) ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10);
    return code <= 0x10ffff ? String.fromCodePoint(code) : whole;
  });
}

const clean = (s: string) => decodeEntities(s).replace(/[­​]/g, '').replace(/\s+/g, ' ').trim();

// A tag, allowing ">" inside quoted attribute values.
export const TAG = /<[a-zA-Z/!](?:[^<>"']|"[^"]*"|'[^']*')*>/g;
// Formatting tags sit inside words and sentences; every other tag separates them.
const INLINE = /^<\/?(?:b|i|em|strong|u|mark|small)[\s/>]/i;

const visible = (html: string) => clean(html.replace(TAG, (tag) => (INLINE.test(tag) ? '' : ' ')));

export function attributesOf(tag: string): Map<string, string> {
  const found = new Map<string, string>();
  const body = tag.replace(/^<[^\s/>]+/, '');
  for (const m of body.matchAll(/([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)) {
    found.set(m[1]!.toLowerCase(), m[2] ?? m[3] ?? m[4] ?? '');
  }
  return found;
}

const META_WORDS = /^(?:description|title|(?:og|twitter):(?:description|title|image:alt|site_name))$/i;

const JSON_LD_TEXT_KEYS = new Set(['name', 'description', 'text', 'headline', 'alternativeName']);

/** Pushes the string values of the text keys, at any depth. URLs, @type, @context and prices are not text keys. */
function collectJsonLd(value: unknown, out: string[], flags: { zeroPrice: boolean }): void {
  if (Array.isArray(value)) {
    for (const item of value) collectJsonLd(item, out, flags);
  } else if (value && typeof value === 'object') {
    for (const [key, item] of Object.entries(value)) {
      if (key === 'price' && (typeof item === 'string' || typeof item === 'number') && /^0*(?:\.0*)?$/.test(String(item).trim()) && String(item).trim() !== '') {
        flags.zeroPrice = true;
      }
      if (JSON_LD_TEXT_KEYS.has(key) && typeof item === 'string') out.push(clean(item));
      else collectJsonLd(item, out, flags);
    }
  }
}

export function extractPage(html: string): PageWords {
  // One pass, so a "<!--" inside a script cannot swallow the page. JSON-LD is a script: its text
  // (what search results show) is read first, then the script is stripped like any other.
  const attributes: string[] = [];
  const flags = { zeroPrice: false };
  const body = html.replace(/<!--[\s\S]*?-->|<(script|style)\b([^>]*)>([\s\S]*?)<\/\1\s*>/gi, (_all, tag, attrs, inner) => {
    if (tag?.toLowerCase() === 'script' && /\btype\s*=\s*["']?application\/ld\+json\b/i.test(attrs)) {
      try {
        collectJsonLd(JSON.parse(inner), attributes, flags);
      } catch {
        // Not valid JSON: say so, so the page gets fixed rather than silently unchecked.
        attributes.push('invalid JSON-LD');
      }
    }
    return ' ';
  });

  let aiFace = false;
  for (const [tag] of body.matchAll(TAG)) {
    if (tag.startsWith('</')) continue;
    const found = attributesOf(tag);
    // src, srcset, data-src, poster, style: any attribute that names a file of the face.
    if (!aiFace && [...found.values()].some((v) => AI_FACE_FILE.test(v))) aiFace = true;
    const values = [found.get('alt'), found.get('aria-label'), found.get('title')];
    if (/^<meta\b/i.test(tag) && META_WORDS.test(found.get('name') ?? found.get('property') ?? '')) {
      values.push(found.get('content'));
    }
    for (const value of values) if (value) attributes.push(clean(value));
  }

  let footerText: string | null = null;
  for (const m of body.matchAll(TAG)) {
    if (!/^<footer\b/i.test(m[0])) continue;
    if (!(attributesOf(m[0]).get('class') ?? '').split(/\s+/).includes('site-footer')) continue;
    const rest = body.slice(m.index);
    const end = rest.search(/<\/footer\s*>/i);
    footerText = visible(end < 0 ? rest : rest.slice(0, end));
    break;
  }

  return { text: visible(body), attributes, footerText, zeroPrice: flags.zeroPrice, aiFace };
}

// Patterns are matched against text with curly apostrophes made straight.

/**
 * A negation that governs the claim right after it: "not a", "doesn't", "does not diagnose, treat, or".
 * Anything else in between ("not only", "No waiting:") leaves the claim standing.
 */
export const NEGATED =
  /(?:\b(?:not|never|no|cannot)|n't)\s+(?:(?:a|an|your|the|be|being|meant to|intended to|designed to|able to)\s+)*(?:(?:diagnose|treat|cure|prevent|prescribe|replace)(?:\s*,\s*|\s+)(?:(?:or|and|nor)\s+)?)*$/i;

const CLINICIAN = '(?:doctor|clinician|physician|dermatologist|therapist)';

export const MEDICAL_CLAIMS: RegExp[] = [
  /\bHealm\s+(?:(?:can|will|now|also)\s+)?(?:diagnos(?:e|es)|treats?|cures?|prescribes?|heals?)\b/gi,
  /\bdiagnos(?:e|es|ing)\s+(?:you|your|my|any|skin|acne|conditions?|symptoms?|disease|illness)\b/gi,
  /\b(?:instant|AI|get a|get your)\s+diagnos[ie]s\b/gi,
  /\bcur(?:e|es|ed|ing)\b/gi,
  /\b(?:treats?|treating|heals?|healing)\s+(?:your|my|acne|eczema|rosacea|psoriasis|hair loss|conditions?|symptoms?|disease|illness)\b/gi,
  /\bclinically[\s-]+(?:proven|validated|tested)\b/gi,
  /\bFDA[\s-]+(?:approved|cleared)\b/gi,
  new RegExp(`\\breplac(?:e|es|ing|ement for)\\s+(?:(?:your|a|the|seeing a|seeing your)\\s+)?${CLINICIAN}\\b`, 'gi'),
  new RegExp(`\\bsubstitute for\\s+(?:(?:your|a|the)\\s+)?${CLINICIAN}\\b`, 'gi'),
  new RegExp(`\\b(?:AI|pocket|virtual)[\\s-]+${CLINICIAN}\\b`, 'gi'),
  new RegExp(`\\b${CLINICIAN} in your pocket\\b`, 'gi'),
  new RegExp(`\\bHealm is (?:a|an|your)\\s+(?:[\\w-]+\\s+)?${CLINICIAN}\\b`, 'gi'),
];

const CONDITION =
  '(?:diseases?|conditions?|disorders?|infections?|illness(?:es)?|syndromes?|deficienc(?:y|ies)|cancer|diabetes|depression|anxiety disorders?|the flu|strep|covid|eczema|acne|rosacea|psoriasis|alopecia)';

/** Wellness wording only: never name a condition as the reader's, never "abnormal". */
export const NON_WELLNESS: RegExp[] = [
  /\babnormal(?:ity|ities)?\b/gi,
  new RegExp(`\\byou have\\s+(?:(?:a|an)\\s+)?${CONDITION}\\b`, 'gi'),
  /\byou(?:'re| are) sick\b/gi,
  new RegExp(`\\byou (?:may|might) have\\s+(?:(?:a|an)\\s+)?${CONDITION}\\b`, 'gi'),
  /\byour results are (?:bad|dangerous|worrying)\b/gi,
];

/**
 * Wording the December 12, 2026 audit removed: a stand-in for a doctor, features that do not exist, and a free
 * offer (paid plans are coming). "see a doctor" and "call 911" stay allowed.
 */
export const RETIRED_WORDING: RegExp[] = [
  /\bnot your doctor\b/gi,
  /\bfind(?:ing)? out you(?:'re| are) fine\b/gi,
  /\bprescriptions? delivered\b/gi,
  /\bcomes? to your (?:home|house|door)\b/gi,
  // Not the terms' "free to use in this version": that is true today and tied to a version.
  /\bfree to use\b(?! in this version)/gi,
];

const COUNT ='(?:\\b\\d{1,3}(?:,\\d{3})+|\\b\\d+(?:\\.\\d+)?(?:\\s?[km]\\b|\\s(?:thousand|million))?|\\b(?:thousands|millions) of)';

export const SOCIAL_PROOF: RegExp[] = [
  /[★☆⭐✩✪✭✮✯]/g,
  /\brated\b/gi,
  /\b(?:[1-5](?:\.\d)?|five)[\s-]*stars?\b/gi,
  /\btestimonials?\b/gi,
  // "reviews" as proof only: "a safety review" and "reviewed by a lawyer" are not.
  /\b(?:\d[\d,.]*[km]?\+?|rave|glowing|user|customer|app store|our|read the|see the)\s+reviews\b/gi,
  /\breviews\s+(?:from|by)\s+(?:our\s+)?(?:users|people|customers|members)\b/gi,
  /\b(?:users|people|customers|members)\s+(?:love|adore|rave)\b/gi,
  /\b(?:loved|trusted) by\b/gi,
  /(?<![\w&/])#\s?1(?![\w.])|\bnumber[\s-]one\s+(?:health\s+)?app\b/gi,
  new RegExp(`${COUNT}\\+?\\s+(?:(?:happy|active)\\s+)?(?:users|members|customers|downloads|ratings)\\b`, 'gi'),
  // "people" alone is how sourced statistics talk, so it counts only with a "+" or with Healm's own use.
  new RegExp(`${COUNT}\\+\\s*people\\b|${COUNT}\\+?\\s+people\\s+(?:use|trust|love|have joined|joined)\\b`, 'gi'),
  /\bjoin\s+(?:thousands|millions|\d[\d,]*)\b/gi,
];

// © ® ™ are pictographic to Unicode but plain punctuation here. Flags and keycaps are not, so add them.
const EMOJI = /(?![©®™])[\p{Extended_Pictographic}\p{Regional_Indicator}⃣]/gu;

const snippetAt = (s: string, start: number, length: number) =>
  s.slice(Math.max(0, start - CONTEXT), start + length + CONTEXT).trim();

function banned(s: string): Problem[] {
  const straight = s.replace(/[‘’]/g, "'");
  const problems: Problem[] = [];
  const add = (rule: RuleId, m: RegExpExecArray) =>
    problems.push({ rule, snippet: snippetAt(s, m.index, m[0].length) });

  // One claim can match two patterns ("Healm cures"); report it once.
  const claimed: [number, number][] = [];
  for (const pattern of MEDICAL_CLAIMS) {
    for (const m of straight.matchAll(pattern)) {
      const end = m.index + m[0].length;
      if (claimed.some(([from, to]) => m.index < to && end > from)) continue;
      if (NEGATED.test(straight.slice(0, m.index))) continue;
      claimed.push([m.index, end]);
      add('medical-claim', m);
    }
  }
  for (const pattern of NON_WELLNESS) {
    for (const m of straight.matchAll(pattern)) {
      if (NEGATED.test(straight.slice(0, m.index))) continue;
      add('wellness-wording', m);
    }
  }
  for (const pattern of SOCIAL_PROOF) {
    for (const m of straight.matchAll(pattern)) add('social-proof', m);
  }
  for (const pattern of RETIRED_WORDING) {
    for (const m of straight.matchAll(pattern)) add('retired-wording', m);
  }
  for (const m of straight.matchAll(EMOJI)) add('emoji', m);
  problems.push(...findCompetitors(s));
  return problems;
}

/**
 * Other health wearables and their makers. The owner, December 14, 2026: "Never name Whoop, Oura or any competitor
 * on the public site." Whole words, any case. Apple is not on the list: Healm runs on the iPhone and reads Apple
 * Health, and the App Store badge is Apple's.
 */
export const COMPETITORS = ['Whoop', 'Oura', 'Ultrahuman', 'RingConn', 'Galaxy Ring', 'Fitbit', 'Garmin', 'Amazfit', 'Polar', 'Withings'];

const COMPETITOR = new RegExp(`\\b(?:${COMPETITORS.map((n) => n.replace(/\s+/g, '[\\s-]+')).join('|')})\\b`, 'gi');

/** Every competitor named in `s`. checkPage runs it on each page; scripts/check-words.mjs also runs it on the tools. */
export function findCompetitors(s: string): Problem[] {
  return [...s.matchAll(COMPETITOR)].map((m) => ({ rule: 'competitor' as const, snippet: snippetAt(s, m.index, m[0].length) }));
}

/** Every problem on one page. `file` is its path inside dist/. */
export function checkPage(_file: string, { text, attributes, footerText, zeroPrice, aiFace }: PageWords): Problem[] {
  const problems = [text, ...attributes].flatMap(banned);
  if (zeroPrice) problems.push({ rule: 'free-offer', snippet: 'the structured data has an offer with a price of 0' });

  if (footerText !== null) {
    for (const needed of ['not diagnosis or treatment', '911', '988']) {
      if (!footerText.includes(needed)) {
        problems.push({ rule: 'safety-line', snippet: `the site footer is missing "${needed}"` });
      }
    }
  }
  // Any AI-generated person is labelled as one, on the page that shows it (CLAUDE.md, App footage).
  if (aiFace && !text.includes(AI_LABEL)) {
    problems.push({ rule: 'ai-label', snippet: `the page shows the AI face but its visible text is missing "${AI_LABEL}"` });
  }

  // The same words in a description and its og: copy are one problem.
  return [...new Map(problems.map((p) => [`${p.rule} ${p.snippet}`, p])).values()];
}
