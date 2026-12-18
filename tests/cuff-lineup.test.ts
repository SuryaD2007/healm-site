// The Cuff lineup (homepage v4, Task 8; docs/superpowers/plans/2026-12-14-homepage-v4.md). Checked here:
//   1. The cards' words (src/lib/cuff-lineup.ts): Slim, Pro and Max in that order, each at its own width (SIZES: 4, 6
//      and 8 mm), with its price and its year of a plan from src/lib/pricing.ts (vendor/healm/PRICING.md), never typed.
//   2. The section, rendered for real through Astro (src/components/home/CuffLineup.astro): a labelled data-future
//      section ("Coming 2027. Renders are concept designs."), three cards in order, each with Task 16's render in a
//      figure[data-cuff-image] noted "Concept design", the Cuff on its ceramic charging dish under them, the waitlist as
//      the only action (no buy button, no deposit, no checkout), no pressure tricks, every picture AVIF and WebP at
//      several widths with a fallback and lazy.
//   3. One live Cuff: with an IntersectionObserver stub, only the card in view holds a WebGL stage, the others show their
//      renders, and the page never has more than one stage mounted or more than one live renderer (the real stage,
//      src/lib/cuff3d/stage.ts, on a stub GPU that counts contexts). Reduce Motion, no WebGL and a slow phone keep the
//      renders and load no 3D.
//   4. The motion: transform and opacity only, through src/lib/home-motion.ts, and nothing hidden without JavaScript.
import { after, afterEach, before, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { createServer, type ViteDevServer } from 'vite';
import { getViteConfig } from 'astro/config';
import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import { formatUsd, pricing } from '../src/lib/pricing.ts';
import { SIZES, type Size } from '../src/lib/cuff3d/options.ts';
import { mountCuff, stagesLive, type CuffHandle, type Gpu, type LoopLike, type RendererLike, type StageOptions } from '../src/lib/cuff3d/stage.ts';
import { startCuffStage, type ClientDeps } from '../src/lib/cuff3d/client.ts';
import { LINEUP_SIZES, SHOW_AT, lineupCards, pickCard, railFocus, startLineup, type LineupDeps, type LineupSpot } from '../src/lib/cuff-lineup.ts';
import { CUFF_NOTES } from '../src/lib/cuff-images.ts';
import { checkFuture } from '../src/lib/future.ts';
import { checkPage, decodeEntities, extractPage } from '../src/lib/words.ts';
import { findPrices } from '../src/lib/prices.ts';

const root = new URL('../', import.meta.url).pathname;
const read = (p: string) => readFileSync(root + p, 'utf8');
const LABEL = 'Coming 2027. Renders are concept designs.';

// ---------------------------------------------------------------------------------------------------------------
// 1. The cards' words
// ---------------------------------------------------------------------------------------------------------------
test('three cards in the owner order: Slim, Pro, Max', () => {
  assert.deepEqual([...LINEUP_SIZES], ['slim', 'pro', 'max']);
  assert.deepEqual(
    lineupCards({ pricing, formatUsd }).map((c) => c.size),
    ['slim', 'pro', 'max'],
  );
});

test('each card: its price and its year of a plan from PRICING.md, and its own width', () => {
  const cards = lineupCards({ pricing, formatUsd });
  const want = [
    { size: 'slim', name: 'Cuff Slim', price: '$179', plan: 'Plus', mm: 4 },
    { size: 'pro', name: 'Cuff Pro', price: '$249', plan: 'Pro', mm: 6 },
    { size: 'max', name: 'Cuff Max', price: '$399', plan: 'Max', mm: 8 },
  ] as const;
  for (const [i, w] of want.entries()) {
    const card = cards[i]!;
    assert.equal(card.name, w.name);
    // The vendored PRICING.md's prices, read through pricing.ts.
    assert.equal(formatUsd(pricing.cuff[w.size].cents), w.price);
    assert.equal(card.price, formatUsd(pricing.cuff[w.size].cents), `${w.name}'s price comes from pricing.cuff.${w.size}`);
    assert.equal(pricing.cuff[w.size].includes, w.plan);
    assert.equal(card.includes, `Includes 1 year of ${w.plan}`);
    assert.equal(card.mm, SIZES[w.size]);
    assert.equal(card.mm, w.mm);
    assert.equal(card.width, `${w.mm} mm wide`);
  }
});

test('the cards follow pricing.ts, not numbers of their own', () => {
  const made = {
    pricing: {
      cuff: {
        slim: { cents: 10000, includes: 'Plus' },
        pro: { cents: 20050, includes: 'Pro' },
        max: { cents: 30000, includes: 'Max' },
      },
    },
    formatUsd,
  } as const;
  assert.deepEqual(
    lineupCards(made).map((c) => [c.price, c.includes]),
    [
      ['$100', 'Includes 1 year of Plus'],
      ['$200.50', 'Includes 1 year of Pro'],
      ['$300', 'Includes 1 year of Max'],
    ],
  );
});

// ---------------------------------------------------------------------------------------------------------------
// 2. The section, rendered for real through Astro
// ---------------------------------------------------------------------------------------------------------------
let server: ViteDevServer;
let container: AstroContainer;
let html = '';
before(async () => {
  const config = await getViteConfig(
    { server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'silent' },
    { root, logLevel: 'silent' },
  )({ mode: 'test', command: 'serve' });
  server = await createServer({ ...config, configFile: false });
  container = await AstroContainer.create();
  const mod = (await server.ssrLoadModule('/src/components/home/CuffLineup.astro')) as {
    default: Parameters<AstroContainer['renderToString']>[0];
  };
  html = await container.renderToString(mod.default);
});
after(async () => {
  await server?.close();
});

const attr = (tag: string, name: string) => tag.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1];
const tagsOf = (s: string, name: string) => s.match(new RegExp(`<${name}\\b[^>]*>`, 'g')) ?? [];
const textOf = (s: string) =>
  decodeEntities(s.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
/** Each element whose start tag matches `open`, from its start tag to its own end tag. */
function blocks(s: string, open: RegExp, name: string): string[] {
  const out: string[] = [];
  for (const m of s.matchAll(new RegExp(open.source, 'g'))) {
    const tags = new RegExp(`<(/?)${name}\\b[^>]*>`, 'g');
    tags.lastIndex = m.index;
    let depth = 0;
    for (let t = tags.exec(s); t; t = tags.exec(s)) {
      depth += t[1] ? -1 : 1;
      if (depth === 0) {
        out.push(s.slice(m.index, t.index + t[0].length));
        break;
      }
    }
  }
  return out;
}
const cardsOf = (s: string) => blocks(s, /<li\b[^>]*\sdata-lineup-card\b[^>]*>/, 'li');

test('the section: id lineup, data-home, a labelled data-future block in the owner words', () => {
  const [open] = tagsOf(html, 'section');
  assert.ok(open, 'a section');
  assert.equal(attr(open, 'id'), 'lineup');
  assert.equal(attr(open, 'data-home'), 'CuffLineup');
  assert.match(open, /\sdata-future(\s|=|>)/, 'the section is marked data-future');
  assert.ok(textOf(html).includes(LABEL), `the label "${LABEL}" is in view`);
  assert.deepEqual(checkFuture(html), [], 'the future check passes');
  assert.equal(tagsOf(html, 'h2').length, 1, 'one section title');
});

test('the section: three cards in order, each with its name, width, price and year of a plan', () => {
  const cards = cardsOf(html);
  assert.equal(cards.length, 3, 'three cards');
  const words = lineupCards({ pricing, formatUsd });
  for (const [i, card] of cards.entries()) {
    const w = words[i]!;
    assert.equal(attr(card, 'data-size'), w.size, `card ${i + 1} is ${w.size}`);
    const text = textOf(card);
    for (const part of [w.name, w.price, w.width, w.includes]) assert.ok(text.includes(part), `${w.name}: "${part}" in "${text}"`);
    assert.match(card, new RegExp(`<h3\\b[^>]*>\\s*${w.name}\\s*</h3>`), `${w.name} is the card's heading`);
  }
  // Slim $179 with a year of Plus, Pro $249 with a year of Pro, Max $399 with a year of Max: in that order on the page.
  const text = textOf(html);
  let from = 0;
  for (const part of ['Cuff Slim', '$179', 'Includes 1 year of Plus', 'Cuff Pro', '$249', 'Includes 1 year of Pro', 'Cuff Max', '$399', 'Includes 1 year of Max']) {
    const at = text.indexOf(part, from);
    assert.ok(at >= from, `"${part}" comes next`);
    from = at + part.length;
  }
});

test('each card shows its own width: Task 16 render, in a figure noted "Concept design", 4:5, lazy', () => {
  assert.deepEqual(cardsOf(html).map((c) => attr(c, 'data-size')), ['slim', 'pro', 'max']);
  for (const card of cardsOf(html)) {
    const size = attr(card, 'data-size')!;
    const [figure] = tagsOf(card, 'figure');
    assert.ok(figure, `${size}: a figure`);
    assert.match(figure, /\sdata-cuff-image(\s|=|>)/, `${size}: a Cuff image (figure[data-cuff-image])`);
    assert.equal(attr(figure, 'data-kind'), 'render');
    assert.equal(card.match(/<figcaption\b[^>]*>([\s\S]*?)<\/figcaption>/)?.[1]?.trim(), CUFF_NOTES.render, `${size}: noted "Concept design"`);
    const [img] = tagsOf(card, 'img');
    assert.ok(img, `${size}: a picture`);
    const src = decodeURIComponent(attr(img, 'src') ?? '');
    assert.match(src, new RegExp(`/assets/cuff/renders/\\w+-${size}\\.png`), `${size}: its own width's render (${src})`);
    assert.equal(Number(attr(img, 'width')) * 5, Number(attr(img, 'height')) * 4, `${size}: 4:5`);
    assert.equal(attr(img, 'loading'), 'lazy', `${size}: below the first screen, so lazy`);
    assert.ok(attr(img, 'alt')?.includes(`${size[0]!.toUpperCase()}${size.slice(1)} width`), `${size}: the alt names its width`);
    // The live stage's place: empty in the HTML, so with no JavaScript every card shows its render.
    assert.match(card, /<div\b[^>]*\sdata-lineup-slot\b[^>]*>\s*<\/div>/, `${size}: an empty slot for the live Cuff`);
  }
  assert.doesNotMatch(html, /<healm-cuff-stage\b[^>]*\sdata-view="front"/, 'no card mounts a stage of its own: one moves to the card in view');
});

test('under the cards: the Cuff on its ceramic charging dish, with its concept note', () => {
  const lastCard = html.lastIndexOf('data-lineup-card');
  const dish = html.search(/<healm-cuff-stage\b[^>]*\sdata-view="charging"/);
  assert.ok(dish > lastCard, 'the charging dish comes after the cards');
  const stage = blocks(html, /<healm-cuff-stage\b[^>]*\sdata-view="charging"[^>]*>/, 'healm-cuff-stage')[0]!;
  assert.ok(stage, 'a Cuff stage on its charging dish');
  assert.match(stage, /<figure\b[^>]*\sdata-cuff-image\b/);
  assert.equal(stage.match(/<figcaption\b[^>]*>([\s\S]*?)<\/figcaption>/)?.[1]?.trim(), 'Concept design');
  const [img] = tagsOf(stage, 'img');
  assert.equal(attr(img!, 'loading'), 'lazy');
  assert.match(attr(img!, 'alt') ?? '', /charging dish/i);
  assert.match(textOf(html.slice(dish)), /ceramic dish/i, 'words beside it name the dish');
});

test('the waitlist is the only action: no buy button, no deposit, no checkout', () => {
  const links = tagsOf(html, 'a');
  assert.equal(links.length, 1, `one link (${links.join(' ')})`);
  assert.equal(attr(links[0]!, 'href'), '#waitlist');
  assert.match(html, /<a\b[^>]*href="#waitlist"[^>]*>\s*Join the waitlist\s*<\/a>/);
  for (const name of ['button', 'form', 'input', 'select']) assert.equal(tagsOf(html, name).length, 0, `no <${name}>`);
  assert.doesNotMatch(textOf(html), /\b(?:buy now|buy it|order now|pre-?order|reserve|deposit|checkout|check out|add to (?:cart|bag)|cart|pay now)\b/i);
});

test('no pressure tricks: no scarcity, countdown, badge or made-up pick', () => {
  const text = textOf(html);
  assert.doesNotMatch(
    text,
    /\b(?:only \d+ left|limited|hurry|ends (?:in|soon)|countdown|selling fast|while (?:supplies|stocks?) last|last chance|spots? left|don't miss|act now|recommended|most popular|best seller|our pick|best value|save \d+)\b/i,
  );
  assert.doesNotMatch(text, /%/, 'no percent off');
});

test('wellness words, no competitor names, and only PRICING.md prices', () => {
  const words = extractPage(`<html><body><main>${html}</main></body></html>`);
  assert.deepEqual(checkPage('index.html', { ...words, footerText: null }), []);
  assert.deepEqual(findPrices(textOf(html)), []);
});

test('every picture: AVIF, then WebP, at several widths, with a fallback, lazy', () => {
  const pictures = blocks(html, /<picture\b[^>]*>/, 'picture');
  assert.equal(pictures.length, 4, 'three cards and the dish');
  for (const p of pictures) {
    const sources = tagsOf(p, 'source');
    assert.deepEqual(sources.map((s) => attr(s, 'type')), ['image/avif', 'image/webp']);
    for (const s of sources) assert.ok((attr(s, 'srcset') ?? '').split(',').length >= 3, 'three widths or more');
    const [img] = tagsOf(p, 'img');
    assert.ok(attr(img!, 'src'), 'a fallback');
    assert.equal(attr(img!, 'loading'), 'lazy');
    assert.ok(attr(img!, 'alt')?.trim(), 'alt text');
  }
});

test('with no JavaScript nothing is hidden', () => {
  for (const tag of html.match(/<[a-z][^>]*>/g) ?? []) {
    assert.ok(!/\shidden\b|style="[^"]*(?:opacity:\s*0|display:\s*none|visibility:\s*hidden)/.test(tag), `nothing starts hidden: ${tag}`);
  }
});

test('the cards fade in as one row: no card waits, blank, off to the side of the phone row for a swipe', () => {
  // reveal() runs each element's fade on a FrameLoop, which pauses while its element is off screen. On a phone the Max
  // card starts off screen to the side, so a reveal of its own would hold it blank until it is swiped in.
  const [list] = tagsOf(html, 'ul');
  assert.ok(list && /\sdata-lineup-reveal\b/.test(list), 'the row of cards is one reveal');
  for (const card of cardsOf(html)) {
    assert.doesNotMatch(card.match(/<li\b[^>]*>/)![0], /\sdata-lineup-reveal\b/, 'no card reveals on its own');
  }
});

// ---------------------------------------------------------------------------------------------------------------
// 3. One live Cuff: the card in view, and never more than one stage on the page
// ---------------------------------------------------------------------------------------------------------------
interface FakeNode {
  name: string;
  parent: FakeNode | null;
  children: { parent?: unknown }[];
  dataset: Record<string, string | undefined>;
  clientWidth: number;
  clientHeight: number;
  append(c: unknown): void;
  remove(): void;
  querySelector(sel: string): null;
}
function fakeNode(name: string): FakeNode {
  const n: FakeNode = {
    name,
    parent: null,
    children: [],
    dataset: {},
    clientWidth: 240,
    clientHeight: 240,
    append(c) {
      const child = c as { parent?: FakeNode | null; remove?: () => void };
      if (child.parent) child.parent.children = child.parent.children.filter((x) => x !== child);
      child.parent = n;
      n.children.push(child);
    },
    remove() {
      if (n.parent) n.parent.children = n.parent.children.filter((x) => x !== n);
      n.parent = null;
    },
    querySelector: () => null,
  };
  return n;
}
const asEl = (n: FakeNode) => n as unknown as HTMLElement;

/** A GPU whose renderers count the live contexts, as a phone's browser would (as tests/cuff3d.test.ts does). */
function stubGpu() {
  const count = { live: 0, max: 0 };
  const gpu: Gpu = {
    createRenderer(): RendererLike {
      count.live += 1;
      count.max = Math.max(count.max, count.live);
      let lost = false;
      const canvas = {
        parent: null as FakeNode | null,
        style: {},
        remove() {
          if (this.parent) this.parent.children = this.parent.children.filter((c) => c !== this);
          this.parent = null;
        },
      };
      return {
        domElement: canvas as unknown as HTMLCanvasElement,
        setPixelRatio() {},
        setSize() {},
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
    createLoop: (): LoopLike => ({ start() {}, stop() {}, destroy() {} }),
  };
  return { gpu, count };
}

/** An IntersectionObserver the test drives: it records what each observer watches, and the test fires entries. */
class FakeIO {
  static all: FakeIO[] = [];
  callback: IntersectionObserverCallback;
  options: IntersectionObserverInit;
  targets = new Set<unknown>();
  constructor(callback: IntersectionObserverCallback, options: IntersectionObserverInit = {}) {
    this.callback = callback;
    this.options = options;
    FakeIO.all.push(this);
  }
  observe(t: unknown) {
    this.targets.add(t);
  }
  unobserve(t: unknown) {
    this.targets.delete(t);
  }
  disconnect() {
    this.targets.clear();
  }
  takeRecords() {
    return [];
  }
}

let savedIO: PropertyDescriptor | undefined;
beforeEach(() => {
  FakeIO.all = [];
  savedIO = Object.getOwnPropertyDescriptor(globalThis, 'IntersectionObserver');
  Object.defineProperty(globalThis, 'IntersectionObserver', { value: FakeIO, configurable: true, writable: true });
});
afterEach(() => {
  if (savedIO) Object.defineProperty(globalThis, 'IntersectionObserver', savedIO);
  else delete (globalThis as Record<string, unknown>).IntersectionObserver;
});

const settle = async () => {
  for (let i = 0; i < 6; i++) await new Promise((r) => setTimeout(r, 0));
};

/** The section, three cards with their slots, and the stub deps around the real stage on a counting GPU. */
function lineup(over: Partial<LineupDeps> = {}) {
  const { gpu, count } = stubGpu();
  const section = fakeNode('section');
  const spots: (LineupSpot & { node: FakeNode; slotNode: FakeNode })[] = LINEUP_SIZES.map((size) => {
    const node = fakeNode(`card-${size}`);
    const slotNode = fakeNode(`slot-${size}`);
    return { el: asEl(node), slot: asEl(slotNode), size, finish: 'gold', node, slotNode };
  });
  const seen = { loads: 0, mounts: 0, mounted: 0, maxMounted: 0, calls: [] as string[], frames: [] as (() => void)[] };
  const stageNode = fakeNode('stage');
  const deps: LineupDeps = {
    reducedMotion: () => false,
    webgl: () => true,
    lowPower: () => false,
    idle: (fn) => fn(),
    rest: (fn) => fn(),
    frames: (fn) => seen.frames.push(fn),
    createStage: () => asEl(stageNode),
    async loadStage() {
      seen.loads += 1;
      return {
        async mountCuff(el: HTMLElement, o: StageOptions): Promise<CuffHandle> {
          seen.mounts += 1;
          seen.calls.push(`mount:${o.size}:${o.view}:${o.finish}`);
          const handle = await mountCuff(el, o, gpu);
          seen.mounted += 1;
          seen.maxMounted = Math.max(seen.maxMounted, seen.mounted);
          return new Proxy(handle, {
            get(target, key, receiver) {
              const value = Reflect.get(target, key, receiver);
              if (typeof value !== 'function') return value;
              return (...args: unknown[]) => {
                seen.calls.push(`${String(key)}${args.length ? `:${args.join(',')}` : ''}`);
                if (key === 'dispose' && target.state !== 'disposed') seen.mounted -= 1;
                return (value as (...a: unknown[]) => unknown).apply(target, args);
              };
            },
          });
        },
      };
    },
    ...over,
  };
  const control = startLineup(asEl(section), spots, deps);
  const io = (near: boolean) => {
    const found = FakeIO.all.find((o) => Boolean(o.options.rootMargin) === near);
    assert.ok(found, near ? 'an observer for "near the view"' : 'an observer for the cards in view');
    return found;
  };
  /** The section comes within about a screen of the view. */
  const near = () => {
    const o = io(true);
    o.callback([...o.targets].map((target) => ({ target, isIntersecting: true, intersectionRatio: 0.1 })) as never, o as never);
  };
  /**
   * Cards come into view by these shares. `at` is each card's left edge, in a 390 px wide view (a phone carousel)
   * unless `view` says otherwise; each card is `width` wide.
   */
  const see = (ratios: Partial<Record<Size, number>>, layout: { at?: Partial<Record<Size, number>>; width?: number; view?: number } = {}) => {
    const o = io(false);
    const width = layout.width ?? 312;
    const view = layout.view ?? 390;
    // A disconnected observer reports nothing.
    const watched = (Object.entries(ratios) as [Size, number][]).filter(([size]) => o.targets.has(spots.find((s) => s.size === size)!.el));
    if (!watched.length) return;
    const entries = watched.map(([size, ratio]) => {
      const spot = spots.find((s) => s.size === size)!;
      const left = layout.at?.[size] ?? 16 + LINEUP_SIZES.indexOf(size) * (width + 24);
      return {
        target: spot.el,
        isIntersecting: ratio > 0,
        intersectionRatio: ratio,
        boundingClientRect: { left, width, right: left + width, top: 100, bottom: 600, height: 500 },
        rootBounds: { left: 0, width: view, right: view, top: 0, bottom: 844, height: 844 },
      };
    });
    o.callback(entries as never, o as never);
  };
  const frame = () => {
    const pending = seen.frames.splice(0);
    for (const fn of pending) fn();
  };
  const holder = () => spots.filter((s) => s.slotNode.children.includes(stageNode)).map((s) => s.size);
  return { spots, section, stageNode, control, deps, seen, count, gpu, near, see, frame, holder };
}

/** The page-wide rules, after every step: one stage mounted at most, one live renderer at most. */
function oneAtMost(l: ReturnType<typeof lineup>, step: string) {
  assert.ok(l.seen.maxMounted <= 1, `${step}: at most one lineup stage mounted (saw ${l.seen.maxMounted})`);
  assert.ok(stagesLive() <= 1, `${step}: at most one live stage on the page (saw ${stagesLive()})`);
  assert.ok(l.count.max <= 1, `${step}: at most one live WebGL context (saw ${l.count.max})`);
  assert.ok(l.holder().length <= 1, `${step}: the stage is in one card at most (${l.holder().join(', ')})`);
}

test('pickCard: the card most in view; between cards equally in view, the one nearest the middle', () => {
  const seenAs = (entries: [Size, number, number][]) => new Map(entries.map(([size, ratio, center]) => [size, { ratio, center }]));
  assert.equal(pickCard(seenAs([['slim', 1, 140], ['pro', 0.12, 330]])), 'slim', 'a phone: the snapped card, not the one peeking');
  assert.equal(pickCard(seenAs([['slim', 0.3, 40], ['pro', 0.9, 160]])), 'pro', 'mid-swipe: the one coming in');
  assert.equal(pickCard(seenAs([['slim', 1, 400], ['pro', 1, 8], ['max', 1, 416]])), 'pro', 'a desktop row: the middle one');
  assert.equal(pickCard(seenAs([['slim', 0.2, 0], ['pro', SHOW_AT - 0.01, 0]])), null, 'nothing mostly in view: no card');
  assert.equal(pickCard(seenAs([])), null);
});

test('only the card in view mounts the stage; the others show their renders; one stage, moved, never two', async () => {
  const l = lineup();
  assert.equal(l.seen.loads, 0, 'nothing loads at first paint');
  assert.equal(l.control.active, null);
  const watching = FakeIO.all.find((o) => !o.options.rootMargin)!;
  assert.deepEqual([...watching.targets], l.spots.map((s) => s.el), 'every card is watched');
  assert.deepEqual(watching.options.threshold, [0, 0.25, 0.5, 0.75, 1], 'at quarter steps, so half in view is seen');
  assert.deepEqual([...FakeIO.all.find((o) => o.options.rootMargin)!.targets], [l.section], 'the section is watched for coming near');

  l.near();
  await settle();
  assert.equal(l.seen.loads, 1, 'the 3D loads once the lineup is near and the browser is idle');
  assert.deepEqual(l.holder(), [], 'loaded, but no card is in view yet: every card shows its render');
  oneAtMost(l, 'near');

  // A phone: the Slim card snapped in view, Pro peeking at the edge.
  l.see({ slim: 1, pro: 0.12 });
  await settle();
  assert.equal(l.control.active, 'slim');
  assert.deepEqual(l.holder(), ['slim'], 'the stage is in the Slim card');
  assert.deepEqual(l.seen.calls.slice(0, 1), ['mount:slim:front:gold'], 'mounted at the Slim width, from the front, in the card finish');
  assert.equal(l.stageNode.dataset.cuffState, 'live');
  oneAtMost(l, 'Slim in view');

  // Swipe to Pro: the same stage moves and takes Pro's width; Slim is back to its render.
  l.see({ slim: 0.3, pro: 0.9 });
  await settle();
  assert.equal(l.control.active, 'pro');
  assert.deepEqual(l.holder(), ['pro']);
  assert.ok(l.seen.calls.includes('setSize:pro'), `Pro's width (${l.seen.calls.join(' ')})`);
  assert.ok(l.stageNode.dataset.lineupSettling !== undefined, 'hidden while it draws its first frame at the new width');
  l.frame();
  assert.equal(l.stageNode.dataset.lineupSettling, undefined, 'then shown');
  oneAtMost(l, 'Pro in view');

  l.see({ pro: 0.2, max: 1 }, { at: { pro: -260, max: 76 } });
  await settle();
  assert.deepEqual(l.holder(), ['max']);
  assert.ok(l.seen.calls.includes('setSize:max'));
  assert.equal(l.seen.mounts, 1, 'one stage for the lineup, moved from card to card');
  oneAtMost(l, 'Max in view');

  // Out of view and back: nothing new mounts.
  l.see({ max: 0 });
  await settle();
  assert.deepEqual(l.holder(), ['max'], 'it stays where it was until another card is in view');

  l.control.dispose();
  await settle();
  assert.deepEqual(l.holder(), [], 'disposed: the stage leaves the page');
  assert.equal(stagesLive(), 0);
  assert.equal(l.seen.mounted, 0);
  assert.ok(FakeIO.all.every((o) => o.targets.size === 0), 'the observers stop');
});

test('a desktop row, all three in full view: the stage goes to the middle card', async () => {
  const l = lineup();
  l.near();
  l.see({ slim: 1, pro: 1, max: 1 }, { at: { slim: 40, pro: 528, max: 1016 }, width: 384, view: 1440 });
  await settle();
  assert.deepEqual(l.holder(), ['pro']);
  oneAtMost(l, 'desktop');
  l.control.dispose();
});

test('mid-scroll the cards keep their renders; the live Cuff comes to the card in view once the scroll rests', async () => {
  // Mounting or moving the live Cuff is a long task on a phone, so it waits for the page (or the row) to stop
  // scrolling (src/lib/scroll-rest.ts; Task 12). A card passed by before the rest never gets it.
  const waiting: (() => void)[] = [];
  const rest = () => waiting.splice(0).forEach((fn) => fn());
  const l = lineup({ rest: (fn) => void waiting.push(fn) });
  l.near();
  await settle();
  l.see({ slim: 1, pro: 0.12 });
  await settle();
  assert.deepEqual(l.holder(), [], 'in view mid-scroll: the render stays');
  assert.equal(l.seen.mounts, 0);
  l.see({ slim: 0.3, pro: 0.9 });
  rest();
  await settle();
  assert.deepEqual(l.holder(), ['pro'], 'at the rest, the card in view then, not the one passed by');
  assert.deepEqual(l.seen.calls.slice(0, 1), ['mount:pro:front:gold']);
  l.see({ pro: 0.3, max: 0.9 });
  await settle();
  assert.deepEqual(l.holder(), ['pro'], 'swiping on: it stays put until the row rests');
  rest();
  await settle();
  assert.deepEqual(l.holder(), ['max']);
  oneAtMost(l, 'after the rests');
  l.control.dispose();
});

test('Reduce Motion, no WebGL or a slow phone: every card keeps its render and no 3D loads', async () => {
  for (const [name, over] of [
    ['reduce motion', { reducedMotion: () => true }],
    ['no WebGL', { webgl: () => false }],
    ['low power', { lowPower: () => true }],
  ] as const) {
    FakeIO.all = [];
    const l = lineup(over);
    l.near();
    l.see({ slim: 1, pro: 0.2 });
    await settle();
    assert.equal(l.seen.loads, 0, `${name}: three.js is never downloaded`);
    assert.deepEqual(l.holder(), [], `${name}: no card holds a stage`);
    assert.equal(l.control.mode, 'image', name);
    l.control.dispose();
  }
});

test('a failed download keeps the renders', async () => {
  const l = lineup({ loadStage: () => Promise.reject(new Error('offline')) });
  l.near();
  l.see({ slim: 1 });
  await settle();
  assert.deepEqual(l.holder(), []);
  assert.equal(l.control.mode, 'image');
  l.control.dispose();
});

test('the dish below takes the renderer, and the card in view takes it back: one live renderer throughout', async () => {
  const l = lineup();
  l.near();
  l.see({ slim: 0.3, pro: 1 });
  await settle();
  assert.deepEqual(l.holder(), ['pro']);
  assert.equal(l.stageNode.dataset.cuffState, 'live');

  // The charging dish under the cards (a CuffStage) comes into view and mounts: the card goes back to its render.
  const dish = fakeNode('dish');
  let watch: ((s: { near: boolean; visible: boolean }) => void) | null = null;
  const dishDeps: ClientDeps = {
    reducedMotion: () => false,
    webgl: () => true,
    lowPower: () => false,
    observe(_el, cb) {
      watch = cb;
      return () => (watch = null);
    },
    idle: (fn) => fn(),
    rest: (fn) => fn(),
    loadStage: async () => ({ mountCuff: (e, o) => mountCuff(e, o, l.gpu) }),
    showStill() {},
  };
  const dishControl = startCuffStage(asEl(dish), { finish: 'gold', size: 'pro', view: 'charging', turn: true }, dishDeps);
  watch!({ near: true, visible: true });
  await settle();
  assert.equal(dish.dataset.cuffState, 'live', 'the dish is live');
  assert.equal(l.stageNode.dataset.cuffState, 'still', 'the card is back to its render');
  oneAtMost(l, 'the dish in view');

  // Scrolling away from the card does not wake it.
  l.see({ pro: 0.4 });
  await settle();
  assert.equal(l.stageNode.dataset.cuffState, 'still');

  // Scrolling back to the card: it wakes, and the dish goes back to its still.
  l.see({ pro: 0.8 });
  await settle();
  assert.equal(l.stageNode.dataset.cuffState, 'live', 'the card in view is live again');
  assert.equal(dish.dataset.cuffState, 'still');
  assert.equal(l.seen.mounts, 1, 'woken, not mounted again');
  oneAtMost(l, 'back to the card');

  dishControl.dispose();
  l.control.dispose();
  await settle();
  assert.equal(stagesLive(), 0);
});

// ---------------------------------------------------------------------------------------------------------------
// 4. The component's code: motion, the live stage's place, the 4:5 frames
// ---------------------------------------------------------------------------------------------------------------
const component = read('src/components/home/CuffLineup.astro');
const scripts = [...component.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]!).join('\n');
const styles = [...component.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]!).join('\n');

test('the script: the stage moves through startLineup, the 3D only through import(), motion through home-motion.ts', () => {
  assert.match(scripts, /\bstartLineup\(/);
  assert.match(scripts, /import\(\s*['"]@\/lib\/cuff3d\/stage['"]\s*\)/, 'the stage loads with a dynamic import');
  // The motion kit brings gsap, ScrollTrigger and lenis: it loads after first paint, never in the first-load JavaScript
  // (scripts/check-bundle.mjs; tests/cuff3d.test.ts checks the built page's budget).
  assert.match(scripts, /import\(\s*['"]@\/lib\/home-motion['"]\s*\)[\s\S]*?\breveal\(/, 'the words fade and rise through reveal');
  assert.doesNotMatch(scripts, /^\s*import\b[^;(]*from\s*['"](?:@\/lib\/home-motion|gsap|lenis)[^'"]*['"]/m, 'no static import of the motion kit');
  assert.match(scripts, /if \(!prefersReducedMotion\(\)\)/, 'Reduce Motion is checked before any motion loads');
  assert.doesNotMatch(scripts, /\bfrom\s*['"]@\/lib\/pricing['"]/, 'prices reach the page through the HTML, never a browser script');
  assert.match(scripts, /\brailFocus\(/, 'the row is a tab stop only while it scrolls');
});

test('the row of cards: a tab stop while it scrolls sideways (a phone), none once all three fit (desktop)', () => {
  // The HTML starts focusable, so a keyboard can scroll the phone row with no JavaScript.
  const [rail] = html.match(/<div\b[^>]*\bclass="[^"]*\blineup-rail\b[^"]*"[^>]*>/) ?? [];
  assert.ok(rail, 'the row');
  assert.equal(attr(rail, 'tabindex'), '0');
  assert.equal(attr(rail, 'aria-label'), 'Cuff widths');

  const attrs = new Map<string, string>([['tabindex', '0']]);
  const el = {
    scrollWidth: 1100,
    clientWidth: 390,
    setAttribute: (k: string, v: string) => void attrs.set(k, v),
    removeAttribute: (k: string) => void attrs.delete(k),
  };
  let onResize = () => {};
  let watching = true;
  const stop = railFocus(el, (fn) => {
    onResize = fn;
    return () => (watching = false);
  });
  assert.equal(attrs.get('tabindex'), '0', 'a phone: the row scrolls, so it takes focus');
  Object.assign(el, { scrollWidth: 1200, clientWidth: 1200 });
  onResize();
  assert.equal(attrs.has('tabindex'), false, 'desktop: all three fit, no extra tab stop');
  Object.assign(el, { scrollWidth: 1000, clientWidth: 600 });
  onResize();
  assert.equal(attrs.get('tabindex'), '0', 'narrowed again: focusable again');
  stop();
  assert.equal(watching, false, 'stop ends the watch');
});

test('the styles: transitions and animations move transform and opacity only, and every Cuff picture is 4:5', () => {
  for (const m of styles.matchAll(/\btransition(?:-property)?\s*:\s*([^;]+);/g)) {
    const props = m[1]!.split(',').map((p) => p.trim().split(/\s+/)[0]);
    for (const p of props) assert.ok(['opacity', 'transform', 'none'].includes(p!), `transition on ${p}: transform and opacity only`);
  }
  assert.doesNotMatch(styles, /@keyframes|\banimation\s*:/, 'no CSS animation of its own');
  assert.doesNotMatch(styles, /box-shadow|drop-shadow|gradient|backdrop-filter|filter\s*:\s*blur/i);
  assert.match(styles, /aspect-ratio:\s*4\s*\/\s*5/, 'the dish and the live stage sit in 4:5 frames, like the renders');
  // The render hides only while the live Cuff in its card is drawing.
  for (const rule of styles.matchAll(/([^{}]+)\{([^}]*)\}/g)) {
    if (/\bimg\b/.test(rule[1]!) && /opacity\s*:\s*0\b/.test(rule[2]!)) {
      assert.match(rule[1]!, /data-cuff-state="live"/, `a render is hidden only under the live stage: ${rule[1]!.trim()}`);
    }
  }
});

// ---------------------------------------------------------------------------------------------------------------
// 5. The built page (only a build newer than every source)
// ---------------------------------------------------------------------------------------------------------------
const built = `${root}dist/index.html`;
const newest = (dir: string): number =>
  Math.max(
    ...readdirSync(dir, { recursive: true, withFileTypes: true })
      .filter((e) => e.isFile())
      .map((e) => statSync(`${e.parentPath}/${e.name}`).mtimeMs),
  );
const fresh = existsSync(built) && statSync(built).mtimeMs >= newest(`${root}src`);

test('built: the lineup is on the home page, labelled, with its three cards and the dish', { skip: !fresh && 'no build newer than the sources (run npm run build)' }, () => {
  const page = readFileSync(built, 'utf8');
  const start = page.search(/<[a-z]+[^>]*\sdata-home="CuffLineup"/);
  assert.ok(start >= 0, 'the lineup is on the built home page');
  const next = page.slice(start + 1).search(/<[a-z]+[^>]*\sdata-home="/);
  const section = page.slice(start, next < 0 ? undefined : start + 1 + next);
  assert.ok(textOf(section).includes(LABEL));
  assert.equal(cardsOf(section).length, 3);
  assert.match(section, /<healm-cuff-stage\b[^>]*\sdata-view="charging"/);
  assert.deepEqual(checkFuture(section), []);
  assert.deepEqual(findPrices(textOf(section)), []);
});
