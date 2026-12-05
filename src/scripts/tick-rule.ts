/**
 * <healm-tick-rule>: 60 ticks on wide screens, 30 on phones, filled by how far the rule has come up the screen:
 * none as it enters at the bottom, all once it reaches 35% from the top. Scroll answers it (no clock), and it only
 * listens while near the viewport. Under Reduce Motion every tick is filled at once.
 */
import { prefersReducedMotion } from '@/lib/motion';
import { ticksFilled } from '@/lib/v3';

class HealmTickRule extends HTMLElement {
  private ticks: HTMLElement[] = [];
  private filled = -1;
  private raf = 0;
  private near = false;
  private io?: IntersectionObserver;
  private onScroll = () => {
    if (this.near && !this.raf) this.raf = requestAnimationFrame(() => this.update());
  };

  connectedCallback() {
    const count = window.matchMedia('(min-width: 640px)').matches ? 60 : 30;
    this.replaceChildren(...Array.from({ length: count }, () => document.createElement('i')));
    this.ticks = Array.from(this.children) as HTMLElement[];
    if (prefersReducedMotion()) {
      this.render(count);
      return;
    }
    this.io = new IntersectionObserver((entries) => {
      this.near = entries.some((e) => e.isIntersecting);
      if (this.near) this.update();
    }, { rootMargin: '20% 0px' });
    this.io.observe(this);
    window.addEventListener('scroll', this.onScroll, { passive: true });
  }

  disconnectedCallback() {
    this.io?.disconnect();
    window.removeEventListener('scroll', this.onScroll);
    cancelAnimationFrame(this.raf);
  }

  private update() {
    this.raf = 0;
    const vh = window.innerHeight;
    const top = this.getBoundingClientRect().top;
    // 0 as the rule enters at the bottom of the screen, 1 by the time it is 35% from the top.
    this.render(ticksFilled((vh - top) / (vh * 0.65), this.ticks.length));
  }

  private render(n: number) {
    if (n === this.filled) return;
    this.filled = n;
    this.ticks.forEach((t, i) => t.classList.toggle('is-on', i < n));
  }
}

if (!customElements.get('healm-tick-rule')) customElements.define('healm-tick-rule', HealmTickRule);
