// The home page's motion pass (src/lib/motion-pass.ts): after first paint the pass and its motion kit (gsap,
// ScrollTrigger) load lazily, so they stay out of the page's first-load JavaScript (scripts/check-bundle.mjs). Every
// [data-reveal] then fades and rises once as it comes into view, every [data-count] counts up, and each story's steps
// do the same once the story shows them without its pin. Under Reduce Motion nothing loads: the page is already whole,
// with every line and number in place.
import { afterPaint } from '@/lib/idle';
import { prefersReducedMotion } from '@/lib/motion';

if (!prefersReducedMotion()) {
  afterPaint(() => {
    void import('@/lib/motion-pass').then((pass) => pass.start()).catch(() => {});
  });
}
