// Is dist/ a build of the current sources? scripts/ensure-build.mjs (npm's pretest) builds when it is not, so the
// after-build tests pass on a fresh CI checkout, where npm test runs before npm run build (tests/ci-state.test.ts).
import { existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

/** Everything the build reads from the repo: a change to any of these makes dist/ stale. */
export const BUILD_SOURCES = [
  'src',
  'public',
  'vendor',
  'docs/COPY.md',
  'astro.config.mjs',
  'package.json',
  'package-lock.json',
  'tsconfig.json',
];

/** The newest modification time (ms) of a file, or of any file under a folder; 0 when absent. */
export function newestMtime(path: string): number {
  if (!existsSync(path)) return 0;
  const s = statSync(path);
  if (!s.isDirectory()) return s.mtimeMs;
  let newest = 0;
  for (const e of readdirSync(path, { recursive: true, withFileTypes: true })) {
    if (e.isFile()) newest = Math.max(newest, statSync(join(e.parentPath, e.name)).mtimeMs);
  }
  return newest;
}

/** True when dist/index.html exists and is at least as new as every build source. */
export function buildIsFresh(root: string): boolean {
  const built = join(root, 'dist/index.html');
  if (!existsSync(built)) return false;
  const sources = Math.max(...BUILD_SOURCES.map((s) => newestMtime(join(root, s))));
  return statSync(built).mtimeMs >= sources;
}
