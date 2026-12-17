/**
 * What a Cuff spot on the page does before and around the 3D (homepage v4, Task 3): show the still at once, and only
 * when the spot is near the view and the browser is idle decide whether to download the 3D at all
 * (shouldAnimate: no WebGL, a low-power phone or a failed download keep the still), then mount the live Cuff once the
 * spot is in view and the scroll has rested (Task 12: taking the renderer mid-scroll drops frames on a phone).
 * Mounting wakes this spot and puts any other to sleep (src/lib/cuff3d/stage.ts).
 *
 * The browser's pieces (IntersectionObserver, requestIdleCallback, the WebGL probe, the dynamic import) come in as
 * `deps`, from the custom element src/scripts/cuff-stage.ts, so tests/cuff3d.test.ts can drive it without a browser.
 * Nothing here imports three.js: the stage arrives only through deps.loadStage().
 */
import type { CuffHandle, StageOptions } from './stage.ts';
import {
  OPEN_STILL_AT,
  shouldAnimate,
  stillFor,
  type CuffPart,
  type DisplayMode,
  type Finish,
  type Size,
  type StageMode,
  type StillKey,
  type View,
} from './options.ts';

export interface ClientDeps {
  reducedMotion(): boolean;
  /** Whether WebGL works here. Asked only once the spot is near, never at first paint. */
  webgl(): boolean;
  /** Save-Data, two cores or less, or under 2 GB of memory: keep the still. */
  lowPower(): boolean;
  /** Reports when the spot is near the view (about a screen away) and when it is visible. Returns a stop function. */
  observe(el: HTMLElement, onChange: (seen: { near: boolean; visible: boolean }) => void): () => void;
  idle(fn: () => void): void;
  /**
   * Runs `fn` once the page has stopped scrolling (src/lib/scroll-rest.ts). Taking the renderer is a long task on a
   * phone, so a spot that comes into view mid-scroll shows its still until the scroll rests (Task 12).
   */
  rest(fn: () => void): void;
  loadStage(): Promise<{ mountCuff(el: HTMLElement, options: StageOptions): Promise<CuffHandle> }>;
  /** Shows the still for this key (the pickers work without the 3D too). */
  showStill(key: StillKey): void;
}

export interface StageControl {
  /** 'pending' until the spot has come near and the browser has had a quiet moment. */
  readonly mode: StageMode | 'pending';
  /** The live Cuff once mounted; null when this spot keeps its still. */
  readonly ready: Promise<CuffHandle | null>;
  setFinish(finish: Finish): void;
  setSize(size: Size): void;
  setView(view: View): void;
  open(t: number): void;
  highlight(parts: readonly CuffPart[] | null): void;
  setDisplay(mode: DisplayMode): void;
  dispose(): void;
}

export function startCuffStage(el: HTMLElement, options: StageOptions, deps: ClientDeps): StageControl {
  const state = { ...options };
  let opened = 0;
  /** Whether the still shown is the opened one: it changes only when open(t) crosses OPEN_STILL_AT. */
  let stillOpen = false;
  let lit: readonly CuffPart[] | null = null;
  let display: DisplayMode = 'off';

  let mode: StageMode | 'pending' = 'pending';
  let decided = false;
  let visible = false;
  let disposed = false;
  let stage: Awaited<ReturnType<ClientDeps['loadStage']>> | null = null;
  let handle: CuffHandle | null = null;
  let mounting = false;
  let resolveReady: (h: CuffHandle | null) => void = () => {};
  let stop: () => void = () => {};
  const ready = new Promise<CuffHandle | null>((r) => (resolveReady = r));

  el.dataset.cuffState = 'still';
  el.dataset.cuffMode = mode;

  const keepStill = () => {
    mode = 'image';
    el.dataset.cuffMode = mode;
    el.dataset.cuffState = 'still';
    stop();
    resolveReady(null);
  };

  const mount = () => {
    if (!stage || handle || mounting || disposed) return;
    mounting = true;
    stage
      .mountCuff(el, { ...state })
      .then((h) => {
        if (disposed) {
          h.dispose();
          return;
        }
        handle = h;
        if (opened) h.open(opened);
        if (lit) h.highlight(lit);
        if (display !== 'off') h.setDisplay(display);
        resolveReady(h);
      })
      .catch(keepStill);
  };

  const decide = () => {
    if (decided || disposed) return;
    decided = true;
    mode = shouldAnimate(deps.reducedMotion(), !deps.lowPower() && deps.webgl());
    el.dataset.cuffMode = mode;
    if (mode === 'image') {
      keepStill();
      return;
    }
    deps
      .loadStage()
      .then((m) => {
        stage = m;
        if (visible) deps.rest(take);
      })
      .catch(keepStill);
  };

  /** Once the scroll rests, a spot still in view mounts its live Cuff, or wakes it, taking the page's renderer. */
  const take = () => {
    if (!visible || disposed) return;
    if (!handle) mount();
    else if (handle.state === 'asleep') void handle.wake();
  };

  stop = deps.observe(el, (seen) => {
    visible = seen.visible;
    if ((seen.near || seen.visible) && !decided) deps.idle(decide);
    if (visible) deps.rest(take);
  });

  // The still matches the Cuff: its finish, size and view, and opened or not (the inside story, Task 5), so it is
  // right before the 3D arrives, with no WebGL, and whenever this stage sleeps.
  const still = () => deps.showStill(stillFor(state.finish, state.size, state.view, opened));

  return {
    get mode() {
      return mode;
    },
    ready,
    setFinish(finish) {
      state.finish = finish;
      still();
      handle?.setFinish(finish);
    },
    setSize(size) {
      state.size = size;
      still();
      handle?.setSize(size);
    },
    setView(view) {
      state.view = view;
      still();
      handle?.setView(view);
    },
    open(t) {
      opened = t;
      // Scroll-driven, so called on every frame of a scroll: swap the still only when it crosses the halfway mark.
      const isOpen = t >= OPEN_STILL_AT;
      if (isOpen !== stillOpen) {
        stillOpen = isOpen;
        still();
      }
      handle?.open(t);
    },
    highlight(parts) {
      lit = parts;
      handle?.highlight(parts);
    },
    setDisplay(m) {
      display = m;
      handle?.setDisplay(m);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      stop();
      handle?.dispose();
      handle = null;
      resolveReady(null);
    },
  };
}
