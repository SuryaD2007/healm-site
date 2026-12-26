/**
 * Healm's tests and after-build checks must run offline: nothing in tests/*.test.ts or scripts/check-*.mjs may
 * call out to a real server. These functions scan one source file's text for what could reach the network.
 * Pure, with no file system or network access: tests/tests-offline.test.ts reads the files and feeds them in.
 *
 * Rules (the names in a finding):
 * - fetch-external: fetch( or globalThis.fetch( whose first argument is a string literal starting with http:// or
 *   https:// for a host other than localhost or 127.0.0.1. For a template literal only the text before the first
 *   ${ counts, and a host that is itself a ${...} placeholder is not a finding.
 * - network-import: an import, import() or require of node:http, node:https, node:net, node:dgram, http, https,
 *   net or dgram.
 * - websocket-external: new WebSocket( with a non-local ws://, wss://, http:// or https:// literal.
 * - shell-network: exec, execSync, execFile, execFileSync, spawn or spawnSync running curl or wget.
 *
 * Comments are stripped first, so a URL in a comment is not a finding. Strings are kept: a fixture that holds
 * network-looking text is a finding the allow list (tests/tests-offline-allow.json) names with a "fixture:" reason.
 */

export type OfflineRule = 'fetch-external' | 'network-import' | 'websocket-external' | 'shell-network';

export interface OfflineFinding {
  rule: OfflineRule;
  /** 1-based line of the match. */
  line: number;
  /** The source line, trimmed and cut to 120 characters. */
  snippet: string;
}

/**
 * Scripts that serve or drive a local build and so may import network modules. Both were read: serve-dist.mjs
 * starts Vite's preview server on 127.0.0.1; cdp.mjs spawns Chrome and talks to its debugging port on 127.0.0.1
 * (the WebSocket address comes from that local port). Keys are repo-relative paths; the import rule is skipped
 * for exactly these. Do not add entries to make a finding pass.
 */
export const LOCAL_ONLY_SCRIPTS: Record<string, string> = {
  'scripts/serve-dist.mjs': 'serves or drives the local build on localhost only',
  'scripts/cdp.mjs': 'serves or drives the local build on localhost only',
};

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1']);
const MODULES = 'node:http|node:https|node:net|node:dgram|http|https|net|dgram';

const normalize = (path: string) => path.replaceAll('\\', '/').replace(/^(\.\/)+/, '');

/** True when the char before a `/` means it starts a regex literal, not a division. */
function startsRegex(code: string, at: number): boolean {
  let i = at - 1;
  while (i >= 0 && /\s/.test(code[i])) i--;
  if (i < 0) return true;
  if (/[(,=:[!&|?{};+\-*%<>~^]/.test(code[i])) return true;
  return /(?:^|[^\w$.])(?:return|typeof|case|in|of|delete|void|throw|yield|await)$/.test(code.slice(Math.max(0, i - 8), i + 1));
}

/**
 * The text with every // and block comment replaced by spaces (newlines kept, so line numbers hold). Strings,
 * template literals (with nested ${ }) and regex literals are walked so a // inside 'https://x' stays.
 */
export function stripComments(text: string): string {
  let out = '';
  let i = 0;
  const templates: { braces: number }[] = [];
  const blank = (s: string) => s.replace(/[^\n]/g, ' ');
  // Reads a template literal's text from just after a backtick or a closing } until ${ or the closing backtick.
  const readTemplate = () => {
    while (i < text.length) {
      const c = text[i];
      if (c === '\\') { out += text.slice(i, i + 2); i += 2; continue; }
      if (c === '`') { out += c; i++; return; }
      if (c === '$' && text[i + 1] === '{') {
        out += '${'; i += 2;
        templates.push({ braces: 0 });
        return;
      }
      out += c; i++;
    }
  };
  while (i < text.length) {
    const c = text[i];
    const next = text[i + 1];
    if (c === '/' && next === '/') {
      const end = text.indexOf('\n', i);
      const stop = end === -1 ? text.length : end;
      out += blank(text.slice(i, stop)); i = stop;
    } else if (c === '/' && next === '*') {
      const end = text.indexOf('*/', i + 2);
      const stop = end === -1 ? text.length : end + 2;
      out += blank(text.slice(i, stop)); i = stop;
    } else if (c === "'" || c === '"') {
      let j = i + 1;
      while (j < text.length && text[j] !== c && text[j] !== '\n') j += text[j] === '\\' ? 2 : 1;
      out += text.slice(i, j + 1); i = j + 1;
    } else if (c === '`') {
      out += c; i++;
      readTemplate();
    } else if (c === '/' && startsRegex(out, out.length)) {
      let j = i + 1;
      let inClass = false;
      while (j < text.length && text[j] !== '\n') {
        if (text[j] === '\\') { j += 2; continue; }
        if (text[j] === '[') inClass = true;
        else if (text[j] === ']') inClass = false;
        else if (text[j] === '/' && !inClass) break;
        j++;
      }
      out += text.slice(i, j + 1); i = j + 1;
    } else if (c === '{' && templates.length) {
      templates[templates.length - 1].braces++;
      out += c; i++;
    } else if (c === '}' && templates.length) {
      const top = templates[templates.length - 1];
      out += c; i++;
      if (top.braces === 0) {
        templates.pop();
        readTemplate();
      } else top.braces--;
    } else {
      out += c; i++;
    }
  }
  return out;
}

/**
 * Whether a URL literal's text (cut at the first ${ for a template) names a host outside this machine.
 * Not a URL (relative, other scheme) or a host that is a placeholder: false.
 */
function reachesOutside(literal: string, schemes: RegExp): boolean {
  const m = schemes.exec(literal);
  if (!m) return false;
  const rest = literal.slice(m[0].length);
  // The authority runs to the first / ? # or \; drop user@ and :port to get the host.
  const end = rest.search(/[/?#\\]/);
  const authority = end === -1 ? rest : rest.slice(0, end);
  const host = authority.slice(authority.lastIndexOf('@') + 1).split(':')[0].toLowerCase();
  if (host === '') return false; // a ${...} placeholder holds the host
  return !LOCAL_HOSTS.has(host);
}

/** The first argument literal at `start` (just after the opening quote): its text, cut at a template's first ${. */
function literalText(code: string, start: number, quote: string): string {
  let j = start;
  while (j < code.length) {
    const c = code[j];
    if (c === '\\') { j += 2; continue; }
    if (c === quote) break;
    if (quote === '`' && c === '$' && code[j + 1] === '{') break;
    if (c === '\n' && quote !== '`') break;
    j++;
  }
  return code.slice(start, j);
}

const lineOf = (code: string, index: number) => code.slice(0, index).split('\n').length;

/** Every place in one file's source that could reach the real network. `path` is repo-relative, like scripts/cdp.mjs. */
export function scanSource(path: string, text: string): OfflineFinding[] {
  const file = normalize(path);
  const code = stripComments(text);
  const lines = text.split('\n');
  const findings: OfflineFinding[] = [];
  const add = (rule: OfflineRule, index: number) => {
    const line = lineOf(code, index);
    findings.push({ rule, line, snippet: (lines[line - 1] ?? '').trim().slice(0, 120) });
  };

  const fetchCall = /(?:\bglobalThis\s*\.\s*|(?<![\w$.]))fetch\s*\(\s*(['"`])/g;
  for (const m of code.matchAll(fetchCall)) {
    const literal = literalText(code, m.index + m[0].length, m[1]);
    if (reachesOutside(literal, /^https?:\/\//i)) add('fetch-external', m.index);
  }

  const socketCall = /\bnew\s+WebSocket\s*\(\s*(['"`])/g;
  for (const m of code.matchAll(socketCall)) {
    const literal = literalText(code, m.index + m[0].length, m[1]);
    if (reachesOutside(literal, /^(?:wss?|https?):\/\//i)) add('websocket-external', m.index);
  }

  if (!(file in LOCAL_ONLY_SCRIPTS)) {
    const importFrom = new RegExp(`\\b(?:from|import)\\s*['"](?:${MODULES})['"]|\\b(?:import|require)\\s*\\(\\s*['"](?:${MODULES})['"]`, 'g');
    for (const m of code.matchAll(importFrom)) add('network-import', m.index);
  }

  const shell = /(?<![\w$])(?:exec|execSync|execFile|execFileSync|spawn|spawnSync)\s*\(\s*(['"`])\s*(?:[^\s'"`]*\/)?(?:curl|wget)(?![\w-])/g;
  for (const m of code.matchAll(shell)) add('shell-network', m.index);

  return findings.sort((a, b) => a.line - b.line);
}
