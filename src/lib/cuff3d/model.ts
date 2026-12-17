/**
 * The Healm Cuff, built from simple shapes in three.js (homepage v4, Task 3). A port of the three research files in
 * research/cuff-3d/ onto the bundled three (no CDN):
 *   - cuff-concept.html: the oval band (a lathed, rounded profile), the 60-tick ring and the hidden dot display on
 *     its face, the sensor on the inside, the hinge seam, the finishes;
 *   - cuff-inside.html: the cutaway. The top of the band is a lid over a hollow tray that holds the flexible circuit,
 *     the chips, the battery and the coil; setOpen(t) lifts the lid off and spreads the parts apart;
 *   - cuff-charging.html: the ceramic charging dish (buildCuff().dish, shown by the stage's 'charging' view).
 *
 * The model's frame: the band's ring lies in the XY plane with its axis on Z (the band's width runs along Z), its
 * face (the tick ring and the display) on top (+Y), the hinge on the left (-X). Units are millimetres. Every part in
 * CUFF_PARTS is one mesh named after it, so the stage can light it up (setGhost) and tests can find it.
 *
 * Pure three.js, no DOM: it builds in Node for the tests, and the same code draws the page and the still images.
 */
import {
  BoxGeometry,
  BufferGeometry,
  CapsuleGeometry,
  CircleGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  Group,
  InstancedMesh,
  LatheGeometry,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Object3D,
  Quaternion,
  Shape,
  ShapeGeometry,
  TorusGeometry,
  Vector2,
  Vector3,
  type Material,
} from 'three';
import { SIZES, type CuffPart, type DisplayMode, type Finish, type Size } from './options.ts';

// ---------------------------------------------------------------------------------------------------------------
// Dimensions (mm). From cuff-concept.html (R, T, the corner, the oval) and cuff-inside.html (the wall).
// ---------------------------------------------------------------------------------------------------------------
/** Inner radius of the band (across the short side of the oval). */
const R = 30;
/** Band thickness, inner surface to outer. */
const T = 2.4;
/** Wall thickness around the hollow inside. */
const S = 0.4;
/** Corner radius of the band's profile. */
const RC = 0.9;
/** The band is an oval: this much wider than tall. */
export const OVAL = 1.2;
/** The cutaway: the lid covers the top of the band, this far either side of the top (radians). */
const SLICE = 0.8;
/** Where the lid meets the tray: halfway through the band. */
const RM = R + T / 2;
/** The hollow inside, between the walls. */
const CAVITY_IN = R + S;
const CAVITY_OUT = R + T - S;
/** The outer surface, where the ticks and the display's holes sit. */
const RO = R + T;

/** The display: 5 rows of 20 micro-drilled holes, beside the tick ring (cuff-concept.html). */
export const DISPLAY_ROWS = 5;
export const DISPLAY_COLS = 20;

/** The accent: Mint #8FE3CF (scanTickFilled), the site's only accent. Parts glow in it when lit up. */
const ACCENT = new Color('#8FE3CF');
/** The display's light: a warm white, as in cuff-concept.html. */
const DISPLAY_ON = new Color(1, 0.94, 0.8);

// ---------------------------------------------------------------------------------------------------------------
// Finishes (cuff-concept.html)
// ---------------------------------------------------------------------------------------------------------------
export interface Look {
  color: Color;
  roughness: number;
  clearcoat: number;
  tick: Color;
}
const look = (color: number, roughness: number, clearcoat: number, tick: number): Look => ({
  color: new Color(color),
  roughness,
  clearcoat,
  tick: new Color(tick),
});
export const FINISH_LOOKS: Record<Finish, Look> = {
  gold: look(0xdcb466, 0.14, 0.6, 0x7a5a1e),
  silver: look(0xc8cace, 0.3, 0, 0x55575b),
  black: look(0x2b2b2e, 0.48, 0, 0x8c8c90),
};
/** A look part way from `a` to `b`, for a soft change of finish. */
export function mixLook(a: Look, b: Look, k: number): Look {
  return {
    color: a.color.clone().lerp(b.color, k),
    roughness: a.roughness + (b.roughness - a.roughness) * k,
    clearcoat: a.clearcoat + (b.clearcoat - a.clearcoat) * k,
    tick: a.tick.clone().lerp(b.tick, k),
  };
}

// ---------------------------------------------------------------------------------------------------------------
// The hidden display's glyphs: 5 rows each, one string per row (cuff-concept.html's font).
// ---------------------------------------------------------------------------------------------------------------
const GLYPHS: Record<string, string[]> = {
  '0': ['111', '101', '101', '101', '111'],
  '1': ['010', '110', '010', '010', '111'],
  '2': ['111', '001', '111', '100', '111'],
  '4': ['101', '101', '111', '001', '001'],
  '6': ['111', '100', '111', '101', '111'],
  '9': ['111', '101', '111', '001', '111'],
  ':': ['0', '1', '0', '1', '0'],
  heart: ['01010', '11111', '11111', '01110', '00100'],
  bell: ['00100', '01110', '01110', '11111', '00100'],
};
const SCREENS: Record<Exclude<DisplayMode, 'off'>, string[]> = {
  time: ['9', ':', '4', '1'],
  alert: ['bell'],
  heart: ['heart', ' ', '6', '2'],
};

/** Which of the display's holes are lit for a mode, row by row (DISPLAY_ROWS x DISPLAY_COLS). All dark when off. */
export function displayBits(mode: DisplayMode): Uint8Array {
  const bits = new Uint8Array(DISPLAY_ROWS * DISPLAY_COLS);
  if (mode === 'off') return bits;
  const cols: string[] = [];
  for (const g of SCREENS[mode]) {
    if (g === ' ') {
      cols.push('00000');
      continue;
    }
    const rows = GLYPHS[g]!;
    for (let c = 0; c < rows[0]!.length; c++) cols.push(rows.map((r) => r[c]).join(''));
    cols.push('00000');
  }
  while (cols.at(-1) === '00000') cols.pop();
  const off = Math.max(0, Math.floor((DISPLAY_COLS - cols.length) / 2));
  cols.forEach((col, c) => {
    if (c + off >= DISPLAY_COLS) return;
    for (let r = 0; r < DISPLAY_ROWS; r++) if (col[r] === '1') bits[r * DISPLAY_COLS + c + off] = 1;
  });
  return bits;
}

// ---------------------------------------------------------------------------------------------------------------
// Placing things on the oval
// ---------------------------------------------------------------------------------------------------------------
/** A point on the band at angle `theta` from the top (clockwise, toward +X), radius `r`, across the band `z`. */
function onBand(theta: number, r: number, z: number): Vector3 {
  return new Vector3(OVAL * r * Math.sin(theta), r * Math.cos(theta), z);
}
/** The turn about Z that lines a part's local X up with the band and its local Y with the outward normal. */
const tangentAngle = (theta: number) => Math.atan2(-Math.sin(theta), OVAL * Math.cos(theta));
/** The outward normal of the band at `theta`, in the model's frame. */
function normalAt(theta: number): Vector3 {
  return new Vector3(Math.sin(theta), OVAL * Math.cos(theta), 0).normalize();
}

/**
 * A lathed piece of the band between `theta0` and `theta1`, from a profile of (radius, across) points. Lathes turn
 * about Y; the frame turns that onto the model's Z axis and stretches it into the oval.
 */
function lathe(profile: Vector2[], theta0: number, theta1: number, material: Material, name: string): { frame: Group; mesh: Mesh } {
  const segments = Math.max(6, Math.ceil(((theta1 - theta0) / (2 * Math.PI)) * 200));
  const mesh = new Mesh(new LatheGeometry(profile, segments, Math.PI - theta1, theta1 - theta0), material);
  mesh.name = name;
  const frame = new Group();
  frame.rotation.x = Math.PI / 2;
  frame.scale.x = OVAL;
  frame.add(mesh);
  return { frame, mesh };
}
/** A flat cap with the shape of a profile, closing a lathed piece at `theta`. Lives in a lathe frame. */
function cap(profile: Vector2[], theta: number, material: Material, name: string): Mesh {
  const mesh = new Mesh(new ShapeGeometry(new Shape(profile.slice(0, -1)), 1), material);
  mesh.rotation.y = Math.PI - theta - Math.PI / 2;
  mesh.name = name;
  return mesh;
}
function inLatheFrame(...children: Object3D[]): Group {
  const frame = new Group();
  frame.rotation.x = Math.PI / 2;
  frame.scale.x = OVAL;
  frame.add(...children);
  return frame;
}

/** A quarter circle of a corner, counterclockwise, from angle a0. */
function corner(points: Vector2[], cx: number, cy: number, a0: number, radius = RC) {
  for (let i = 0; i <= 6; i++) {
    const a = a0 + (i * Math.PI) / 12;
    points.push(new Vector2(cx + Math.cos(a) * radius, cy + Math.sin(a) * radius));
  }
}
/** The band's whole profile: a rounded rectangle, inner radius to outer, across the width. */
function fullProfile(h: number, r0 = R, r1 = RO): Vector2[] {
  const p: Vector2[] = [];
  corner(p, r1 - RC, -h + RC, -Math.PI / 2);
  corner(p, r1 - RC, h - RC, 0);
  corner(p, r0 + RC, h - RC, Math.PI / 2);
  corner(p, r0 + RC, -h + RC, Math.PI);
  p.push(p[0]!.clone());
  return p;
}
/**
 * How far each layer rises as the Cuff opens, in mm along the band's normal, from the skin up: the sensor windows,
 * the circuit, the chips, the battery, the display board and antenna, and the lid (which also fades away).
 */
const EXPLODE = { window: 2, flex: 4.5, chips: 8, battery: 6.5, top: 12, lid: 20 } as const;
/** Caps sit a hair inside their piece, so at rest they never touch the surfaces they close (no flicker at the joins). */
const TUCK = 0.004;
/** The lid: the outer wall and its side lips down to the middle of the band, hollow underneath. */
function lidProfile(h: number): Vector2[] {
  const p: Vector2[] = [new Vector2(RM, -h)];
  corner(p, RO - RC, -h + RC, -Math.PI / 2);
  corner(p, RO - RC, h - RC, 0);
  p.push(new Vector2(RM, h), new Vector2(RM, h - S), new Vector2(CAVITY_OUT, h - S), new Vector2(CAVITY_OUT, -h + S), new Vector2(RM, -h + S));
  p.push(p[0]!.clone());
  return p;
}
/** The tray: the inner wall and its side lips up to the middle of the band, open on top. */
function trayProfile(h: number): Vector2[] {
  const p: Vector2[] = [new Vector2(RM, -h), new Vector2(RM, -h + S), new Vector2(CAVITY_IN, -h + S), new Vector2(CAVITY_IN, h - S), new Vector2(RM, h - S), new Vector2(RM, h)];
  corner(p, R + RC, h - RC, Math.PI / 2);
  corner(p, R + RC, -h + RC, Math.PI);
  p.push(p[0]!.clone());
  return p;
}
/** A plain rectangle profile (radius r0 to r1, across -h to h), for the circuit, the battery and the display board. */
function slab(r0: number, r1: number, h: number): Vector2[] {
  return [new Vector2(r0, -h), new Vector2(r1, -h), new Vector2(r1, h), new Vector2(r0, h), new Vector2(r0, -h)];
}

// ---------------------------------------------------------------------------------------------------------------
// The model
// ---------------------------------------------------------------------------------------------------------------
export interface CuffModel {
  /** The Cuff, in the model's frame. */
  readonly root: Group;
  /** The ceramic charging dish (cuff-charging.html), its floor at DISH_FLOOR. Added to the scene by the stage. */
  readonly dish: Group;
  /** The band width now, in mm. */
  readonly width: number;
  setFinish(finish: Finish): void;
  setLook(look: Look): void;
  setSize(size: Size): void;
  /** 0: closed. Up to 0.45 the lid lifts off and fades; from 0.35 to 1 the parts spread apart. */
  setOpen(t: number): void;
  /** Lights `parts` up in the accent and turns the rest to glass, by `level` (0 to 1). null or level 0: plain metal. */
  setGhost(parts: readonly CuffPart[] | null, level: number): void;
  /** The display's lit holes and how bright they are (0: invisible). */
  setDisplay(bits: Uint8Array, level: number): void;
  /** Lights the first `lit` of the 60 ticks (the charging view fills them). */
  setTicks(lit: number): void;
  dispose(): void;
}

/** The dish's floor, where the band rests (cuff-charging.html). */
export const DISH_FLOOR = -3.6;

interface Part {
  name: string;
  /** Moves the part as the Cuff opens: along `dir`, `dist` mm at full open. */
  slot: Object3D;
  base: Vector3;
  dir: Vector3;
  dist: number;
  /** Materials of the part's own meshes, for lighting up and dimming. */
  materials: (MeshStandardMaterial | MeshBasicMaterial)[];
  /** Inside the band: shown only while it is open or lit up. */
  hidden: boolean;
}

export function buildCuff(options: { finish: Finish; size: Size }): CuffModel {
  // Materials live as long as the model; geometry is rebuilt when the width changes.
  const bandMat = new MeshPhysicalMaterial({ metalness: 1, roughness: 0.3, side: DoubleSide });
  const lidMat = new MeshPhysicalMaterial({ metalness: 1, roughness: 0.3, side: DoubleSide });
  const buttonMat = new MeshPhysicalMaterial({ metalness: 1, roughness: 0.12 });
  const hingeMat = new MeshStandardMaterial({ color: 0x111112, roughness: 0.8 });
  const tickMat = new MeshBasicMaterial({ toneMapped: false });
  const dotMat = new MeshBasicMaterial({ toneMapped: false });
  const portMat = new MeshBasicMaterial({ color: 0x0a0a0b });
  const glass = () => new MeshPhysicalMaterial({ color: 0x0b0c0e, roughness: 0.08, metalness: 0, clearcoat: 1 });
  const chipMat = () => new MeshStandardMaterial({ color: 0x17181a, roughness: 0.35 });
  const copper = () => new MeshStandardMaterial({ color: 0xb87333, metalness: 0.9, roughness: 0.35 });
  const mats = {
    sensor: glass(),
    led: new MeshBasicMaterial({ color: 0x3fdc84, toneMapped: false }),
    temp: glass(),
    flex: new MeshStandardMaterial({ color: 0xd99a2b, roughness: 0.5, metalness: 0.2, side: DoubleSide }),
    chip: chipMat(),
    motion: chipMat(),
    mic: chipMat(),
    nfcChip: chipMat(),
    nfc: copper(),
    haptic: new MeshPhysicalMaterial({ color: 0xb9bcc2, metalness: 0.8, roughness: 0.3 }),
    display: new MeshStandardMaterial({ color: 0x1a1c1f, roughness: 0.5, side: DoubleSide }),
    battery: new MeshPhysicalMaterial({ color: 0xd7d9dc, metalness: 0.6, roughness: 0.45, side: DoubleSide }),
    battery2: new MeshPhysicalMaterial({ color: 0xd7d9dc, metalness: 0.6, roughness: 0.45, side: DoubleSide }),
    coil: copper(),
  };
  const dishMat = new MeshPhysicalMaterial({ color: 0xf1ece4, roughness: 0.38, clearcoat: 0.7, side: DoubleSide });
  const dishCoilMat = new MeshBasicMaterial({ color: ACCENT, transparent: true, opacity: 0.2, toneMapped: false, depthWrite: false });

  const root = new Group();
  root.name = 'cuff';
  const dish = buildDish(dishMat, dishCoilMat);

  let width: number = SIZES[options.size];
  let current: Look = FINISH_LOOKS[options.finish];
  let open = 0;
  let ghost: readonly CuffPart[] | null = null;
  let ghostLevel = 0;
  let dispBits: Uint8Array = new Uint8Array(DISPLAY_ROWS * DISPLAY_COLS);
  let dispLevel = 0;
  let ticksLit = 0;

  // Rebuilt with the width.
  let parts: Part[] = [];
  let lid: Group;
  let ticks: InstancedMesh;
  let dots: InstancedMesh;
  let inside: Group;

  const tmpColor = new Color();
  const m4 = new Matrix4();
  const q = new Quaternion();
  const qy = new Quaternion();
  const zAxis = new Vector3(0, 0, 1);
  const yAxis = new Vector3(0, 1, 0);

  /** A matrix that puts unit geometry on the band's surface at (theta, r, z), turned `spin` about the normal. */
  function surfaceMatrix(theta: number, r: number, z: number, scale: Vector3, spin = 0): Matrix4 {
    q.setFromAxisAngle(zAxis, tangentAngle(theta));
    qy.setFromAxisAngle(yAxis, spin);
    return m4.compose(onBand(theta, r, z), q.clone().multiply(qy), scale);
  }

  function build() {
    for (const child of [...root.children]) {
      root.remove(child);
      child.traverse((o) => (o as Mesh).geometry?.dispose());
    }
    parts = [];
    const h = width / 2;
    const inner = width - 2 * S;
    /** Room for a part across the band, clear of the coil along one wall. */
    const across = (nominal: number) => Math.min(nominal, inner - 1.2);

    // The band outside the cutaway, closed at both ends with its profile.
    const full = fullProfile(h);
    const band = lathe(full, SLICE, 2 * Math.PI - SLICE, bandMat, 'band');
    band.frame.add(cap(full, SLICE + TUCK, bandMat, 'band-cap'), cap(full, -SLICE - TUCK, bandMat, 'band-cap'));
    root.add(band.frame);

    // The hinge seam on the left (cuff-concept.html): a dark hairline around the band's profile.
    const seam = (Math.PI / 2) * 3;
    root.add(lathe(fullProfile(h + 0.015, R - 0.015, RO + 0.015), seam - 0.004, seam + 0.004, hingeMat, 'hinge').frame);

    // The tray: the inner half of the band under the lid. Always there: it is the band's inside surface.
    root.add(lathe(trayProfile(h), -SLICE, SLICE, bandMat, 'tray').frame);

    // The lid, with everything on the face: the tick ring, the display's holes, the mic port and the button.
    lid = new Group();
    lid.name = 'lid-group';
    const lidShape = lidProfile(h);
    const lidPiece = lathe(lidShape, -SLICE, SLICE, lidMat, 'lid');
    lidPiece.frame.add(cap(lidShape, SLICE - TUCK, lidMat, 'lid-cap'), cap(lidShape, -SLICE + TUCK, lidMat, 'lid-cap'));
    lid.add(lidPiece.frame);

    // 60 ticks, every fifth long, in a small ring on the face (cuff-concept.html), scaled to the band.
    const tickScale = Math.min(1, width / 6) * 0.95 + 0.05;
    ticks = new InstancedMesh(new BoxGeometry(0.16, 0.08, 1), tickMat, 60);
    ticks.name = 'ticks';
    for (let i = 0; i < 60; i++) {
      const a = (i / 60) * Math.PI * 2;
      const long = i % 5 === 0;
      const rad = (long ? 1.95 : 2.1) * tickScale;
      const u = Math.sin(a) * rad;
      const v = -Math.cos(a) * rad;
      ticks.setMatrixAt(i, surfaceMatrix(u / (OVAL * RO), RO + 0.03, v, new Vector3(1, 1, (long ? 0.75 : 0.45) * tickScale), -a));
    }
    lid.add(ticks);

    // The display's holes, beside the tick ring. Each is a tiny disc facing out.
    const dotGeo = new CircleGeometry(1, 12);
    dotGeo.rotateX(-Math.PI / 2);
    dots = new InstancedMesh(dotGeo, dotMat, DISPLAY_ROWS * DISPLAY_COLS);
    dots.name = 'display-dots';
    const pitch = Math.min(0.62, (width - 1.3) / 5);
    const x0 = 3.3 * tickScale + 0.6;
    const dotTheta = (c: number) => (x0 + c * pitch) / (RO * OVAL);
    for (let r = 0; r < DISPLAY_ROWS; r++) {
      for (let c = 0; c < DISPLAY_COLS; c++) {
        dots.setMatrixAt(r * DISPLAY_COLS + c, surfaceMatrix(dotTheta(c), RO + 0.025, (r - 2) * pitch, new Vector3().setScalar(pitch * 0.3)));
        dots.setColorAt(r * DISPLAY_COLS + c, tmpColor.setRGB(0, 0, 0));
      }
    }
    lid.add(dots);

    const port = new Mesh(new CircleGeometry(0.22, 16).rotateX(-Math.PI / 2), portMat);
    port.name = 'mic-port';
    port.applyMatrix4(surfaceMatrix(-0.27, RO + 0.02, 0, new Vector3(1, 1, 1)));
    lid.add(port);

    // The button: a flush pill on the face, left of the tick ring.
    const button = new Mesh(new CapsuleGeometry(0.5, 2.2, 6, 16).rotateZ(Math.PI / 2), buttonMat);
    button.name = 'button';
    button.scale.set(1, 0.45, Math.min(1, (width - 1.6) / 2.4));
    const buttonSlot = new Group();
    buttonSlot.position.copy(onBand(-0.42, RO - 0.08, 0));
    buttonSlot.rotation.z = tangentAngle(-0.42);
    buttonSlot.add(button);
    lid.add(buttonSlot);
    parts.push({ name: 'button', slot: buttonSlot, base: buttonSlot.position.clone(), dir: new Vector3(), dist: 0, materials: [buttonMat], hidden: false });
    root.add(lid);

    // Inside: the flexible circuit on the floor of the tray, the chips on it, the battery on each side, the display
    // board and the NFC antenna under the face, and the charging coil all the way round, along one wall.
    inside = new Group();
    inside.name = 'inside';
    root.add(inside);

    /** A box part at (theta, from radius r0, height hgt), `len` along the band and `wide` across it. */
    const box = (name: string, theta: number, r0: number, len: number, hgt: number, wide: number, material: MeshStandardMaterial, dist: number, hidden = true) => {
      const mesh = new Mesh(new BoxGeometry(len, hgt, wide), material);
      mesh.name = name;
      const slot = new Group();
      slot.position.copy(onBand(theta, r0 + hgt / 2, 0));
      slot.rotation.z = tangentAngle(theta);
      slot.add(mesh);
      (hidden ? inside : root).add(slot);
      parts.push({ name, slot, base: slot.position.clone(), dir: normalAt(theta), dist, materials: [material], hidden });
      return mesh;
    };
    /** A lathed part between theta0 and theta1. */
    const piece = (name: string, profile: Vector2[], theta0: number, theta1: number, material: MeshStandardMaterial, dist: number) => {
      const { frame } = lathe(profile, theta0, theta1, material, name);
      const slot = new Group();
      slot.add(frame);
      inside.add(slot);
      parts.push({ name, slot, base: new Vector3(), dir: normalAt((theta0 + theta1) / 2), dist, materials: [material], hidden: true });
    };

    // The optical sensor: a glass window through the inner wall, standing 0.35 mm proud of the inside, with its
    // two green LEDs (cuff-inside.html). The skin temperature sensor beside it. Both are part of the inside surface.
    const sensor = box('sensor', 0, R - 0.35, 5.6, 0.9, Math.min(3.3, inner - 1.1), mats.sensor, EXPLODE.window, false);
    for (const x of [-1.6, 1.6]) {
      const led = new Mesh(new CircleGeometry(0.35, 16).rotateX(Math.PI / 2), mats.led);
      led.name = 'sensor-led';
      led.position.set(x, -0.451, 0);
      sensor.add(led);
    }
    parts.find((p) => p.name === 'sensor')!.materials.push(mats.led);
    box('temp', -0.15, R - 0.2, 1.6, 0.8, 1, mats.temp, EXPLODE.window, false);

    piece('flex', slab(CAVITY_IN, CAVITY_IN + 0.1, inner / 2 - 0.5), -0.47, 0.46, mats.flex, EXPLODE.flex);
    const onFlex = CAVITY_IN + 0.1;
    box('chip', 0.17, onFlex, 3.5, 0.8, across(3.5), mats.chip, EXPLODE.chips);
    box('motion', 0.27, onFlex, 2, 0.6, across(2), mats.motion, EXPLODE.chips);
    box('mic', -0.27, onFlex, 1.4, 0.55, 1, mats.mic, EXPLODE.chips);
    box('nfc-chip', -0.38, onFlex, 1.6, 0.5, across(1.6), mats.nfcChip, EXPLODE.chips);

    const haptic = new Mesh(new CylinderGeometry(1.5, 1.5, 1, 32), mats.haptic);
    haptic.name = 'haptic';
    haptic.scale.z = Math.min(1, across(3) / 3);
    const hapticSlot = new Group();
    hapticSlot.position.copy(onBand(0.39, onFlex + 0.5, 0));
    hapticSlot.rotation.z = tangentAngle(0.39);
    hapticSlot.add(haptic);
    inside.add(hapticSlot);
    parts.push({ name: 'haptic', slot: hapticSlot, base: hapticSlot.position.clone(), dir: normalAt(0.39), dist: EXPLODE.chips, materials: [mats.haptic], hidden: true });

    // The display board, under the holes; the NFC antenna, a flat loop under the tick ring.
    piece('display', slab(CAVITY_OUT - 0.25, CAVITY_OUT - 0.1, pitch * 2 + 0.35), dotTheta(0) - 0.012, dotTheta(DISPLAY_COLS - 1) + 0.012, mats.display, EXPLODE.top);
    const loop = Math.min(1.7, inner / 2 - 0.25);
    const nfc = new Mesh(new TorusGeometry(loop, 0.09, 8, 48).rotateX(Math.PI / 2), mats.nfc);
    nfc.name = 'nfc';
    const nfcSlot = new Group();
    nfcSlot.position.copy(onBand(0, CAVITY_OUT - 0.2, 0));
    nfcSlot.add(nfc);
    inside.add(nfcSlot);
    parts.push({ name: 'nfc', slot: nfcSlot, base: nfcSlot.position.clone(), dir: normalAt(0), dist: EXPLODE.top, materials: [mats.nfc], hidden: true });

    // A curved battery in each half (cuff-inside.html: "fills each half of the band"). 'battery' is the right one.
    const cell = slab(onFlex + 0.05, CAVITY_OUT - 0.08, inner / 2 - 0.45);
    piece('battery', cell, 0.48, 0.76, mats.battery, EXPLODE.battery);
    piece('battery-2', cell, -0.76, -0.49, mats.battery2, EXPLODE.battery);

    // The charging coil: a copper loop all the way round, in the corner of the floor along one wall.
    const coil = new Mesh(new TorusGeometry(CAVITY_IN + 0.18, 0.16, 8, 200).rotateX(Math.PI / 2), mats.coil);
    coil.name = 'coil';
    coil.position.y = h - S - 0.2;
    const coilFrame = inLatheFrame(coil);
    inside.add(coilFrame);
    parts.push({ name: 'coil', slot: coilFrame, base: new Vector3(), dir: new Vector3(), dist: 0, materials: [mats.coil], hidden: true });

    applyLook();
    applyOpen();
    applyGhost();
    applyDisplay();
    applyTicks();
  }

  function applyLook() {
    for (const m of [bandMat, lidMat, buttonMat]) {
      m.color.copy(current.color);
      m.roughness = m === buttonMat ? Math.max(0.08, current.roughness - 0.1) : current.roughness;
      m.clearcoat = current.clearcoat;
    }
    applyTicks();
    applyDisplay();
  }

  // Easing for the cutaway: the app's reveal curve is in the stage; these only shape the phases.
  const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
  const easeOut = (x: number) => 1 - (1 - x) ** 3;
  const easeInOut = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2);

  function lidOpacity() {
    return 1 - easeInOut(clamp01((open - 0.08) / 0.37));
  }

  function applyOpen() {
    const lift = EXPLODE.lid * easeOut(clamp01(open / 0.5));
    lid.position.set(0, lift, 0);
    const spread = easeInOut(clamp01((open - 0.35) / 0.65));
    for (const p of parts) {
      if (p.dist) p.slot.position.copy(p.base).addScaledVector(p.dir, p.dist * spread);
    }
    inside.visible = open > 0 || ghostLevel > 0;
    applyFades();
  }

  /** Opacity of the metal, the face and the parts, from the open lid and the glass of a highlight. */
  function applyFades() {
    const glassy = 1 - 0.84 * ghostLevel;
    const lidAlpha = lidOpacity();
    lid.visible = lidAlpha > 0.001;
    setAlpha(bandMat, glassy);
    setAlpha(lidMat, lidAlpha * glassy);
    setAlpha(tickMat, lidAlpha * (1 - 0.6 * ghostLevel));
    setAlpha(dotMat, lidAlpha);
    setAlpha(portMat, lidAlpha * glassy);
    setAlpha(hingeMat, glassy);
    const lit = new Set(ghost ?? []);
    for (const p of parts) {
      const on = lit.has(p.name as CuffPart) || (p.name === 'battery-2' && lit.has('battery'));
      const alpha = p.name === 'button' ? lidAlpha : 1;
      for (const m of p.materials) {
        setAlpha(m, alpha * (on ? 1 : 1 - 0.65 * ghostLevel));
        if ('emissive' in m) {
          m.emissive.copy(ACCENT);
          m.emissiveIntensity = on ? 1.1 * ghostLevel : 0;
        }
      }
    }
  }

  function applyGhost() {
    if (inside) inside.visible = open > 0 || ghostLevel > 0;
    applyFades();
  }

  function applyDisplay() {
    if (!dots) return;
    const off = tmpColor.copy(current.color).multiplyScalar(0.45);
    const level = dispLevel;
    for (let i = 0; i < dispBits.length; i++) {
      const c = off.clone().lerp(DISPLAY_ON, dispBits[i] ? level : 0);
      dots.setColorAt(i, c);
    }
    if (dots.instanceColor) dots.instanceColor.needsUpdate = true;
    // Invisible when off: the holes are too small to see on plain metal.
    dots.visible = level > 0.001;
  }

  function applyTicks() {
    if (!ticks) return;
    for (let i = 0; i < 60; i++) ticks.setColorAt(i, i < ticksLit ? DISPLAY_ON : current.tick);
    if (ticks.instanceColor) ticks.instanceColor.needsUpdate = true;
  }

  build();

  return {
    root,
    dish,
    get width() {
      return width;
    },
    setFinish(finish) {
      current = FINISH_LOOKS[finish];
      applyLook();
    },
    setLook(l) {
      current = l;
      applyLook();
    },
    setSize(size) {
      if (SIZES[size] === width) return;
      width = SIZES[size];
      build();
    },
    setOpen(t) {
      open = clamp01(t);
      applyOpen();
    },
    setGhost(list, level) {
      ghost = list && list.length ? list : null;
      ghostLevel = ghost ? clamp01(level) : 0;
      applyGhost();
    },
    setDisplay(bits, level) {
      dispBits = bits;
      dispLevel = clamp01(level);
      applyDisplay();
    },
    setTicks(lit) {
      ticksLit = Math.round(Math.min(60, Math.max(0, lit)));
      applyTicks();
    },
    dispose() {
      const geometries = new Set<BufferGeometry>();
      const materials = new Set<Material>();
      for (const group of [root, dish]) {
        group.traverse((o) => {
          const mesh = o as Mesh;
          if (mesh.geometry) geometries.add(mesh.geometry);
          if (mesh.material) for (const m of [mesh.material].flat()) materials.add(m);
        });
      }
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}

/** Transparent only while it needs to be, so the plain Cuff draws as solid metal. */
function setAlpha(m: Material, alpha: number) {
  const a = Math.min(1, Math.max(0, alpha));
  const transparent = a < 0.999;
  if (m.transparent !== transparent) {
    m.transparent = transparent;
    m.needsUpdate = true;
  }
  m.opacity = a;
  m.depthWrite = !transparent;
}

/** The ceramic dish (cuff-charging.html): a shallow oval bowl with a glazed rim, and its coil under the glaze. */
function buildDish(material: Material, coilMaterial: Material): Group {
  const dish = new Group();
  dish.name = 'dish-group';
  const profile = [
    [0, -5], [38, -5], [44, -3.5], [47, 1.5], [48.2, 2.4], [47, 2.6], [45, -2], [37, -3.6], [0, -3.6],
  ].map(([x, y]) => new Vector2(x, y));
  const bowl = new Mesh(new LatheGeometry(profile, 120), material);
  bowl.name = 'dish';
  bowl.scale.x = 1.15;
  dish.add(bowl);
  const coil = new Mesh(new TorusGeometry(22, 0.5, 8, 120), coilMaterial);
  coil.name = 'dish-coil';
  coil.rotation.x = Math.PI / 2;
  coil.position.y = DISH_FLOOR + 0.2;
  coil.scale.x = 1.15;
  dish.add(coil);
  return dish;
}
