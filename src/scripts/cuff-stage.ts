/**
 * <healm-cuff-stage>: a spot for the 3D Cuff (src/components/home/CuffStage.astro). The still image is in the HTML;
 * this small script (no three.js) decides when and whether to load the live Cuff (src/lib/cuff3d/client.ts) and loads
 * it with a dynamic import, so three.js is never part of the page's first-load JavaScript (scripts/check-bundle.mjs).
 *
 * Sections drive it through the element, with or without the 3D:
 *   const cuff = document.querySelector('healm-cuff-stage');
 *   cuff.setFinish('black');            // swaps the still now, and the live Cuff once it is there
 *   const live = await cuff.ready;      // the CuffHandle, or null where the still stays
 */
import { startCuffStage, type ClientDeps, type StageControl } from '@/lib/cuff3d/client';
import {
  isFinish,
  isSize,
  isView,
  type CuffPart,
  type DisplayMode,
  type Finish,
  type Size,
  type StillKey,
  type View,
} from '@/lib/cuff3d/options';
import type { CuffHandle } from '@/lib/cuff3d/stage';
// One WebGL probe and one low-power rule per page, shared with the scroll stories (src/lib/scroll-story.ts).
import { hasWebGL, lowPower } from '@/lib/cuff3d/device';
import { prefersReducedMotion } from '@/lib/motion';
import { whenScrollRests } from '@/lib/scroll-rest';

interface StillSet {
  avif: string;
  webp: string;
  src: string;
}

function browserDeps(el: HTMLElement): ClientDeps {
  return {
    reducedMotion: prefersReducedMotion,
    webgl: hasWebGL,
    lowPower,
    observe(target, onChange) {
      const seen = { near: false, visible: false };
      // Near: within about a screen. Visible: a fifth of it on screen.
      const near = new IntersectionObserver((entries) => {
        seen.near = entries.some((e) => e.isIntersecting);
        onChange({ ...seen });
      }, { rootMargin: '100% 0px' });
      const visible = new IntersectionObserver((entries) => {
        seen.visible = entries.some((e) => e.isIntersecting && e.intersectionRatio >= 0.2);
        onChange({ ...seen });
      }, { threshold: [0, 0.2, 0.6] });
      near.observe(target);
      visible.observe(target);
      return () => {
        near.disconnect();
        visible.disconnect();
      };
    },
    idle(fn) {
      const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number };
      if (w.requestIdleCallback) w.requestIdleCallback(fn, { timeout: 1500 });
      else setTimeout(fn, 200);
    },
    rest: whenScrollRests,
    loadStage: () => import('@/lib/cuff3d/stage'),
    showStill(key: StillKey) {
      let stills: Record<string, StillSet>;
      try {
        stills = JSON.parse(el.dataset.stills ?? '{}');
      } catch {
        return;
      }
      const set = stills[key];
      const img = el.querySelector<HTMLImageElement>('img[data-cuff-still]');
      if (!set || !img || img.dataset.key === key) return;
      el.querySelector('source[data-cuff-avif]')?.setAttribute('srcset', set.avif);
      el.querySelector('source[data-cuff-webp]')?.setAttribute('srcset', set.webp);
      img.src = set.src;
      img.dataset.key = key;
    },
  };
}

class HealmCuffStage extends HTMLElement {
  private control: StageControl | null = null;

  connectedCallback() {
    if (this.control) return;
    const d = this.dataset;
    this.control = startCuffStage(
      this,
      {
        finish: isFinish(d.finish) ? d.finish : 'gold',
        size: isSize(d.size) ? d.size : 'pro',
        view: isView(d.view) ? d.view : 'front',
        turn: d.turn !== 'false',
      },
      browserDeps(this),
    );
    // A stage that starts opened (<CuffStage open />): the live Cuff mounts opened, like its still.
    const open = Number(d.open);
    if (open > 0) this.control.open(open);
  }

  disconnectedCallback() {
    // A pin (ScrollTrigger's spacer) moves the stage: out of the page and straight back in, in the same task. Wait a
    // microtask so a moved stage keeps its live Cuff, and only a stage that stays out is disposed.
    queueMicrotask(() => {
      if (this.isConnected) return;
      this.control?.dispose();
      this.control = null;
    });
  }

  /** The live Cuff once it is mounted, or null where this spot keeps its still. */
  get ready(): Promise<CuffHandle | null> {
    return this.control?.ready ?? Promise.resolve(null);
  }

  setFinish(finish: Finish) {
    this.dataset.finish = finish;
    this.control?.setFinish(finish);
  }
  setSize(size: Size) {
    this.dataset.size = size;
    this.control?.setSize(size);
  }
  setView(view: View) {
    this.dataset.view = view;
    this.control?.setView(view);
  }
  open(t: number) {
    this.control?.open(t);
  }
  highlight(parts: readonly CuffPart[] | null) {
    this.control?.highlight(parts);
  }
  setDisplay(mode: DisplayMode) {
    this.control?.setDisplay(mode);
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'healm-cuff-stage': HealmCuffStage;
  }
}

if (!customElements.get('healm-cuff-stage')) customElements.define('healm-cuff-stage', HealmCuffStage);

export type { HealmCuffStage };
