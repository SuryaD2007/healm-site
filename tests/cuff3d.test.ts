// The 3D Cuff module (homepage v4, Task 3; docs/superpowers/plans/2026-12-14-homepage-v4.md): the options, the
// model's named parts, the page-wide limit of one live WebGL renderer, the still-image fallback, the stills' weight,
// and three.js staying out of the first-load JavaScript (source level here, and on the built pages through
// scripts/check-bundle.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import sharp from 'sharp';
import { Box3, Mesh, type Object3D } from 'three';
import {
  CUFF_PARTS,
  FINISHES,
  SIZES,
  STILLS,
  STILL_WIDTHS,
  VIEWS,
  shouldAnimate,
  stillFor,
} from '../src/lib/cuff3d/options.ts';
import { DISPLAY_COLS, DISPLAY_ROWS, buildCuff, displayBits } from '../src/lib/cuff3d/model.ts';
import { mountCuff, seeThroughTwins, stagesLive, type Gpu, type LoopLike, type RendererLike } from '../src/lib/cuff3d/stage.ts';
import { startCuffStage, type ClientDeps } from '../src/lib/cuff3d/client.ts';
import { analyzeBundle, readDist } from '../scripts/check-bundle.mjs';

const root = new URL('../', import.meta.url).pathname;
const read = (p: string) => readFileSync(root + p, 'utf8');

// ---------------------------------------------------------------------------------------------------------------
// 1. shouldAnimate
// ---------------------------------------------------------------------------------------------------------------
test('shouldAnimate: all four pairs', () => {
  assert.equal(shouldAnimate(false, true), 'turn');
  assert.equal(shouldAnimate(true, true), 'still-3d', 'reduced motion: the model, but no auto-turn');
  assert.equal(shouldAnimate(false, false), 'image', 'no WebGL: the still image');
  assert.equal(shouldAnimate(true, false), 'image', 'no WebGL wins over reduced motion');
});

// ---------------------------------------------------------------------------------------------------------------
// 2. One live renderer on the page
// ---------------------------------------------------------------------------------------------------------------
interface StubEl {
  dataset: Record<string, string | undefined>;
  host: { children: unknown[]; clientWidth: number; clientHeight: number; append(c: unknown): void };
  querySelector(sel: string): unknown;
}
function stubEl(width = 400, height = 400): StubEl {
  const host: StubEl['host'] = {
    children: [],
    clientWidth: width,
    clientHeight: height,
    append(c) {
      (c as { parent?: StubEl['host'] }).parent = host;
      host.children.push(c);
    },
  };
  return { dataset: {}, host, querySelector: (sel) => (sel === '[data-cuff-canvas]' ? host : null) };
}
const asEl = (s: StubEl) => s as unknown as HTMLElement;

/** A GPU whose renderers count the live contexts, as a phone's browser would. */
function stubGpu() {
  // resized: how often the drawing buffer was reallocated (a setSize, or a setPixelRatio, which resizes too).
  const count = { live: 0, max: 0, created: 0, resized: 0 };
  const ticks: ((t: number) => boolean | void)[] = [];
  const gpu: Gpu = {
    createRenderer(): RendererLike {
      count.live += 1;
      count.created += 1;
      count.max = Math.max(count.max, count.live);
      let lost = false;
      const canvas = {
        parent: null as StubEl['host'] | null,
        style: {},
        remove() {
          if (this.parent) this.parent.children = this.parent.children.filter((c) => c !== this);
          this.parent = null;
        },
      };
      return {
        domElement: canvas as unknown as HTMLCanvasElement,
        setPixelRatio() {
          count.resized += 1;
        },
        setSize() {
          count.resized += 1;
        },
        render() {
          assert.ok(!lost, 'rendered with a lost context');
        },
        compileAsync: async () => {},
        dispose() {},
        forceContextLoss() {
          if (!lost) count.live -= 1;
          lost = true;
        },
      };
    },
    environment: () => null,
    createLoop(_el, tick): LoopLike {
      ticks.push(tick);
      return { start() {}, stop() {}, destroy() {} };
    },
  };
  return { gpu, count, ticks };
}
const opts = { finish: 'gold', size: 'pro', view: 'front', turn: true } as const;

test('mounting a second stage puts the first to sleep: never more than one live renderer', async () => {
  const { gpu, count } = stubGpu();
  const [a, b, c] = [stubEl(), stubEl(), stubEl()];

  const first = await mountCuff(asEl(a), opts, gpu);
  assert.equal(first.state, 'live');
  assert.equal(a.dataset.cuffState, 'live');
  assert.equal(a.host.children.length, 1, 'the live stage holds the canvas');

  const second = await mountCuff(asEl(b), { ...opts, finish: 'black' }, gpu);
  assert.equal(first.state, 'asleep');
  assert.equal(a.dataset.cuffState, 'still', 'the first stage is back to its still');
  assert.equal(a.host.children.length, 0, 'the first stage gave up its canvas');
  assert.equal(second.state, 'live');
  assert.equal(b.host.children.length, 1);
  assert.equal(stagesLive(), 1);

  const third = await mountCuff(asEl(c), { ...opts, view: 'charging' }, gpu);
  await first.wake();
  assert.equal(first.state, 'live');
  assert.equal(second.state, 'asleep');
  assert.equal(third.state, 'asleep');
  assert.equal(stagesLive(), 1);
  assert.ok(count.max <= 1, `at most one live WebGL context at a time (saw ${count.max})`);

  // A sleeping stage takes changes and shows them when it wakes; it never touches the GPU while asleep.
  second.setFinish('silver');
  second.setSize('max');
  second.highlight(['sensor']);
  second.setDisplay('time');
  second.open(0.5);

  for (const s of [first, second, third]) s.dispose();
  assert.equal(stagesLive(), 0);
  assert.equal(count.live, 0, 'disposing the live stage frees the context');
  assert.equal(first.state, 'disposed');
});

test('waking a stage resizes the shared canvas only when its size changes', async () => {
  // Resizing a canvas reallocates its drawing buffer, a stall on a phone as a story's stage takes the renderer over
  // mid-scroll (scripts/frame-check.mjs, Task 12). Stages of the same size share the buffer as it is.
  const { gpu, count } = stubGpu();
  const [a, b, wide] = [stubEl(), stubEl(), stubEl(600, 300)];
  const first = await mountCuff(asEl(a), opts, gpu);
  const once = count.resized;
  assert.ok(once >= 1 && once <= 2, `the first stage sizes the new canvas once or twice (pixel ratio, size): ${once}`);
  const second = await mountCuff(asEl(b), opts, gpu);
  await first.wake();
  await second.wake();
  assert.equal(count.resized, once, 'stages of the same size never resize it');
  const third = await mountCuff(asEl(wide), opts, gpu);
  assert.equal(count.resized, once + 1, 'a stage of another size resizes it once');
  await first.wake();
  assert.equal(count.resized, once + 2);
  for (const s of [first, second, third]) s.dispose();
});

test('see-through twins: every material of the model, the other way round, for its shaders to be ready', () => {
  // A part that glows (setGhost) or a lid that fades (setOpen) turns its material see-through, which three.js draws
  // with other shaders. Compiling them mid-scroll stalls a phone, so a stage readies them as it wakes (Task 12).
  const model = buildCuff({ finish: 'gold', size: 'pro' });
  const originals = new Set<{ type: string; side: number; transparent: boolean }>();
  model.root.traverse((o) => {
    const m = (o as Mesh).material;
    for (const x of Array.isArray(m) ? m : m ? [m] : []) originals.add(x);
  });
  model.dish.traverse((o) => {
    const m = (o as Mesh).material;
    for (const x of Array.isArray(m) ? m : m ? [m] : []) originals.add(x);
  });
  const twins: { type: string; side: number; transparent: boolean }[] = [];
  const group = seeThroughTwins([model.root, model.dish]);
  group.traverse((o) => {
    const m = (o as Mesh).material;
    for (const x of Array.isArray(m) ? m : m ? [m] : []) twins.push(x);
  });
  assert.ok(originals.size > 5);
  assert.equal(twins.length, originals.size, 'one twin for each material');
  for (const m of originals) {
    assert.ok(
      twins.some((t) => t.type === m.type && t.side === m.side && t.transparent === !m.transparent),
      `a ${m.transparent ? 'solid' : 'see-through'} twin of a ${m.type}`,
    );
  }
  model.dispose();
});

test('waking a stage readies its see-through shaders once, beside the scene', async () => {
  const { gpu } = stubGpu();
  const compiled: number[] = [];
  const counting: Gpu = {
    ...gpu,
    createRenderer() {
      const r = gpu.createRenderer();
      return { ...r, compileAsync: async (...args: unknown[]) => void compiled.push(args.length) } as RendererLike;
    },
  };
  const a = await mountCuff(asEl(stubEl()), opts, counting);
  assert.deepEqual(compiled, [2, 3], 'the scene, then its twins against the scene (its lights and environment)');
  const b = await mountCuff(asEl(stubEl()), opts, counting);
  await a.wake();
  assert.deepEqual(compiled, [2, 3, 2, 3, 2], 'each stage readies its twins on its first wake only');
  a.dispose();
  b.dispose();
});

test('reduced motion: the model shows, but never turns by itself', async () => {
  const saved = globalThis.matchMedia;
  globalThis.matchMedia = ((q: string) => ({ matches: q.includes('reduce') })) as unknown as typeof matchMedia;
  try {
    const { gpu, ticks } = stubGpu();
    const handle = await mountCuff(asEl(stubEl()), opts, gpu);
    assert.equal(handle.mode, 'still-3d');
    const tick = ticks.at(-1)!;
    // A frame or two to draw the change, then the loop stops: nothing moves by itself.
    let kept: boolean | void = true;
    for (let i = 1; i < 10 && kept !== false; i++) kept = tick(i / 60);
    assert.equal(kept, false, 'the frame loop stops once the still frame is drawn');
    handle.dispose();
  } finally {
    globalThis.matchMedia = saved;
  }
  const { gpu } = stubGpu();
  const turning = await mountCuff(asEl(stubEl()), opts, gpu);
  assert.equal(turning.mode, 'turn');
  turning.dispose();
});

test('anchor() measures the Cuff as it is now, not as it was last drawn', async () => {
  // The inside story (Task 5) rings a part from anchor() straight after open(t), before the next frame. The camera is
  // not in the scene, so three.js only updates its view when it draws (as this stub's render does, like WebGLRenderer).
  const { gpu, ticks } = stubGpu();
  const drawing: Gpu = {
    ...gpu,
    createRenderer() {
      const r = gpu.createRenderer();
      return { ...r, render: (scene: unknown, camera: { parent: unknown; updateMatrixWorld(): void }) => {
        r.render(scene as never, camera as never);
        if (camera.parent === null) camera.updateMatrixWorld();
      } } as RendererLike;
    },
  };
  const near = (a: { x: number; y: number } | null, b: { x: number; y: number } | null) =>
    !!a && !!b && Math.hypot(a.x - b.x, a.y - b.y) < 0.5;
  const front = { ...opts, turn: false } as const;
  const stage = await mountCuff(asEl(stubEl()), front, drawing);
  stage.open(0.3); // the camera is halfway into the cutaway
  ticks.at(-1)!(1 / 60);
  stage.open(1); // and the scroll moves on, before the next frame
  const before = stage.anchor('sensor');
  ticks.at(-1)!(2 / 60);
  const after = stage.anchor('sensor');
  assert.ok(near(before, after), `the same point before and after the frame (${JSON.stringify(before)} and ${JSON.stringify(after)})`);
  stage.dispose();
});

// ---------------------------------------------------------------------------------------------------------------
// 3. Every part is a named mesh in the model
// ---------------------------------------------------------------------------------------------------------------
const named = (root: Object3D, name: string) => {
  const found: Object3D[] = [];
  root.traverse((o) => o.name === name && found.push(o));
  return found;
};

test('CUFF_PARTS names one mesh in the model for every part, at every width', () => {
  assert.deepEqual([...CUFF_PARTS], ['sensor', 'temp', 'motion', 'display', 'haptic', 'mic', 'button', 'nfc', 'battery', 'coil']);
  const model = buildCuff({ finish: 'gold', size: 'pro' });
  for (const size of Object.keys(SIZES) as (keyof typeof SIZES)[]) {
    model.setSize(size);
    for (const part of CUFF_PARTS) {
      const hits = named(model.root, part);
      assert.equal(hits.length, 1, `${size}: exactly one object named "${part}" (found ${hits.length})`);
      assert.ok(hits[0] instanceof Mesh, `${size}: "${part}" is a mesh`);
    }
  }
  // The cutaway's "Main chip" (Task 5) and the charging dish are in the model too.
  assert.ok(named(model.root, 'chip')[0] instanceof Mesh);
  assert.ok(named(model.dish, 'dish')[0] instanceof Mesh);
  model.dispose();
});

test('the hidden display: dark when off, lit for the time, an alert and the heart rate', () => {
  const lit = (mode: Parameters<typeof displayBits>[0]) => displayBits(mode).reduce((n, b) => n + b, 0);
  assert.equal(displayBits('off').length, DISPLAY_ROWS * DISPLAY_COLS);
  assert.equal(lit('off'), 0);
  for (const mode of ['time', 'alert', 'heart'] as const) assert.ok(lit(mode) > 0, `${mode} lights some dots`);
  assert.notDeepEqual(displayBits('time'), displayBits('heart'));
  // The same frame every time: stills and screenshots match.
  assert.deepEqual(displayBits('time'), displayBits('time'));
});

// ---------------------------------------------------------------------------------------------------------------
// 4. SIZES: band widths in mm, and the model is that wide
// ---------------------------------------------------------------------------------------------------------------
test('SIZES: Slim 4 mm, Pro 6 mm, Max 8 mm, and the band is built that wide', () => {
  assert.deepEqual({ ...SIZES }, { slim: 4, pro: 6, max: 8 });
  assert.deepEqual([...FINISHES], ['gold', 'silver', 'black']);
  assert.deepEqual([...VIEWS], ['front', 'inside', 'charging']);
  const model = buildCuff({ finish: 'silver', size: 'slim' });
  for (const [size, mm] of Object.entries(SIZES) as [keyof typeof SIZES, number][]) {
    model.setSize(size);
    const band = named(model.root, 'band')[0]!;
    band.updateWorldMatrix(true, false);
    const box = new Box3().setFromObject(band);
    // The band's axis is z in the model's frame: its depth is the band width.
    assert.ok(Math.abs(box.max.z - box.min.z - mm) < 0.01, `${size}: band is ${box.max.z - box.min.z} wide, not ${mm}`);
  }
  model.dispose();
});

// ---------------------------------------------------------------------------------------------------------------
// 5. The fallback: no WebGL shows the still, and the page stays usable
// ---------------------------------------------------------------------------------------------------------------
function stubDeps(over: Partial<ClientDeps> = {}) {
  const calls = { load: 0, stills: [] as string[], mounted: 0 };
  let watch: ((s: { near: boolean; visible: boolean }) => void) | null = null;
  const deps: ClientDeps = {
    reducedMotion: () => false,
    webgl: () => true,
    lowPower: () => false,
    observe(_el, cb) {
      watch = cb;
      return () => (watch = null);
    },
    idle: (fn) => fn(),
    rest: (fn) => fn(),
    async loadStage() {
      calls.load += 1;
      return {
        mountCuff: async () => {
          calls.mounted += 1;
          throw new Error('not in this test');
        },
      };
    },
    showStill: (key) => calls.stills.push(key),
    ...over,
  };
  return { deps, calls, scroll: (s: { near: boolean; visible: boolean }) => watch?.(s) };
}
const settle = () => new Promise((r) => setTimeout(r, 0));

test('fallback: without WebGL the still stays, the 3D code never loads, and the pickers still work', async () => {
  const el = stubEl();
  const { deps, calls, scroll } = stubDeps({ webgl: () => false });
  const control = startCuffStage(asEl(el), opts, deps);
  scroll({ near: true, visible: false });
  scroll({ near: true, visible: true });
  await settle();
  assert.equal(control.mode, 'image');
  assert.equal(el.dataset.cuffMode, 'image');
  assert.equal(el.dataset.cuffState, 'still');
  assert.equal(calls.load, 0, 'three.js is never downloaded');
  assert.equal(await control.ready, null);
  control.setFinish('black');
  assert.equal(calls.stills.at(-1), stillFor('black', 'pro', 'front'), 'a finish picker swaps the still');
  control.setSize('slim');
  control.setView('charging');
  control.open(1);
  control.highlight(['battery']);
  control.setDisplay('heart');
  control.dispose();
});

test('fallback: a slow phone, Save-Data, or a failed download keep the still too', async () => {
  const cases: [string, Partial<ClientDeps>, number][] = [
    ['low power', { lowPower: () => true }, 0],
    ['offline', { loadStage: () => Promise.reject(new Error('offline')) }, 0],
  ];
  for (const [name, over] of cases) {
    const el = stubEl();
    const { deps, scroll } = stubDeps(over);
    const control = startCuffStage(asEl(el), opts, deps);
    scroll({ near: true, visible: true });
    await settle();
    assert.equal(el.dataset.cuffState, 'still', name);
    assert.equal(control.mode, 'image', name);
    assert.equal(await control.ready, null, name);
    control.dispose();
  }
});

test('the 3D code loads only once the stage is near and the browser is idle, and mounts when it is in view', async () => {
  const el = stubEl();
  let idle: (() => void) | null = null;
  const { deps, calls, scroll } = stubDeps({ idle: (fn) => (idle = fn) });
  const { gpu } = stubGpu();
  deps.loadStage = async () => {
    calls.load += 1;
    return { mountCuff: (e, o) => mountCuff(e, o, gpu) };
  };
  const control = startCuffStage(asEl(el), opts, deps);
  assert.equal(calls.load, 0, 'nothing loads at first paint');
  scroll({ near: true, visible: false });
  assert.equal(calls.load, 0, 'near, but the browser is busy');
  idle!();
  await settle();
  assert.equal(calls.load, 1);
  assert.equal(el.dataset.cuffState, 'still', 'loaded, not yet in view: still the still');
  scroll({ near: true, visible: true });
  const handle = await control.ready;
  assert.ok(handle);
  assert.equal(el.dataset.cuffState, 'live');
  assert.equal(control.mode, 'turn');
  control.dispose();
  assert.equal(stagesLive(), 0);
});

test('a spot that comes into view mid-scroll keeps its still until the scroll rests, then takes the renderer', async () => {
  // Taking the page's one renderer (a canvas resize, new shaders) is a long task on a phone: it waits for the scroll
  // to rest (src/lib/scroll-rest.ts), and the still, drawn from the same model, shows until then (Task 12).
  const [a, b] = [stubEl(), stubEl()];
  const waiting: (() => void)[] = [];
  const { gpu } = stubGpu();
  const make = (el: StubEl) => {
    const { deps, scroll } = stubDeps({ rest: (fn) => void waiting.push(fn) });
    deps.loadStage = async () => ({ mountCuff: (e, o) => mountCuff(e, o, gpu) });
    return { control: startCuffStage(asEl(el), opts, deps), scroll };
  };
  const first = make(a);
  first.scroll({ near: true, visible: true });
  await settle();
  assert.equal(a.dataset.cuffState, 'still', 'in view mid-scroll: still the still');
  waiting.splice(0).forEach((fn) => fn());
  await first.control.ready;
  assert.equal(a.dataset.cuffState, 'live', 'the scroll rests: live');

  const second = make(b);
  second.scroll({ near: true, visible: true });
  await settle();
  assert.equal(b.dataset.cuffState, 'still');
  assert.equal(a.dataset.cuffState, 'live', 'the first keeps the renderer while the page scrolls on');
  second.scroll({ near: true, visible: false });
  waiting.splice(0).forEach((fn) => fn());
  await settle();
  assert.equal(b.dataset.cuffState, 'still', 'scrolled past before the rest: it never took the renderer');
  assert.equal(a.dataset.cuffState, 'live');
  second.scroll({ near: true, visible: true });
  waiting.splice(0).forEach((fn) => fn());
  await second.control.ready;
  assert.equal(b.dataset.cuffState, 'live');
  assert.equal(a.dataset.cuffState, 'still');
  assert.equal(stagesLive(), 1);
  first.control.dispose();
  second.control.dispose();
});

// The component's own markup: the still is in the HTML (no JavaScript needed), inside the figure Task 13 checks,
// with its "Concept design" note; the canvas host is hidden from screen readers; the component writes no Cuff words
// of its own (the caller's label goes in the alt, inside the caller's labelled data-future section).
const stageSource = read('src/components/home/CuffStage.astro');
const markup = stageSource.replace(/^---\r?\n[\s\S]*?\r?\n---/, '').replace(/<(script|style)\b[\s\S]*?<\/\1>/g, '');

test('CuffStage: the still image is in the page, in a labelled figure, before any script runs', () => {
  assert.match(markup, /<figure\b[^>]*\bdata-cuff-image\b[^>]*\bdata-kind="render"/);
  assert.match(markup, /<img\b[^>]*\balt=\{label\}/, 'the still carries the caller\'s label as its alt text');
  assert.match(markup, /<img\b[^>]*\bwidth=\{[^}]+\}[^>]*\bheight=\{[^}]+\}/, 'the still has a size, so nothing shifts');
  assert.match(markup, /<figcaption\b[^>]*>\s*Concept design\s*<\/figcaption>/);
  assert.match(markup, /\bdata-cuff-canvas\b[^>]*\baria-hidden="true"/);
  const text = markup.replace(/<[^>]*>/g, ' ').replace(/\{[^}]*\}/g, ' ');
  const literals = [...markup.matchAll(/\s(?:alt|aria-label|title)="([^"]*)"/g)].map((m) => m[1]);
  for (const s of [text, ...literals]) assert.doesNotMatch(s, /\bcuffs?\b/i, 'the stage writes no Cuff words of its own');
  // The still hides only once the 3D has drawn its first frame.
  const styles = [...stageSource.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join('\n');
  for (const rule of styles.matchAll(/([^{}]+)\{([^}]*)\}/g)) {
    if (/data-cuff-still|picture|img/.test(rule[1]!) && /opacity\s*:\s*0\b|display\s*:\s*none|visibility\s*:\s*hidden/.test(rule[2]!)) {
      assert.match(rule[1]!, /data-cuff-state="live"/, `the still is hidden outside the live state: ${rule[1]!.trim()}`);
    }
  }
});

test('the stills: every one exists, and each is under 120 KB as WebP at the widest size the page asks for', async () => {
  const keys: string[] = STILLS.map((s) => s.key);
  for (const key of ['gold', 'silver', 'black']) assert.ok(keys.includes(key), `still-${key}.png is listed`);
  for (const size of Object.keys(SIZES)) {
    assert.ok(STILLS.some((s) => s.finish === 'gold' && s.size === size && s.view === 'front'), `a gold ${size} still`);
  }
  const files = readdirSync(`${root}src/assets/cuff`).filter((f) => f.startsWith('still-'));
  assert.deepEqual(files.sort(), keys.map((k) => `still-${k}.png`).sort(), 'src/assets/cuff holds exactly the listed stills');
  const widest = Math.max(...STILL_WIDTHS);
  for (const key of keys) {
    const png = readFileSync(`${root}src/assets/cuff/still-${key}.png`);
    const meta = await sharp(png).metadata();
    assert.ok((meta.width ?? 0) >= widest, `still-${key}.png is at least ${widest} px wide`);
    assert.equal(meta.hasAlpha, true, `still-${key}.png has a clear background, for night and paper alike`);
    // What Astro's image service does (astro/dist/assets/services/sharp.js), at the component's quality.
    const webp = await sharp(png).rotate().resize({ width: widest, withoutEnlargement: true }).webp({ quality: 80 }).toBuffer();
    assert.ok(webp.length < 120 * 1024, `still-${key} is ${(webp.length / 1024).toFixed(1)} KB as WebP`);
  }
  assert.match(stageSource, /quality:\s*80\b/, 'the component encodes at the quality this test measures');
});

test('stillFor: the exact still when there is one, else the same finish from the front', () => {
  // The opened still (Task 5) is the exact one for an opened front view; tests/inside-story.test.ts checks it.
  for (const s of STILLS) assert.equal(stillFor(s.finish, s.size, s.view, 'open' in s ? s.open : 0), s.key);
  assert.equal(stillFor('black', 'slim', 'front'), 'black');
  assert.equal(stillFor('silver', 'max', 'front'), 'silver');
  for (const f of FINISHES) for (const v of VIEWS) assert.ok(STILLS.some((s) => s.key === stillFor(f, 'pro', v)));
});

// ---------------------------------------------------------------------------------------------------------------
// 6. three.js stays out of the first-load JavaScript
// ---------------------------------------------------------------------------------------------------------------
const sources = readdirSync(`${root}src`, { recursive: true, encoding: 'utf8' })
  .filter((f) => /\.(ts|tsx|astro|mjs|js)$/.test(f))
  .map((f) => `src/${f}`);
/** Static (not type-only) imports in a source, with their line. */
const staticImports = (s: string) =>
  [...s.replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, '').matchAll(/^\s*(?:import|export)\s+(?!type\b)(?:[^'";]*?\sfrom\s*)?['"]([^'"]+)['"]/gm)].map((m) => m[1]!);

/** Which files may import three, or the Cuff's 3D files, statically. Everything else reaches them through import(). */
function staticThreeProblems(files: [string, string][]): string[] {
  const problems: string[] = [];
  for (const [file, source] of files) {
    for (const spec of staticImports(source)) {
      const three = spec === 'three' || spec.startsWith('three/') || spec.startsWith('@react-three/');
      const cuff3d = /cuff3d\/(?:stage|model)(?:\.ts)?$/.test(spec);
      if (three && !/^src\/(?:three\/|lib\/cuff3d\/(?:model|stage)\.ts$)/.test(file)) problems.push(`${file} imports ${spec} statically`);
      if (cuff3d && !file.startsWith('src/lib/cuff3d/')) problems.push(`${file} imports ${spec} statically`);
    }
  }
  return problems;
}

test('source: only the 3D files import three, and the page reaches the Cuff stage only through import()', () => {
  assert.deepEqual(staticThreeProblems(sources.map((f) => [f, read(f)])), []);
  const element = read('src/scripts/cuff-stage.ts');
  assert.match(element, /import\(\s*['"]@\/lib\/cuff3d\/stage['"]\s*\)/, 'the element loads the stage with a dynamic import');
  assert.match(stageSource, /<script>\s*import\s+['"]@\/scripts\/cuff-stage['"];?\s*<\/script>/, 'CuffStage loads only the small element script');
  for (const f of ['src/lib/cuff3d/options.ts', 'src/lib/cuff3d/client.ts', 'src/scripts/cuff-stage.ts']) {
    assert.deepEqual(staticImports(read(f)).filter((s) => /three|cuff3d\/(stage|model)/.test(s)), [], `${f} stays free of three`);
  }
});
test('source check: catches a static import of three or of the stage, allows import() and import type', () => {
  assert.equal(staticThreeProblems([['src/scripts/x.ts', "import * as THREE from 'three';"]]).length, 1);
  assert.equal(staticThreeProblems([['src/scripts/x.ts', "import { mountCuff } from '@/lib/cuff3d/stage';"]]).length, 1);
  assert.equal(staticThreeProblems([['src/components/home/X.astro', "---\nimport { x } from '../../lib/cuff3d/model.ts';\n---"]]).length, 1);
  assert.deepEqual(
    staticThreeProblems([
      ['src/scripts/x.ts', "import type { CuffHandle } from '@/lib/cuff3d/stage';\nconst m = await import('@/lib/cuff3d/stage');"],
      ['src/lib/cuff3d/stage.ts', "import { Scene } from 'three';\nimport { buildCuff } from './model.ts';"],
    ]),
    [],
  );
});

// The built pages (scripts/check-bundle.mjs): three in no page's eager JavaScript, and a page that shows a Cuff stage
// reaches three only through a dynamic import.
const html = (body: string, head = '') => `<html><head>${head}</head><body>${body}</body></html>`;
const STAGE = '<healm-cuff-stage data-cuff-stage></healm-cuff-stage>';
const THREE = 'class WebGLRenderer{}';

test('bundle check: three in first-load JavaScript fails', () => {
  const r = analyzeBundle({
    pages: { 'index.html': html(STAGE, '<script type="module" src="/healm-site/_astro/page.js"></script>') },
    files: { 'page.js': `import "./three.js";`, 'three.js': THREE },
  });
  assert.ok(r.problems.some((p) => p.includes('three.js') && p.includes('first paint')), r.problems.join('\n'));
});
test('bundle check: three only in a lazy chunk passes', () => {
  const r = analyzeBundle({
    pages: { 'index.html': html(STAGE, '<script type="module" src="/healm-site/_astro/page.js"></script>') },
    files: {
      'page.js': 'const s=()=>__vitePreload(()=>import("./stage.js"),[]);',
      'stage.js': 'import{a}from"./vendor.js";export const m=1;',
      'vendor.js': THREE,
    },
  });
  assert.deepEqual(r.problems, []);
});
test('bundle check: a page with a Cuff stage but no lazy three fails, and inline module scripts count as eager', () => {
  const missing = analyzeBundle({
    pages: { 'index.html': html(STAGE, '<script type="module" src="/healm-site/_astro/page.js"></script>') },
    files: { 'page.js': 'export const a=1;' },
  });
  assert.ok(missing.problems.some((p) => p.includes('Cuff stage')), missing.problems.join('\n'));
  const inline = analyzeBundle({
    pages: { 'press.html': html('<script type="module">import "/healm-site/_astro/x.js";</script>') },
    files: { 'x.js': THREE },
  });
  assert.equal(inline.problems.length, 1, 'every built page is checked, not only the home page');
});

// npm test runs before npm run build in the gate, so dist/ holds the previous build: judge it only when it is a
// homepage v4 build (its sections carry data-home), as tests/home-shell.test.ts does.
const distIndex = new URL('../dist/index.html', import.meta.url);
const v4Build = existsSync(distIndex) && /\sdata-home="/.test(readFileSync(distIndex, 'utf8'));
test('the built site: three is not in any page\'s first-load JavaScript', { skip: !v4Build && 'no homepage v4 build in dist/' }, () => {
  const r = analyzeBundle(readDist(new URL('../dist/', import.meta.url).pathname));
  assert.deepEqual(r.problems, []);
});
