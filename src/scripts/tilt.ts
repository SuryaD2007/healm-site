/**
 * Phones that tilt a little with the scroll, on desktop only (the v3 brief): a chapter's phone leans back up to
 * 3 degrees as it comes up the screen, stands straight at the centre, and leans forward as it leaves. Scroll
 * answers it (no clock), only for phones near the screen. Not on touch screens, under 1024 px, or with Reduce
 * Motion. The scan sequence's phone and the day strip's phones move already, so they are left out.
 */
import { prefersReducedMotion } from '@/lib/motion';

const MAX_DEG = 3;

export function startTilt(selector = '.chapter-phone') {
  if (prefersReducedMotion() || !matchMedia('(hover: hover) and (pointer: fine) and (min-width: 1024px)').matches) return;
  const near = new Set<HTMLElement>();
  let raf = 0;
  const update = () => {
    raf = 0;
    const vh = window.innerHeight;
    near.forEach((el) => {
      const r = el.getBoundingClientRect();
      // -1 with its centre at the top edge of the screen, 0 at the centre, 1 at the bottom edge.
      const p = Math.max(-1, Math.min(1, (r.top + r.height / 2 - vh / 2) / (vh / 2)));
      el.style.transform = `perspective(1400px) rotateX(${(p * MAX_DEG).toFixed(2)}deg)`;
    });
  };
  const schedule = () => {
    if (!raf && near.size) raf = requestAnimationFrame(update);
  };
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => (e.isIntersecting ? near.add(e.target as HTMLElement) : near.delete(e.target as HTMLElement)));
    schedule();
  }, { rootMargin: '15% 0px' });
  document.querySelectorAll<HTMLElement>(selector).forEach((el) => io.observe(el));
  window.addEventListener('scroll', schedule, { passive: true });
}
