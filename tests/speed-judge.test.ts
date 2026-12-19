// The phone loading check (scripts/page-audit.mjs --strict-speed): the median of three loads must be under
// Lighthouse's good lines for FCP, LCP and CLS. Total blocking time is reported but never fails the run.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GOOD, judgeSpeed } from '../scripts/speed-judge.mjs';

const fine = { fcp: 1200, lcp: 1800, cls: 0.02, tbt: 100 };

test("the good lines are Lighthouse's", () => {
  assert.deepEqual(GOOD, { fcp: 1800, lcp: 2500, cls: 0.1, tbt: 200 });
});

test('under every line passes', () => {
  assert.deepEqual(judgeSpeed(fine), []);
});

test('exactly on a line passes', () => {
  assert.deepEqual(judgeSpeed({ fcp: 1800, lcp: 2500, cls: 0.1, tbt: 200 }), []);
});

test('over FCP fails, and names it', () => {
  const fails = judgeSpeed({ ...fine, fcp: 1801 });
  assert.equal(fails.length, 1);
  assert.match(fails[0], /first contentful paint/);
});

test('over LCP fails, and names it', () => {
  const fails = judgeSpeed({ ...fine, lcp: 2501 });
  assert.equal(fails.length, 1);
  assert.match(fails[0], /largest contentful paint/);
});

test('over CLS fails, and names it', () => {
  const fails = judgeSpeed({ ...fine, cls: 0.101 });
  assert.equal(fails.length, 1);
  assert.match(fails[0], /layout shift/);
});

test('over total blocking time alone passes', () => {
  assert.deepEqual(judgeSpeed({ ...fine, tbt: 5000 }), []);
});

test('several misses are all named', () => {
  assert.equal(judgeSpeed({ fcp: 3000, lcp: 4000, cls: 0.5, tbt: 900 }).length, 3);
});
