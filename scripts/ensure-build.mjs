// npm's pretest: build the site when dist/ is missing or older than a source, so npm test's after-build tests read
// a build of these sources. CI runs npm test on a fresh checkout before npm run build (deploy.yml), with no dist/;
// a Mac that has built before passes without this, which hid the failure (run 50499128707). tests/ci-state.test.ts.
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { buildIsFresh } from '../src/lib/build-fresh.ts';

const root = fileURLToPath(new URL('..', import.meta.url));

if (buildIsFresh(root)) {
  console.log('ensure-build: dist/ is newer than the sources, no build needed');
} else {
  console.log('ensure-build: dist/ is missing or older than the sources: running npm run build');
  const r = spawnSync('npm', ['run', 'build'], { cwd: root, stdio: 'inherit' });
  if (r.error) throw r.error;
  process.exit(r.status ?? 1);
}
