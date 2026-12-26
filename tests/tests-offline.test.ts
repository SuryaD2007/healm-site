// Tests and after-build checks stay offline (src/lib/tests-offline.ts). Scans every tests/*.test.ts and
// scripts/check-*.mjs, plus scripts/serve-dist.mjs and scripts/cdp.mjs, against tests/tests-offline-allow.json.
//
// The planted fixtures below hold text the scanner flags, so they are built from pieces ("ht" + "tps", call()):
// this file's own source never matches a rule, and the scan includes this file to prove it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { LOCAL_ONLY_SCRIPTS, scanSource, stripComments, type OfflineRule } from '../src/lib/tests-offline.ts';

const root = new URL('../', import.meta.url).pathname;

const SECURE = 'ht' + 'tps://';
const PLAIN = 'ht' + 'tp://';
const OUTSIDE = SECURE + 'example.com/a';
const LOCAL = PLAIN + '127.0.0.1:4399/a';
/** `name(arg` with the call text built here, so no call appears in this file's source. */
const call = (name: string, arg: string) => name + '(' + arg;
const q = (s: string) => "'" + s + "'";
const tick = (s: string) => '`' + s + '`';
const rules = (src: string, path = 'tests/x.test.ts') => scanSource(path, src).map((f) => f.rule);

test('fetch with an outside literal is a finding, a local one is not', () => {
  const outside = [
    call('fetch', q(OUTSIDE)) + ')',
    call('fetch', '"' + OUTSIDE + '"') + ')',
    call('fetch', tick(OUTSIDE)) + ')',
    call('globalThis.fetch', q(PLAIN + 'example.com')) + ')',
    call('fetch', tick(SECURE + 'api.example.com/${id}')) + ')',
    call('fetch', q(SECURE.toUpperCase() + 'example.com')) + ')',
    call('fetch', q(PLAIN + 'localhost.example.com/')) + ')',
    call('fetch', q(PLAIN + 'user@example.com/')) + ')',
    'await ' + call('fetch ', q(OUTSIDE)) + ')',
  ];
  for (const src of outside) assert.deepEqual(rules(src), ['fetch-external'], src);
  const local = [
    call('fetch', q(LOCAL)) + ')',
    call('fetch', q(PLAIN + 'localhost/a')) + ')',
    call('fetch', tick(PLAIN + '127.0.0.1:${port}/json')) + ')',
    call('fetch', tick(PLAIN + '${host}/json')) + ')',
    call('fetch', tick(PLAIN + 'localhost:${port}')) + ')',
    call('fetch', q('/relative')) + ')',
    call('fetch', 'url') + ')',
    call('fetch', q('data:text/plain,hi')) + ')',
    call('myfetch', q(OUTSIDE)) + ')',
    call('page.fetch', q(OUTSIDE)) + ')',
  ];
  for (const src of local) assert.deepEqual(rules(src), [], src);
});

test('network imports are a finding, other imports are not', () => {
  for (const name of ['node:http', 'node:https', 'node:net', 'node:dgram', 'http', 'https', 'net', 'dgram']) {
    const forms = [
      'import x from ' + q(name),
      'import { y } from "' + name + '"',
      'import ' + q(name),
      'const m = await import(' + q(name) + ')',
      'const m = require(' + q(name) + ')',
    ];
    for (const src of forms) assert.deepEqual(rules(src), ['network-import'], src);
  }
  for (const name of ['node:fs', 'node:path', 'node:child_process', 'vite', 'httpx', 'node:http2', './http.ts']) {
    assert.deepEqual(rules('import x from ' + q(name)), [], name);
  }
});

test('the two local scripts may import network modules', () => {
  assert.deepEqual(Object.keys(LOCAL_ONLY_SCRIPTS).sort(), ['scripts/cdp.mjs', 'scripts/serve-dist.mjs']);
  for (const [path, reason] of Object.entries(LOCAL_ONLY_SCRIPTS)) {
    assert.ok(reason.length > 0, path);
    assert.deepEqual(rules('import http from ' + q('node:http'), path), [], path);
    assert.deepEqual(rules('import http from ' + q('node:http'), './' + path), [], path);
    // the exemption is only for the import: an outside call in those scripts is still a finding
    assert.deepEqual(rules(call('fetch', q(OUTSIDE)) + ')', path), ['fetch-external'], path);
  }
  assert.deepEqual(rules('import http from ' + q('node:http'), 'scripts/check-other.mjs'), ['network-import']);
});

test('WebSocket with an outside literal is a finding', () => {
  for (const url of ['wss://example.com/a', 'ws://example.com', SECURE + 'example.com']) {
    assert.deepEqual(rules('new ' + call('WebSocket', q(url)) + ')'), ['websocket-external'], url);
  }
  for (const url of ['ws://127.0.0.1:9333/x', 'ws://localhost/x', '/relative']) {
    assert.deepEqual(rules('new ' + call('WebSocket', q(url)) + ')'), [], url);
  }
  assert.deepEqual(rules('new ' + call('WebSocket', 'page.webSocketDebuggerUrl') + ')'), []);
  assert.deepEqual(rules('new ' + call('WebSocket', tick('ws://${host}/x')) + ')'), []);
});

test('child_process running curl or wget is a finding', () => {
  for (const fn of ['exec', 'execSync', 'execFile', 'execFileSync', 'spawn', 'spawnSync']) {
    for (const tool of ['curl', 'wget', '/usr/bin/curl']) {
      assert.deepEqual(rules(call(fn, q(tool + ' -s x')) + ')'), ['shell-network'], fn + tool);
      assert.deepEqual(rules('cp.' + call(fn, q(tool)) + ', [])'), ['shell-network'], fn + tool);
    }
    assert.deepEqual(rules(call(fn, q('ffmpeg -version')) + ')'), [], fn);
    assert.deepEqual(rules(call(fn, q('curly')) + ')'), [], fn);
  }
  assert.deepEqual(rules(call('myexec', q('curl')) + ')'), []);
});

test('comments are not scanned, strings with // are', () => {
  const src = [
    '// ' + call('fetch', q(OUTSIDE)) + ')',
    '/* ' + call('fetch', q(OUTSIDE)) + ') ',
    '   import x from ' + q('node:http') + ' */',
    'const a = 1; // ' + OUTSIDE,
    'const re = /' + "'" + '/; const b = 2; // ' + call('exec', q('curl')) + ')',
  ].join('\n');
  assert.deepEqual(rules(src), []);
  // a // inside a string does not start a comment
  assert.deepEqual(rules(call('fetch', q(OUTSIDE)) + ') // trailing'), ['fetch-external']);
  assert.deepEqual(rules('const u = ' + q(OUTSIDE) + ';\n' + call('fetch', 'u') + ')\nimport x from ' + q('net')), ['network-import']);
  // a template with ${ } holding braces and quotes does not confuse the walk
  const tpl = tick('${ { a: ' + q('//') + ' }.a } x') + ';\n' + call('fetch', q(OUTSIDE)) + ')';
  assert.deepEqual(rules(tpl), ['fetch-external']);
  assert.equal(stripComments('a /* x\ny */ b').split('\n').length, 2);
});

test('a finding names its rule, line and snippet', () => {
  const src = ['const a = 1;', '', '  await ' + call('fetch', q(OUTSIDE)) + ');'].join('\n');
  assert.deepEqual(scanSource('tests/x.test.ts', src), [
    { rule: 'fetch-external', line: 3, snippet: 'await ' + call('fetch', q(OUTSIDE)) + ');' },
  ]);
});

// --- the real files ---

interface Allowed { file: string; rule: string; reason: string }

const files = [
  ...readdirSync(`${root}tests`).filter((f) => f.endsWith('.test.ts')).map((f) => `tests/${f}`),
  ...readdirSync(`${root}scripts`).filter((f) => /^check-.*\.mjs$/.test(f)).map((f) => `scripts/${f}`),
  ...Object.keys(LOCAL_ONLY_SCRIPTS),
].sort();

const allow: Allowed[] = JSON.parse(readFileSync(`${root}tests/tests-offline-allow.json`, 'utf8'));
const key = (file: string, rule: string) => `${file} ${rule}`;

test('the allow list is well formed', () => {
  assert.ok(Array.isArray(allow));
  const seen = new Set<string>();
  for (const e of allow) {
    assert.ok(e.file && e.rule, `an entry needs a file and a rule: ${JSON.stringify(e)}`);
    assert.ok(typeof e.reason === 'string' && e.reason.trim() !== '', `${e.file} (${e.rule}) has an empty reason: say why it may stay`);
    assert.ok(files.includes(e.file), `${e.file} is on the allow list but is not a scanned file: remove the entry`);
    assert.ok(!seen.has(key(e.file, e.rule)), `${e.file} (${e.rule}) is listed twice`);
    seen.add(key(e.file, e.rule));
  }
});

test('the scanned files are found, and the two local scripts have no findings through the exemption', () => {
  assert.ok(files.length > 50, `only ${files.length} files found`);
  assert.ok(files.includes('tests/tests-offline.test.ts'), 'this file must scan itself');
  for (const path of Object.keys(LOCAL_ONLY_SCRIPTS)) {
    assert.deepEqual(scanSource(path, readFileSync(`${root}${path}`, 'utf8')), [], path);
  }
});

test('no test or after-build check reaches the real network, apart from the allow list', () => {
  const found = new Map<string, string[]>();
  for (const file of files) {
    for (const f of scanSource(file, readFileSync(`${root}${file}`, 'utf8'))) {
      const k = key(file, f.rule);
      found.set(k, [...(found.get(k) ?? []), `${file}:${f.line} [${f.rule}] ${f.snippet}`]);
    }
  }
  const allowed = new Set(allow.map((e) => key(e.file, e.rule)));
  const unlisted = [...found].filter(([k]) => !allowed.has(k)).flatMap(([, lines]) => lines);
  assert.deepEqual(
    unlisted,
    [],
    'These could reach the network. Make the test offline; only text inside a fixture string may go on tests/tests-offline-allow.json:\n' +
      unlisted.join('\n'),
  );
  const stale = allow.filter((e) => !found.has(key(e.file, e.rule as OfflineRule)));
  assert.deepEqual(
    stale.map((e) => `${e.file} (${e.rule})`),
    [],
    'These allow-list entries match no finding any more. The list only shrinks: remove them from tests/tests-offline-allow.json.',
  );
});
