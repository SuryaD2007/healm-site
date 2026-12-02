// The v3 sections' pure math (src/lib/v3.ts): the problem numbers' count-up, the tick rule's fill, the day rail's
// active stop, and the AI face loop's scan ring.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DAY_STOP_TICKS, FACE_LOOP, activeStop, countFrame, faceTicks, railTick, ticksFilled } from '../src/lib/v3.ts';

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

// The Scan chapter's AI face (public/media/ai-face.*): the ring fills only while the head turns, at the app's
// pace (at most 15 a second), is done at 51 of 60 at the end of the second turn, holds for a loop, then starts over.
const atTime = (seconds: number) => {
  const loop = Math.floor(seconds / FACE_LOOP.seconds);
  return faceTicks(loop, seconds - loop * FACE_LOOP.seconds);
};

test('the face ring is empty until the head starts to turn', () => {
  assert.equal(faceTicks(0, 0), 0);
  assert.equal(faceTicks(0, FACE_LOOP.turn[0]), 0);
});

test('the face ring fills only while the head turns', () => {
  const [a, b] = FACE_LOOP.turn;
  const mid = faceTicks(0, (a + b) / 2);
  assert.ok(mid > 0 && mid < 51, `mid-turn ${mid}`);
  assert.equal(faceTicks(0, b), faceTicks(0, FACE_LOOP.seconds - 0.01), 'still after the first turn');
  assert.equal(faceTicks(1, 0), faceTicks(0, b), 'nothing new before the second turn');
});

test('the face ring is done (51 of 60) as the second turn ends, and not before', () => {
  const [, b] = FACE_LOOP.turn;
  assert.equal(faceTicks(1, b), 51);
  assert.ok(faceTicks(1, b - 0.05) < 51);
});

test('the face ring never fills faster than the app: 15 a second, and 4 seconds to done', () => {
  const dt = 1 / 120;
  let firstTick = -1;
  for (let t = 0; t < 3 * FACE_LOOP.seconds; t += dt) {
    const now = atTime(t), next = atTime(t + dt);
    if (next >= now) assert.ok((next - now) / dt <= 15 + 1e-9 || next - now <= 1, `${next - now} ticks in ${dt} s at ${t.toFixed(3)} s`);
    if (firstTick < 0 && now > 0) firstTick = t;
    if (now === 51) {
      assert.ok(t - firstTick >= 4, `done ${(t - firstTick).toFixed(2)} s after the first tick`);
      break;
    }
  }
  // Over any whole second, at most 15 new ticks.
  for (let t = 0; t + 1 <= 2 * FACE_LOOP.seconds; t += 0.05) assert.ok(atTime(t + 1) - atTime(t) <= 15);
});

test('the face ring holds at 51 through the third loop, then starts over', () => {
  for (const t of [0, 1, 2, 3]) assert.equal(faceTicks(2, t), 51);
  assert.equal(faceTicks(3, 0), 0);
  assert.equal(faceTicks(4, FACE_LOOP.turn[1]), faceTicks(1, FACE_LOOP.turn[1]));
});

test('the face ring never goes past 51', () => {
  for (let loop = 0; loop < 6; loop++) for (let t = 0; t < FACE_LOOP.seconds; t += 0.01) assert.ok(faceTicks(loop, t) <= 51);
});
