/**
 * The lifestyle strip's script (src/components/home/LifestyleStrip.astro, homepage v4 Task 17). The component loads it
 * with import() after first paint, so the strip costs the home page's first-load JavaScript one small call
 * (scripts/check-bundle.mjs keeps that under its budget). Nothing here scrolls the strip: it moves only when the reader
 * swipes or scrolls it.
 *
 *   - The strip is a tab stop only while it scrolls sideways (a phone), not once the grid fits (900 px and up).
 *   - Motion (src/lib/home-motion.ts, its own import()): the words and the photos in sight fade and rise once, and each
 *     image drifts inside its figure's frame with the scroll (parallax, 0.04). The figure is revealed and its image is
 *     moved, never both on one element. Nothing moves under Reduce Motion.
 */
import { railFocus } from '@/lib/cuff-lineup';
import { prefersReducedMotion } from '@/lib/motion';

for (const section of document.querySelectorAll<HTMLElement>('[data-strip]')) {
  const track = section.querySelector<HTMLElement>('[data-strip-track]');
  if (!track) continue;

  if (typeof ResizeObserver !== 'undefined') {
    railFocus(track, (fn) => {
      const ro = new ResizeObserver(fn);
      ro.observe(track);
      return () => ro.disconnect();
    });
  }

  if (!prefersReducedMotion()) {
    void import('@/lib/home-motion')
      .then(({ reveal, parallax }) => {
        const figures = [...track.querySelectorAll<HTMLElement>('[data-cuff-image]')];
        // Only the photos in the strip's own sight fade in: a fade runs on a FrameLoop, which waits while its element
        // is off screen, so a photo off to the side of the phone strip would sit blank until swiped to. The rest are
        // simply there when the reader gets to them.
        const box = track.getBoundingClientRect();
        const inSight = figures.filter((f) => {
          const r = f.getBoundingClientRect();
          return r.right > box.left && r.left < box.right;
        });
        reveal([...section.querySelectorAll('[data-strip-reveal]'), ...inSight]);
        // Each image drifts inside its figure's frame, which clips it.
        for (const figure of figures) {
          const img = figure.querySelector<HTMLElement>('img');
          if (img) parallax(img, 0.04);
        }
      })
      .catch(() => {});
  }
}
