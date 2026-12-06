// The v3 sections' pure math (src/lib/v3.ts): the problem numbers' count-up, the tick rule's fill, the day rail's
// active stop, and the AI face loop's scan ring.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DAY_STOP_TICKS,
  FACE_LOOP,
  activeStop,
  countFrame,
  faceRing,
  faceSideTicks,
  faceTicks,
  railTick,
  ticksFilled,
} from '../src/lib/v3.ts';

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

// The Scan chapter's AI face (public/media/ai-face.*): the ring follows her head, left, up, right, then down,
// each side filling only during its turn; it is full back at center, pulses, holds, and empties as the loop restarts.
const DT = 1 / 240;
const times = (from: number, to: number) => {
  const out: number[] = [];
  for (let t = from; t <= to + 1e-9; t += DT) out.push(t);
  return out;
};
const sideCount = (t: number, side: (typeof FACE_LOOP.sides)[number]['side']) => {
  const own = new Set(faceSideTicks(side));
  return faceTicks(t).filter((i) => own.has(i)).length;
};

test('the four sides split the ring: left, up, right and down, 15 ticks each, no tick twice', () => {
  assert.deepEqual(FACE_LOOP.sides.map((s) => s.side), ['left', 'up', 'right', 'down']);
  const all = FACE_LOOP.sides.flatMap((s) => faceSideTicks(s.side));
  assert.equal(all.length, 60);
  assert.equal(new Set(all).size, 60);
  // Ticks run clockwise from the top: right is round 3 o'clock (tick 15), down 6, left 9, up 12.
  const centre = (side: (typeof FACE_LOOP.sides)[number]['side']) => faceSideTicks(side)[7];
  assert.equal(centre('right'), 15);
  assert.equal(centre('down'), 30);
  assert.equal(centre('left'), 45);
  assert.equal(centre('up'), 0);
});

test('the timing table is in order and inside the loop', () => {
  let last = 0;
  for (const s of FACE_LOOP.sides) {
    assert.ok(s.from >= last && s.to > s.from, `${s.side} ${s.from} to ${s.to}`);
    last = s.to;
  }
  assert.equal(FACE_LOOP.done, FACE_LOOP.sides.at(-1)!.to, 'done as the last turn ends, back at center');
  assert.ok(FACE_LOOP.done + FACE_LOOP.pulse + 0.25 <= FACE_LOOP.clear, 'after the pulse it holds, then fades');
  assert.ok(FACE_LOOP.clear < FACE_LOOP.seconds);
  assert.ok(FACE_LOOP.sides[0].from > 0, 'the loop starts front-facing, before the first turn');
});

test('each side fills only during its own turn', () => {
  for (const s of FACE_LOOP.sides) {
    for (const t of times(0, FACE_LOOP.seconds - DT)) {
      const n = sideCount(t, s.side);
      if (t < s.from) assert.equal(n, 0, `${s.side} has ${n} before its turn, at ${t.toFixed(3)} s`);
      else if (t >= s.to) assert.equal(n, 15, `${s.side} has ${n} after its turn, at ${t.toFixed(3)} s`);
    }
    const mid = sideCount((s.from + s.to) / 2, s.side);
    assert.ok(mid > 0 && mid < 15, `${s.side} mid-turn: ${mid}`);
  }
});

test('between right and down, back at center, the ring holds', () => {
  const right = FACE_LOOP.sides[2], down = FACE_LOOP.sides[3];
  for (const t of times(right.to, down.from)) assert.equal(faceTicks(t).length, 45);
});

test('within a loop the ring only grows', () => {
  let before = new Set<number>();
  for (const t of times(0, FACE_LOOP.seconds - DT)) {
    const now = new Set(faceTicks(t));
    for (const i of before) assert.ok(now.has(i), `tick ${i} emptied at ${t.toFixed(3)} s`);
    before = now;
  }
});

test('the ring is full back at center after down, and not before', () => {
  assert.equal(faceTicks(FACE_LOOP.done).length, 60);
  assert.ok(faceTicks(FACE_LOOP.done - 0.02).length < 60);
  for (const t of times(FACE_LOOP.done, FACE_LOOP.seconds - DT)) assert.equal(faceTicks(t).length, 60);
});

test('it pulses once as it completes, then holds, then fades for the restart', () => {
  assert.equal(faceRing(FACE_LOOP.done - 0.01).pulse, -1);
  assert.equal(faceRing(FACE_LOOP.done).pulse, 0);
  assert.ok(Math.abs(faceRing(FACE_LOOP.done + 0.3).pulse - 0.3) < 1e-9);
  assert.equal(faceRing(FACE_LOOP.done + FACE_LOOP.pulse).pulse, -1);
  assert.equal(faceRing(FACE_LOOP.done + 0.5).clearing, false);
  assert.equal(faceRing(FACE_LOOP.clear).clearing, true);
  assert.equal(faceRing(FACE_LOOP.seconds + 0.01).clearing, false);
});

test('the ring empties when the loop restarts, and the next loop is the same', () => {
  assert.equal(faceTicks(0).length, 0);
  assert.equal(faceTicks(FACE_LOOP.seconds - 0.01).length, 60);
  assert.equal(faceTicks(FACE_LOOP.seconds).length, 0);
  for (const t of [0.5, 1.4, 3, 5, 8, 9]) assert.deepEqual(faceTicks(t + 2 * FACE_LOOP.seconds), faceTicks(t));
  assert.equal(faceTicks(-1).length, 0);
});

test('the face ring never fills faster than the app: 15 a second, and 4 seconds to full', () => {
  for (const t of times(0, FACE_LOOP.seconds - 1)) {
    const n = faceTicks(t + 1).length - faceTicks(t).length;
    assert.ok(n <= 15, `${n} ticks in the second from ${t.toFixed(3)} s`);
  }
  const first = times(0, FACE_LOOP.seconds).find((t) => faceTicks(t).length > 0)!;
  assert.ok(FACE_LOOP.done - first >= 4, `full ${(FACE_LOOP.done - first).toFixed(2)} s after the first tick`);
});
