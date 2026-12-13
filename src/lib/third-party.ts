/**
 * Healm promises privacy, so opening a page must fetch nothing from anyone else's server. These functions list
 * what a built file would load. Pure, with no file system or network access: scripts/check-third-party.mjs
 * reads dist/ and tests/third-party.test.ts feeds them samples. Plain <a href> links are not loads.
 */
import { decodeEntities } from './words.ts';

export type FileType = 'html' | 'css' | 'js';

export interface Load {
  url: string;
  /** What would request it: "img[srcset]", "css url()", "fetch". */
  via: string;
}

/**
 * The only outside request allowed: the waitlist form's POST (`waitlistUrl` in src/lib/site.ts), sent when
 * someone submits it. Do not add entries to make a finding pass.
 */
const ALLOWED = [{ via: 'fetch', protocol: 'https:', hostSuffix: '.supabase.co' }] as const;

/** True when the URL stays on the site: relative, data:, blob:, a fragment, or the site's own origin. */
export function isSameSite(url: string, siteUrl: string): boolean {
  const site = new URL(siteUrl);
  try {
    const target = new URL(url, site);
    return target.protocol === 'data:' || target.protocol === 'blob:' || target.origin === site.origin;
  } catch {
    return false;
  }
}

export function isAllowed({ url, via }: Load): boolean {
  let target: URL;
  try {
    target = new URL(url);
  } catch {
    return false;
  }
  return ALLOWED.some(
    (a) => a.via === via && a.protocol === target.protocol && target.hostname.endsWith(a.hostSuffix),
  );
}

export function findLoads(text: string, type: FileType): Load[] {
  if (type === 'css') return cssLoads(text);
  if (type === 'js') return jsLoads(text);
  return htmlLoads(text);
}

// HTML and SVG

const OPEN = /<!--[\s\S]*?(?:-->|$)|<(\/?)([a-zA-Z][^\s/>]*)/g;
// One attribute, or the end of the tag. Matched attribute by attribute, so a stray quote cannot swallow the page.
const ATTRIBUTE = /[\s/]*(?:(>)|([^\s/>][^\s/>=]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?)/y;
// Elements whose content is text, not markup.
const RAW_TEXT = new Set(['script', 'style', 'textarea', 'title']);
const JS_TYPE = /^(?:|module|(?:text|application)\/(?:x-)?(?:java|ecma)script)$/i;
const LOADING_REL = new Set([
  'stylesheet', 'preload', 'modulepreload', 'prefetch', 'prerender', 'preconnect', 'dns-prefetch', 'icon',
  'apple-touch-icon', 'apple-touch-icon-precomposed', 'apple-touch-startup-image', 'mask-icon', 'manifest',
]);

const URL_ATTRIBUTES: Record<string, string[]> = {
  script: ['src', 'href', 'xlink:href'],
  base: ['href'],
  img: ['src'],
  input: ['src'],
  source: ['src'],
  video: ['src', 'poster'],
  audio: ['src'],
  track: ['src'],
  iframe: ['src'],
  embed: ['src'],
  object: ['data', 'src'],
  image: ['href', 'xlink:href', 'src'],
  use: ['href', 'xlink:href'],
  feimage: ['href', 'xlink:href'],
};
const SRCSET_ATTRIBUTES: Record<string, string[]> = { img: ['srcset'], source: ['srcset'], link: ['imagesrcset'] };

/** The URLs in a srcset. A URL may hold commas (data:), so candidates are split on the space after it. */
function srcsetUrls(value: string): string[] {
  const urls: string[] = [];
  const candidate = /[\s,]*(\S+)/y;
  let m: RegExpExecArray | null;
  while ((m = candidate.exec(value))) {
    const url = m[1]!;
    urls.push(url.replace(/,+$/, ''));
    if (url.endsWith(',')) continue;
    // Skip the descriptor ("2x", "640w").
    const comma = value.indexOf(',', candidate.lastIndex);
    candidate.lastIndex = comma < 0 ? value.length : comma;
  }
  return urls.filter(Boolean);
}

function htmlLoads(html: string): Load[] {
  const loads: Load[] = [];
  const add = (url: string | undefined, via: string) => {
    if (url?.trim()) loads.push({ url: url.trim(), via });
  };
  let svgDepth = 0;
  const open = new RegExp(OPEN);
  let m: RegExpExecArray | null;

  while ((m = open.exec(html))) {
    const [, slash, rawName] = m;
    if (rawName === undefined) continue; // a comment
    const name = rawName.toLowerCase();

    const attributes = new Map<string, string>();
    let end = open.lastIndex;
    let selfClosing = false;
    ATTRIBUTE.lastIndex = end;
    let a: RegExpExecArray | null;
    while ((a = ATTRIBUTE.exec(html))) {
      end = ATTRIBUTE.lastIndex;
      if (a[1]) {
        selfClosing = html[end - 2] === '/';
        break;
      }
      const key = a[2]!.toLowerCase();
      if (!attributes.has(key)) attributes.set(key, decodeEntities(a[3] ?? a[4] ?? a[5] ?? ''));
    }
    open.lastIndex = end;

    if (slash) {
      if (name === 'svg') svgDepth = Math.max(0, svgDepth - 1);
      continue;
    }
    if (name === 'svg' && !selfClosing) svgDepth += 1;

    for (const key of URL_ATTRIBUTES[name] ?? []) add(attributes.get(key), `${name}[${key}]`);
    for (const key of SRCSET_ATTRIBUTES[name] ?? []) {
      for (const url of srcsetUrls(attributes.get(key) ?? '')) add(url, `${name}[${key}]`);
    }
    if (name === 'link') {
      const rel = (attributes.get('rel') ?? '').toLowerCase().split(/\s+/);
      if (rel.some((r) => LOADING_REL.has(r))) add(attributes.get('href'), 'link[href]');
    }
    for (const [key, value] of attributes) {
      if (key === 'style') loads.push(...cssLoads(value));
      else if (key.startsWith('on')) loads.push(...jsLoads(value));
    }
    if (name === 'iframe') loads.push(...htmlLoads(attributes.get('srcdoc') ?? ''));

    // In HTML "<script />" still opens a script; only inside SVG does the slash close it.
    if (!RAW_TEXT.has(name) || (selfClosing && (svgDepth > 0 || name === 'title'))) continue;
    const close = new RegExp(`</${name}(?=[\\s/>])`, 'gi');
    close.lastIndex = end;
    const found = close.exec(html);
    const content = html.slice(end, found ? found.index : html.length);
    if (name === 'style') loads.push(...cssLoads(content));
    if (name === 'script' && JS_TYPE.test((attributes.get('type') ?? '').trim())) loads.push(...jsLoads(content));
    open.lastIndex = found ? found.index : html.length;
  }

  // <?xml-stylesheet href="..."?> in an SVG file.
  for (const pi of html.matchAll(/<\?xml-stylesheet\b[^>]*?\shref\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) {
    add(decodeEntities(pi[1] ?? pi[2] ?? ''), 'xml-stylesheet');
  }
  return loads;
}

// CSS

const CSS_STRING = String.raw`"(?:[^"\\\n]|\\[\s\S])*"|'(?:[^'\\\n]|\\[\s\S])*'`;
// Comments, strings and @namespace are matched so that nothing inside them counts as a load.
const CSS_TOKEN = new RegExp(
  [
    String.raw`\/\*[\s\S]*?(?:\*\/|$)`,
    String.raw`@namespace\b[^;{]*`,
    String.raw`@import\s*(?<imported>${CSS_STRING})`,
    String.raw`@import\s*url\(\s*(?<importedUrl>${CSS_STRING}|[^)\s]*)\s*\)`,
    String.raw`\burl\(\s*(?<url>${CSS_STRING}|[^)]*?)\s*\)`,
    String.raw`\bimage-set\((?<set>(?:${CSS_STRING}|\((?:${CSS_STRING}|[^()"'])*\)|[^()"'])*)\)`,
    CSS_STRING,
  ].join('|'),
  'gi',
);

const unquote = (s: string) => (/^["']/.test(s) ? s.slice(1, -1) : s).trim();

function cssLoads(css: string): Load[] {
  const loads: Load[] = [];
  const add = (value: string, via: string) => {
    const url = unquote(value);
    if (url) loads.push({ url, via });
  };
  for (const { groups } of css.matchAll(CSS_TOKEN)) {
    const { imported, importedUrl, url, set } = groups!;
    const atImport = imported ?? importedUrl;
    if (atImport !== undefined) add(atImport, 'css @import');
    if (url !== undefined) add(url, 'css url()');
    if (set !== undefined) {
      // image-set() takes url() or a bare string; type("image/avif") is not a URL.
      loads.push(...cssLoads(set.replace(/\btype\([^)]*\)/gi, ' ')));
      const bare = set.replace(/\b(?:url|type)\((?:"[^"]*"|'[^']*'|[^)])*\)/gi, ' ');
      for (const s of bare.matchAll(new RegExp(CSS_STRING, 'g'))) add(s[0], 'css image-set()');
    }
  }
  return loads;
}

// JavaScript

// A string literal: double, single, or a template. `tail` is set when the template goes on with "${".
const LITERAL = String.raw`(?:"(?<d>(?:[^"\\\n]|\\[\s\S])*)"|'(?<s>(?:[^'\\\n]|\\[\s\S])*)'|${'`'}(?<t>(?:[^${'`'}\\$]|\\[\s\S]|\$(?!\{))*)(?:${'`'}|(?<tail>\$\{)))`;
const GAP = String.raw`\s*(?:\/\*[\s\S]*?\*\/\s*)*`;
const call = (before: string) => new RegExp(`${before}${GAP}${LITERAL}`, 'g');
const GLOBAL = String.raw`(?:(?:window|self|globalThis)\.)?`;

const JS_FORMS: [string, RegExp][] = [
  ['fetch', call(String.raw`\bfetch\s*\(`)],
  ['import()', call(String.raw`\bimport\s*\(`)],
  ['new Worker', call(String.raw`\bnew\s+${GLOBAL}(?:Shared)?Worker\s*\(`)],
  ['sendBeacon', call(String.raw`\bsendBeacon\s*\(`)],
  // XMLHttpRequest: open(method, url). window.open(url) has the URL first, so it does not match.
  ['XMLHttpRequest open', call(String.raw`\.open\s*\(\s*(?:["'${'`'}][A-Za-z]+["'${'`'}]|[\w$.]+)\s*,`)],
  ['new WebSocket', call(String.raw`\bnew\s+${GLOBAL}WebSocket\s*\(`)],
  ['new EventSource', call(String.raw`\bnew\s+${GLOBAL}EventSource\s*\(`)],
  // import x from "…", export * from "…", and the bare import "…".
  ['import from', call(String.raw`(?<![\w$.])(?:import|export)(?![\w$])[\w$\s,*{}]*?(?<![\w$])from(?![\w$])`)],
  ['import from', call(String.raw`(?<![\w$.])import(?![\w$(])`)],
];

const ABSOLUTE = /^\s*(?:[a-z][a-z0-9+.-]*:|[/\\]{2})/i;
// With "${" after it, the literal part must already hold the whole host.
const WHOLE_HOST = /^\s*(?:(?:https?|wss?):)?\/\/[^/?#]+[/?#]/i;

const unescapeJs = (s: string) =>
  s.replace(/\\(?:x([0-9a-fA-F]{2})|u([0-9a-fA-F]{4})|([\s\S]))/g, (_, x, u, other) =>
    other ?? String.fromCharCode(parseInt(x ?? u, 16)),
  );

function jsLoads(js: string): Load[] {
  const loads: Load[] = [];
  for (const [via, pattern] of JS_FORMS) {
    for (const { groups } of js.matchAll(pattern)) {
      const { d, s, t, tail } = groups!;
      const url = unescapeJs(d ?? s ?? t ?? '');
      if (!ABSOLUTE.test(url) || (tail && !WHOLE_HOST.test(url))) continue;
      loads.push({ url: url.trim(), via });
    }
  }
  return loads;
}
