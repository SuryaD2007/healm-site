// vendor/healm/PRICING.md must be a byte copy of the app repo's docs/PRICING.md on main, the one source of every price
// on the site (src/lib/pricing.ts). Run by `npm test`.
//
// When the Healm repo is on this machine (~/Developer/Healm, or HEALM_REPO), compare with
// `git -C <repo> show main:docs/PRICING.md`, byte for byte. Read only: nothing is ever written there. When it is not
// here (GitHub's build), print "skipped: Healm repo not here" and pass.
//
// When they differ, copy Healm main's file over the vendored one, byte for byte, in a commit that names the Healm
// commit, and check the prices it changes with the owner.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const vendored = fileURLToPath(new URL('../vendor/healm/PRICING.md', import.meta.url));
const healm = process.env.HEALM_REPO || join(homedir(), 'Developer/Healm');

if (!existsSync(healm)) {
  console.log('check-pricing-source: skipped: Healm repo not here');
  process.exit(0);
}

const git = (...args) => execFileSync('git', ['-C', healm, ...args], { stdio: ['ignore', 'pipe', 'pipe'] });

let main;
let commit;
try {
  main = git('show', 'main:docs/PRICING.md');
  commit = git('rev-parse', '--short', 'main').toString().trim();
} catch (error) {
  const why = String(error.stderr ?? error.message).trim().split('\n')[0];
  console.error(`check-pricing-source: cannot read main:docs/PRICING.md in ${healm}: ${why}`);
  process.exit(1);
}

const copy = readFileSync(vendored);
if (!copy.equals(main)) {
  const a = copy.toString('utf8').split('\n');
  const b = main.toString('utf8').split('\n');
  let line = 0;
  while (line < Math.max(a.length, b.length) && a[line] === b[line]) line += 1;
  console.error(
    `check-pricing-source: vendor/healm/PRICING.md differs from Healm main ${commit}'s docs/PRICING.md ` +
      `(first at line ${line + 1}). Copy it again, byte for byte, in a commit that names ${commit}.`,
  );
  process.exit(1);
}
console.log(`check-pricing-source: ok: vendor/healm/PRICING.md is Healm main ${commit}'s docs/PRICING.md`);
