// The deploy workflow stays safe: pinned actions, least permissions, safe triggers, ordered steps.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export function checkWorkflow(text: string): string[] {
  const problems: string[] = [];
  const lines = text.split('\n');
  const code = lines.map((l) => (/^\s*#/.test(l) ? '' : l));

  for (const l of code) {
    const m = l.match(/^\s*(?:-\s*)?uses:\s*(\S+)(.*)$/);
    if (!m) continue;
    if (!/^[^@\s]+@[0-9a-f]{40}$/.test(m[1])) problems.push(`action not pinned to a 40-hex commit SHA: ${m[1]}`);
    else if (!/^\s+#\s*v\d[\w.-]*\s*$/.test(m[2])) problems.push(`pinned action lacks a "# vX" tag comment: ${m[1]}`);
  }

  const block = (name: string): string[] => {
    const i = code.findIndex((l) => l.startsWith(`${name}:`));
    if (i < 0) return [];
    const out: string[] = [];
    for (let j = i + 1; j < code.length && (code[j] === '' || /^\s/.test(code[j])); j++) if (code[j].trim()) out.push(code[j]);
    return out;
  };
  const perms = block('permissions').map((l) => l.trim());
  const want = ['contents: read', 'pages: write', 'id-token: write'];
  if (perms.length !== 3 || !want.every((w) => perms.includes(w))) {
    problems.push(`top-level permissions must be exactly ${want.join(', ')}; found: ${perms.join(', ') || 'none'}`);
  }
  if (code.some((l) => /^\s{2,}permissions:/.test(l))) problems.push('a job adds permissions');

  const on = block('on').map((l) => l.trim());
  const triggers = block('on').filter((l) => /^ {2}\S/.test(l)).map((l) => l.trim().replace(/:.*$/, ''));
  const badTrig = triggers.filter((t) => t !== 'push' && t !== 'workflow_dispatch');
  if (badTrig.length) problems.push(`disallowed trigger(s): ${badTrig.join(', ')}`);
  if (!triggers.includes('push')) problems.push('missing push trigger');
  const br = on.find((l) => l.startsWith('branches:'));
  if (br?.replace(/\s/g, '') !== 'branches:[main]') problems.push('push must be on branches: [main] only');
  if (on.some((l) => /^(tags|paths|branches-ignore)/.test(l))) problems.push('push has extra filters');

  const runs: string[] = [];
  for (let i = 0; i < code.length; i++) {
    const m = code[i].match(/^(\s*)(-\s*)?run:\s*(.*)$/);
    if (!m) continue;
    const rest = m[3].trim();
    if (/^[|>][+-]?$/.test(rest)) {
      const keyIndent = m[1].length + (m[2] ? m[2].length : 0);
      for (let j = i + 1; j < code.length; j++) {
        if (code[j].trim() === '') continue;
        if (code[j].match(/^\s*/)![0].length <= keyIndent) break;
        runs.push(code[j].trim());
      }
    } else runs.push(rest);
  }
  for (const r of runs) {
    if (/\b(curl|wget)\b/.test(r) || /\|\s*(ba)?sh\b/.test(r)) problems.push(`run uses curl, wget or pipe to sh: ${r}`);
    if (/\$\{\{\s*secrets\./.test(r)) problems.push(`run echoes or uses a secret inline: ${r}`);
  }
  if (runs.some((r) => /\bnpm\s+(install|i)\b/.test(r))) problems.push('npm install used; use npm ci');
  const [ci, t, ck, b] = ['npm ci', 'npm test', 'npm run check', 'npm run build'].map((c) => runs.indexOf(c));
  if (ci < 0) problems.push('build job does not run npm ci');
  if (t < 0) problems.push('build job does not run npm test');
  if (ck < 0) problems.push('build job does not run npm run check');
  if (b < 0) problems.push('build job does not run npm run build');
  if (ci >= 0 && t >= 0 && ck >= 0 && b >= 0 && !(ci < t && ci < ck && t < b && ck < b)) {
    problems.push('order must be npm ci, then npm test and npm run check, before npm run build');
  }

  const nv = code.map((l) => l.match(/node-version:\s*['"]?([^'"\s]+)/)?.[1]).filter((v): v is string => !!v);
  if (!nv.length) problems.push('setup-node has no node-version');
  for (const v of nv) if (!/^\d+\.\d+\.\d+$/.test(v)) problems.push(`node-version must be exact x.y.z, found ${v}`);

  return problems;
}

const read = (p: string) => readFileSync(fileURLToPath(new URL(p, import.meta.url)), 'utf8');
const fx = (n: string) => read(`./fixtures/deploy-workflow/${n}`);

test('the good fixture and the real deploy.yml pass', () => {
  assert.deepEqual(checkWorkflow(fx('good.yml')), []);
  assert.deepEqual(checkWorkflow(read('../.github/workflows/deploy.yml')), []);
});

const bad: [string, RegExp][] = [
  ['bad-unpinned.yml', /not pinned/],
  ['bad-permission.yml', /permissions must be exactly/],
  ['bad-trigger.yml', /disallowed trigger.*pull_request_target/],
  ['bad-npm-install.yml', /npm install/],
  ['bad-order.yml', /order must be/],
  ['bad-node.yml', /exact x\.y\.z/],
  ['bad-curl.yml', /curl, wget or pipe/],
  ['bad-multiline-curl.yml', /curl, wget or pipe/],
];
for (const [file, re] of bad) {
  test(`${file} is rejected`, () => {
    const p = checkWorkflow(fx(file));
    assert.ok(p.some((m) => re.test(m)), `expected ${re}, got ${JSON.stringify(p)}`);
  });
}
