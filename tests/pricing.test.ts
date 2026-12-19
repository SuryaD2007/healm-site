// The site's one price source (src/lib/pricing.ts), parsed from vendor/healm/PRICING.md, a byte copy of the app
// repo's docs/PRICING.md, and scripts/check-pricing-source.mjs, which keeps that copy equal to Healm main's.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PRICING_PATH, formatUsd, parsePricing, pricedAmounts, pricedAmountsPer, pricing } from '../src/lib/pricing.ts';

const root = new URL('../', import.meta.url).pathname;
const md = readFileSync(join(root, 'vendor/healm/PRICING.md'), 'utf8');

/** `md` without the one line that matches `line`. Fails the test if not exactly one line matched. */
function drop(line: RegExp): string {
  const lines = md.split('\n');
  const kept = lines.filter((l) => !line.test(l));
  assert.equal(lines.length - kept.length, 1, `${line} should match exactly one line of PRICING.md`);
  return kept.join('\n');
}

/** `md` with `from` replaced once by `to`. Fails the test if `from` is not in it. */
function change(from: string, to: string): string {
  assert.ok(md.includes(from), `PRICING.md should contain ${from}`);
  return md.replace(from, to);
}

test('the vendored file is the one parsed', () => {
  assert.equal(PRICING_PATH, 'vendor/healm/PRICING.md');
  assert.deepEqual(parsePricing(md), pricing);
});

test('the prices are the owner\'s, from PRICING.md', () => {
  assert.deepEqual(pricing, {
    plans: {
      free: { monthlyCents: 0, yearlyCents: 0 },
      plus: { monthlyCents: 799 },
      pro: { monthlyCents: 1999, yearlyCents: 19900 },
      max: { monthlyCents: 3999, yearlyCents: 39900 },
    },
    cuff: {
      slim: { cents: 17900, includes: 'Plus' },
      pro: { cents: 24900, includes: 'Pro' },
      max: { cents: 39900, includes: 'Max' },
    },
    founding: { yearlyCents: 9900, seats: 1000 },
    student: { monthlyCents: 999 },
    doctorReviewCents: 4900,
    usageWindowHours: 5,
    familyProfiles: 4,
  });
});

test('as shown: plans, Cuff bundles, founding, student and the doctor review add-on', () => {
  const { plans, cuff, founding, student } = pricing;
  assert.equal(formatUsd(plans.plus.monthlyCents), '$7.99');
  assert.equal(plans.plus.yearlyCents, undefined, 'Plus yearly is not offered');
  assert.equal(formatUsd(plans.pro.monthlyCents), '$19.99');
  assert.equal(formatUsd(plans.pro.yearlyCents ?? -1), '$199');
  assert.equal(formatUsd(plans.max.monthlyCents), '$39.99');
  assert.equal(formatUsd(plans.max.yearlyCents ?? -1), '$399');
  assert.deepEqual([formatUsd(cuff.slim.cents), cuff.slim.includes], ['$179', 'Plus']);
  assert.deepEqual([formatUsd(cuff.pro.cents), cuff.pro.includes], ['$249', 'Pro']);
  assert.deepEqual([formatUsd(cuff.max.cents), cuff.max.includes], ['$399', 'Max']);
  assert.equal(formatUsd(founding.yearlyCents), '$99');
  assert.equal(founding.seats.toLocaleString('en-US'), '1,000');
  assert.equal(formatUsd(student.monthlyCents), '$9.99');
  assert.equal(formatUsd(pricing.doctorReviewCents), '$49');
  assert.equal(pricing.usageWindowHours, 5);
  assert.equal(pricing.familyProfiles, 4);
});

test('the prices cannot be changed by a page', () => {
  assert.throws(() => {
    (pricing.plans.pro as { monthlyCents: number }).monthlyCents = 1;
  }, TypeError);
  assert.equal(pricing.plans.pro.monthlyCents, 1999);
});

test('formatUsd: whole dollars without cents, cents with two digits, thousands with a comma', () => {
  assert.equal(formatUsd(1999), '$19.99');
  assert.equal(formatUsd(24900), '$249');
  assert.equal(formatUsd(799), '$7.99');
  assert.equal(formatUsd(105), '$1.05');
  assert.equal(formatUsd(0), '$0');
  assert.equal(formatUsd(100000), '$1,000');
  for (const bad of [-1, 19.5, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.throws(() => formatUsd(bad), RangeError, String(bad));
  }
});

test('pricedAmounts lists every price once', () => {
  const amounts = pricedAmounts();
  assert.equal(new Set(amounts).size, amounts.length, 'no amount twice');
  assert.deepEqual(
    [...amounts].sort(),
    ['$0', '$7.99', '$19.99', '$39.99', '$199', '$399', '$179', '$249', '$99', '$9.99', '$49'].sort(),
  );
});

test('pricedAmountsPer: the monthly and the yearly prices', () => {
  assert.deepEqual([...pricedAmountsPer('month')].sort(), ['$0', '$7.99', '$19.99', '$39.99', '$9.99'].sort());
  assert.deepEqual([...pricedAmountsPer('year')].sort(), ['$0', '$199', '$399', '$99'].sort());
});

test('a copy of PRICING.md with the Pro row removed throws', () => {
  assert.throws(() => parsePricing(drop(/^\| `pro`, Cuff Pro \|/)), /PRICING\.md.*Cuff/);
  assert.throws(() => parsePricing(drop(/^\| `com\.healm\.app\.pro\.monthly` \|/)), /PRICING\.md.*pro\.monthly/);
  assert.throws(() => parsePricing(drop(/^\| `com\.healm\.app\.pro\.yearly` \|/)), /PRICING\.md.*pro\.yearly/);
});

test('a copy without any other value the site needs throws', () => {
  for (const line of [
    /^\| Per month \|/,
    /^\| Per year \|/,
    /^\| Family profiles \|/,
    /^\| `com\.healm\.app\.plus\.monthly` \|/,
    /^\| `com\.healm\.app\.max\.monthly` \|/,
    /^\| `com\.healm\.app\.max\.yearly` \|/,
    /^\| `com\.healm\.app\.pro\.yearly\.founding` \|/,
    /^\| Student offer code/,
    /^\| `slim`, Cuff Slim \|/,
    /^\| `max`, Cuff Max \|/,
    /^- \*\*Founding members\*\*/,
    /^- \*\*Students\*\*/,
    /^- \*\*Doctor reviews\*\*/,
    /`usage\.windowHours`/,
  ]) {
    assert.throws(() => parsePricing(drop(line)), /PRICING\.md/, String(line));
  }
});

test('a copy that disagrees with itself throws', () => {
  // The plans table and the App Store table must name the same price.
  assert.throws(() => parsePricing(change('| Per month | $0 | $7.99 | $19.99 |', '| Per month | $0 | $7.99 | $18.99 |')), /PRICING\.md/);
  // The doctor review's dollars and its cents.
  assert.throws(() => parsePricing(change('`doctorReviews.addOnPriceCents`, 4900', '`doctorReviews.addOnPriceCents`, 4500')), /PRICING\.md/);
  // The founding bullet's price and its product.
  assert.throws(() => parsePricing(change('Pro yearly product at $99', 'Pro yearly product at $89')), /PRICING\.md/);
  // A price that is not a plain amount.
  assert.throws(() => parsePricing(change('| `pro`, Cuff Pro | $249 |', '| `pro`, Cuff Pro | about $249 |')), /PRICING\.md/);
  // A plan the Cuff includes that is not a plan.
  assert.throws(() => parsePricing(change('| $249 | 1 year of Pro |', '| $249 | 1 year of Pro Plus |')), /PRICING\.md/);
  // Plus yearly is "not offered" in the plans table: an App Store product for it would disagree.
  const plusYearly = change(
    '| `com.healm.app.pro.monthly` |',
    '| `com.healm.app.plus.yearly` | Plus | year | $79 |\n| `com.healm.app.pro.monthly` |',
  );
  assert.throws(() => parsePricing(plusYearly), /PRICING\.md.*plus\.yearly/);
});

// scripts/check-pricing-source.mjs, pointed at a stand-in Healm repo through HEALM_REPO.

const script = join(root, 'scripts/check-pricing-source.mjs');
const vendored = readFileSync(join(root, 'vendor/healm/PRICING.md'));

function hasGit(): boolean {
  try {
    execFileSync('git', ['--version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

/** A throwaway git repo whose main holds `committed` as docs/PRICING.md. */
function healmRepo(committed: Buffer): string {
  const dir = mkdtempSync(join(tmpdir(), 'healm-pricing-'));
  const git = (...args: string[]) =>
    execFileSync('git', ['-C', dir, '-c', 'user.name=Healm test', '-c', 'user.email=test@example.invalid', '-c', 'commit.gpgsign=false', ...args], {
      stdio: 'ignore',
    });
  git('init', '--quiet', '--initial-branch=main');
  mkdirSync(join(dir, 'docs'));
  writeFileSync(join(dir, 'docs/PRICING.md'), committed);
  git('add', 'docs/PRICING.md');
  git('commit', '--quiet', '-m', 'pricing');
  return dir;
}

function run(healm: string) {
  const r = spawnSync(process.execPath, [script], { cwd: root, env: { ...process.env, HEALM_REPO: healm }, encoding: 'utf8' });
  return { status: r.status, out: `${r.stdout}${r.stderr}` };
}

test('check-pricing-source: no Healm repo here, so it skips and passes', () => {
  const r = run(join(tmpdir(), 'no-such-healm-repo-here'));
  assert.equal(r.status, 0, r.out);
  assert.match(r.out, /skipped: Healm repo not here/);
});

test('check-pricing-source: passes when the copy equals main\'s docs/PRICING.md byte for byte', () => {
  assert.ok(hasGit(), 'git is not installed: these checks need it');
  const r = run(healmRepo(vendored));
  assert.equal(r.status, 0, r.out);
  assert.match(r.out, /ok/);
});

test('check-pricing-source: fails when main\'s docs/PRICING.md differs, even by one byte', () => {
  assert.ok(hasGit(), 'git is not installed: these checks need it');
  const r = run(healmRepo(Buffer.concat([vendored, Buffer.from('\n')])));
  assert.equal(r.status, 1, r.out);
  assert.match(r.out, /differs/);
});

test('check-pricing-source: reads main, not the working copy', () => {
  assert.ok(hasGit(), 'git is not installed: these checks need it');
  const dir = healmRepo(Buffer.from('# Pricing\n\nan older version\n'));
  writeFileSync(join(dir, 'docs/PRICING.md'), vendored);
  const r = run(dir);
  assert.equal(r.status, 1, r.out);
  assert.match(r.out, /differs/);
});

test('check-pricing-source: fails when the Healm folder is there but main has no docs/PRICING.md', () => {
  const r = run(mkdtempSync(join(tmpdir(), 'healm-not-a-repo-')));
  assert.equal(r.status, 1, r.out);
  assert.match(r.out, /cannot read/);
});
