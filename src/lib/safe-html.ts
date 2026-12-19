// Safe-HTML rules for built pages: no inline event handlers, no javascript: URLs, and target=_blank links keep noopener.
export type SafeHtmlFailure = { page: string; element: string; problem: string };

const ATTR = /([^\s"'<>\/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;

export function checkSafeHtml(page: string, html: string): SafeHtmlFailure[] {
  const body = html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/(<(script|style)\b[^>]*>)[\s\S]*?(<\/\2\s*>)/gi, (_all, open: string, _tag, close: string) => open + close);
  const out: SafeHtmlFailure[] = [];
  for (const tag of body.matchAll(/<([a-zA-Z][^\s\/>]*)((?:"[^"]*"|'[^']*'|[^>"'])*)>/g)) {
    const name = tag[1].toLowerCase();
    const attrs = new Map<string, string>();
    for (const a of tag[2].matchAll(ATTR)) {
      const key = a[1].toLowerCase();
      if (!attrs.has(key)) attrs.set(key, a[2] ?? a[3] ?? a[4] ?? '');
    }
    const element = tag[0].length > 120 ? `${tag[0].slice(0, 117)}...` : tag[0];
    const fail = (problem: string) => out.push({ page, element, problem });
    for (const [key, value] of attrs) {
      if (/^on[a-z]/.test(key)) fail(`inline event handler "${key}"`);
      if (['href', 'src', 'action', 'formaction'].includes(key) && /^\s*javascript:/i.test(value)) {
        fail(`javascript: URL in "${key}"`);
      }
    }
    if (name === 'a' && attrs.get('target')?.trim().toLowerCase() === '_blank') {
      const rel = (attrs.get('rel') ?? '').toLowerCase().split(/\s+/);
      if (!rel.includes('noopener') && !rel.includes('noreferrer')) fail('target="_blank" without rel="noopener"');
    }
  }
  return out;
}
