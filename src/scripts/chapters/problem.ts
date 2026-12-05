/**
 * The problem numbers count up once, together, when half the grid is on screen: 1.2 s on the app's reveal curve,
 * landing exactly on the sourced value (countFrame). The count runs on a FrameLoop, so it waits off screen and in
 * hidden tabs. Screen readers always get the final value (an sr-only copy); the digits here are aria-hidden.
 * Under Reduce Motion nothing runs and the final values stand.
 */
import { FrameLoop, prefersReducedMotion, reveal } from '@/lib/motion';
import { countFrame } from '@/lib/v3';

const DURATION = 1.2;

function setup() {
  const grid = document.querySelector<HTMLElement>('[data-problem-stats]');
  if (!grid || prefersReducedMotion()) return;
  const counters = Array.from(grid.querySelectorAll<HTMLElement>('[data-count]')).map((el) => {
    const decimals = Number(el.dataset.decimals ?? 0);
    const fmt = new Intl.NumberFormat('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
    const target = Number(el.dataset.target);
    const show = (v: number) => (el.textContent = `${el.dataset.prefix ?? ''}${fmt.format(v)}${el.dataset.suffix ?? ''}`);
    return { target, decimals, show };
  });
  counters.forEach((c) => c.show(0));

  const loop = new FrameLoop(grid, (time) => {
    const t = Math.min(time / DURATION, 1);
    counters.forEach((c) => c.show(countFrame(c.target, c.decimals, reveal(t))));
    return t < 1;
  });
  // Half the grid on screen, or (on a phone, where the grid is taller than the screen) 40% of the screen filled.
  const io = new IntersectionObserver((entries) => {
    if (entries.some((e) => e.intersectionRatio >= 0.5 || e.intersectionRect.height >= window.innerHeight * 0.4)) {
      io.disconnect();
      loop.start();
    }
  }, { threshold: [0, 0.1, 0.2, 0.3, 0.4, 0.5] });
  io.observe(grid);
}

setup();
