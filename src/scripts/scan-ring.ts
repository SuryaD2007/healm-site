/**
 * <healm-scan-ring>: the skin scan's ring from the app, drawn in SVG.
 *
 * Geometry and timing follow Healm/Features/Skin/Scan/SkinScanView.swift (SkinRingView) and
 * Healm/Core/Scan/ScanEngine.swift (ScanRing, ScanPacing, ScanTickPacer), through src/styles/tokens.css and
 * src/lib/scan.ts: 60 ticks 6 degrees apart from the top, clockwise; a tick 12 long and 3 wide, 1.3x long
 * once filled; a glow capsule 2.5x wide and 1.6x long at 35% for 0.45 s, then fading on the reveal curve;
 * the fill on the tickFill spring. Ticks someone fills join a queue that shows at most 15 a second (a burst
 * of 3 after a wait), in the order they were filled. The ring is done at 85% (51 ticks), never in under
 * 4 seconds from its first tick, and the rest stay empty, as in the app. Then one pulse to 1.06.
 * Under Reduce Motion it is a plain progress stroke, full at completion, and nothing moves.
 *
 * Attributes
 *   autoplay="visible"  play() once when it first comes on screen
 *   start-angle="200"   where play()'s turn starts, in degrees clockwise from the top
 *   quick               a small confirmation ring: fills the whole ring in under a second, then the check
 *   check               draw the app's checkmark when the ring completes
 *   label="..."         what VoiceOver reads (default "Scan ring"); decorative hides it instead
 *   decorative          hidden from assistive tech, because the page says the same thing in text
 *
 * Methods: queue(ticks), play(), reset(), setProgress(0...1), pulse(); for a ring that follows another clock,
 * showTicks(ticks) and pulseFrame(seconds). Read: filledCount, complete.
 * Events: "ringtick" (detail: tick index), "ringcomplete".
 */
import { FrameLoop, prefersReducedMotion, reveal, tokenNumber, tokenSpring } from '@/lib/motion';
import { RING, autoHeading, ticksFor } from '@/lib/scan';

const SVG = 'http://www.w3.org/2000/svg';

// The app's face circle is at most 300 points; everything is drawn in those units and scaled by CSS.
const FACE = 300;
const VIEW = 400; // room for the ring, the glow and the 1.06 pulse

type TickView = { at: number; glowAt: number; el: SVGRectElement; glow: SVGRectElement };

function parseHex(hex: string, fallback: [number, number, number]): [number, number, number] {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return fallback;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export class HealmScanRing extends HTMLElement {
  private filled: boolean[] = [];
  private views: TickView[] = [];
  private svg?: SVGSVGElement;
  private progressArc?: SVGCircleElement;
  private check?: SVGPathElement;
  private loop?: FrameLoop;
  private reduced = false;
  private pending: number[] = [];
  private budget = 0;
  private lastFrame = -1;
  private firstAt = -1;
  private completeAt = -1;
  private pulseAt = -1;
  private checkAt = -1;
  private playAt = -1;
  private played = false;
  private driven = false;
  private observer?: IntersectionObserver;

  // Tokens, read once on connect.
  private count: number = RING.ticks;
  private perSecond: number = RING.ticksPerSecond;
  private burst: number = RING.burst;
  private share: number = RING.completeShare;
  private minSeconds: number = RING.minimumSeconds;
  private gap = 16;
  private len = 12;
  private width = 3;
  private filledLen = 1.3;
  private glowW = 2.5;
  private glowL = 1.6;
  private glowOpacity = 0.35;
  private glowHold = 0.45;
  private pulseScale = 1.06;
  private fill = tokenSpring('--spring-tick-fill', [0.28, 0.72]);
  private mint: [number, number, number] = [143, 227, 207];

  connectedCallback() {
    if (this.svg) return;
    this.reduced = prefersReducedMotion();
    this.count = tokenNumber('--ring-ticks', RING.ticks);
    this.perSecond = tokenNumber('--ring-ticks-per-second', RING.ticksPerSecond);
    this.burst = tokenNumber('--ring-burst', RING.burst);
    this.share = tokenNumber('--ring-complete-share', RING.completeShare);
    this.minSeconds = tokenNumber('--ring-min-seconds', RING.minimumSeconds);
    if (this.hasAttribute('quick')) {
      // A confirmation, not a scan: the whole ring in well under a second.
      this.perSecond = 90;
      this.burst = 6;
      this.share = 1;
      this.minSeconds = 0;
    }
    this.gap = tokenNumber('--ring-gap', 16);
    this.len = tokenNumber('--ring-tick-length', 12);
    this.width = tokenNumber('--ring-tick-width', 3);
    if (this.hasAttribute('quick')) {
      // Drawn about a quarter of the hero's size, so its ticks are drawn bolder to stay crisp.
      this.len *= 1.6;
      this.width *= 2;
    }
    this.filledLen = tokenNumber('--ring-tick-filled-length', 1.3);
    this.glowW = tokenNumber('--ring-glow-width', 2.5);
    this.glowL = tokenNumber('--ring-glow-length', 1.6);
    this.glowOpacity = tokenNumber('--ring-glow-opacity', 0.35);
    this.glowHold = tokenNumber('--dur-tick-glow', 450) / 1000;
    this.pulseScale = tokenNumber('--ring-pulse-scale', 1.06);
    this.fill = tokenSpring('--spring-tick-fill', [0.28, 0.72]);
    this.mint = parseHex(getComputedStyle(document.documentElement).getPropertyValue('--scan-tick-filled'), this.mint);
    this.filled = new Array(this.count).fill(false);

    if (this.hasAttribute('decorative')) {
      this.setAttribute('aria-hidden', 'true');
    } else {
      this.setAttribute('role', 'img');
      this.setAttribute('aria-label', this.getAttribute('label') ?? 'Scan ring');
    }

    this.build();
    this.loop = new FrameLoop(this, (t) => this.frame(t));

    if (this.getAttribute('autoplay') === 'visible') {
      this.observer = new IntersectionObserver((entries) => {
        if (entries.some((e) => e.isIntersecting) && !this.played) this.play();
      }, { threshold: 0.35 });
      this.observer.observe(this);
    }
  }

  disconnectedCallback() {
    this.loop?.destroy();
    this.observer?.disconnect();
  }

  /** The ticks shown so far. */
  get filledCount() {
    return this.filled.filter(Boolean).length;
  }

  /** The ticks that complete this ring: 51 of 60 for a scan. */
  get completeCount() {
    return Math.ceil(this.count * this.share);
  }

  get complete() {
    return this.completeAt >= 0;
  }

  private get radius() {
    return FACE / 2 + this.gap;
  }

  private build() {
    const svg = document.createElementNS(SVG, 'svg');
    svg.setAttribute('viewBox', `${-VIEW / 2} ${-VIEW / 2} ${VIEW} ${VIEW}`);
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    svg.classList.add('ring-svg');

    const R = this.radius;
    if (this.reduced) {
      // SkinRingView under Reduce Motion: a track and a trimmed stroke, twice the tick width.
      const track = document.createElementNS(SVG, 'circle');
      track.setAttribute('r', String(R));
      track.setAttribute('fill', 'none');
      track.setAttribute('stroke', 'var(--scan-tick)');
      track.setAttribute('stroke-width', String(this.width * 2));
      const arc = document.createElementNS(SVG, 'circle');
      arc.setAttribute('r', String(R));
      arc.setAttribute('fill', 'none');
      arc.setAttribute('stroke', 'var(--scan-tick-filled)');
      arc.setAttribute('stroke-width', String(this.width * 2));
      arc.setAttribute('stroke-linecap', 'round');
      arc.setAttribute('pathLength', '1');
      arc.setAttribute('stroke-dasharray', '0 1');
      arc.setAttribute('transform', 'rotate(-90)');
      svg.append(track, arc);
      this.progressArc = arc;
    } else {
      for (let i = 0; i < this.count; i++) {
        const g = document.createElementNS(SVG, 'g');
        g.setAttribute('transform', `rotate(${(i * 360) / this.count})`);
        const glow = document.createElementNS(SVG, 'rect');
        const gw = this.width * this.glowW, gl = this.len * this.glowL;
        glow.setAttribute('x', String(-gw / 2));
        glow.setAttribute('y', String(-R - gl / 2));
        glow.setAttribute('width', String(gw));
        glow.setAttribute('height', String(gl));
        glow.setAttribute('rx', String(gw / 2));
        glow.setAttribute('fill', 'var(--scan-tick-filled)');
        glow.setAttribute('opacity', '0');
        const tick = document.createElementNS(SVG, 'rect');
        tick.setAttribute('x', String(-this.width / 2));
        tick.setAttribute('width', String(this.width));
        tick.setAttribute('rx', String(this.width / 2));
        g.append(glow, tick);
        svg.append(g);
        this.views.push({ at: -1, glowAt: -1, el: tick, glow });
        this.drawTick(i, 0);
      }
    }

    if (this.hasAttribute('check')) {
      // SkinCheckmark: one stroke, 0.32 of the face.
      const size = FACE * 0.32;
      const x0 = -size / 2, y0 = -size / 2;
      const p = document.createElementNS(SVG, 'path');
      p.setAttribute('d', `M ${x0} ${y0 + size * 0.55} L ${x0 + size * 0.38} ${y0 + size * 0.88} L ${x0 + size} ${y0 + size * 0.12}`);
      p.setAttribute('fill', 'none');
      p.setAttribute('stroke', 'var(--scan-tick-filled)');
      p.setAttribute('stroke-width', String(this.width * 2));
      p.setAttribute('stroke-linecap', 'round');
      p.setAttribute('stroke-linejoin', 'round');
      p.setAttribute('pathLength', '1');
      p.setAttribute('stroke-dasharray', '0 1');
      svg.append(p);
      this.check = p;
    }

    this.svg = svg;
    this.append(svg);
  }

  /** Draws one tick at the loop's time: its length and color on the fill spring, and its glow. */
  private drawTick(i: number, time: number): boolean {
    const v = this.views[i];
    if (!v) return false;
    const on = this.filled[i];
    const s = on ? this.fill.value(time - v.at) : 0;
    const h = this.len * (1 + (this.filledLen - 1) * s);
    v.el.setAttribute('height', h.toFixed(2));
    v.el.setAttribute('y', (-this.radius - h / 2).toFixed(2));
    const c = Math.min(Math.max(s, 0), 1);
    const [r, g, b] = this.mint;
    const mix = (from: number, to: number) => Math.round(from + (to - from) * c);
    v.el.setAttribute('fill', `rgb(${mix(255, r)} ${mix(255, g)} ${mix(255, b)} / ${(0.24 + 0.76 * c).toFixed(3)})`);

    let glow = 0;
    if (v.glowAt >= 0) {
      const since = time - v.glowAt;
      glow = since < this.glowHold ? this.glowOpacity : this.glowOpacity * (1 - reveal((since - this.glowHold) / this.glowHold));
      if (since > this.glowHold * 2) v.glowAt = -1;
    }
    v.glow.setAttribute('opacity', glow.toFixed(3));
    return (on && time - v.at < this.fill.duration) || v.glowAt >= 0;
  }

  /**
   * ScanTickPacer.add: ticks someone filled, in the order they filled them. A finished scan takes no more,
   * as in the app, unless `evenIfComplete` (the Scan chapter's sweep, which fills the whole ring).
   */
  queue(ticks: number[], evenIfComplete = false) {
    if ((this.complete && !evenIfComplete) || !this.loop) return;
    let added = false;
    for (const t of ticks) {
      if (t >= 0 && t < this.count && !this.filled[t] && !this.pending.includes(t)) {
        this.pending.push(t);
        added = true;
      }
    }
    if (added) this.loop.start();
  }

  private show(i: number, time: number) {
    if (this.filled[i]) return;
    this.filled[i] = true;
    if (this.firstAt < 0) this.firstAt = time;
    const v = this.views[i];
    if (v) {
      v.at = time;
      v.glowAt = time;
    }
    if (this.progressArc) {
      this.progressArc.setAttribute('stroke-dasharray', `${Math.min(1, this.filledCount / this.completeCount).toFixed(4)} 1`);
    }
    this.dispatchEvent(new CustomEvent('ringtick', { detail: i }));
  }

  /** Turns once around by itself, like a head doing the scan, and fills behind it. */
  play() {
    this.played = true;
    this.reset();
    if (!this.loop) return;
    this.playAt = this.loop.time;
    this.loop.start();
  }

  reset() {
    this.pending = [];
    this.budget = this.burst;
    this.lastFrame = -1;
    this.firstAt = -1;
    this.completeAt = -1;
    this.pulseAt = -1;
    this.checkAt = -1;
    this.playAt = -1;
    this.style.transform = '';
    this.filled.fill(false);
    this.check?.setAttribute('stroke-dasharray', '0 1');
    this.progressArc?.setAttribute('stroke-dasharray', '0 1');
    this.views.forEach((v, i) => {
      v.at = -1;
      v.glowAt = -1;
      this.drawTick(i, 0);
    });
  }

  /** Fills ticks up to a share of the ring, clockwise from the top, each on its spring. For scroll. */
  setProgress(p: number) {
    if (!this.loop) return;
    const target = Math.round(Math.min(Math.max(p, 0), 1) * this.count);
    const time = this.loop.time;
    for (let i = 0; i < this.count; i++) {
      if (i < target && !this.filled[i]) this.show(i, time);
      if (i >= target && this.filled[i]) {
        this.filled[i] = false;
        if (this.views[i]) this.views[i].glowAt = -1;
      }
    }
    this.progressArc?.setAttribute('stroke-dasharray', `${Math.min(1, this.filledCount / this.completeCount).toFixed(4)} 1`);
    this.loop.start();
  }

  /**
   * For a ring driven by another clock (the Scan chapter's face video): exactly these ticks are filled, now.
   * New ones fill on their spring with their glow; others empty. No pacer and no completion of its own: the
   * caller's clock already keeps the app's pace and says when it pulses (pulseFrame).
   */
  showTicks(ticks: readonly number[]) {
    if (!this.loop) return;
    this.driven = true;
    this.pending = [];
    const want = new Set(ticks);
    const time = this.loop.time;
    let changed = false;
    for (let i = 0; i < this.count; i++) {
      if (want.has(i) && !this.filled[i]) {
        this.show(i, time);
        changed = true;
      } else if (!want.has(i) && this.filled[i]) {
        this.filled[i] = false;
        if (this.views[i]) this.views[i].glowAt = -1;
        changed = true;
      }
    }
    if (!changed) return;
    this.progressArc?.setAttribute('stroke-dasharray', `${Math.min(1, this.filledCount / this.count).toFixed(4)} 1`);
    this.loop.start();
  }

  /** The pulse at `since` seconds after it began (the driving clock's), or none for a negative `since`. */
  pulseFrame(since: number) {
    if (this.reduced) return;
    this.pulseAt = -1;
    this.style.transform = since >= 0 && since < 0.75 ? `scale(${this.pulseScaleAt(since).toFixed(4)})` : '';
  }

  private pulseScaleAt(since: number) {
    const amp = this.pulseScale - 1;
    const s = since < 0.25 ? amp * reveal(since / 0.5) : amp * reveal(0.5) * (1 - reveal((since - 0.25) / 0.5));
    return 1 + Math.max(s, 0);
  }

  /** HealmMotion.ringPulse: out to 1.06 on the reveal curve, back from 0.25 s. */
  pulse() {
    if (this.reduced || !this.loop) return;
    this.pulseAt = this.loop.time;
    this.loop.start();
  }

  private finish(time: number) {
    this.completeAt = time;
    this.pending = [];
    this.playAt = -1;
    this.dispatchEvent(new CustomEvent('ringcomplete'));
    if (this.reduced) {
      this.check?.setAttribute('stroke-dasharray', '1 0');
      return;
    }
    this.pulse();
    if (this.check) this.checkAt = time + 0.1;
  }

  private frame(time: number): boolean {
    let moving = false;
    const dt = this.lastFrame >= 0 ? Math.max(time - this.lastFrame, 0) : 1 / 60;
    this.lastFrame = time;

    // play(): a head turning once around; the quick ring turns five times as fast.
    if (this.playAt >= 0) {
      const speed = this.hasAttribute('quick') ? 5 : 1;
      const start = Number(this.getAttribute('start-angle') ?? 210);
      const h = autoHeading((time - this.playAt) * speed, start);
      if (h) this.queue(ticksFor(h));
      else {
        // The turn is over: a quick ring sweeps up anything it missed, a scan leaves its gaps.
        if (this.hasAttribute('quick')) this.queue([...Array(this.count).keys()]);
        this.playAt = -1;
      }
      moving = true;
    }

    // ScanTickPacer: the queue drains at 15 a second, with a burst of 3 after a wait.
    if (this.pending.length) {
      this.budget = Math.min(this.budget + this.perSecond * dt, this.burst);
      while (this.budget >= 1 && this.pending.length) {
        this.show(this.pending.shift()!, time);
        this.budget -= 1;
      }
      moving = true;
    } else {
      this.budget = Math.min(this.budget + this.perSecond * dt, this.burst);
    }

    // Done at 85%, and never in under 4 seconds from the first tick.
    if (!this.driven && this.completeAt < 0 && this.firstAt >= 0 && this.filledCount >= this.completeCount) {
      if (time - this.firstAt >= this.minSeconds) this.finish(time);
      else moving = true;
    }

    for (let i = 0; i < this.views.length; i++) if (this.drawTick(i, time)) moving = true;

    if (this.pulseAt >= 0) {
      const since = time - this.pulseAt;
      this.style.transform = `scale(${this.pulseScaleAt(since).toFixed(4)})`;
      if (since >= 0.75) {
        this.style.transform = '';
        this.pulseAt = -1;
      } else moving = true;
    }

    if (this.checkAt >= 0 && this.check) {
      const p = reveal(Math.max(time - this.checkAt, 0) / 0.45);
      this.check.setAttribute('stroke-dasharray', `${p.toFixed(3)} 1`);
      if (p >= 1) this.checkAt = -1;
      else moving = true;
    }

    return moving;
  }
}

if (!customElements.get('healm-scan-ring')) customElements.define('healm-scan-ring', HealmScanRing);
