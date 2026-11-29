/**
 * "A day with Healm" (DayChapter.astro). One stop is active at a time; only its loop plays, and only while the
 * section is on screen, the tab is visible, and the visitor hasn't paused (one pause button for the section: the
 * loops run past 5 seconds, WCAG 2.2.2). A loop's file loads only when its stop is active or next.
 *
 * Wide screens with motion: the strip pins and slides (day-strip.ts, loaded after first paint with GSAP); the rail
 * of 61 ticks, one per quarter hour from 8 AM to 11 PM, fills to the active stop's time. Phones, or if the strip
 * can't load: a vertical timeline, where the stop most in view is active. Reduce Motion: nothing runs; posters and
 * stills only, in the vertical layout.
 */
import { prefersReducedMotion } from '@/lib/motion';
import { DAY_STOP_TICKS, activeStop, railTick } from '@/lib/v3';

function setup() {
  const section = document.querySelector<HTMLElement>('[data-day]');
  if (!section || prefersReducedMotion()) return;
  const stops = Array.from(section.querySelectorAll<HTMLElement>('[data-day-stop]'));
  const videos = stops.map((s) => s.querySelector<HTMLVideoElement>('[data-day-video]'));
  const ticks = Array.from(section.querySelectorAll<HTMLElement>('[data-day-rail] > i'));
  const labels = Array.from(section.querySelectorAll<HTMLElement>('[data-day-label]'));
  const pause = section.querySelector<HTMLButtonElement>('[data-demo-pause]');

  let active = -1;
  let onScreen = false;
  let userPaused = false;
  let filled = -1;

  const load = (i: number) => {
    const v = videos[i];
    if (v && !v.getAttribute('src') && v.dataset.src) {
      v.preload = 'auto';
      v.src = v.dataset.src;
    }
  };
  const render = () => {
    if (!pause) return;
    pause.classList.toggle('is-paused', userPaused);
    const label = pause.querySelector('[data-label]');
    if (label) label.textContent = userPaused ? 'Play the day’s videos' : 'Pause the day’s videos';
  };
  const sync = () => {
    videos.forEach((v, i) => {
      if (!v) return;
      const play = i === active && onScreen && !userPaused && document.visibilityState === 'visible';
      if (play && v.paused) {
        load(i);
        v.hidden = false; // its poster is the loop's first frame, over the same still: nothing jumps
        v.play().catch((error: DOMException) => {
          // Autoplay refused (Low Power Mode on iOS): the poster stays, and the button offers play.
          if (error?.name !== 'NotAllowedError') return;
          userPaused = true;
          render();
        });
      } else if (!play && !v.paused) {
        v.pause();
      }
    });
    if (pause) pause.hidden = !(onScreen && videos[active]);
  };
  const setActive = (i: number) => {
    if (i === active) return;
    active = i;
    stops.forEach((s, j) => s.classList.toggle('is-active', j === i));
    labels.forEach((l, j) => l.classList.toggle('is-active', j === i));
    load(i);
    sync();
  };
  const fillRail = (tick: number) => {
    const n = Math.floor(tick + 0.0001);
    if (n === filled) return;
    filled = n;
    ticks.forEach((t, i) => t.classList.toggle('is-on', i <= n));
  };

  new IntersectionObserver((entries) => {
    onScreen = entries.some((e) => e.isIntersecting);
    sync();
  }).observe(section);
  document.addEventListener('visibilitychange', sync);
  pause?.addEventListener('click', () => {
    userPaused = !userPaused;
    render();
    sync();
  });

  // Phones: the stop most in view (at least 60% of it, or 60% of the screen) is the active one.
  const vertical = () => {
    section.classList.add('is-vertical');
    const ratios = new Map<Element, number>();
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => ratios.set(e.target, Math.max(e.intersectionRatio, e.intersectionRect.height / window.innerHeight)));
      let best = -1;
      let bestRatio = 0.6;
      stops.forEach((s, i) => {
        const r = ratios.get(s) ?? 0;
        if (r >= bestRatio) { best = i; bestRatio = r; }
      });
      if (best >= 0) setActive(best);
    }, { threshold: [0, 0.2, 0.4, 0.6, 0.8, 1] });
    stops.forEach((s) => io.observe(s));
  };

  const wide = window.matchMedia('(min-width: 1024px)').matches && document.documentElement.classList.contains('seq-on');
  if (!wide) {
    vertical();
    return;
  }
  const start = () =>
    import('@/scripts/chapters/day-strip')
      .then((m) =>
        m.pinDay(section, (p) => {
          const i = activeStop(p, stops.length);
          setActive(i);
          if (i + 1 < stops.length) load(i + 1);
          fillRail(railTick(p, DAY_STOP_TICKS));
        }),
      )
      .catch((error) => {
        if (import.meta.env.DEV) console.warn('[day] strip did not load', error);
        vertical();
      });
  if (document.readyState === 'complete') requestAnimationFrame(start);
  else window.addEventListener('load', () => requestAnimationFrame(start), { once: true });
}

setup();
