# Animation plans

Written by the improve-animations skill: the audit of the homepage v4 hero (Task 4, at commit 74c30f6), then the audit
of How the Cuff knows (Task 10, at commit 185ba30), then the audit of the motion pass (Task 22, at commit f85fb46),
then the review of every animated home section in page order (the motion pass's reviews, at commit 027d4a3).
Each plan is self-contained; run them in the order below.

| # | Plan | Severity | Status |
| --- | --- | --- | --- |
| 001 | [Give the first-screen rise one shared CSS definition](001-first-screen-rise-in-one-place.md) | LOW | TODO |
| 002 | [Let the pulse trace record left to right in "Every heartbeat, timed"](002-pulse-trace-records-left-to-right.md) | LOW | TODO |

## Order and dependencies

1. 001 has no dependencies. Task 22's motion pass added no first-screen entrance (the founding seats count only when
   the bar comes back into view; anything already seen is left alone), so it is still polish, not a fix.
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

### The motion pass (Task 22)

Audited: every `[data-reveal]`, `[data-count]`, `[data-story-reveal]` and `[data-story-count]` the pass hands to the
kit (`src/lib/motion-pass.ts`), the kit's `reveal` and `countUp` (`src/lib/home-motion.ts`), and the lifestyle strip's
parallax. Three findings, all fixed in Task 22 itself rather than planned, because the task's own checks needed them:

| # | Severity | Category | Location | Finding | Fixed by |
| --- | --- | --- | --- | --- | --- |
| 1 | MEDIUM | Accessibility | `src/lib/home-motion.ts`, `reveal` | Tabbing scrolls the focused element only just into view, which can leave a short line (a question, the form) under its reveal line (90% down the view), so focus sat on something faded out. | A line still faded out shows at once, with no animation, when focus lands in it (`tests/home-motion.test.ts`). |
| 2 | MEDIUM | Performance | `src/components/home/InsideStory.astro` | Without the pin, the labels had both a CSS transition on opacity and transform and the kit's frame-by-frame reveal, so every frame the kit wrote was eased again behind it (a fade that lagged and ran long). | The transitions apply only while pinned (`.inside-pin[data-story="pinned"]`). |
| 3 | MEDIUM | Performance | `src/lib/home-motion.ts` (`reveal`, `parallax`); the story sections' rest states | Every line waiting for its reveal, every photo past its parallax range and every story label at rest held a `translate3d`, so 58 to 97 compositor layers stayed alive for the whole scroll and added layer work to every frame (How the Cuff knows dropped 7.5% at 4x throttle). | At rest they hold a flat `translate(...)`; `translate3d` only while a line or photo moves (`tests/home-motion.test.ts`). 11 to 24 layers down the page. |
| 4 | MEDIUM | Accessibility | `src/lib/home-motion.ts:298` (`countUp` writes its start at once); the five counted facts | A fact below the view reads its start (0) from the moment the pass runs until it counts, and a screen reader reads below the view, so VoiceOver could say "Founding 0" or "0 to 0 days". | Markup only, the kit untouched: each counting span is `aria-hidden="true"` with a still `sr-only` copy right after it (PromoBar, InsideStory, CuffTracks, CuffLineup; `tests/motion-pass.test.ts`). |

The section-by-section review (HomeHero, PromoBar, LifestyleStrip, InsideStory, SickWarningStory, CuffTracks,
WhatHealmDoes, CuffLineup, Membership, Students, HowItKnows, FaqWaitlist) found nothing else to plan. Every
transition and keyframe on the page animates only opacity and transform, on the app's curves and times; every loop
(the count, the reveals, the parallax, the mini-charts, the 3D) runs on FrameLoop; leaving is quicker than arriving
(`--dur-fade` out, `--dur-reveal` in) in all four stories; the FAQ's plus turns on `--ease-move` over `--dur-move`.

Looked at and left as they are:

- One entrance everywhere: 16 px rise and fade, `--ease-reveal` (`cubic-bezier(0.23, 1, 0.32, 1)`) over `--dur-reveal`
  (400 ms), once, lines that enter together 60 ms apart. Read once per visit on a marketing page, so 400 ms is right
  here even though it is over the 300 ms UI bound.
- Groups reveal as one where a ripple would cost more than it says: the 18-tile glance grid, the What Healm does track
  and the line-up row (a card off to the side of a phone row would wait, blank, for its swipe).
- The facts count up on the reveal curve over `--dur-count-up` (600 ms) after `--dur-count-up-delay`, in tabular
  figures so their width holds; prices never count. In the pinned inside story, "10 to 14 days" counts again each
  time its label comes back into place: it is the label's arrival, the same as its fade.
- Parallax only on the lifestyle strip's photos (0.04 of the scroll, transform only), the only photos on the page;
  the figure reveals and the image inside it drifts, so the two never share a transform.
- The three pinned stories at real Safari heights (375 px wide, 550, 667 and 750 px tall, against the local build):
  each pins, its current step stays on screen and nothing scrolls sideways. Two of five runs caught the Sick Warning
  story still unpinned 600 ms after an instant programmatic jump into it, while the software-rendered 3D kept the
  main thread busy; three later runs and a targeted rerun in the same order pinned at once. A real scroll moves frame
  by frame, so this is left to the owner's real-iPhone check rather than planned.
