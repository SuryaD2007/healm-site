// Finds skipped or focused tests. Comments, string literals and regex literals are blanked first (newlines kept).
export type Finding = { line: number; pattern: string };

/** A `/` here starts a regex literal, not a division: it follows an operator, a bracket, a keyword or nothing. */
function regexCanStart(out: string): boolean {
  const before = out.trimEnd();
  if (before === '') return true;
  if (/[(,=:[!&|?{};+\-*%<>~^]$/.test(before)) return true;
  return /(?:^|[^\w$.])(?:return|typeof|case|do|else|in|of|new|delete|void|throw|yield|await)$/.test(before);
}

/** The end of the regex literal that starts at i (just past its closing slash), or -1 if the line ends first. */
function regexEnd(src: string, i: number): number {
  let j = i + 1;
  let inClass = false;
  while (j < src.length && src[j] !== '\n') {
    const c = src[j];
    if (c === '\\') j++;
    else if (c === '[') inClass = true;
    else if (c === ']') inClass = false;
    else if (c === '/' && !inClass) return j + 1;
    j++;
  }
  return -1;
}

export function blank(src: string): string {
  let out = '';
  let i = 0;
  const keep = (c: string) => (c === '\n' ? '\n' : ' ');
  while (i < src.length) {
    const c = src[i], n = src[i + 1];
    const reEnd = c === '/' && n !== '/' && n !== '*' && regexCanStart(out) ? regexEnd(src, i) : -1;
    if (reEnd !== -1) {
      out += '/' + ' '.repeat(reEnd - i - 2) + '/';
      i = reEnd;
    } else if (c === '/' && n === '/') {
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
  // Any value but a literal false: true, a string, a variable (skip: someVar) or an expression (skip: !x && 'why').
  ['{ skip: true }', /\bskip\s*:\s*(?!false\b)[^\s,}]/g],
  ['{ only: true }', /\bonly\s*:\s*(?!false\b)[^\s,}]/g],
  ['{ todo: true }', /\btodo\s*:\s*(?!false\b)[^\s,}]/g],
  // The shorthand option, whose value is a variable of the same name: { skip }, { timeout: 5, skip }.
  ['{ skip }', /[{,]\s*skip\s*(?=[,}])/g],
  ['{ only }', /[{,]\s*only\s*(?=[,}])/g],
  ['{ todo }', /[{,]\s*todo\s*(?=[,}])/g],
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
