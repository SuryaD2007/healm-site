/**
 * The live 3D Cuff on a page (homepage v4, Task 3). The hero (Task 4), the inside story (Task 5), the lineup
 * (Task 8), the studio renders (Task 16) and What the Cuff tracks (Task 18) all mount it through
 * src/components/home/CuffStage.astro, which loads this file only when its stage is near the view and the browser is
 * idle: this is the lazy chunk that holds three.js (scripts/check-bundle.mjs keeps it out of first-load JavaScript).
 *
 *   const cuff = await mountCuff(el, { finish: 'gold', size: 'pro', view: 'front', turn: true });
 *   cuff.setFinish('black'); cuff.open(0.6); cuff.highlight(['sensor']); cuff.setDisplay('time');
 *
 * At most one live WebGL renderer on the page: the stages share one, and mounting or waking a stage puts the one
 * that had it to sleep, back to its still image (data-cuff-state="still"). A sleeping stage keeps every change and
 * shows it when it wakes.
 *
 * Motion: one turn in about 20 s (TURN_SECONDS), only in mode 'turn'. Under Reduce Motion the model is drawn once and
 * again only when something is picked; changes are instant. Every frame runs through FrameLoop, which pauses off
 * screen and in hidden tabs, and the loop stops whenever nothing is moving.
 */
import {
  ACESFilmicToneMapping,
  Box3,
  DirectionalLight,
  Group,
  PMREMGenerator,
  PerspectiveCamera,
  Scene,
  Vector3,
  WebGLRenderer,
  type Camera,
  type Material,
  type Mesh,
  type Object3D,
  type Texture,
} from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { FrameLoop, move, prefersReducedMotion, reveal } from '../motion.ts';
import { DISH_FLOOR, FINISH_LOOKS, buildCuff, displayBits, mixLook, type CuffModel, type Look } from './model.ts';
import {
  TURN_SECONDS,
  shouldAnimate,
  type CuffPart,
  type DisplayMode,
  type Finish,
  type Size,
  type StageMode,
  type View,
} from './options.ts';

export interface StageOptions {
  finish: Finish;
  size: Size;
  view: View;
  /** Turn slowly by itself (never under Reduce Motion). */
  turn: boolean;
}

export type StageState = 'live' | 'asleep' | 'disposed';

export interface CuffHandle {
  readonly state: StageState;
  /** 'turn', or 'still-3d' under Reduce Motion. */
  readonly mode: Exclude<StageMode, 'image'>;
  setFinish(finish: Finish): void;
  setSize(size: Size): void;
  setView(view: View): void;
  /** 0 is closed; 1 is cut away, the lid off and the parts apart. Scroll-driven: no easing of its own. */
  open(t: number): void;
  /** Lights these parts up softly in the accent and turns the rest to glass; null clears it. */
  highlight(parts: readonly CuffPart[] | null): void;
  /** The hidden dot display: the time, an alert or the heart rate shows through the metal; 'off' is invisible. */
  setDisplay(mode: DisplayMode): void;
  /** Where a part (or 'chip', the main chip) is on the stage, in CSS px from its top left; null if unknown. */
  anchor(name: CuffPart | 'chip'): { x: number; y: number } | null;
  /** Takes the page's renderer back (putting its holder to sleep) and starts drawing again. */
  wake(): Promise<void>;
  /** Back to the still image; frees the renderer for another stage. */
  sleep(): void;
  dispose(): void;
}

/** What the stage needs from a WebGL renderer. tests/cuff3d.test.ts passes a stub that counts live contexts. */
export interface RendererLike {
  domElement: HTMLCanvasElement;
  setPixelRatio(ratio: number): void;
  setSize(width: number, height: number, updateStyle?: boolean): void;
  render(scene: Object3D, camera: Camera): void;
  /** `target`: the scene whose lights and environment the shaders are built for, when `scene` is not it. */
  compileAsync?(scene: Object3D, camera: Camera, target?: Scene | null): Promise<unknown>;
  /** The renderer's shader programs; each finishes linking on its first getUniforms(). */
  info?: { programs?: readonly { getUniforms?(): unknown }[] | null };
  dispose(): void;
  forceContextLoss?(): void;
}
export interface LoopLike {
  start(): void;
  stop(): void;
  destroy(): void;
}
export interface Gpu {
  createRenderer(): RendererLike;
  /** The soft studio light: a room environment, prefiltered. */
  environment(renderer: RendererLike): Texture | null;
  createLoop(el: Element, tick: (time: number) => boolean | void): LoopLike;
}

/** The real thing: WebGL with the app's look, a room environment for the light, and the site's FrameLoop. */
export const browserGpu: Gpu = {
  createRenderer() {
    const renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
    // three.js reads every shader's info log on its first use to report errors: a synchronous trip to the GPU for each
    // program, which stalls a scroll as a story's stage wakes (scripts/frame-check.mjs). The shaders are three's own
    // and are checked in development and by scripts/render-cuff.mjs, so the shipped page skips the check.
    renderer.debug.checkShaderErrors = false;
    renderer.toneMapping = ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.setClearColor(0x000000, 0);
    return renderer;
  },
  environment(renderer) {
    if (!(renderer instanceof WebGLRenderer)) return null;
    const pmrem = new PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    const texture = pmrem.fromScene(room, 0.04).texture;
    room.dispose();
    pmrem.dispose();
    return texture;
  },
  createLoop: (el, tick) => new FrameLoop(el, tick),
};

// ---------------------------------------------------------------------------------------------------------------
// Views: where the Cuff sits and where the camera looks. Tuned with scripts/render-cuff.mjs.
// ---------------------------------------------------------------------------------------------------------------
interface Pose {
  /** The Cuff's tilt about X: 0.95 shows its face, about -0.8 its inside, a quarter turn lays it flat. */
  tilt: number;
  /** Lying on the dish. */
  flat: boolean;
  camera: [number, number, number];
  target: [number, number, number];
  fov: number;
  dish: number;
}
const POSES: Record<View, Pose> = {
  front: { tilt: 0.95, flat: false, camera: [0, 38, 156], target: [0, 1, 0], fov: 32, dish: 0 },
  inside: { tilt: -0.72, flat: false, camera: [0, 12, 165], target: [0, 4, 0], fov: 30, dish: 0 },
  charging: { tilt: Math.PI / 2, flat: true, camera: [0, 124, 168], target: [0, -6, 0], fov: 32, dish: 1 },
};
/**
 * Where the Cuff and the camera go as it opens (the front view only): the band turns its face up and the camera
 * looks at the top of it from the front and a little above, so the parts rising out of it stack up on screen. Far
 * enough back, and aimed low enough, that the whole opened band stays inside its square frame with about 5% clear on
 * each side, at every width (the owner's gates, December 17: it ran past the card's sides; tests/cuff-framing.test.ts).
 */
const OPEN_POSE = { tilt: 0.3, camera: [0, 77, 146] as [number, number, number], target: [0, 21.5, 19] as [number, number, number], fov: 30 };
/** The charging view lights the tick ring part way, as the dish fills the battery. */
const CHARGING_TICKS = 42;

const FLY_SECONDS = 0.9;
const LOOK_SECONDS = 0.35;
const DISPLAY_SECONDS = 0.3;
const GLOW_SECONDS = 0.45;

// ---------------------------------------------------------------------------------------------------------------
// The page's one renderer
// ---------------------------------------------------------------------------------------------------------------
interface Slot {
  gpu: Gpu;
  renderer: RendererLike;
  environment: Texture | null;
  owner: Stage | null;
  /**
   * The drawing buffer's size and pixel ratio as last set. Setting a canvas's size reallocates its buffer even when
   * nothing changes, a stall as a stage takes the renderer over mid-scroll, so it is set only when it differs.
   */
  size: { width: number; height: number; ratio: number };
}
let slot: Slot | null = null;
const stages = new Set<Stage>();

/** How many stages on the page are live (drawing with the renderer). Never more than one. */
export const stagesLive = () => [...stages].filter((s) => s.state === 'live').length;

function releaseSlot() {
  if (!slot) return;
  slot.owner?.sleep();
  slot.environment?.dispose();
  slot.renderer.dispose();
  slot.renderer.forceContextLoss?.();
  slot = null;
}

/**
 * A twin of every material under `roots`, turned the other way round (see-through if solid, solid if see-through),
 * each on a copy of its mesh (sharing the geometry, so the shaders three.js picks match). A part that glows
 * (setGhost) or a lid that fades (setOpen) turns see-through, which three.js draws with other shaders; compiling the
 * twins as a stage wakes, when the scroll rests, readies those shaders before a scroll asks for them (Task 12:
 * compiling them mid-scroll stalls a phone). three.js keys its shaders by what they need, not by material, so the
 * stage's own materials find them ready. Keep the twins while the stage lives: disposing them frees the shaders.
 */
export function seeThroughTwins(roots: readonly Object3D[]): Group {
  const group = new Group();
  const done = new Set<Material>();
  for (const root of roots) {
    root.traverse((o) => {
      const mesh = o as Mesh;
      if (!mesh.isMesh) return;
      for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
        if (!m || done.has(m)) continue;
        done.add(m);
        const twin = m.clone();
        twin.transparent = !m.transparent;
        const copy = mesh.clone(false);
        copy.material = twin;
        group.add(copy);
      }
    });
  }
  return group;
}

const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const lerp3 = (a: [number, number, number], b: [number, number, number], k: number): [number, number, number] => [
  lerp(a[0], b[0], k),
  lerp(a[1], b[1], k),
  lerp(a[2], b[2], k),
];

/** How far the camera has moved in for the cutaway (0 to 1): only the front view frames it. */
const openEase = (view: View, openness: number) => (view !== 'front' || openness <= 0 ? 0 : move(Math.min(1, openness / 0.6)));

/** Where the Cuff tilts and the camera sits and looks. */
export interface Framing {
  tilt: number;
  camera: [number, number, number];
  target: [number, number, number];
  fov: number;
}

/**
 * The framing the stage draws for a view, opened `openness` (0 to 1), from `pose` (the view's own, or one part way
 * through a fly between views). tests/cuff-framing.test.ts projects the model through it: the Cuff stays inside its
 * square frame with a margin, closed to fully open, at every width.
 */
export function framing(view: View, openness: number, pose: Pose = POSES[view]): Framing {
  const k = openEase(view, openness);
  if (k === 0) return { tilt: pose.tilt, camera: pose.camera, target: pose.target, fov: pose.fov };
  return {
    tilt: lerp(pose.tilt, OPEN_POSE.tilt, k),
    camera: lerp3(pose.camera, OPEN_POSE.camera, k),
    target: lerp3(pose.target, OPEN_POSE.target, k),
    fov: lerp(pose.fov, OPEN_POSE.fov, k),
  };
}
const approach = (value: number, target: number, step: number) =>
  value < target ? Math.min(target, value + step) : Math.max(target, value - step);

class Stage implements CuffHandle {
  state: StageState = 'asleep';
  readonly mode: Exclude<StageMode, 'image'>;

  private el: HTMLElement;
  private host: HTMLElement;
  private gpu: Gpu;
  private opts: StageOptions;
  private model: CuffModel;
  private scene = new Scene();
  private camera = new PerspectiveCamera(32, 1, 1, 1000);
  private turntable = new Group();
  private pose = new Group();
  private loop: LoopLike;
  private resizer: ResizeObserver | null = null;
  private slow = false;

  // What is shown, and where it is heading.
  private spin = 0;
  private last = -1;
  private fly: { from: Pose; t: number } | null = null;
  private look: { from: Look; to: Look; t: number };
  private display: { mode: DisplayMode; level: number };
  private glow: { parts: readonly CuffPart[] | null; level: number };
  private openness = 0;
  private frames: number[] = [];
  /** seeThroughTwins of this stage's model, made on its first wake. */
  private twins: Group | null = null;

  constructor(el: HTMLElement, opts: StageOptions, gpu: Gpu) {
    this.el = el;
    this.host = el.querySelector<HTMLElement>('[data-cuff-canvas]') ?? el;
    this.gpu = gpu;
    this.opts = { ...opts };
    this.mode = shouldAnimate(prefersReducedMotion(), true) === 'turn' ? 'turn' : 'still-3d';
    const finish = FINISH_LOOKS[opts.finish];
    this.look = { from: finish, to: finish, t: 1 };
    this.display = { mode: 'off', level: 0 };
    this.glow = { parts: null, level: 0 };

    this.model = buildCuff({ finish: opts.finish, size: opts.size });
    this.pose.add(this.model.root);
    this.turntable.add(this.pose, this.model.dish);
    this.scene.add(this.turntable);
    const key = new DirectionalLight(0xffffff, 1.1);
    key.position.set(40, 90, 70);
    this.scene.add(key);
    this.loop = gpu.createLoop(el, (time) => this.frame(time));
    this.place();
    stages.add(this);
  }

  // -------------------------------------------------------------------------------------------------------------
  // Handle
  // -------------------------------------------------------------------------------------------------------------
  setFinish(finish: Finish) {
    if (finish === this.opts.finish) return;
    this.opts.finish = finish;
    const now = this.currentLook();
    this.look = { from: now, to: FINISH_LOOKS[finish], t: this.animated ? 0 : 1 };
    this.invalidate();
  }

  setSize(size: Size) {
    if (size === this.opts.size) return;
    this.opts.size = size;
    this.model.setSize(size);
    this.invalidate();
  }

  setView(view: View) {
    if (view === this.opts.view) return;
    const from = this.currentPose();
    this.opts.view = view;
    this.fly = this.animated ? { from, t: 0 } : null;
    this.invalidate();
  }

  open(t: number) {
    const v = Math.min(1, Math.max(0, Number.isFinite(t) ? t : 0));
    if (v === this.openness) return;
    this.openness = v;
    this.invalidate();
  }

  highlight(parts: readonly CuffPart[] | null) {
    const list = parts && parts.length ? [...parts] : null;
    // Switching from one set of parts to another keeps the glass and swaps the glow; clearing fades it out.
    if (list) this.glow.parts = list;
    this.glowTarget = list ? 1 : 0;
    if (!this.animated) this.glow.level = this.glowTarget;
    this.invalidate();
  }

  setDisplay(mode: DisplayMode) {
    if (mode !== 'off') this.display.mode = mode;
    this.displayTarget = mode === 'off' ? 0 : 1;
    if (!this.animated) this.display.level = this.displayTarget;
    this.invalidate();
  }

  anchor(name: CuffPart | 'chip') {
    const target = this.model.root.getObjectByName(name);
    if (!target) return null;
    this.place();
    this.scene.updateMatrixWorld(true);
    // The camera is not in the scene: three.js updates its view only when it draws, which may be a frame away.
    this.camera.updateMatrixWorld();
    const at =new Box3().setFromObject(target).getCenter(new Vector3()).project(this.camera);
    const w = this.host.clientWidth || 1;
    const h = this.host.clientHeight || 1;
    return { x: ((at.x + 1) / 2) * w, y: ((1 - at.y) / 2) * h };
  }

  async wake() {
    if (this.state !== 'asleep' || this.slow) return;
    if (slot && slot.gpu !== this.gpu) releaseSlot();
    if (slot?.owner && slot.owner !== this) slot.owner.sleep();
    if (!slot) {
      const renderer = this.gpu.createRenderer();
      slot = { gpu: this.gpu, renderer, environment: this.gpu.environment(renderer), owner: null, size: { width: 0, height: 0, ratio: 0 } };
    }
    slot.owner = this;
    this.state = 'live';
    const { renderer } = slot;
    this.scene.environment = slot.environment;
    const ratio = Math.min(typeof devicePixelRatio === 'number' ? devicePixelRatio : 1, 2);
    if (ratio !== slot.size.ratio) {
      renderer.setPixelRatio(ratio);
      slot.size.ratio = ratio;
    }
    this.host.append(renderer.domElement);
    this.resize();
    if (typeof ResizeObserver !== 'undefined') {
      this.resizer = new ResizeObserver(() => this.resize());
      this.resizer.observe(this.host);
    }
    // Compile the shaders off the main thread where the browser can, so the first frame does not stall a scroll: the
    // scene as it is, and on the first wake the see-through shaders a glow or the opening lid will ask for.
    try {
      await renderer.compileAsync?.(this.scene, this.camera);
      if (!this.twins) {
        this.twins = seeThroughTwins([this.turntable]);
        await renderer.compileAsync?.(this.twins, this.camera, this.scene);
      }
    } catch {
      // Compiling on first draw is the fallback.
    }
    if (this.state !== 'live' || slot?.owner !== this) return;
    // Where the browser can't compile in parallel, a shader finishes linking on its first use, a wait: have it now,
    // as the scroll rests (src/lib/scroll-rest.ts), not on the first draw that needs it mid-scroll.
    for (const program of renderer.info?.programs ?? []) program.getUniforms?.();
    this.place();
    renderer.render(this.scene, this.camera);
    this.el.dataset.cuffState = 'live';
    this.frames = [];
    this.last = -1;
    this.loop.start();
  }

  sleep() {
    if (this.state !== 'live') return;
    this.state = 'asleep';
    this.loop.stop();
    this.resizer?.disconnect();
    this.resizer = null;
    this.el.dataset.cuffState = 'still';
    if (slot?.owner === this) {
      slot.renderer.domElement.remove();
      slot.owner = null;
    }
    // Free this scene's buffers on the GPU; they upload again on waking.
    this.scene.traverse((o) => (o as Mesh).geometry?.dispose?.());
  }

  dispose() {
    if (this.state === 'disposed') return;
    const owned = slot?.owner === this;
    this.sleep();
    this.loop.destroy();
    this.model.dispose();
    this.twins?.traverse((o) => {
      const m = (o as Mesh).material;
      for (const x of Array.isArray(m) ? m : m ? [m] : []) x.dispose();
    });
    this.twins = null;
    this.state = 'disposed';
    stages.delete(this);
    // The renderer goes with its last live user; another stage makes a new one when it wakes.
    if (owned && slot && !slot.owner) releaseSlot();
  }

  // -------------------------------------------------------------------------------------------------------------
  // Frames
  // -------------------------------------------------------------------------------------------------------------
  private glowTarget = 0;
  private displayTarget = 0;

  private get animated() {
    return this.mode === 'turn';
  }

  private get turning() {
    return this.animated && this.opts.turn && this.openness === 0 && this.opts.view !== 'inside';
  }

  private modelDirty = true;

  private invalidate() {
    this.modelDirty = true;
    if (this.state === 'live') this.loop.start();
  }

  private currentLook(): Look {
    return mixLook(this.look.from, this.look.to, reveal(this.look.t));
  }

  private currentPose(): Pose {
    const to = POSES[this.opts.view];
    if (!this.fly) return to;
    const k = move(this.fly.t);
    const from = this.fly.from;
    return {
      tilt: lerp(from.tilt, to.tilt, k),
      flat: k < 0.5 ? from.flat : to.flat,
      camera: lerp3(from.camera, to.camera, k),
      target: lerp3(from.target, to.target, k),
      fov: lerp(from.fov, to.fov, k),
      dish: lerp(from.dish, to.dish, k),
    };
  }

  /** Steps every animation by `dt` seconds. True while something is still moving. */
  private advance(dt: number): boolean {
    let moving = false;
    if (this.fly) {
      this.fly.t = Math.min(1, this.fly.t + dt / FLY_SECONDS);
      if (this.fly.t >= 1) this.fly = null;
      else moving = true;
    }
    if (this.look.t < 1) {
      this.look.t = Math.min(1, this.look.t + dt / LOOK_SECONDS);
      this.modelDirty = true;
      moving = moving || this.look.t < 1;
    }
    if (this.display.level !== this.displayTarget) {
      this.display.level = approach(this.display.level, this.displayTarget, dt / DISPLAY_SECONDS);
      this.modelDirty = true;
      moving = true;
    }
    if (this.glow.level !== this.glowTarget) {
      this.glow.level = approach(this.glow.level, this.glowTarget, dt / GLOW_SECONDS);
      this.modelDirty = true;
      moving = true;
    }
    // Held still (open, or looking inside): ease back to facing the camera.
    if (!this.turning && this.spin !== 0) {
      const home = Math.round(this.spin / (2 * Math.PI)) * 2 * Math.PI;
      const next = this.animated ? this.spin + (home - this.spin) * Math.min(1, dt * 4) : home;
      this.spin = Math.abs(next - home) < 1e-4 ? 0 : next - home;
      moving = moving || this.spin !== 0;
    }
    return moving;
  }

  /** Puts the Cuff, the dish and the camera where the current state says. */
  private place() {
    const pose = this.currentPose();
    const f = framing(this.opts.view, this.openness, pose);
    this.pose.rotation.x = f.tilt;
    this.pose.position.y = pose.flat ? DISH_FLOOR + this.model.width / 2 + 0.02 : 0;
    this.turntable.rotation.y = this.spin;
    this.model.dish.visible = pose.dish > 0.5;

    this.camera.fov = f.fov;
    this.camera.position.set(...f.camera);
    this.camera.lookAt(new Vector3(...f.target));
    this.camera.updateProjectionMatrix();

    // The model only hears about changes: a turning frame touches no materials.
    if (!this.modelDirty) return;
    this.modelDirty = false;
    this.model.setLook(this.currentLook());
    this.model.setOpen(this.openness);
    this.model.setGhost(this.glow.parts, this.glow.level);
    this.model.setDisplay(displayBits(this.display.mode), this.display.level);
    this.model.setTicks(this.opts.view === 'charging' ? CHARGING_TICKS : 0);
  }

  private frame(time: number): boolean {
    if (this.state !== 'live' || !slot) return false;
    const dt = this.last < 0 ? 1 / 60 : Math.min(0.064, Math.max(0, time - this.last));
    this.last = time;
    const moving = this.advance(dt);
    if (this.turning) this.spin = (this.spin + (dt * 2 * Math.PI) / TURN_SECONDS) % (2 * Math.PI);
    this.place();
    slot.renderer.render(this.scene, this.camera);
    if (this.turning) this.watch(dt);
    return this.turning || moving;
  }

  /**
   * A phone that cannot keep up gets the still back: if the first second and a half of turning runs slower than
   * about 20 frames a second, the stage sleeps for good.
   */
  private watch(dt: number) {
    if (this.frames.length >= 90) return;
    this.frames.push(dt);
    if (this.frames.length < 90) return;
    const sorted = this.frames.slice(10).sort((a, b) => a - b);
    if (sorted[Math.floor(sorted.length / 2)]! > 0.05) {
      this.slow = true;
      this.el.dataset.cuffSlow = 'true';
      this.sleep();
    }
  }

  private resize() {
    if (this.state !== 'live' || !slot) return;
    const w = Math.max(1, this.host.clientWidth);
    const h = Math.max(1, this.host.clientHeight);
    if (w !== slot.size.width || h !== slot.size.height) {
      slot.renderer.setSize(w, h, false);
      slot.size.width = w;
      slot.size.height = h;
    }
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.invalidate();
  }
}

/**
 * Mounts the live Cuff in `el` (a CuffStage, or any element: the canvas goes into its [data-cuff-canvas], else into
 * `el` itself) and wakes it, putting any other live stage to sleep first. Resolves once the first frame is drawn.
 */
export async function mountCuff(el: HTMLElement, options: StageOptions, gpu: Gpu = browserGpu): Promise<CuffHandle> {
  const stage = new Stage(el, options, gpu);
  await stage.wake();
  return stage;
}
