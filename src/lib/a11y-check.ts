// Accessibility rules for built pages that no other check covers:
// 1. every <img> has an alt attribute (alt="" is fine: it marks a decorative image);
// 2. every form <input>, <select> and <textarea> has an accessible label: a <label for> that matches its id,
//    a wrapping <label>, a non-blank aria-label, or an aria-labelledby that points at an existing id.
//    <input type=hidden|submit|button|reset|image> is not labelled this way and is skipped.
// 3. aria-pressed, aria-selected, aria-checked and aria-expanded hold a valid value: true or false, and for
//    aria-pressed and aria-checked also mixed. An empty value or a bare attribute is a finding. Controls that mark
//    the selected item only with a CSS class have none of these attributes and are not looked at.
// 4. an element with aria-hidden="true" holds no focusable control (a link with href, a button, an input that is not
//    type=hidden, a select, a textarea, or any element with tabindex 0 or more) unless that control is disabled
//    or sits inside an element with the inert attribute. The aria-hidden element itself counts. A native control
//    (link with href, button, input, select, textarea) counts whatever its tabindex, even a negative one; any other
//    element counts only with a tabindex of 0 or more, so <div tabindex="-1"> passes. Scopes follow open and close
//    tags; void elements and self-closed tags open none. A short allow list (HIDDEN_FOCUS_ALLOWED) names the
//    one waitlist honeypot input on index.html.
// Markup inside comments, <script>, <style> and <template> is ignored.
export type A11yFinding = { page: string; element: string; problem: string };

const UNLABELLED_TYPES = new Set(['hidden', 'submit', 'button', 'reset', 'image']);
const ATTR = /([^\s"'<>\/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;

// Elements that never hold children, so they open no scope.
const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
const STATE_VALUES: Record<string, string[]> = {
  'aria-pressed': ['true', 'false', 'mixed'],
  'aria-checked': ['true', 'false', 'mixed'],
  'aria-selected': ['true', 'false'],
  'aria-expanded': ['true', 'false'],
};
const DISABLEABLE = new Set(['button', 'input', 'select', 'textarea']);

type Tag = {
  tag: string;
  attrs: Map<string, string>;
  raw: string;
  insideLabel: boolean;
  closing: boolean;
  selfClosed: boolean;
};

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
      out.push({ tag, attrs: new Map(), raw: m[0], insideLabel: false, closing: true, selfClosed: false });
      continue;
    }
    const attrs = new Map<string, string>();
    for (const a of m[3].matchAll(ATTR)) {
      const key = a[1].toLowerCase();
      if (!attrs.has(key)) attrs.set(key, a[2] ?? a[3] ?? a[4] ?? '');
    }
    const selfClosed = m[3].trimEnd().endsWith('/');
    out.push({ tag, attrs, raw: m[0], insideLabel: labels > 0, closing: false, selfClosed });
    if (tag === 'label' && !selfClosed) labels++;
  }
  return out;
}

// Native controls are focusable whatever their tabindex (a negative one only takes them out of the tab order).
// Any other element is focusable only with a tabindex of 0 or more.
function focusable(t: Tag): boolean {
  if (t.tag === 'a') return t.attrs.has('href');
  if (t.tag === 'input') return (t.attrs.get('type') ?? '').trim().toLowerCase() !== 'hidden';
  if (t.tag === 'button' || t.tag === 'select' || t.tag === 'textarea') return true;
  const ti = t.attrs.get('tabindex')?.trim();
  return ti !== undefined && /^[+-]?\d+$/.test(ti) && Number(ti) >= 0;
}

// Elements the checker lets keep a focusable control inside aria-hidden. Each entry is a page and the element's
// opening tag, with the reason in a comment. Nothing was fixed in src/ for this rule; one entry is allowed:
// - index.html, the waitlist honeypot (src/components/WaitlistForm.astro): a spam trap in a div.waitlist-hp that
//   is aria-hidden, off screen and out of the tab order (tabindex="-1"). People never reach it; a bot that fills
//   it is turned away by the server. Making it inert or disabled could stop bots from filling it, which would
//   defeat the trap, so the rule stays strict everywhere else and only this exact element is allowed.
const HIDDEN_FOCUS_ALLOWED: { page: string; element: string }[] = [
  {
    page: 'index.html',
    element: '<input id="waitlist-website" type="text" name="website" tabindex="-1" autocomplete="off" data-honeypot>',
  },
];

// aria-hidden content must not hold anything a keyboard can reach.
function hiddenFocus(page: string, all: Tag[]): A11yFinding[] {
  const out: A11yFinding[] = [];
  const stack: { tag: string; hidden: boolean; inert: boolean; disabled: boolean }[] = [];
  for (const t of all) {
    if (t.closing) {
      // Optional end tags (p, li) can leave inner scopes open: close back to the nearest match.
      for (let i = stack.length - 1; i >= 0; i--) {
        if (stack[i].tag === t.tag) {
          stack.length = i;
          break;
        }
      }
      continue;
    }
    const hidden = t.attrs.get('aria-hidden') === 'true';
    const inert = t.attrs.has('inert');
    const disabled = t.attrs.has('disabled') && (DISABLEABLE.has(t.tag) || t.tag === 'fieldset');
    const inHidden = hidden || stack.some((s) => s.hidden);
    const inInert = inert || stack.some((s) => s.inert);
    const isDisabled = (disabled && t.tag !== 'fieldset') || stack.some((s) => s.disabled && s.tag === 'fieldset');
    if (inHidden && !inInert && !isDisabled && focusable(t)) {
      const element = short(t.raw);
      if (!HIDDEN_FOCUS_ALLOWED.some((a) => a.page === page && a.element === element)) {
        out.push({ page, element, problem: 'aria-hidden content holds a focusable control' });
      }
    }
    if (!VOID.has(t.tag) && !t.selfClosed) stack.push({ tag: t.tag, hidden, inert, disabled });
  }
  return out;
}

export function checkA11y(page: string, html: string): A11yFinding[] {
  const every = tags(html);
  const all = every.filter((t) => !t.closing);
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
    for (const [name, valid] of Object.entries(STATE_VALUES)) {
      const v = t.attrs.get(name);
      if (v !== undefined && !valid.includes(v)) {
        out.push({ page, element: short(t.raw), problem: `${name} must be ${valid.join(', ')} (found "${v}")` });
      }
    }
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
  out.push(...hiddenFocus(page, every));
  return out;
}
