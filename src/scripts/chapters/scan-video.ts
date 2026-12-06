/**
 * The phone's face in chapter 1 (ScanChapter.astro): an AI-generated face (labelled on the screen) that looks
 * ahead, turns her head left, up, right, back to center, down and back, looping, with the app's scan ring
 * following her: the left side's ticks fill as she turns left, the top as she looks up, the right, then the
 * bottom; full as she is back at center, one pulse, a hold, then it fades and the loop starts empty.
 *
 * The ring follows the video's own clock, never a timer of its own: src/lib/v3.ts (FACE_LOOP, faceRing) says
 * which ticks are filled, and when it pulses, at each moment of the loop, and this reads the video's time for
 * every frame it presents. The table keeps the app's pace (at most 15 ticks a second, at least 4 s to full).
 *
 * It plays only while it is shown: in the scroll sequence, once the phone has closed in (progress 0.86, from the
 * "scanprogress" event); in the plain layout, once it is mostly on screen. It stops off screen, in a hidden tab,
 * and when the visitor presses pause (it loops on, so it needs one: WCAG 2.2.2). The files load only as the
 * phone gets near: the video's sources wait in data-src, so its autoplay attribute cannot fetch them with the
 * page. Under Reduce Motion the video never loads: the front-facing poster stays, the ring drawn full, no pulse.
 */
import { FrameLoop, prefersReducedMotion } from '@/lib/motion';
import { faceRing } from '@/lib/v3';
import type { HealmScanRing } from '@/scripts/scan-ring';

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

  // The ring is a function of the video's own time (src/lib/v3.ts, faceRing), read for each frame the video
  // presents: requestVideoFrameCallback where the browser has it (its mediaTime is the frame on screen), else
  // each animation frame's currentTime. No timer of its own, so a stall, a hidden tab, a seek or a loop can't
  // put the two apart. A seek while paused (the contact sheet's) is drawn on "seeked".
  const draw = (t: number) => {
    if (!ring) return;
    const state = faceRing(t);
    ring.showTicks(state.ticks);
    ring.pulseFrame(state.pulse);
    ring.classList.toggle('is-clearing', state.clearing);
  };
  let frameRequest = 0;
  const onVideoFrame = (_now: number, meta: { mediaTime: number }) => {
    frameRequest = 0;
    draw(meta.mediaTime);
    if (!video.paused) frameRequest = video.requestVideoFrameCallback(onVideoFrame);
  };
  const ringLoop =
    ring && !('requestVideoFrameCallback' in HTMLVideoElement.prototype)
      ? new FrameLoop(video, () => {
          draw(video.currentTime);
          return !video.paused;
        })
      : undefined;
  const follow = () => {
    if (!ring) return;
    if (ringLoop) ringLoop.start();
    else if (!frameRequest) frameRequest = video.requestVideoFrameCallback(onVideoFrame);
  };

  video.addEventListener('playing', () => {
    video.hidden = false; // its first frame is the poster under it, so nothing jumps
    draw(video.currentTime);
    follow();
  });
  video.addEventListener('seeked', () => {
    draw(video.currentTime);
    if (!video.paused) follow();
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
