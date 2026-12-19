// Image rules for built pages: width and height set, a loading or decoding hint, at most 2 eager images, src on the site.
export type ImageFinding = { page: string; element: string; problem: string };

const ATTR = /([^\s"'<>\/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;
const MAX_EAGER = 2;

function parse(raw: string) {
  const attrs = new Map<string, string>();
  for (const a of raw.matchAll(ATTR)) {
    const key = a[1].toLowerCase();
    if (!attrs.has(key)) attrs.set(key, a[2] ?? a[3] ?? a[4] ?? '');
  }
  return attrs;
}
const numeric = (v: string | undefined) => v !== undefined && /^\s*\d+(\.\d+)?\s*$/.test(v) && parseFloat(v) > 0;

export function checkImages(page: string, html: string): ImageFinding[] {
  const body = html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/(<(script|style)\b[^>]*>)[\s\S]*?(<\/\2\s*>)/gi, (_all, open: string, _tag, close: string) => open + close);
  const out: ImageFinding[] = [];
  let eager = 0;
  let inPicture = false;
  for (const tag of body.matchAll(/<(\/?)([a-zA-Z][^\s\/>]*)((?:"[^"]*"|'[^']*'|[^>"'])*)>/g)) {
    const name = tag[2].toLowerCase();
    if (name === 'picture') {
      inPicture = !tag[1];
      continue;
    }
    if (name !== 'img' || tag[1]) continue;
    const attrs = parse(tag[3]);
    const element = tag[0].length > 120 ? `${tag[0].slice(0, 117)}...` : tag[0];
    const fail = (problem: string) => out.push({ page, element, problem });
    if (!numeric(attrs.get('width')) || !numeric(attrs.get('height'))) {
      fail(inPicture ? 'img in picture without numeric width and height' : 'img without numeric width and height');
    }
    if (!attrs.has('decoding') && !attrs.has('loading')) fail('img without a loading or decoding attribute');
    const loading = attrs.get('loading')?.trim().toLowerCase();
    if (loading === undefined || loading === 'eager') {
      eager++;
      if (eager === MAX_EAGER + 1) fail(`more than ${MAX_EAGER} eager images (loading="eager" or no loading)`);
    }
    const src = (attrs.get('src') ?? '').trim();
    if (/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(src) && !/^(?:data|blob):/i.test(src)) fail('img src points outside the site');
  }
  return out;
}
