// Finds skipped or focused tests. Comments and string literals are blanked first (newlines kept).
export type Finding = { line: number; pattern: string };

export function blank(src: string): string {
  let out = '';
  let i = 0;
  const keep = (c: string) => (c === '\n' ? '\n' : ' ');
  while (i < src.length) {
    const c = src[i], n = src[i + 1];
    if (c === '/' && n === '/') {
      while (i < src.length && src[i] !== '\n') { out += ' '; i++; }
    } else if (c === '/' && n === '*') {
      out += '  '; i += 2;
      while (i < src.length && !(src[i] === '*' && src[i + 1] === '/')) { out += keep(src[i]); i++; }
      if (i < src.length) { out += '  '; i += 2; }
    } else if (c === '"' || c === "'" || c === '`') {
      out += c; i++;
      while (i < src.length && src[i] !== c) {
        if (src[i] === '\\') { out += ' '; i++; }
        if (i < src.length) { out += keep(src[i]); i++; }
        if (c !== '`' && src[i] === '\n') break;
      }
      if (i < src.length && src[i] === c) { out += c; i++; }
    } else { out += c; i++; }
  }
  return out;
}

const PATTERNS: [string, RegExp][] = [
  ['.only(', /\.\s*only\b\s*[(.]/g],
  ['.skip(', /\.\s*skip\b\s*[(.]/g],
  ['.todo(', /\.\s*todo\b\s*[(.]/g],
  ['{ skip: true }', /\bskip\s*:\s*(?!false\b)[^\s,}]/g],
  ['{ only: true }', /\bonly\s*:\s*(?!false\b)[^\s,}]/g],
  ['{ todo: true }', /\btodo\s*:\s*(?!false\b)[^\s,}]/g],
  ['xit(', /(?<![\w$.])xit\s*\(/g],
  ['xdescribe(', /(?<![\w$.])xdescribe\s*\(/g],
  ['fit(', /(?<![\w$.])fit\s*\(/g],
  ['fdescribe(', /(?<![\w$.])fdescribe\s*\(/g],
];

export function findSkips(src: string): Finding[] {
  const text = blank(src);
  const found: Finding[] = [];
  for (const [pattern, re] of PATTERNS) {
    for (const m of text.matchAll(re)) {
      found.push({ line: text.slice(0, m.index).split('\n').length, pattern });
    }
  }
  return found.sort((a, b) => a.line - b.line);
}
