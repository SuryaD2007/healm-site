// Accessibility rules for built pages that no other check covers:
// 1. every <img> has an alt attribute (alt="" is fine: it marks a decorative image);
// 2. every form <input>, <select> and <textarea> has an accessible label: a <label for> that matches its id,
//    a wrapping <label>, a non-blank aria-label, or an aria-labelledby that points at an existing id.
//    <input type=hidden|submit|button|reset|image> is not labelled this way and is skipped.
// Markup inside comments, <script>, <style> and <template> is ignored.
export type A11yFinding = { page: string; element: string; problem: string };

const UNLABELLED_TYPES = new Set(['hidden', 'submit', 'button', 'reset', 'image']);
const ATTR = /([^\s"'<>\/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;

type Tag = { tag: string; attrs: Map<string, string>; raw: string; insideLabel: boolean };

const blank = (s: string | undefined) => !s || s.replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim() === '';
const short = (raw: string) => (raw.length > 120 ? `${raw.slice(0, 117)}...` : raw);

function tags(html: string): Tag[] {
  const body = html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/(<(script|style|template)\b[^>]*>)[\s\S]*?(<\/\2\s*>)/gi, (_all, open: string, _tag, close: string) => open + close);
  const re = /<(\/?)([a-zA-Z][^\s\/>]*)((?:"[^"]*"|'[^']*'|[^>"'])*)>/g;
  const out: Tag[] = [];
  let labels = 0;
  for (let m = re.exec(body); m; m = re.exec(body)) {
    const tag = m[2].toLowerCase();
    if (m[1]) {
      if (tag === 'label' && labels > 0) labels--;
      continue;
    }
    const attrs = new Map<string, string>();
    for (const a of m[3].matchAll(ATTR)) {
      const key = a[1].toLowerCase();
      if (!attrs.has(key)) attrs.set(key, a[2] ?? a[3] ?? a[4] ?? '');
    }
    out.push({ tag, attrs, raw: m[0], insideLabel: labels > 0 });
    if (tag === 'label' && !m[3].trimEnd().endsWith('/')) labels++;
  }
  return out;
}

export function checkA11y(page: string, html: string): A11yFinding[] {
  const all = tags(html);
  const ids = new Set<string>();
  const labelFor = new Set<string>();
  for (const t of all) {
    const id = t.attrs.get('id')?.trim();
    if (id) ids.add(id);
    if (t.tag === 'label') {
      const f = t.attrs.get('for')?.trim();
      if (f) labelFor.add(f);
    }
  }
  const out: A11yFinding[] = [];
  for (const t of all) {
    if (t.tag === 'img') {
      if (!t.attrs.has('alt')) out.push({ page, element: short(t.raw), problem: 'img has no alt attribute' });
      continue;
    }
    if (t.tag !== 'input' && t.tag !== 'select' && t.tag !== 'textarea') continue;
    if (t.tag === 'input' && UNLABELLED_TYPES.has((t.attrs.get('type') ?? '').trim().toLowerCase())) continue;
    const id = t.attrs.get('id')?.trim();
    const by = t.attrs.get('aria-labelledby')?.split(/\s+/).filter(Boolean) ?? [];
    const labelled =
      t.insideLabel ||
      (!!id && labelFor.has(id)) ||
      !blank(t.attrs.get('aria-label')) ||
      by.some((x) => ids.has(x));
    if (!labelled) {
      let problem = `${t.tag} has no accessible label`;
      if (by.length > 0) problem = `${t.tag}: aria-labelledby points at no existing id`;
      out.push({ page, element: short(t.raw), problem });
    }
  }
  return out;
}
