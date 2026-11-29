// The v3 sections' pure math (src/lib/v3.ts): the problem numbers' count-up, the tick rule's fill, and the day
// rail's active stop.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DAY_STOP_TICKS, activeStop, countFrame, railTick, ticksFilled } from '../src/lib/v3.ts';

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

test('the day rail is 60 quarter hours, 8 AM to 11 PM, with a stop at each time', () => {
  // 8 AM, 12 PM, 4 PM, 9 PM, 11 PM
  assert.deepEqual(DAY_STOP_TICKS, [0, 16, 32, 52, 60]);
});

test('the rail fills to each stop as that stop is centred, and between them in a line', () => {
  assert.equal(railTick(0, DAY_STOP_TICKS), 0);
  assert.equal(railTick(0.125, DAY_STOP_TICKS), 8);
  assert.equal(railTick(0.25, DAY_STOP_TICKS), 16);
  assert.equal(railTick(0.75, DAY_STOP_TICKS), 52);
  assert.equal(railTick(0.875, DAY_STOP_TICKS), 56);
  assert.equal(railTick(1, DAY_STOP_TICKS), 60);
  assert.equal(railTick(1.5, DAY_STOP_TICKS), 60);
});

test('the day rail picks the nearest stop', () => {
  assert.equal(activeStop(0, 5), 0);
  assert.equal(activeStop(0.5, 5), 2);
  assert.equal(activeStop(0.99, 5), 4);
  assert.equal(activeStop(1, 5), 4);
  assert.equal(activeStop(-0.3, 5), 0);
});
