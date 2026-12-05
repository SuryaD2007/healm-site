/**
 * The phone's face in chapter 1 (ScanChapter.astro): an AI-generated face (labelled on the screen) that looks
 * ahead, turns to profile and back, looping, with the app's scan ring filling round it as the head turns.
 *
 * The ring follows the video's own clock, not the page's, so it stays with the head even if the video stalls:
 * src/lib/v3.ts (faceTicks) says how many ticks are filled at each moment of each loop: only while the head
 * turns, done (51 of 60, the app's 85%) as the second turn ends, held for a loop, then again. The ring's own
 * pacer (scan-ring.ts) shows them at most 15 a second and pulses once when done.
 *
 * It plays only while it is shown: in the scroll sequence, once the phone has closed in (progress 0.86, from the
 * "scanprogress" event); in the plain layout, once it is mostly on screen. It stops off screen, in a hidden tab,
 * and when the visitor presses pause (it loops on, so it needs one: WCAG 2.2.2). The files (WebM 165 KB, MP4
 * 277 KB) load only as the phone gets near: the video's sources wait in data-src, so its autoplay attribute
 * cannot fetch them with the page. Under Reduce Motion the poster stays and the ring is drawn full.
 */
import { FrameLoop, prefersReducedMotion } from '@/lib/motion';
import { FACE_LOOP, faceTicks } from '@/lib/v3';
import type { HealmScanRing } from '@/scripts/scan-ring';

const CLEAR_MS = 250; // the ring fades out and back in, empty, between cycles

export function setupScanVideo(chapter: HTMLElement, { sequenced }: { sequenced: boolean }) {
  const video = chapter.querySelector<HTMLVideoElement>('[data-sc-video]');
  const toggle = chapter.querySelector<HTMLButtonElement>('[data-sc-video-toggle]');
  const ring = chapter.querySelector<HealmScanRing>('.sc-face-ring');
  if (!video || !toggle) return;

  if (prefersReducedMotion()) {
    // The app's Reduce Motion ring: a progress stroke, here full, round the still face.
    if (ring) customElements.whenDefined('healm-scan-ring').then(() => ring.setProgress(1));
    return;
  }

  let shown = !sequenced;
  let onScreen = false;
  let userPaused = false;
  let loaded = false;
  const wantsPlay = () => shown && onScreen && !userPaused && document.visibilityState === 'visible';

  const load = () => {
    if (loaded) return;
    loaded = true;
    video.querySelectorAll<HTMLSourceElement>('source[data-src]').forEach((s) => {
      s.src = s.dataset.src!;
    });
    video.preload = 'auto';
    video.load();
    // Autoplay would start it as soon as it can, even unseen; whether it plays is sync()'s call.
    if (!wantsPlay()) video.pause();
  };
  const sync = () => {
    const play = wantsPlay();
    if (play && video.paused) {
      load();
      video.play().catch((error: DOMException) => {
        // Autoplay refused (Low Power Mode on iOS, for one): the poster stays, with play on the button.
        // An AbortError only means it was paused again before it started, which is not the visitor's call.
        if (error?.name !== 'NotAllowedError') return;
        userPaused = true;
        render();
      });
    } else if (!play && !video.paused) {
      video.pause();
    }
    toggle.hidden = !(shown && onScreen);
  };
  const render = () => {
    toggle.classList.toggle('is-paused', userPaused);
    const label = toggle.querySelector('[data-label]');
    if (label) label.textContent = userPaused ? 'Play the scan video' : 'Pause the scan video';
  };

  // The ring, read from the video's clock each frame while it plays. `loop` counts the loops of this cycle.
  let loop = 0;
  let lastTime = 0;
  let clearing = 0;
  const ringLoop = ring
    ? new FrameLoop(video, () => {
        const t = video.currentTime;
        if (t + FACE_LOOP.seconds / 2 < lastTime) {
          loop += 1;
          // After the held loop, a new cycle clears the ring (out, reset, back in empty) while the face looks
          // ahead. Only once the ring is done, so a slow device still sees it finish and pulse.
          if (loop >= FACE_LOOP.loops && ring.complete && !clearing) {
            loop = 0;
            ring.classList.add('is-clearing');
            clearing = window.setTimeout(() => {
              ring.reset();
              ring.classList.remove('is-clearing');
              clearing = 0;
            }, CLEAR_MS);
          }
        }
        lastTime = t;
        const n = faceTicks(Math.min(loop, FACE_LOOP.loops - 1), t);
        if (!clearing && n > ring.filledCount && !ring.complete) ring.queue([...Array(n).keys()]);
        return !video.paused;
      })
    : undefined;

  video.addEventListener('playing', () => {
    video.hidden = false; // its first frame is the poster under it, so nothing jumps
    ringLoop?.start();
  });

  new IntersectionObserver((entries) => {
    onScreen = entries.some((e) => e.intersectionRatio >= 0.4);
    if (onScreen && !sequenced) load();
    sync();
  }, { threshold: [0, 0.4, 1] }).observe(video.parentElement ?? video);

  if (sequenced) {
    chapter.addEventListener('scanprogress', (e) => {
      const p = (e as CustomEvent<number>).detail;
      if (p > 0.6) load();
      const next = p >= 0.86;
      if (next !== shown) {
        shown = next;
        sync();
      }
    });
  }
  document.addEventListener('visibilitychange', sync);
  toggle.addEventListener('click', () => {
    userPaused = !userPaused;
    render();
    sync();
  });
  render();
}
