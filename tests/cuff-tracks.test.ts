// What the Cuff tracks, part 1 (homepage v4, Task 18; docs/superpowers/plans/2026-12-14-homepage-v4.md): the pinned
// Cuff whose parts light up, one feature at a time. Checked here:
//   1. The words (src/lib/cuff-features.ts): the owner's 14 features in order, each with its parts, its chart kind for
//      Task 19 and one plain line in wellness words, keeping the owner's own wording where given; and the owner's
//      December 16 grid of 18 names (CUFF_GRID_NAMES), each mapped to the step it belongs to.
//   2. The icons: one inline SVG per feature, drawn here from plain path data (no icon library, no emoji).
//   3. What the stage shows (stageFor): the step's parts lit and, for the display, the time; nothing lit without the pin.
//   4. The no-pin path (Reduce Motion, no WebGL, a low-power phone, no JavaScript): pinStory leaves every step shown
//      and the stage lights nothing; each feature is a row beside a studio render (Task 16) with its part marked at the
//      spot the render's own camera puts it.
//   5. The section, rendered for real through Astro: a data-future section labelled "Coming with the Cuff in 2027",
//      the 14 names in order, each with its icon and line, nothing hidden, every picture noted "Concept design", the
//      words check passing.
//   6. The motion: pinStory with the live 3D, transform and opacity only, the head through src/lib/home-motion.ts.
import { after, afterEach, before, beforeEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { Box3, Group, PerspectiveCamera, Vector3 } from 'three';
import { createServer, type ViteDevServer } from 'vite';
import { getViteConfig } from 'astro/config';
import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import {
  CHART_KINDS,
  CUFF_FEATURES,
  CUFF_GRID,
  CUFF_GRID_NAMES,
  FEATURE_ICONS,
  FEATURE_STILLS,
  PART_NAMES,
  TRACKS,
  gridFeature,
  markView,
  ringedParts,
  stageFor,
  stillAlt,
  type FeatureStill,
} from '../src/lib/cuff-features.ts';
import { CUFF_PARTS, FINISHES, SIZES } from '../src/lib/cuff3d/options.ts';
import { buildCuff } from '../src/lib/cuff3d/model.ts';
import { RENDERS, RENDER_DIR } from '../src/lib/renders.ts';
import { pinStory, type StoryState } from '../src/lib/scroll-story.ts';
import { CUFF_NOTES } from '../src/lib/cuff-images.ts';
import { checkFuture } from '../src/lib/future.ts';
import { MEDICAL_CLAIMS, NON_WELLNESS, attributesOf, checkPage, decodeEntities, extractPage } from '../src/lib/words.ts';
import { findPrices } from '../src/lib/prices.ts';

const root = new URL('../', import.meta.url).pathname;
const read = (p: string) => readFileSync(root + p, 'utf8');
/** No-break spaces keep ranges like "10 to 14" on one line; compare words with plain spaces and straight quotes. */
const plain = (s: string) => s.replace(/[\u00a0\u202f]/g, ' ').replace(/[\u2018\u2019]/g, "'");
const LABEL = 'Coming with the Cuff in 2027.';

const NAMES = [
  'Sick Warning',
  'Heart rate and HRV',
  'Blood oxygen',
  'Skin temperature',
  'Breathing rate',
  'Sleep and recovery',
  'Steps and activity',
  'Stress',
  'Voice Check',
  'Hidden dot display',
  'Silent alarm and buzz alerts',
  'Talk to Healm',
  'Tap to pay, Find My, SOS hold, friend sync',
  'Ceramic charging dish',
];

/** The owner's parts for each feature, in the owner's order (the plan, Task 18). */
const PARTS = [
  ['sensor', 'temp'],
  ['sensor'],
  ['sensor'],
  ['temp'],
  ['sensor'],
  ['motion', 'sensor'],
  ['motion'],
  ['sensor'],
  ['mic'],
  ['display'],
  ['haptic'],
  ['button', 'mic'],
  ['nfc', 'button'],
  ['coil', 'battery'],
];

/** The chart Task 19 draws for each step, in the plan's own list. */
const CHARTS = ['drift', 'beats', 'oxygen', 'temperature', 'breaths', 'sleep', 'steps', 'stress', 'voice', 'clock', 'buzz', 'talk', 'tap', 'battery'];

const GRID = [
  'Sick Warning',
  'Heart rate and HRV',
  'Blood oxygen',
  'Skin temperature',
  'Breathing rate',
  'Sleep and recovery',
  'Steps and activity',
  'Stress',
  'Voice Check',
  'Hidden dot display',
  'Silent alarm and buzz alerts',
  'Talk to Healm',
  'Tap to pay',
  'Find My',
  'SOS',
  'Friend sync',
  'Ceramic charging',
  '10 to 14 day battery',
];

/** Words a wellness line never uses: a diagnosis, a condition, or a claim that the Cuff finds one. */
const NOT_WELLNESS =
  /\b(?:detects?|detecting|detection|diagnos\w*|abnormal\w*|sick(?!\s+warning)|sickness|disease|illness|infections?|conditions?|symptoms?|treat\w*|cures?|medical[\s-]grade|warns? you of|alerts? you to (?:a|an) )\b/i;

/** A disclaimer that says what Healm is not ("not a diagnosis", "not diagnosis or treatment") is wellness wording. */
const DISCLAIMER = /\b(?:not|never)\s+(?:a\s+|for\s+)?(?:diagnos\w*|treat\w*)(?:\s+or\s+(?:diagnos\w*|treat\w*))?/gi;

function wellnessProblems(s: string): string[] {
  const out: string[] = [];
  if (NOT_WELLNESS.test(plain(s).replace(DISCLAIMER, ''))) out.push(`"${s}" is not wellness wording`);
  for (const re of [...MEDICAL_CLAIMS, ...NON_WELLNESS]) {
    re.lastIndex = 0;
    if (re.test(plain(s))) out.push(`"${s}" matches ${re}`);
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------------
// 1. The words
// ---------------------------------------------------------------------------------------------------------------
test('the 14 features, in the owner order, with the owner names', () => {
  assert.deepEqual(
    CUFF_FEATURES.map((f) => f.name),
    NAMES,
  );
  const ids = CUFF_FEATURES.map((f) => f.id);
  assert.equal(new Set(ids).size, ids.length, 'each feature has its own id');
  for (const id of ids) assert.match(id, /^[a-z]+(?:-[a-z]+)*$/, `"${id}": a plain kebab-case id`);
});

test('each feature lights the owner parts, each a part of the Cuff module with a mesh in the model', () => {
  assert.deepEqual(
    CUFF_FEATURES.map((f) => [...f.parts]),
    PARTS,
  );
  const model = buildCuff({ finish: 'gold', size: 'pro' });
  for (const f of CUFF_FEATURES) {
    for (const part of f.parts) {
      assert.ok((CUFF_PARTS as readonly string[]).includes(part), `${f.name}: "${part}" is in CUFF_PARTS`);
      assert.ok(model.root.getObjectByName(part), `${f.name}: the model has a mesh named "${part}"`);
    }
  }
  model.dispose();
});

test('each feature names the chart Task 19 draws for it, one kind per step', () => {
  assert.deepEqual([...CHART_KINDS], CHARTS);
  assert.deepEqual(
    CUFF_FEATURES.map((f) => f.chart),
    CHARTS,
  );
});

test('each line is one plain sentence, in sentence case', () => {
  for (const { name, line } of CUFF_FEATURES) {
    assert.equal(line.trim(), line, `${name}: no stray spaces`);
    assert.ok(!/\n/.test(line), `${name}: one line`);
    assert.ok(plain(line).length <= 84, `${name}: "${line}" is ${line.length} characters; one short line is 84 at most`);
    assert.equal(line.match(/[.!?](?:\s|$)/g)?.length, 1, `${name}: one sentence, ending with a full stop`);
    assert.match(line, /^[A-Z0-9]/, `${name}: starts with a capital`);
    assert.ok(!/[!]/.test(line), `${name}: calm, no exclamation marks`);
  }
});

test("the owner's own wording is kept where the owner gave it", () => {
  const line = (name: string) => plain(CUFF_FEATURES.find((f) => f.name === name)!.line);
  assert.equal(line('Sick Warning'), 'Notices when your body drifts from your normal, 1 to 2 days before you feel it.');
  assert.equal(line('Hidden dot display'), 'Time, alerts and heart rate show through the metal, invisible when off.');
  assert.equal(line('Talk to Healm'), 'Hold the Cuff and ask.');
  assert.match(line('Heart rate and HRV'), /day and night/, 'the owner: "day and night"');
  assert.match(line('Ceramic charging dish'), /10 to 14 days of battery/, 'the owner: "10 to 14 days of battery"');
});

test('wellness words only: no diagnosis, no condition named as the reader, nothing detected', () => {
  const all = [TRACKS.title, TRACKS.lede, TRACKS.label, TRACKS.wellness, ...CUFF_FEATURES.flatMap((f) => [f.name, f.line])];
  assert.deepEqual(all.flatMap(wellnessProblems), []);
  const words = extractPage(`<main>${all.map((s) => `<p>${s}</p>`).join('')}</main>`);
  assert.deepEqual(checkPage('index.html', { ...words, footerText: null }), []);
});

test('Blood oxygen and Sick Warning stay "for your wellness", never "detect"', () => {
  const oxygen = CUFF_FEATURES.find((f) => f.name === 'Blood oxygen')!;
  const warning = CUFF_FEATURES.find((f) => f.name === 'Sick Warning')!;
  assert.match(oxygen.line, /for your wellness/i, 'the blood oxygen line says it is for your wellness');
  for (const f of [oxygen, warning]) assert.doesNotMatch(f.line, /detect|diagnos|measur|medical|spo2/i, `${f.name}: "${f.line}"`);
  // Sick Warning keeps the owner's line, so the section says it once for both, in words people see.
  assert.match(TRACKS.wellness, /for your wellness/i);
  assert.match(TRACKS.wellness, /\b911\b/, 'and an emergency means 911');
  // The catch works: a line that detects fails.
  assert.ok(wellnessProblems('Detects low blood oxygen.').length > 0);
  assert.ok(wellnessProblems('Spots an illness 2 days early.').length > 0);
  assert.ok(wellnessProblems('Not a doctor, but it can diagnose you.').length > 0, 'a disclaimer excuses only itself');
  assert.deepEqual(wellnessProblems('Healm gives information, not diagnosis or treatment.'), []);
});

test('the label and the head, in the owner words', () => {
  assert.equal(TRACKS.title, 'What the Cuff tracks');
  assert.equal(TRACKS.label, LABEL);
});

// ---------------------------------------------------------------------------------------------------------------
// 1b. The grid's 18 names (Task 19 draws the grid)
// ---------------------------------------------------------------------------------------------------------------
test("CUFF_GRID_NAMES: the owner's 18 names, in the owner's December 16 order", () => {
  assert.equal(CUFF_GRID_NAMES.length, 18);
  assert.deepEqual([...CUFF_GRID_NAMES], GRID);
  assert.deepEqual(
    CUFF_GRID.map((g) => g.name),
    GRID,
  );
});

test('each grid name maps to the step it belongs to, in step order, and every step has a name in the grid', () => {
  const ids = CUFF_FEATURES.map((f) => f.id);
  let last = -1;
  for (const name of CUFF_GRID_NAMES) {
    const feature = gridFeature(name);
    assert.ok(feature, `"${name}" maps to a feature`);
    const at = ids.indexOf(feature.id);
    assert.ok(at >= last, `"${name}" follows the step order`);
    last = at;
  }
  for (const f of CUFF_FEATURES) assert.ok(CUFF_GRID.some((g) => g.feature === f.id), `${f.name} has a name in the grid`);
  // The first twelve are one name per step; the last two steps each hold several (the owner's ruling 0).
  for (const [i, name] of GRID.slice(0, 12).entries()) assert.equal(gridFeature(name).name, NAMES[i]);
  for (const name of ['Tap to pay', 'Find My', 'SOS', 'Friend sync']) assert.equal(gridFeature(name).name, NAMES[12]);
  for (const name of ['Ceramic charging', '10 to 14 day battery']) assert.equal(gridFeature(name).name, NAMES[13]);
  assert.throws(() => gridFeature('Blood pressure'), /not in the grid/);
});

// ---------------------------------------------------------------------------------------------------------------
// 2. The icons
// ---------------------------------------------------------------------------------------------------------------
const PATH_DATA = /^[MmLlHhVvCcSsQqTtAaZz0-9.,\s-]+$/;
const EMOJI = /[\p{Extended_Pictographic}\p{Regional_Indicator}]/u;

test('each feature has its own icon, drawn here as plain SVG path data', () => {
  const seen = new Set<string>();
  for (const f of CUFF_FEATURES) {
    const icon = FEATURE_ICONS[f.id];
    assert.ok(icon && icon.length > 0, `${f.name}: an icon`);
    for (const shape of icon) {
      assert.match(shape.d, PATH_DATA, `${f.name}: path data only (no text, no external file)`);
      assert.match(shape.d, /^M/, `${f.name}: each path starts with a move`);
    }
    const key = icon.map((s) => s.d).join('|');
    assert.ok(!seen.has(key), `${f.name}: an icon of its own`);
    seen.add(key);
  }
  const source = read('src/lib/cuff-features.ts');
  assert.ok(!EMOJI.test(source), 'no emoji');
  assert.doesNotMatch(source, /iconify|lucide|heroicons|feather|phosphor|tabler/i, 'no icon library');
});

// ---------------------------------------------------------------------------------------------------------------
// 3. What the stage shows
// ---------------------------------------------------------------------------------------------------------------
test('pinned: each step lights its own parts; only the display step shows the time', () => {
  for (const [i, f] of CUFF_FEATURES.entries()) {
    const s = stageFor(i, true);
    assert.deepEqual(s.parts, [...f.parts], `${f.name}: its parts light up`);
    assert.equal(s.display, f.parts.includes('display') ? 'time' : 'off', `${f.name}: the display`);
  }
  assert.equal(stageFor(9, true).display, 'time', 'Hidden dot display shows the time');
  assert.deepEqual(stageFor(-1, true), { parts: null, display: 'off' }, 'before the first step: nothing lit');
  assert.deepEqual(stageFor(99, true), { parts: null, display: 'off' });
});

test('without the pin the stage lights nothing (it is not shown: each row has its own still)', () => {
  for (let i = -1; i < CUFF_FEATURES.length; i++) assert.deepEqual(stageFor(i, false), { parts: null, display: 'off' });
});

test('a ring marks each lit part on the live Cuff, but the coil, which runs all the way round, is only lit', () => {
  assert.deepEqual(ringedParts(['sensor', 'temp']), ['sensor', 'temp']);
  assert.deepEqual(ringedParts(['coil', 'battery']), ['battery']);
  assert.deepEqual(ringedParts(null), []);
  const most = Math.max(...CUFF_FEATURES.map((f) => ringedParts(f.parts).length));
  const rings = (html.match(/<span\b[^>]*\sdata-tracks-ring\b/g) ?? []).length;
  assert.equal(rings, most, `the stage has ${most} rings, enough for the step with the most marked parts`);
  assert.match(script, /\.anchor\(/, "placed at the live Cuff's anchor() for each part");
  assert.match(css, /\.cuff-stage\[data-cuff-state="live"\]\)?\s*~\s*\.tracks-ring\[data-shown\]/, 'shown only while the live Cuff draws');
});

// ---------------------------------------------------------------------------------------------------------------
// 4. The no-pin path: pinStory's stubs (no browser here)
// ---------------------------------------------------------------------------------------------------------------
interface FakeEl {
  dataset: Record<string, string>;
  style: Record<string, string>;
  getBoundingClientRect(): { top: number; bottom: number; left: number; right: number; width: number; height: number };
}
const fakeEl = (): FakeEl => ({
  dataset: {},
  style: {},
  getBoundingClientRect: () => ({ top: 2000, bottom: 2700, left: 0, right: 390, width: 390, height: 700 }),
});
const asEl = (f: FakeEl) => f as unknown as HTMLElement;

type Vars = Parameters<typeof ScrollTrigger.create>[0];
let triggers: Vars[] = [];
let reduced = false;
let webgl = true;
const saved = new Map<string, PropertyDescriptor | undefined>();
function stubGlobal(name: string, value: unknown) {
  if (!saved.has(name)) saved.set(name, Object.getOwnPropertyDescriptor(globalThis, name));
  Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
}
beforeEach(() => {
  triggers = [];
  reduced = false;
  webgl = true;
  stubGlobal('matchMedia', (q: string) => ({ matches: q === '(prefers-reduced-motion: reduce)' ? reduced : false }));
  stubGlobal('requestIdleCallback', (fn: () => void) => (fn(), 1));
  stubGlobal('scrollBy', () => {});
  stubGlobal('innerWidth', 390);
  stubGlobal('innerHeight', 664);
  stubGlobal('navigator', { hardwareConcurrency: 8 });
  stubGlobal('document', { createElement: () => ({ getContext: () => (webgl ? {} : null) }) });
  mock.method(ScrollTrigger, 'create', (vars: Vars) => {
    triggers.push(vars);
    return { vars, start: 0, end: 1000, progress: 0, kill() {} };
  });
  mock.method(ScrollTrigger, 'refresh', () => {});
  mock.method(ScrollTrigger, 'sort', () => []);
});
afterEach(() => {
  mock.restoreAll();
  for (const [name, original] of saved) {
    if (original) Object.defineProperty(globalThis, name, original);
    else delete (globalThis as Record<string, unknown>)[name];
  }
  saved.clear();
});

/** The section's own call, as CuffTracks.astro makes it: the stage follows stageFor, only while pinned. */
function tracks() {
  const pin = fakeEl();
  const steps = CUFF_FEATURES.map(() => fakeEl());
  const lit: ReturnType<typeof stageFor>[] = [];
  const seen: StoryState[] = [];
  const story = pinStory(
    asEl(pin),
    steps.map(asEl),
    (s) => {
      seen.push(s);
      lit.push(stageFor(s.step, pin.dataset.story === 'pinned'));
    },
    { needs3d: true },
  );
  return { pin, steps, lit, seen, story };
}

for (const [why, setup] of [
  ['Reduce Motion', () => (reduced = true)],
  ['no WebGL', () => (webgl = false)],
] as const) {
  test(`${why}: no pin, every feature shown at once, and the stage lights nothing`, async () => {
    setup();
    const { pin, steps, lit, seen, story } = tracks();
    await story.ready;
    assert.equal(story.mode, 'static');
    assert.equal(triggers.length, 0, 'no ScrollTrigger: no pin, no scrub');
    assert.equal(pin.dataset.story, 'static');
    assert.ok(steps.every((s) => !('storyStep' in s.dataset)), 'no step is hidden');
    assert.deepEqual(seen, [{ progress: 1, step: CUFF_FEATURES.length - 1, local: 1 }]);
    assert.deepEqual(lit, [{ parts: null, display: 'off' }]);
    for (const el of [pin, ...steps]) assert.deepEqual(el.style, {}, 'no inline style');
  });
}

test('with motion and WebGL: one pin, and the stage lights each step in turn', async () => {
  const { pin, steps, lit, story } = tracks();
  await story.ready;
  assert.equal(story.mode, 'pinned');
  assert.equal(triggers.length, 1);
  assert.equal(pin.dataset.story, 'pinned');
  const update = triggers[0]!.onUpdate as (s: { progress: number }) => void;
  update({ progress: 0 });
  assert.deepEqual(lit.at(-1), { parts: ['sensor', 'temp'], display: 'off' }, 'the first step: Sick Warning');
  update({ progress: 9.5 / 14 });
  assert.deepEqual(lit.at(-1), { parts: ['display'], display: 'time' }, 'the display step shows the time');
  assert.equal(steps[9]!.dataset.storyStep, 'current');
  update({ progress: 1 });
  assert.deepEqual(lit.at(-1), { parts: ['coil', 'battery'], display: 'off' });
});

// ---------------------------------------------------------------------------------------------------------------
// 4b. Each row's still: Task 16's render, its part marked where the render's camera puts it
// ---------------------------------------------------------------------------------------------------------------
const OUTER_RADIUS = 32.4; // the band's outer radius, as scripts/render-studio-page.ts has it (model.ts: R + T)

/**
 * Where a part's center lands in a studio render, as a share of the frame from its top left: the camera of
 * scripts/render-studio-page.ts (its shots, the 4:5 frame, the lens shift), aimed the same way, without the lens's
 * depth-of-field samples. If the studio's camera moves, change it here too and run npm run renders.
 */
function projectPart(still: FeatureStill, part: string): { x: number; y: number } {
  const width = SIZES[still.size];
  const model = buildCuff({ finish: still.finish, size: still.size });
  const pose = new Group();
  pose.rotation.x = Math.PI / 2;
  pose.position.y = width / 2 + 0.01;
  pose.add(model.root);
  const turntable = new Group();
  turntable.add(pose);
  const center = (name: string) => {
    turntable.updateMatrixWorld(true);
    const o = model.root.getObjectByName(name);
    assert.ok(o, `the model has a part named ${name}`);
    return new Box3().setFromObject(o).getCenter(new Vector3());
  };
  const deg = Math.PI / 180;
  turntable.rotation.y = 0;
  let shot: { turn: number; elev: number; fov: number; frame: number; target: Vector3; sx: number; sy: number };
  if (still.shot === 'display') {
    const c = center('display-dots');
    const turn = -Math.atan2(c.x, c.z) / deg - 40;
    shot = { turn, elev: 12, fov: 18, frame: 30, target: c.applyAxisAngle(new Vector3(0, 1, 0), turn * deg), sx: 0, sy: 0.06 };
  } else if (still.shot === 'sensor') {
    const c = center('sensor');
    const turn = 180 - 25;
    shot = { turn, elev: 18, fov: 18, frame: 20, target: c.applyAxisAngle(new Vector3(0, 1, 0), turn * deg), sx: 0, sy: 0 };
  } else {
    shot = { turn: 0, elev: 34, fov: 18, frame: 132, target: new Vector3(0, SIZES.pro / 2, OUTER_RADIUS), sx: 0, sy: 0.19 };
  }
  turntable.rotation.y = shot.turn * deg;
  const at = center(part);
  const aspect = 4 / 5;
  const halfH = shot.frame / aspect / 2;
  const halfW = halfH * aspect;
  const distance = halfH / Math.tan((shot.fov / 2) * deg);
  const e = shot.elev * deg;
  const eye = shot.target.clone().add(new Vector3(0, Math.sin(e), Math.cos(e)).multiplyScalar(distance));
  const near = 1;
  const camera = new PerspectiveCamera(shot.fov, aspect, near, distance * 4);
  camera.position.copy(eye);
  camera.lookAt(shot.target);
  camera.updateMatrixWorld(true);
  const k = near / distance;
  const shiftX = shot.sx * 2 * halfW;
  const shiftY = shot.sy * 2 * halfH;
  camera.projectionMatrix.makePerspective((-halfW + shiftX) * k, (halfW + shiftX) * k, (halfH + shiftY) * k, (-halfH + shiftY) * k, near, distance * 4);
  const p = at.project(camera);
  model.dispose();
  return { x: (p.x + 1) / 2, y: (1 - p.y) / 2 };
}

test("each row's still is one of Task 16's renders, and the row marks its feature's parts", () => {
  const files = new Set(RENDERS.map((r) => r.file));
  for (const f of CUFF_FEATURES) {
    const still = FEATURE_STILLS[f.id];
    assert.ok(still, `${f.name}: a still`);
    assert.ok(FINISHES.includes(still.finish));
    const file = still.shot === 'front' ? `${still.finish}-${still.size}.png` : `${still.finish}-${still.shot}.png`;
    assert.ok(files.has(file), `${f.name}: ${file} is one of Task 16's renders`);
    assert.ok(existsSync(`${root}${RENDER_DIR}/${file}`), `${RENDER_DIR}/${file}`);
    if (still.shot !== 'front') assert.equal(still.size, 'pro', 'the close-ups are drawn at Pro width');
    assert.ok(still.marks.length > 0, `${f.name}: at least one part is marked`);
    for (const m of still.marks) assert.ok(f.parts.includes(m.part), `${f.name}: marks "${m.part}", one of its own parts`);
    assert.ok(still.zoom >= 1 && still.zoom <= 3, `${f.name}: a zoom of 1 to 3`);
  }
});

test('each mark sits where the render shows its part (the studio camera, projected)', () => {
  const off: string[] = [];
  for (const f of CUFF_FEATURES) {
    for (const m of FEATURE_STILLS[f.id].marks) {
      const want = projectPart(FEATURE_STILLS[f.id], m.part);
      if (Math.abs(want.x - m.x) > 0.01 || Math.abs(want.y - m.y) > 0.01) {
        off.push(`${f.id} ${m.part}: recorded ${m.x}, ${m.y}; the render has it at ${want.x.toFixed(3)}, ${want.y.toFixed(3)}`);
      }
    }
  }
  assert.deepEqual(off, []);
});

test('each zoomed still keeps its marks well inside the frame, and no two rows show the same picture the same way', () => {
  const pictures = new Set<string>();
  for (const f of CUFF_FEATURES) {
    const still = FEATURE_STILLS[f.id];
    const view = markView(still);
    assert.ok(view.origin.x >= 0 && view.origin.x <= 1 && view.origin.y >= 0 && view.origin.y <= 1, `${f.name}: the zoom's origin is in the frame`);
    for (const m of view.marks) {
      assert.ok(m.x >= 0.1 && m.x <= 0.9 && m.y >= 0.1 && m.y <= 0.9, `${f.name}: the mark at ${m.x}, ${m.y} is well inside the frame`);
    }
    // Two rings in one picture never overlap on a phone: a row's picture is 120 px wide (150 tall), a ring 24 px.
    view.marks.forEach((a, i) =>
      view.marks.slice(i + 1).forEach((b) => {
        const apart = Math.hypot((a.x - b.x) * 120, (a.y - b.y) * 150);
        assert.ok(apart >= 24, `${f.name}: the ${a.part} and ${b.part} rings are ${apart.toFixed(1)} px apart; they need 24`);
      }),
    );
    const key = `${still.shot}-${still.finish}-${still.size}-${still.zoom}-${view.origin.x}-${view.origin.y}`;
    assert.ok(!pictures.has(key), `${f.name}: a picture of its own`);
    pictures.add(key);
  }
  // Rows next to each other never share a finish, so the list reads as a set, not a copy.
  CUFF_FEATURES.slice(1).forEach((f, i) => {
    assert.notEqual(FEATURE_STILLS[f.id].finish, FEATURE_STILLS[CUFF_FEATURES[i]!.id].finish, `${f.name} and the row before it`);
  });
});

test("each still's alt text says what it shows and names the marked parts, never who", () => {
  for (const f of CUFF_FEATURES) {
    const alt = stillAlt(f);
    assert.match(alt, /Healm Cuff/);
    assert.match(alt, new RegExp(FEATURE_STILLS[f.id].finish));
    for (const m of FEATURE_STILLS[f.id].marks) assert.ok(alt.includes(PART_NAMES[m.part]), `${f.name}: "${alt}" names the ${m.part}`);
    assert.deepEqual(wellnessProblems(alt), []);
  }
});

// ---------------------------------------------------------------------------------------------------------------
// 5. The section, rendered for real through Astro
// ---------------------------------------------------------------------------------------------------------------
let server: ViteDevServer;
let html = '';
before(async () => {
  const config = await getViteConfig(
    { server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'silent' },
    { root, logLevel: 'silent' },
  )({ mode: 'test', command: 'serve' });
  server = await createServer({ ...config, configFile: false });
  const container = await AstroContainer.create();
  const mod = (await server.ssrLoadModule('/src/components/home/CuffTracks.astro')) as {
    default: Parameters<AstroContainer['renderToString']>[0];
  };
  html = await container.renderToString(mod.default);
});
after(async () => {
  await server?.close();
});

const textOf = (s: string) =>
  plain(
    decodeEntities(s.replace(/<(script|style|svg)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' '))
      .replace(/\s+/g, ' ')
      .trim(),
  );
/** Each feature's list item, in order. */
const itemsOf = (s: string) => [...s.matchAll(/<li\b[^>]*\sdata-tracks-step\b[^>]*>([\s\S]*?)<\/li>/g)].map((m) => m[0]);

test('the section: data-home="CuffTracks", its id, a data-future section labelled "Coming with the Cuff in 2027"', () => {
  const open = html.match(/<section\b[^>]*>/)?.[0] ?? '';
  assert.match(open, /\sdata-home="CuffTracks"/);
  assert.match(open, /\sid="cuff-tracks"/);
  assert.match(open, /\sdata-future\b/);
  assert.ok(textOf(html).includes(LABEL), 'the label, in words people can see');
  assert.deepEqual(checkFuture(html), []);
  assert.ok(checkFuture(html.replace(LABEL, '')).length > 0, 'without the label the check fails');
});

test('the section lists all 14 names in order, each a heading with its icon and its line', () => {
  const items = itemsOf(html);
  assert.equal(items.length, 14);
  assert.deepEqual(
    items.map((li) => textOf(li.match(/<h3\b[^>]*>([\s\S]*?)<\/h3>/)?.[1] ?? '')),
    NAMES,
  );
  items.forEach((li, i) => {
    const f = CUFF_FEATURES[i]!;
    const svg = li.match(/<svg\b[^>]*>[\s\S]*?<\/svg>/)?.[0] ?? '';
    assert.ok(svg, `${f.name}: an inline SVG icon`);
    assert.match(svg, /aria-hidden="true"/, `${f.name}: the icon is decoration; the name says it`);
    for (const shape of FEATURE_ICONS[f.id]) assert.ok(svg.includes(`d="${shape.d}"`), `${f.name}: its own icon`);
    const text = textOf(li);
    const at = text.indexOf(f.name);
    assert.ok(at >= 0 && text.indexOf(plain(f.line), at) > at, `${f.name}: its line follows its name`);
  });
  assert.doesNotMatch(html, /<i\b[^>]*class="[^"]*icon|<img\b[^>]*icon/i, 'no icon font, no icon images');
  assert.ok(!EMOJI.test(textOf(html)), 'no emoji');
});

test('no JavaScript: every name and line is visible, and nothing starts hidden', () => {
  for (const tag of html.match(/<[a-z][^>]*>/g) ?? []) {
    const a = attributesOf(tag);
    assert.ok(!a.has('hidden') && !a.has('data-story') && !a.has('data-story-step'), `nothing starts hidden: ${tag}`);
    assert.doesNotMatch(a.get('style') ?? '', /opacity:\s*0|display:\s*none|visibility:\s*hidden/, `nothing starts hidden: ${tag}`);
  }
  const text = textOf(html);
  for (const f of CUFF_FEATURES) {
    assert.ok(text.includes(f.name), f.name);
    assert.ok(text.includes(plain(f.line)), f.line);
  }
  assert.ok(text.includes(TRACKS.wellness), 'the wellness line');
});

test('the no-pin path: each feature is a row beside its still, a figure noted "Concept design", its part marked', () => {
  const items = itemsOf(html);
  items.forEach((li, i) => {
    const f = CUFF_FEATURES[i]!;
    const figure = li.match(/<figure\b[^>]*\sdata-cuff-image\b[^>]*>[\s\S]*?<\/figure>/)?.[0] ?? '';
    assert.ok(figure, `${f.name}: a figure[data-cuff-image]`);
    assert.match(figure, /\sdata-kind="render"/);
    assert.match(figure, new RegExp(`<figcaption\\b[^>]*>\\s*${CUFF_NOTES.render}\\s*</figcaption>`), `${f.name}: noted "Concept design"`);
    assert.match(figure, /<source\b[^>]*type="image\/avif"/, `${f.name}: AVIF`);
    assert.match(figure, /<source\b[^>]*type="image\/webp"/, `${f.name}: WebP`);
    const img = figure.match(/<img\b[^>]*>/)?.[0] ?? '';
    assert.match(img, /\sloading="lazy"/, `${f.name}: lazy, below the first screen`);
    assert.equal(decodeEntities(img.match(/\salt="([^"]*)"/)?.[1] ?? ''), stillAlt(f), `${f.name}: its alt text`);
    const marks = li.match(/<span class="tracks-mark"[^>]*>/g) ?? [];
    assert.equal(marks.length, FEATURE_STILLS[f.id].marks.length, `${f.name}: one mark per marked part`);
    for (const m of marks) assert.match(m, /aria-hidden="true"/);
  });
});

test('the pinned stage: one 3D Cuff spot in the section, showing its still until it is the live one', () => {
  const stages = html.match(/<healm-cuff-stage\b[^>]*>/g) ?? [];
  assert.equal(stages.length, 1, 'one stage, shared by all 14 steps');
  assert.match(stages[0]!, /\sdata-view="front"/);
  assert.match(stages[0]!, /\sdata-turn="false"/, 'the Cuff holds still so the lit part stays in view');
  assert.match(html, /<healm-cuff-stage\b[\s\S]*?<figcaption\b[^>]*>\s*Concept design\s*<\/figcaption>/, 'its still carries its note too');
});

test('the words check passes on the section, and it holds no price and loads nothing from another server', () => {
  const words = extractPage(`<html><body><main>${html}</main></body></html>`);
  assert.deepEqual(checkPage('index.html', { ...words, footerText: null }), []);
  assert.doesNotMatch(textOf(html), /\bdetect/i);
  assert.deepEqual(findPrices(textOf(html)), []);
  assert.doesNotMatch(html.replace(/<script\b[\s\S]*?<\/script>/g, ''), /\s(?:src|srcset|href)="(?:https?:)?\/\//, 'nothing from another server');
});

test('COPY.md ## CuffTracks holds every name and line', () => {
  const md = plain(read('docs/COPY.md'));
  const part = md.slice(md.indexOf('## CuffTracks'), md.indexOf('\n## ', md.indexOf('## CuffTracks') + 3));
  const flat = part.replace(/\*\*/g, '').replace(/\s+/g, ' ');
  for (const s of [TRACKS.title, TRACKS.lede, TRACKS.label, TRACKS.wellness, ...CUFF_FEATURES.flatMap((f) => [f.name, f.line])]) {
    assert.ok(flat.includes(plain(s)), `COPY.md ## CuffTracks is missing "${s}"`);
  }
});

// ---------------------------------------------------------------------------------------------------------------
// 6. The motion
// ---------------------------------------------------------------------------------------------------------------
const component = read('src/components/home/CuffTracks.astro');
const css = (component.match(/<style>([\s\S]*?)<\/style>/)?.[1] ?? '').replace(/\/\*[\s\S]*?\*\//g, '');
const script = component.match(/<script>([\s\S]*?)<\/script>/)?.[1] ?? '';

test('the story pins through pinStory, only where the live 3D runs, and drives the shared stage', () => {
  assert.match(script, /pinStory\(/);
  assert.match(script, /needs3d:\s*true/, 'no WebGL or a low-power phone: no pin');
  assert.match(script, /stageFor\(/);
  assert.match(script, /\.highlight\?\.\(/, "the stage's highlight(parts)");
  assert.match(script, /\.setDisplay\?\.\(/, "the stage's setDisplay('time')");
  assert.match(script, /whenDefined\('healm-cuff-stage'\)/, 'a step shown before the stage script runs still reaches it');
  assert.match(component, /<CuffStage\b/, 'the page-wide 3D Cuff spot (one live renderer per page)');
  assert.match(component, /<CuffPicture\b/, "Task 16's picture component for each row's still");
});

test('the head fades and rises through the motion kit, after first paint, never under Reduce Motion', () => {
  assert.match(script, /import\('@\/lib\/home-motion'\)/, 'src/lib/home-motion.ts, loaded lazily');
  assert.match(script, /prefersReducedMotion\(\)/);
});

test('motion is transform and opacity only, and only when motion is welcome', () => {
  const moved = [...css.matchAll(/transition(?:-property)?\s*:\s*([^;}]+)/g)].flatMap((m) =>
    m[1]!.split(',').map((part) => part.trim().split(/\s+/)[0]!),
  );
  assert.ok(moved.length, 'the steps fade');
  assert.deepEqual([...new Set(moved)].filter((p) => p !== 'opacity' && p !== 'transform'), []);
  assert.match(css, /@media \(prefers-reduced-motion: no-preference\)/);
  assert.doesNotMatch(css, /box-shadow|text-shadow|drop-shadow|gradient\(/, 'no shadows, no gradients');
  const inline = [...script.matchAll(/(\w+)\.style\.(\w+)/g)].map((m) => `${m[1]}.${m[2]}`);
  assert.deepEqual([...new Set(inline)], ['ring.transform'], "the only inline style is a ring's place: CSS shows each step");
});

test('pinned shows the stage and hides the row stills; without the pin the stage is hidden and the stills show', () => {
  assert.match(css, /\.tracks-pin:not\(\[data-story="pinned"\]\)\s+\.tracks-stage[^{]*\{[^}]*display:\s*none/, 'no pin: no stage');
  assert.match(css, /\.tracks-pin\[data-story="pinned"\]\s+\.tracks-still[^{]*\{[^}]*display:\s*none/, 'pinned: no row stills');
  assert.match(css, /\.tracks-pin\[data-story="pinned"\][^{]*\{[^}]*height:\s*100svh/, 'the pin holds one screen, the small viewport height');
});

// ---------------------------------------------------------------------------------------------------------------
// 7. The built page (only a build newer than every source)
// ---------------------------------------------------------------------------------------------------------------
const built = `${root}dist/index.html`;
const newest = (dir: string): number =>
  Math.max(
    ...readdirSync(dir, { recursive: true, withFileTypes: true })
      .filter((e) => e.isFile())
      .map((e) => statSync(`${e.parentPath}/${e.name}`).mtimeMs),
  );
const fresh = existsSync(built) && statSync(built).mtimeMs >= newest(`${root}src`);

test('built: What the Cuff tracks is on the home page after Sick Warning, labelled, all 14 in order', { skip: !fresh && 'no build newer than the sources (run npm run build)' }, () => {
  const page = readFileSync(built, 'utf8');
  const start = page.search(/<[a-z]+[^>]*\sdata-home="CuffTracks"/);
  assert.ok(start > page.search(/\sdata-home="SickWarningStory"/), 'after Sick Warning');
  const next = page.slice(start + 1).search(/<[a-z]+[^>]*\sdata-home="/);
  const section = page.slice(start, next < 0 ? undefined : start + 1 + next);
  assert.ok(textOf(section).includes(LABEL));
  assert.deepEqual(checkFuture(section), []);
  assert.deepEqual(
    itemsOf(section).map((li) => textOf(li.match(/<h3\b[^>]*>([\s\S]*?)<\/h3>/)?.[1] ?? '')),
    NAMES,
  );
  const words = extractPage(`<html><body><main>${section}</main></body></html>`);
  assert.deepEqual(checkPage('index.html', { ...words, footerText: null }), []);
});
