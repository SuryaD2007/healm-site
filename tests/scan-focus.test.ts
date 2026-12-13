// node --test tests/scan-focus.test.ts  (Node 22.18+ runs TypeScript directly)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DIM, FOCUS, FOCUS_HOME, FOCUS_KEYS, RIPPLE, dimFor, ease, focusAt, mapAnchor, project, rippleFalloff,
  rippleOffset, rippleStrength,
} from '../src/lib/scan-focus.ts';

const near = (a: number, b: number, eps = 1e-9) => Math.abs(a - b) <= eps;
const flat = (f: { position: readonly number[]; target: readonly number[] }) => [...f.position, ...f.target];

test('a focus target exists for skin, hair and body, and they all differ', () => {
  for (const k of ['skin', 'hair', 'body'] as const) {
    assert.ok(FOCUS[k], k);
    assert.equal(FOCUS[k].position.length, 3);
    assert.equal(FOCUS[k].target.length, 3);
  }
  const all = [FOCUS_HOME, FOCUS.skin, FOCUS.hair, FOCUS.body].map((f) => flat(f).join(','));
  assert.equal(new Set(all).size, 4);
});

test('skin and hair ease in: the camera is closer to what it looks at than the hero framing', () => {
  const dist = (f: typeof FOCUS_HOME) => Math.hypot(...f.position.map((v, i) => v - f.target[i]));
  assert.ok(dist(FOCUS.skin) < dist(FOCUS_HOME));
  assert.ok(dist(FOCUS.hair) < dist(FOCUS_HOME));
});

test('the body target is the old Body view, pulled back (HeadScene.tsx at body = 1)', () => {
  assert.deepEqual(flat(FOCUS.body), [0, 1.6, 8.8, 0, -0.76, 0]);
});

test('at progress 0 the camera is the hero framing', () => {
  assert.deepEqual([...focusAt(0)], [0, 1.4, 6.4, 0, -0.14, 0]);
  assert.deepEqual(flat(FOCUS_HOME), [0, 1.4, 6.4, 0, -0.14, 0]);
  assert.deepEqual([...focusAt(1)], [0, 1.4, 6.4, 0, -0.14, 0]);
  assert.deepEqual([...focusAt(-0.5)], [0, 1.4, 6.4, 0, -0.14, 0]);
});

test('each scan holds its own focus while it has the stage', () => {
  assert.deepEqual([...focusAt(0.28)], flat(FOCUS.skin));
  assert.deepEqual([...focusAt(0.5)], flat(FOCUS.hair));
  assert.deepEqual([...focusAt(0.7)], flat(FOCUS.body));
});

test('focusAt writes into the array it is given', () => {
  const out = new Float64Array(6);
  assert.equal(focusAt(0.3, out), out);
  assert.deepEqual([...out], flat(FOCUS.skin));
});

test('the ease starts and ends at rest, is monotonic and never overshoots', () => {
  assert.equal(ease(0), 0);
  assert.equal(ease(1), 1);
  assert.equal(ease(-1), 0);
  assert.equal(ease(2), 1);
  let prev = -Infinity;
  for (let i = 0; i <= 1000; i++) {
    const v = ease(i / 1000);
    assert.ok(v >= 0 && v <= 1, `in range at ${i}`);
    assert.ok(v >= prev, `monotonic at ${i}`);
    prev = v;
  }
  // At rest at both ends: the slope there is 0.
  assert.ok(ease(1e-4) < 1e-9);
  assert.ok(1 - ease(1 - 1e-4) < 1e-9);
});

test('between two keys every coordinate moves one way only and stays within them', () => {
  for (let i = 1; i < FOCUS_KEYS.length; i++) {
    const [p0, a] = FOCUS_KEYS[i - 1];
    const [p1, b] = FOCUS_KEYS[i];
    const from = flat(a), to = flat(b);
    let prev = [...focusAt(p0)];
    for (let s = 1; s <= 200; s++) {
      const cur = [...focusAt(p0 + ((p1 - p0) * s) / 200)];
      for (let k = 0; k < 6; k++) {
        const lo = Math.min(from[k], to[k]) - 1e-12, hi = Math.max(from[k], to[k]) + 1e-12;
        assert.ok(cur[k] >= lo && cur[k] <= hi, `segment ${i}, coordinate ${k} within the targets`);
        const dir = Math.sign(to[k] - from[k]);
        assert.ok((cur[k] - prev[k]) * dir >= -1e-12, `segment ${i}, coordinate ${k} monotonic`);
      }
      prev = cur;
    }
  }
});

test('the camera is continuous everywhere, the keys included', () => {
  const eps = 1e-6;
  for (const [p] of FOCUS_KEYS) {
    const before = focusAt(p - eps), at = focusAt(p), after = focusAt(p + eps);
    for (let k = 0; k < 6; k++) {
      assert.ok(near(before[k], at[k], 1e-6), `left of ${p}`);
      assert.ok(near(after[k], at[k], 1e-6), `right of ${p}`);
    }
  }
  // No step anywhere: small moves in progress give small moves of the camera.
  for (let i = 0; i < 10000; i++) {
    const a = focusAt(i / 10000), b = focusAt((i + 1) / 10000);
    for (let k = 0; k < 6; k++) assert.ok(Math.abs(a[k] - b[k]) < 0.01, `jump near ${i / 10000}`);
  }
});

test('the keys run forward in progress, from 0 to 1', () => {
  assert.equal(FOCUS_KEYS[0][0], 0);
  assert.equal(FOCUS_KEYS[FOCUS_KEYS.length - 1][0], 1);
  for (let i = 1; i < FOCUS_KEYS.length; i++) assert.ok(FOCUS_KEYS[i][0] > FOCUS_KEYS[i - 1][0]);
});

test('projection: the target lands in the middle of the stage; up is up and right is right', () => {
  const [x, y] = project(FOCUS_HOME, FOCUS_HOME.target);
  assert.ok(near(x, 0.5) && near(y, 0.5));
  const [, yUp] = project(FOCUS_HOME, [0, 0.5, 0]);
  const [xRight] = project(FOCUS_HOME, [0.5, -0.14, 0]);
  assert.ok(yUp < 0.5 && xRight > 0.5);
});

test('an anchor stays on the same spot when the camera does not move, and follows it when it does', () => {
  const same = mapAnchor([0.6, 0.5], FOCUS_HOME, FOCUS_HOME);
  assert.ok(near(same[0], 0.6) && near(same[1], 0.5));
  // A point on the skin target's plane maps to where the new camera sees it.
  const cheek: [number, number, number] = [0.4, -0.1, FOCUS.skin.target[2]];
  const before = project(FOCUS_HOME, cheek);
  const mapped = mapAnchor(before, FOCUS_HOME, FOCUS.skin);
  const after = project(FOCUS.skin, cheek);
  assert.ok(Math.abs(mapped[0] - after[0]) < 0.02 && Math.abs(mapped[1] - after[1]) < 0.02);
  // Easing in spreads things out from the middle.
  assert.ok(mapped[0] > before[0]);
});

test('dimming: nothing dims with no scan lit; the lit region keeps its light, the rest dims', () => {
  assert.equal(dimFor(0, 0), 0);
  assert.equal(dimFor(0.75, 0.75), 0);
  assert.ok(near(dimFor(0, 0.75), DIM));
  // The ears, lit at 0.4 with hair at 0.75, dim partly.
  const ears = dimFor(0.4, 0.75);
  assert.ok(ears > 0 && ears < DIM);
  // Dimming builds with the scan's light.
  assert.ok(dimFor(0, 0.2) < dimFor(0, 0.5));
});

test('the ripple is largest at the cursor and falls to 0 at and beyond its radius', () => {
  assert.equal(rippleFalloff(0), 1);
  assert.equal(rippleOffset(0, 1), RIPPLE.amp);
  let prev = Infinity;
  for (let i = 0; i <= 100; i++) {
    const d = (RIPPLE.radius * i) / 100;
    const v = rippleOffset(d, 1);
    assert.ok(v <= prev, `falls with distance at ${d}`);
    assert.ok(v <= rippleOffset(0, 1));
    prev = v;
  }
  assert.equal(rippleOffset(RIPPLE.radius, 1), 0);
  assert.equal(rippleOffset(RIPPLE.radius * 1.01, 1), 0);
  assert.equal(rippleOffset(5, 1), 0);
  assert.equal(rippleOffset(0, 0), 0);
});

test('the ripple builds while the cursor moves and decays to exactly 0 once it stops: the points drift back', () => {
  const dt = 1 / 60;
  let s = 0;
  for (let i = 0; i < 30; i++) {
    const next = rippleStrength(s, dt, true);
    assert.ok(next >= s && next <= 1);
    s = next;
  }
  assert.ok(s > 0.95, 'half a second of movement pushes fully');
  let frames = 0;
  while (s > 0 && frames < 600) {
    const next = rippleStrength(s, dt, false);
    assert.ok(next <= s, 'never grows at rest');
    s = next;
    frames++;
  }
  assert.equal(s, 0);
  assert.ok(frames / 60 < 2.5, `back in ${(frames / 60).toFixed(2)} s`);
  assert.equal(rippleOffset(0, s), 0);
  // A long gap (a hidden tab) settles at once.
  assert.equal(rippleStrength(1, 10, false), 0);
});
