# Animation plans

Written by the improve-animations skill (audit of the homepage v4 hero, Task 4, at commit 74c30f6). Each plan is
self-contained; run them in the order below.

| # | Plan | Severity | Status |
| --- | --- | --- | --- |
| 001 | [Give the first-screen rise one shared CSS definition](001-first-screen-rise-in-one-place.md) | LOW | TODO |

## Order and dependencies

1. 001 has no dependencies. Do it before Task 22's motion pass adds another first-screen entrance.

## Looked at and left as they are

- The hero's 300 ms crossfade between renders (`src/components/home/HomeHero.astro`, `.hero-next`): the owner's
  value. A newer pick during a fade swaps the layer's image at once instead of fading again, which is right for
  rapid keyboard picks (no animation on fast, repeated keyboard actions).
- The live Cuff's takeover: the canvas fades in as the render fades out, both on `--ease-reveal` over `--dur-reveal`.
  Holding the render until the canvas is in would show two Cuffs in two poses at once; fading both together keeps
  the overlap to a moment (the darkest point, half way, is three quarters covered).
- The picked option's fill: `--dur-fade` (200 ms) on `--ease-reveal`, opacity only, interruptible as a transition.
