/**
 * The day strip on wide screens with motion (DayChapter.astro): the section pins and the five stops slide left
 * as the page scrolls; `onProgress` gets 0 (the strip at its start, 8 AM) to 1 (at its end, 11 PM).
 * Loaded after first paint, in the same GSAP chunk as the scan sequence.
 */
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { startSmoothScroll } from '@/scripts/smooth';

gsap.registerPlugin(ScrollTrigger);

export function pinDay(section: HTMLElement, onProgress: (progress: number) => void) {
  const viewport = section.querySelector<HTMLElement>('[data-day-viewport]');
  const strip = section.querySelector<HTMLElement>('[data-day-strip]');
  if (!viewport || !strip) throw new Error('day strip markup missing');
  startSmoothScroll();
  section.classList.add('is-pinned');

  // From the strip's own start (8 AM at the left) to its end (11 PM at the right). The stops are the same width,
  // so equal shares of the travel bring each one to the front in turn.
  const travel = () => Math.max(1, strip.scrollWidth - viewport.clientWidth);

  gsap.to(strip, {
    x: () => -travel(),
    ease: 'none',
    scrollTrigger: {
      trigger: section,
      start: 'top top',
      end: () => `+=${travel()}`,
      pin: true,
      scrub: 0.6,
      invalidateOnRefresh: true,
      refreshPriority: -1,
      onUpdate: (st) => onProgress(st.progress),
      onRefresh: (st) => onProgress(st.progress),
    },
  });
  onProgress(0);
  ScrollTrigger.refresh();
}
