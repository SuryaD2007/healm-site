// Accessible-name rules for built pages: every a[href], button and [role=button] needs a name from visible text,
// aria-label, aria-labelledby, a child img with alt, or a child svg with a title or aria-label.
// A title attribute alone is not a name. A link named only "click here", "here", "read more" or "link" is flagged.
export type NameFinding = { page: string; element: string; problem: string };

type Node = { tag: string; attrs: Map<string, string>; children: (Node | string)[]; raw: string };

const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
const ATTR = /([^\s"'<>\/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;
const VAGUE = new Set(['click here', 'here', 'read more', 'link']);

function parse(html: string): { root: Node; ids: Map<string, Node> } {
  const body = html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/(<(script|style|template)\b[^>]*>)[\s\S]*?(<\/\2\s*>)/gi, (_all, open: string, _tag, close: string) => open + close);
  const root: Node = { tag: '#root', attrs: new Map(), children: [], raw: '' };
  const ids = new Map<string, Node>();
  const stack: Node[] = [root];
  const re = /<(\/?)([a-zA-Z][^\s\/>]*)((?:"[^"]*"|'[^']*'|[^>"'])*)>/g;
  let last = 0;
  for (let m = re.exec(body); m; m = re.exec(body)) {
    if (m.index > last) stack[stack.length - 1].children.push(body.slice(last, m.index));
    last = re.lastIndex;
    const tag = m[2].toLowerCase();
    if (m[1]) {
      for (let i = stack.length - 1; i > 0; i--) {
        if (stack[i].tag === tag) { stack.length = i; break; }
      }
      continue;
    }
    const attrs = new Map<string, string>();
    for (const a of m[3].matchAll(ATTR)) {
      const key = a[1].toLowerCase();
      if (!attrs.has(key)) attrs.set(key, a[2] ?? a[3] ?? a[4] ?? '');
    }
    const node: Node = { tag, attrs, children: [], raw: m[0] };
    const id = attrs.get('id')?.trim();
    if (id && !ids.has(id)) ids.set(id, node);
    stack[stack.length - 1].children.push(node);
    if (!VOID.has(tag) && !m[3].trimEnd().endsWith('/')) stack.push(node);
  }
  return { root, ids };
}

const decode = (s: string) =>
  s.replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
const blank = (s: string | undefined) => !s || decode(s).replace(/\s+/g, ' ').trim() === '';

// Name text from content: visible text, img alt, svg title / aria-label. Skips aria-hidden="true" subtrees
// unless `includeHidden` (aria-labelledby may point at hidden text).
function contentName(n: Node, includeHidden: boolean): string {
  let out = '';
  for (const c of n.children) {
    if (typeof c === 'string') { out += c; continue; }
    if (!includeHidden && c.attrs.get('aria-hidden')?.trim().toLowerCase() === 'true') continue;
    if (c.tag === 'img') { if (!blank(c.attrs.get('alt'))) out += ` ${c.attrs.get('alt')} `; continue; }
    if (c.tag === 'svg') {
      if (!blank(c.attrs.get('aria-label'))) { out += ` ${c.attrs.get('aria-label')} `; continue; }
      const title = c.children.find((x): x is Node => typeof x !== 'string' && x.tag === 'title');
      if (title) out += ` ${contentName(title, true)} `;
      continue;
    }
    out += ` ${contentName(c, includeHidden)} `;
  }
  return decode(out).replace(/\s+/g, ' ').trim();
}

function walk(n: Node, fn: (n: Node) => void) {
  for (const c of n.children) if (typeof c !== 'string') { fn(c); walk(c, fn); }
}

export function checkNames(page: string, html: string): NameFinding[] {
  const { root, ids } = parse(html);
  const out: NameFinding[] = [];
  walk(root, (n) => {
    const isLink = n.tag === 'a' && n.attrs.has('href');
    const isButton = n.tag === 'button' || n.attrs.get('role')?.trim().toLowerCase() === 'button';
    if (!isLink && !isButton) return;
    const element = n.raw.length > 120 ? `${n.raw.slice(0, 117)}...` : n.raw;
    let name = '';
    const by = n.attrs.get('aria-labelledby')?.split(/\s+/).filter(Boolean) ?? [];
    const labelled = by.map((id) => ids.get(id)).filter((x): x is Node => !!x).map((x) => contentName(x, true)).join(' ').trim();
    if (labelled) name = labelled;
    else if (!blank(n.attrs.get('aria-label'))) name = decode(n.attrs.get('aria-label')!).replace(/\s+/g, ' ').trim();
    else name = contentName(n, false);
    if (!name) {
      let problem = 'no accessible name';
      if (by.length > 0) problem = 'aria-labelledby points at no existing text';
      if (!blank(n.attrs.get('title'))) problem = 'only a title attribute, which is not an accessible name';
      out.push({ page, element, problem });
    } else if (isLink && VAGUE.has(name.toLowerCase().replace(/[.!:]+$/, ''))) {
      out.push({ page, element, problem: `vague link name "${name}"` });
    }
  });
  return out;
}
