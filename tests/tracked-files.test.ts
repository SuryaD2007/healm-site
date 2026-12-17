import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, statSync } from 'node:fs';
import { checkTracked, ALLOWED_VIDEOS } from '../src/lib/tracked-files.ts';

const root = new URL('../', import.meta.url).pathname;
const GI = 'node_modules/\ndist/\n.env\n';
const bad = (paths: string[], gi = GI, read?: (p: string) => string, size?: (p: string) => number) =>
  checkTracked(paths, gi, read, size);

test('clean list passes', () => {
  assert.deepEqual(bad(['src/a.ts', '.env.example', ...ALLOWED_VIDEOS, 'public/sounds/scan-tick.wav', 'public/sounds/scan-complete.wav', 'public/press/kit.zip']), []);
});
for (const p of ['.env', '.env.local', 'a/.env.production', 'x.pem', 'k.p8', 'c.p12', 'a.key', 'id_rsa', 'id_rsa.pub',
  'credentials.json', 'service-account-x.json', 'a.mov', 'a.wav', 'a.m4a', 'a.psd', 'a.blend', 'src/a.zip', 'public/sounds/new.wav', 'public/sounds/a.mov','public/media/new.mp4', 'public/x.webm']) {
  test(`flags ${p}`, () => assert.equal(bad([p]).length, 1));
}
test('flags .npmrc token only', () => {
  assert.equal(bad(['.npmrc'], GI, () => '//r/:_authToken=x').length, 1);
  assert.deepEqual(bad(['.npmrc'], GI, () => 'save-exact=true'), []);
});
test('flags big file', () => assert.equal(bad(['a.png'], GI, undefined, () => 6 * 1024 * 1024).length, 1));
test('flags missing ignore lines', () => assert.equal(bad(['a.ts'], 'dist/\n').length, 2));

test('the real tree has no problems', () => {
  const paths = execFileSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf8' }).split('\0').filter(Boolean);
  const present = paths.filter((p) => { try { statSync(root + p); return true; } catch { return false; } });
  // Only .npmrc is read, to look for a token line; its content is never printed.
  const problems = checkTracked(present, readFileSync(root + '.gitignore', 'utf8'),
    (p) => readFileSync(root + p, 'utf8'), (p) => statSync(root + p).size);
  assert.deepEqual(problems, []);
});
