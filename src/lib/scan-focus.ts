/**
 * The Three scans chapter's camera, dimming and hover ripple, as pure maths (tested in tests/scan-focus.test.ts).
 * No DOM and no three.js here: src/scripts/chapters/scan.ts feeds these to the scene, src/three/HeadScene.tsx
 * mirrors the dim and ripple in its shader, and scripts/render-scan-stills.ts uses them for the Reduce Motion
 * stills.
 *
 * Units are the head's (src/three/head.ts): y up, the face looks down +z, the head about 2.3 tall.
 */

export type Vec3 = readonly [number, number, number];
export type ScanKey = 'skin' | 'hair' | 'body';

/** A camera: where it stands and what it looks at. */
export interface Focus {
  position: Vec3;
  target: Vec3;
}

/** The scene's vertical field of view in degrees (HeadScene.tsx). */
export const FOV = 30;

/** The hero's framing: above eye level, looking a touch below the middle of the head. */
export const FOCUS_HOME: Focus = { position: [0, 1.4, 6.4], target: [0, -0.14, 0] };

/**
 * Where the camera eases in for each scan.
 *   - Skin: in close on the face, which the head turns to show a cheek.
 *   - Hair: a little higher and closer, on the hairline and crown as the head tips forward.
 *   - Body: the old Body view, pulled back and down so the shoulders fit inside the ring.
 */
export const FOCUS: Record<ScanKey, Focus> = {
  skin: { position: [0.08, 1.05, 5.25], target: [0.04, -0.2, 0.25] },
  hair: { position: [0, 2.1, 5.35], target: [0, 0.26, 0] },
  body: { position: [0, 1.6, 8.8], target: [0, -0.76, 0] },
};

/**
 * The camera through the chapter, as timeline progress: hero framing, then each scan's focus while it has the
 * stage (the holds match PHASES in scan.ts), straight from one scan to the next, and back to the hero framing
 * before the phone comes in.
 */
export const FOCUS_KEYS: readonly (readonly [number, Focus])[] = [
  [0, FOCUS_HOME],
  [0.16, FOCUS_HOME],
  [0.22, FOCUS.skin],
  [0.34, FOCUS.skin],
  [0.44, FOCUS.hair],
  [0.56, FOCUS.hair],
  [0.64, FOCUS.body],
  [0.76, FOCUS.body],
  [0.84, FOCUS_HOME],
  [1, FOCUS_HOME],
];

const clamp = (x: number, a = 0, b = 1) => Math.min(Math.max(x, a), b);

/** Smootherstep: starts and ends at rest, never leaves 0...1, never turns back. */
export function ease(t: number): number {
  const x = clamp(t);
  return x * x * x * (x * (x * 6 - 15) + 10);
}

/**
 * The camera at progress p, written into `out` as [px, py, pz, tx, ty, tz] (no allocation when `out` is passed,
 * so it can run every frame).
 */
export function focusAt(p: number, out: Float64Array | Float32Array | number[] = new Float64Array(6)) {
  const q = clamp(p);
  let i = 1;
  while (i < FOCUS_KEYS.length - 1 && q > FOCUS_KEYS[i][0]) i++;
  const [p0, a] = FOCUS_KEYS[i - 1];
  const [p1, b] = FOCUS_KEYS[i];
  const t = ease(p1 > p0 ? (q - p0) / (p1 - p0) : 1);
  for (let k = 0; k < 3; k++) {
    out[k] = a.position[k] + (b.position[k] - a.position[k]) * t;
    out[k + 3] = a.target[k] + (b.target[k] - a.target[k]) * t;
  }
  return out;
}

// ---- Projection: where a point lands on the (square) stage, for the leaders' anchors. ----

type V = [number, number, number];
const sub = (a: Vec3, b: Vec3): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = (a: Vec3): V => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const cross = (a: Vec3, b: Vec3): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** The camera's forward, right and up, as three.js's lookAt makes them (world up is +y). */
export function basis(f: Focus): { forward: V; right: V; up: V } {
  const forward = norm(sub(f.target, f.position));
  const right = norm(cross(forward, [0, 1, 0]));
  return { forward, right, up: cross(right, forward) };
}

/** A point in the world to a share of the stage: [0, 0] top left, [1, 1] bottom right. */
export function project(f: Focus, point: Vec3, aspect = 1): [number, number] {
  const { forward, right, up } = basis(f);
  const d = sub(point, f.position);
  const z = dot(d, forward);
  const t = Math.tan((FOV * Math.PI) / 360);
  const nx = dot(d, right) / (z * t * aspect);
  const ny = dot(d, up) / (z * t);
  return [0.5 + 0.5 * nx, 0.5 - 0.5 * ny];
}

/**
 * Where a spot on the stage under one camera lands under another: the spot is taken back into the world on the
 * plane through the new camera's target (facing the old camera), then projected again. Keeps a leader on the
 * same part of the head when the camera eases in.
 */
export function mapAnchor(anchor: readonly [number, number], from: Focus, to: Focus, aspect = 1): [number, number] {
  const { forward, right, up } = basis(from);
  const t = Math.tan((FOV * Math.PI) / 360);
  const nx = (anchor[0] - 0.5) * 2, ny = (0.5 - anchor[1]) * 2;
  const dir: V = [0, 1, 2].map((k) => forward[k] + right[k] * nx * t * aspect + up[k] * ny * t) as V;
  const s = dot(sub(to.target, from.position), forward) / dot(dir, forward);
  const hit: V = [0, 1, 2].map((k) => from.position[k] + dir[k] * s) as V;
  return project(to, hit, aspect);
}

// ---- Dimming: while a scan is lit, the rest of the head steps back. ----

/** A region at full light, as scan.ts sets it (0.75 of the glow). */
export const REGION_FULL = 0.75;
/** How much alpha the points outside the lit region lose at full light. */
export const DIM = 0.72;

/**
 * How much a point dims (0 = not at all, DIM = most), from its own region's light and the brightest region's.
 * Nothing dims when no region is lit; a region lit less than the brightest (the ears, with hair) dims partly.
 * HeadScene.tsx's vertex shader mirrors this.
 */
export function dimFor(own: number, active: number): number {
  if (active <= 0) return 0;
  return DIM * clamp(active / REGION_FULL) * (1 - clamp(own / active));
}

// ---- Hover ripple: points near the cursor move away from it, then drift back. ----

export const RIPPLE = {
  /** Reach, in the stage's normalized device units (the stage is 2 across). */
  radius: 0.34,
  /** The largest push, in the same units (about 15 px on a 600 px stage). */
  amp: 0.05,
  /** Seconds: how fast the push builds while the cursor moves, and how fast points drift back once it stops. */
  attack: 0.08,
  release: 0.3,
  /** Below this the push is over and snaps to 0. */
  floor: 0.003,
} as const;

/** 1 at the cursor, easing to 0 at the radius and 0 beyond it. */
export function rippleFalloff(dist: number): number {
  const q = clamp(1 - (dist / RIPPLE.radius) ** 2);
  return q * q;
}

/** How far a point `dist` from the cursor is pushed, away from it, at a given strength (0 to 1). */
export function rippleOffset(dist: number, strength: number): number {
  return RIPPLE.amp * rippleFalloff(dist) * clamp(strength);
}

/**
 * The push's strength after `dt` seconds: it builds toward 1 while the cursor moves and decays to exactly 0
 * once it rests or leaves, so the points drift back. Runs once a frame in HeadScene.tsx.
 */
export function rippleStrength(prev: number, dt: number, moving: boolean): number {
  const s = clamp(prev);
  const step = Math.max(dt, 0);
  if (moving) return s + (1 - s) * (1 - Math.exp(-step / RIPPLE.attack));
  const next = s * Math.exp(-step / RIPPLE.release);
  return next < RIPPLE.floor ? 0 : next;
}

// ---- Stills: what the Reduce Motion stills show, the hold of each scan in the sequence. ----

/** The head's pose at each scan's hold, [degrees right, degrees up] (POSES in scan.ts). */
export const SCAN_POSE: Record<ScanKey, readonly [number, number]> = {
  skin: [12, 3],
  hair: [0, -17],
  body: [0, 3],
};
