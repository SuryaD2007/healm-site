// Renders the Three scans chapter's stills for Reduce Motion: the head at each scan's hold, its region lit mint
// and the rest dimmed, through the scan's camera. Offline and without a browser: a CPU copy of the scene's
// shader (src/three/HeadScene.tsx), drawing the same seeded points (src/three/head.ts) with the same camera
// maths (src/lib/scan-focus.ts), frozen at time 0 like the hero's poster. Node built-ins only.
//
//   node scripts/render-scan-stills.ts
//
// Writes src/assets/chapters/scan-still-{skin,hair,body}.png: 600 x 600 on the dark ground, a 300 px stage at 2x with
// the phone's 10,000 points. Astro turns them into AVIF and WebP at build time. Run it again after changing the
// head, the shader's look, or a focus.
import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { REGION, generateHead } from '../src/three/head.ts';
import { DIM, FOCUS, FOV, REGION_FULL, SCAN_POSE, basis, type ScanKey } from '../src/lib/scan-focus.ts';

const SIZE = 600; // pixels
const STAGE = 300; // CSS pixels
const DPR = SIZE / STAGE;
const POINTS = 10000;
// HeadScene.tsx: POINT_SIZE, BASE_YAW, BASE_PITCH, and the stage's size and gain.
const POINT_SIZE = 2.1;
const BASE_YAW = -0.1;
const BASE_PITCH = 0;
const scale = STAGE / 600;
const uSize = Math.max(POINT_SIZE * scale, 1.5) * DPR;
const uGain = Math.min(Math.max(Math.pow(1 / scale, 0.6), 1), 1.35);

const srgbToLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
const linearToSrgb = (c: number) => (c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055);
const hex = (h: string) => [1, 3, 5].map((i) => srgbToLinear(parseInt(h.slice(i, i + 2), 16) / 255));
const INK = hex('#ECF2EF');
const COOL = hex('#7FB6D1');
// The chapter's ground (tokens.css, --ground in the dark theme): the stills are opaque, like the hero's poster.
const GROUND = [1, 3, 5].map((i) => parseInt('#0D1F22'.slice(i, i + 2), 16) / 255);
const MINT = hex('#8FE3CF');
const clamp = (x: number, a = 0, b = 1) => Math.min(Math.max(x, a), b);
const smoothstep = (e0: number, e1: number, x: number) => {
  const t = clamp((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
};
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** Each scan's regions at its hold, as scan.ts lights them. */
function regionsFor(scan: ScanKey) {
  const r = new Float32Array(8);
  const full = REGION_FULL;
  if (scan === 'skin') for (const k of [REGION.forehead, REGION.cheeks, REGION.nose, REGION.face, REGION.jaw]) r[k] = full;
  if (scan === 'hair') {
    r[REGION.hair] = full;
    r[REGION.ears] = 0.4;
  }
  if (scan === 'body') r[REGION.body] = full;
  return r;
}

function render(scan: ScanKey, head: ReturnType<typeof generateHead>) {
  const focus = FOCUS[scan];
  const { forward, right, up } = basis(focus);
  const [P0, P1, P2] = focus.position;
  const tanHalf = Math.tan((FOV * Math.PI) / 360);
  const regions = regionsFor(scan);
  const active = Math.max(...regions);
  const uBody = scan === 'body' ? 1 : 0;
  // The group: rotation (pitch, yaw, 0) in XYZ order, then lifted to y = -0.05 (the breath at time 0).
  const [right0, up0] = SCAN_POSE[scan];
  const ax = BASE_PITCH - (up0 * Math.PI) / 180;
  const ay = BASE_YAW + (right0 * Math.PI) / 180;
  const cx = Math.cos(ax), sx = Math.sin(ax), cy = Math.cos(ay), sy = Math.sin(ay);
  const rotate = (x: number, y: number, z: number): [number, number, number] => {
    // Ry, then Rx (three.js's XYZ Euler matrix is Rx * Ry * Rz).
    const x1 = cy * x + sy * z, z1 = -sy * x + cy * z;
    return [x1, cx * y - sx * z1, sx * y + cx * z1];
  };
  const toView = (x: number, y: number, z: number): [number, number, number] => [
    x * right[0] + y * right[1] + z * right[2],
    x * up[0] + y * up[1] + z * up[2],
    -(x * forward[0] + y * forward[1] + z * forward[2]),
  ];
  const key = (() => {
    const v = [-0.28, 0.2, 0.94];
    const l = Math.hypot(v[0], v[1], v[2]);
    return v.map((c) => c / l);
  })();

  // Premultiplied colour and alpha, in output (sRGB) values, as the canvas blends them.
  const buf = new Float32Array(SIZE * SIZE * 4);
  for (let i = 0; i < head.count; i++) {
    const px = head.positions[i * 3], py = head.positions[i * 3 + 1], pz = head.positions[i * 3 + 2];
    const [wx, wy0, wz] = rotate(px, py, pz);
    const wy = wy0 - 0.05;
    const mv = toView(wx - P0, wy - P1, wz - P2);
    const depth = -mv[2];
    if (depth <= 0.1) continue;
    const [nwx, nwy, nwz] = rotate(head.normals[i * 3], head.normals[i * 3 + 1], head.normals[i * 3 + 2]);
    const n = toView(nwx, nwy, nwz);
    const vl = Math.hypot(mv[0], mv[1], mv[2]);
    const facing = (n[0] * -mv[0] + n[1] * -mv[1] + n[2] * -mv[2]) / vl;
    const lambert = Math.max(n[0] * key[0] + n[1] * key[1] + n[2] * key[2], 0);
    const rim = Math.pow(1 - Math.abs(facing), 3);
    const front = smoothstep(-0.05, 0.3, facing);
    const light = 0.04 + 1.15 * Math.pow(lambert, 1.8) + 0.3 * rim * front;
    const seed = head.seeds[i];
    const shimmer = 0.82 + 0.18 * Math.sin(seed * 6.2831);
    const own = regions[Math.round(head.regions[i])];
    const glow = own;
    const fade = smoothstep(mix(-2.0, -2.6, uBody), mix(-1.2, -1.9, uBody), py);
    const base = [0, 1, 2].map((k) => mix(COOL[k], INK[k], clamp(0.2 + 0.9 * lambert)));
    const color = [0, 1, 2].map((k) => linearToSrgb(clamp(mix(base[k], MINT[k], clamp(glow)))));
    const strength = mix(0.32, 1.0, head.lines[i]);
    let alpha = clamp(light * mix(0.05, 1, front) * shimmer * strength * uGain) * fade * (0.7 + 0.3 * glow) + glow * 0.25 * front;
    if (active > 0) alpha *= 1 - DIM * clamp(active / REGION_FULL) * (1 - clamp(own / active));
    alpha = clamp(alpha);
    if (alpha < 1e-3) continue;
    const size = uSize * mix(0.7 + 0.5 * seed, 0.85, head.lines[i]) * (0.75 + 0.55 * lambert) * (1 + 0.7 * glow) * (6.6 / depth);

    const ndcx = mv[0] / (depth * tanHalf), ndcy = mv[1] / (depth * tanHalf);
    const sxp = (ndcx * 0.5 + 0.5) * SIZE, syp = (0.5 - ndcy * 0.5) * SIZE;
    const x0 = Math.ceil(sxp - size / 2 - 0.5), x1 = Math.floor(sxp + size / 2 - 0.5);
    const y0 = Math.ceil(syp - size / 2 - 0.5), y1 = Math.floor(syp + size / 2 - 0.5);
    for (let yy = Math.max(y0, 0); yy <= Math.min(y1, SIZE - 1); yy++) {
      for (let xx = Math.max(x0, 0); xx <= Math.min(x1, SIZE - 1); xx++) {
        const u = (xx + 0.5 - (sxp - size / 2)) / size - 0.5;
        const v = (yy + 0.5 - (syp - size / 2)) / size - 0.5;
        const r = Math.hypot(u, v);
        if (r > 0.5) continue;
        const a = smoothstep(0.5, 0.12, r) * alpha;
        const o = (yy * SIZE + xx) * 4;
        const keep = 1 - a;
        buf[o] = color[0] * a + buf[o] * keep;
        buf[o + 1] = color[1] * a + buf[o + 1] * keep;
        buf[o + 2] = color[2] * a + buf[o + 2] * keep;
        buf[o + 3] = a + buf[o + 3] * keep;
      }
    }
  }
  // Over the ground, as the page composites the canvas.
  const rgba = Buffer.alloc(SIZE * SIZE * 4);
  for (let o = 0; o < buf.length; o += 4) {
    const keep = 1 - clamp(buf[o + 3]);
    for (let k = 0; k < 3; k++) rgba[o + k] = Math.round(clamp(buf[o + k] + GROUND[k] * keep) * 255);
    rgba[o + 3] = 255;
  }
  return rgba;
}

// ---- A minimal PNG writer: 8-bit RGBA, no filtering. ----
const CRC = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf: Buffer) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Buffer) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
function png(rgba: Buffer, w: number, h: number) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) rgba.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const head = generateHead(POINTS);
const out = new URL('../src/assets/chapters/', import.meta.url).pathname;
const only = process.argv[2];
for (const scan of ['skin', 'hair', 'body'] as ScanKey[]) {
  if (only && only !== scan) continue;
  const file = `${out}scan-still-${scan}.png`;
  writeFileSync(file, png(render(scan, head), SIZE, SIZE));
  console.log(`scan-still-${scan}.png  ${SIZE}x${SIZE}`);
}
