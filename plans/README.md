# Animation plans

Written by the improve-animations skill: the audit of the homepage v4 hero (Task 4, at commit 74c30f6), then the audit
of How the Cuff knows (Task 10, at commit 185ba30). Each plan is self-contained; run them in the order below.

| # | Plan | Severity | Status |
| --- | --- | --- | --- |
| 001 | [Give the first-screen rise one shared CSS definition](001-first-screen-rise-in-one-place.md) | LOW | TODO |
| 002 | [Let the pulse trace record left to right in "Every heartbeat, timed"](002-pulse-trace-records-left-to-right.md) | LOW | TODO |

## Order and dependencies

1. 001 has no dependencies. Do it before Task 22's motion pass adds another first-screen entrance.
2. 002 has no dependencies and touches only `src/components/home/HowItKnows.astro`. It is additive (a missed
   opportunity, not a fix); feel-check it before keeping it.

## Looked at and left as they are

### The hero (Task 4)

- The hero's 300 ms crossfade between renders (`src/components/home/HomeHero.astro`, `.hero-next`): the owner's
  value. A newer pick during a fade swaps the layer's image at once instead of fading again, which is right for
  rapid keyboard picks (no animation on fast, repeated keyboard actions).
- The live Cuff's takeover: the canvas fades in as the render fades out, both on `--ease-reveal` over `--dur-reveal`.
  Holding the render until the canvas is in would show two Cuffs in two poses at once; fading both together keeps
  the overlap to a moment (the darkest point, half way, is three quarters covered).
- The picked option's fill: `--dur-fade` (200 ms) on `--ease-reveal`, opacity only, interruptible as a transition.

### How the Cuff knows (Task 10)

- The guides and breath ticks grow from `scaleY(0)` (`[data-hk-part="grow"]`, origin at their top): a line drawn
  like a pen stroke from where it starts, not an element appearing from nothing, and a stroke draw is not allowed
  any other way here (transform and opacity only, so no `stroke-dashoffset`). They fade in as they grow.
- The heartbeat marks start at `scale(0.5)` with opacity (`[data-hk-part="pop"]`): 8 px dots, where the usual 0.9 to
  0.97 would read as a plain fade; half size keeps the small "landed" beat and still never comes from nothing.
- The breath beat's arrival runs to about 1.2 s (eleven parts, 60 ms apart, 150 ms arrival delay, 400 ms each): it
  is an explainer, the gaps arriving one after another are the point, and the stagger never blocks anything.
- The outgoing beat holds for `--dur-reveal` and then goes at once, while the next one fades in over it: a
  crossfade with no dip to an empty panel, and it retargets on a quick scroll back (CSS transitions, no keyframes).
- The head's fade and rise (the motion kit's `reveal`, on FrameLoop) is the same entrance every homepage section
  uses; under Reduce Motion it does nothing and the story is three static panels.
