// The v3 sections' pure math (src/lib/v3.ts): the problem numbers' count-up, the tick rule's fill, and the day
// rail's active stop.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { activeStop, countFrame, ticksFilled } from '../src/lib/v3.ts';

test('a count ends exactly on its sourced value', () => {
  assert.equal(countFrame(14.5, 1, 1), 14.5);
  assert.equal(countFrame(220, 0, 1), 220);
  assert.equal(countFrame(220, 0, 1.4), 220);
});

test('a count starts at zero', () => {
  assert.equal(countFrame(220, 0, 0), 0);
  assert.equal(countFrame(40, 0, -0.2), 0);
});

test('a count never goes down and keeps its decimals', () => {
  let last = -1;
  for (let i = 0; i <= 10; i++) {
    const v = countFrame(14.5, 1, i / 10);
    assert.ok(v >= last, `frame ${i} went down: ${v} < ${last}`);
    assert.equal(Math.round(v * 10) / 10, v);
    last = v;
  }
  assert.equal(Number.isInteger(countFrame(121, 0, 0.37)), true);
});

test('tick fill follows progress and stays in range', () => {
  assert.equal(ticksFilled(-1, 60), 0);
  assert.equal(ticksFilled(0.5, 60), 30);
  assert.equal(ticksFilled(2, 60), 60);
});

test('the day rail picks the stop whose slot holds the progress', () => {
  assert.equal(activeStop(0, 5), 0);
  assert.equal(activeStop(0.5, 5), 2);
  assert.equal(activeStop(0.99, 5), 4);
  assert.equal(activeStop(1, 5), 4);
  assert.equal(activeStop(-0.3, 5), 0);
});
