# Homepage v4, Task 22: the motion pass's reviews and quality gates

Foreman task t-1218-1854-95b4, on top of the motion pass (859cd4e, merged as 027d4a3). Every browser check ran
against the local build (`npm run build`, then headless Chrome through `scripts/cdp.mjs` with software WebGL),
never against the live site.

## Skills used

- frontend-design: read each section's markup and CSS against the site's rules before judging its motion.
- test-driven-development: the one logic finding got a failing test first (`tests/motion-pass.test.ts`), then the fix.
- copywriting: checked that the screen-reader copies of the counted facts say exactly what the visible text says.
- cinematic-gsap-lenis-motion-system: checked the pins, scrubs and Lenis rules (one pin per story, decided once,
  none under Reduce Motion).
- staggered-word-reveal: checked the reveal stagger (60 ms, 16 px rise, `--ease-reveal`, 400 ms).
- number-details: checked the counted facts (tabular figures, final numbers with JS off, no layout shift).
- emil-design-eng: leaving is quicker than arriving, nothing animates from scale 0, ease-out on entry.
- animation-vocabulary: named each motion in the review below (reveal, count, crossfade, scrub, parallax).
- review-animations: every animated home section, in page order (below).
- improve-animations: wrote the findings into `plans/README.md` (finding 4 and the "looked at and left" list).
  No new plan: the one finding was small enough to fix here, and nothing else needed one.
- interface-review, audit-ai-design-slop, better-accessibility, accessibility-and-inclusive-design,
  responsive-and-multi-device, performance-and-perceived-speed: the quality gates on the Task 22 diff (below).

## review-animations, section by section

| Section | Motion | Verdict |
|---|---|---|
| HomeHero | First scan, breathing head (FrameLoop), 300 ms crossfade from the still to the 3D, face video with a pause button | Fine. The 300 ms crossfade is the owner's value (`tests/home-hero.test.ts:127`). |
| PromoBar | Founding seats count up through the kit (`data-count`) | One finding: a screen reader could hear the start value (fixed, finding 1). |
| LifestyleStrip | Figure reveal, then the photo inside drifts (parallax 0.04, transform only) | Fine. The figure and the image never share a transform. |
| InsideStory | Pinned steps, labels fade in on `--dur-reveal` and out on `--dur-fade`, "10 to 14 days" counts | One finding: the counting fact (fixed, finding 1). |
| SickWarningStory | Pinned steps, concept screens crossfade | Fine. Leaving is quicker than arriving. |
| CuffTracks | Pinned rows, mini-charts on FrameLoop, the battery fact counts | One finding: the counting fact (fixed, finding 1). |
| WhatHealmDoes | Kit reveals | Fine. |
| CuffLineup | Kit reveals, 3D stage (the page's single shared renderer), the charge fact counts | One finding: the counting fact (fixed, finding 1). |
| Membership | Kit reveals | Fine. Prices come from `src/lib/pricing.ts`, untouched. |
| Students | Kit reveals | Fine. |
| HowItKnows | Kit reveals and its own steps | Fine. |
| FaqWaitlist | The plus turns on `--ease-move` over `--dur-move`, answers fade | Fine. |

On the whole page, every transition and keyframe animates only opacity and transform, on the app's curves and token
times. Every loop runs on FrameLoop. Reduce Motion leaves fades only, and with JS off every number shows its final
value.

## Findings and fixes

### 1. A counted fact could be read as its start value (MEDIUM, accessibility, fixed in b750d8d)

`countUp` (`src/lib/home-motion.ts:298`) writes its start (0) at once and counts when the fact comes into view. A
screen reader reads below the view, so VoiceOver could say "Founding 0" or "0 to 0 days" until the count ran.

The fix changes markup only and leaves the kit untouched. Each counting span is `aria-hidden="true"`, and a still
`sr-only` copy of the same words follows it right away:

- `src/components/home/PromoBar.astro:31` (the founding seats)
- `src/components/home/InsideStory.astro:36` (the `FACT` split) and `:79` (the counted span in the caption)
- `src/components/home/CuffTracks.astro:131` (the battery fact)
- `src/components/home/CuffLineup.astro:102` (the charge fact)

The per-frame motion code is unchanged, so `node scripts/frame-check.mjs` was not needed.

### Gates on the Task 22 diff

- interface-review (local diff only): no further findings. Spacing, type and tokens are unchanged by the motion pass.
- audit-ai-design-slop: none. No shadows, gradients, glass, emoji, eyebrows, numbered markers or bouncy easing.
- better-accessibility and accessibility-and-inclusive-design:
  - finding 1 above
  - 58 keyboard stops, each with a visible ring, a name and at least 44 px
  - 52 controls named in the accessibility tree
  - Reduce Motion: fades only, no pin and no smooth scroll
  - JS off: final numbers
- responsive-and-multi-device (320, 375 and 390 px wide, plus 375 px at 550, 667 and 750 px tall):
  - No sideways scroll at any size.
  - The hero fits at 550 px: the h1's bottom edge sits at 386 px and the first button's at 490 px.
  - Each of the three pins holds, and its current step stays on screen at 10, 50 and 90% of the pin.
  - Two of five runs caught the Sick Warning pin still static 600 ms after an instant programmatic `scrollTo` jump,
    while the software-rendered 3D kept the main thread busy. Three later runs, and a targeted rerun in the same
    order, pinned at once. A real scroll moves frame by frame, so this goes to the owner's real-iPhone check.
- performance-and-perceived-speed:
  - Layers already went down in the first part (`plans/README.md`, finding 3).
  - No new eager JS: the fix adds markup only.
  - WebGL off: the four Cuff spots show their stills.
  - The bundle check is part of `npm run build`.

## Checks added or changed

- `tests/motion-pass.test.ts`:
  - New test, "a screen reader hears each counted fact whole, never the 0 it starts from". It checks that every
    counted element is `aria-hidden="true"` and followed at once by an `sr-only` span with the same words.
  - The "stated" test now leaves out `sr-only` copies, so it doesn't count a fact twice.
- `tests/cuff-tracks.test.ts` (the 14-names test) and `tests/inside-story.test.ts` ("built: the four labels in
  order"): these read the visible text, so they now drop the `sr-only` copy before comparing.
- No check was weakened or removed: words, prices, future, third-party, reduced-motion, headings, legal, contact,
  waitlist, secrets, bundle and cuff-images are all unchanged.

Results:

- The affected tests: 171 of 171 pass.
- `node scripts/check-words.mjs`: ok.
- `node scripts/check-dist.mjs`: 8 pages, 226 links, 0 problems (the waitlist placeholder only warns).
- The full gate (`npm test`, `npm run check`, `npm run build`): see the task report.

## Sections from Tasks 4 to 11 and 13 to 21 still placeholders or missing

- None of the twelve sections is held or a placeholder: `HELD_SECTIONS` is empty, and every section renders its
  real media: 15 studio renders, 12 photos, the face videos and the day clips.
- The waitlist form posts to the placeholder URL `https://REPLACE-WITH-PROJECT-REF.supabase.co/...`
  (`src/lib/site.ts:24`), so sign-ups don't reach anyone yet.
- Sick Warning and Exam mode show concept screens marked "Coming soon". This is by design, because they are not
  launched.

## Follow-ups

- The owner: set the waitlist's real Supabase URL in `src/lib/site.ts:24`.
- The owner: on a real iPhone (SE and a Pro), scroll into the Sick Warning story quickly and check that it pins
  right away (the headless runs at 667 and 750 px missed it twice after instant jumps).
- Planner: plans 001 and 002 in `plans/` are still TODO, at LOW severity.
- Planner: once the other worker's `scripts/frame-check.mjs` fix lands, rerun it on this branch. Nothing per-frame
  changed here, so no change is expected.
- Planner: consider committing the Safari-heights probe (`reports/motion-pass/safari-heights.mjs`, gitignored
  now) as a script under `scripts/`, so the pins are checked at real phone heights on every motion change.
