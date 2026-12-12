// The price guard (src/lib/prices.ts).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ALLOWED, findPrices } from '../src/lib/prices.ts';

test('money amounts and price wording are found', () => {
  for (const s of [
    '$7.99/mo',
    '$19.99 a month',
    '$199/yr',
    '$399',
    '₹499',
    'Pro at $9.99',
    '$49 per review',
    '7-day free trial',
    '20% off',
    'USD 12',
    '5 per month',
    'Only $2200 here',
    'About $220.50',
  ]) {
    assert.ok(findPrices(s).length > 0, `should be found: ${s}`);
  }
});

test('sourced statistics and plain numbers pass', () => {
  for (const s of [
    'About $220 at urgent care',
    'paid about $300 with insurance',
    '121 minutes',
    '24/7',
    '1 month of data',
    '100% private',
  ]) {
    assert.deepEqual(findPrices(s), [], s);
  }
});

test('the allowed list holds only the two sourced figures', () => {
  assert.deepEqual([...ALLOWED], ['$220', '$300']);
});
