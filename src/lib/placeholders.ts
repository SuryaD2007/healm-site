// Leftover placeholder text in built pages: TODO, lorem ipsum, undefined, template markers, empty price slots.
export type PlaceholderFinding = { page: string; text: string; problem: string };
export type AllowedPlaceholder = { page: string; text: string; reason: string };

// Exact page-and-text pairs that are allowed, each with a reason. A pair that no longer appears fails, so this only shrinks.
export const ALLOWED_PLACEHOLDERS: AllowedPlaceholder[] = [];

const RULES: [RegExp, string][] = [
  [/\b(?:TODO|FIXME|TBD|XXX)\b/i, 'leftover marker word'],
  [/lorem\s+ipsum/i, 'lorem ipsum filler'],
  [/(?<![\w-])(?:undefined|null)(?![\w-])/i, 'undefined or null shown as text'],
  [/(?<![\w-])NaN(?![\w-])/, 'NaN shown as text'],
  [/\[object Object\]/, '[object Object]'],
  [/\{\{|\}\}|\$\{/, 'unfilled template marker'],
  [/\$(?=\s|$)/, 'empty price or number slot'],
];

const ATTRS = new Set(['alt', 'title', 'aria-label', 'placeholder', 'content']);
const ATTR = /([^\s"'<>\/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;

const decode = (s: string) =>
  s
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#0*39;/g, "'")
    .replace(/&#0*36;/g, '$').replace(/&#0*123;/g, '{').replace(/&#0*125;/g, '}').replace(/&amp;/g, '&');

function strings(html: string): string[] {
  const body = html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<(script|style|code|pre)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, '');
  const out: string[] = [];
  let last = 0;
  const add = (s: string) => {
    const t = decode(s).replace(/\s+/g, ' ').trim();
    if (t) out.push(t);
  };
  for (const tag of body.matchAll(/<\/?([a-zA-Z][^\s\/>]*)((?:"[^"]*"|'[^']*'|[^>"'])*)>/g)) {
    add(body.slice(last, tag.index));
    last = tag.index! + tag[0].length;
    for (const a of tag[2].matchAll(ATTR)) {
      if (ATTRS.has(a[1].toLowerCase())) add(a[2] ?? a[3] ?? a[4] ?? '');
    }
  }
  add(body.slice(last));
  return out;
}

export function checkPlaceholders(page: string, html: string): PlaceholderFinding[] {
  const out: PlaceholderFinding[] = [];
  for (const text of strings(html)) {
    for (const [re, problem] of RULES) {
      if (re.test(text)) out.push({ page, text: text.length > 120 ? `${text.slice(0, 117)}...` : text, problem });
    }
  }
  return out;
}

// Applies the allow list: allowed findings are dropped; a listed pair that no longer appears is a finding itself.
export function applyAllowList(
  findings: PlaceholderFinding[],
  allowed: AllowedPlaceholder[] = ALLOWED_PLACEHOLDERS,
): PlaceholderFinding[] {
  const used = new Set<AllowedPlaceholder>();
  const kept = findings.filter((f) => {
    const hit = allowed.find((a) => a.page === f.page && a.text === f.text);
    if (hit) used.add(hit);
    return !hit;
  });
  for (const a of allowed) {
    if (!used.has(a)) {
      kept.push({ page: a.page, text: a.text, problem: `allow-list entry no longer appears (${a.reason}): remove it` });
    }
  }
  return kept;
}
