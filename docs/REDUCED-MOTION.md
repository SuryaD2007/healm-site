# Reduce Motion

CLAUDE.md's rule: no 3D motion, no pinning, no smooth scroll, only fades; the ring becomes a progress stroke.

Scripts ask `prefersReducedMotion()` (`src/lib/motion.ts`). Paths below are under `src/`.

## Scripts that animate

| Script | What it does | Under Reduce Motion | Where the check is |
| --- | --- | --- | --- |
| `scripts/smooth.ts` | Lenis smooth scroll, on GSAP's ticker | No Lenis; the browser scrolls | itself (`startSmoothScroll`), and both callers are gated too |
| `scripts/chapters/scan.ts` | Pins the hero, scrubs the Scan chapter, smooth-scrolls to `#scan` | Never loaded. The chapter is a plain section that fades in; `#scan` links jump | caller: `components/chapters/ScanChapter.astro` |
| `scripts/chapters/scan-video.ts` | The face loop and its ring | The still face, the ring full | itself |
| `scripts/chapters/day.ts` | Plays the day's loops, loads the pinned strip | Returns at once: stills, vertical layout | itself |
| `scripts/chapters/day-strip.ts` | Pins and slides the day strip | Never loaded | caller: `scripts/chapters/day.ts` |
| `scripts/chapters/problem.ts` | Counts the numbers up | The final numbers | itself |
| `scripts/chapters/ask.ts` | Types the question, streams the answer | The finished conversation | itself |
| `scripts/chapters/steps.ts` | Counts steps, rolls digits | The numbers stand still, no pause button | itself |
| `scripts/chapters/food.ts` | Types a food, moves it into the day's bars | The logged day | itself |
| `scripts/chapters/privacy.ts` | Points burst and bounce on a canvas | The points drawn at rest | itself |
| `scripts/chapters/download.ts` | Fills the ring with the scroll, pulses it | A full stroke once it is on screen | itself |
| `scripts/tick-rule.ts` | Fills ticks with the scroll | Every tick filled at once; no CSS transition | itself, and `components/TickRule.astro` |
| `scripts/tilt.ts` | Tilts the phones with the scroll | No tilt | itself |
| `scripts/cursor.ts` | A dot and ring that follow the mouse | No custom cursor | itself (`matchMedia`) |
| `scripts/scan-ring.ts` | The 60-tick ring, its glow and pulse | A progress stroke: no ticks, glow or pulse; the check appears whole | itself |
| `scripts/breath-square.ts` | Traces the breath square, once pressed | Each side lights whole; nothing travels | itself |
| `scripts/hero.ts` | Loads the 3D head, starts the demo or auto scan | No 3D, nothing starts by itself | itself |
| `scripts/hero-scan.ts` | Turns the head, fills the hero's ring | No pointer, keys or demo. The Auto scan button fills the progress stroke | caller: `scripts/hero.ts` (passes `reduced`) |
| `three/HeadScene.tsx` | The head, breathing and turning | Never loaded; the static render shows | caller: `scripts/hero.ts` (`mayRun3D`) |
| `scripts/waitlist.ts` | Plays the small ring after signing up | The ring full and checked at once | itself |
| `scripts/try.ts` | Fades in the chosen answer (CSS) | No fade | CSS in `components/chapters/TryChapter.astro` |
| `components/Dial.astro` | Counts the dial up | The number at once | itself |
| `pages/styleguide.astro` | Plays the motion curves on a press | The dots jump to the end | itself |

`components/chapters/ScanChapter.astro` and the inline script in `layouts/Base.astro` (which sets `seq-on`, the
pinned layout) check as well.

Two fills still move over time under Reduce Motion, on purpose, because the ring as a progress stroke is how
the app shows progress: the hero's Auto scan (after a press) and a `ScanRing` with `autoplay="visible"` (only
on the style guide).

## CSS that animates

| Stylesheet | What it does | Under Reduce Motion | Where the check is |
| --- | --- | --- | --- |
| `styles/home.css` | Homepage v4: the hero's night turns to paper as it scrolls away (`.home-dusk`), and its words fade (`.home-dusk-fade`), driven by the scroll | The night ends where the paper begins; the words stay | `@media (prefers-reduced-motion: no-preference)` around both, held by `tests/home-shell.test.ts` for `home.css` and every `components/home/` style |

The homepage v4 sections (`components/home/`) replaced the chapters above on the home page. The chapters' scripts
stay in the repo until they are deleted, and still check, but no page loads them now.

Most scripts read the setting once, as the page loads. Someone who changes it mid-visit gets it on the next load.

## The test

`tests/reduced-motion.test.ts` (in `npm test`) reads every `.ts`, `.tsx` and `.astro` file under `src`. A file
counts as animating if it imports `gsap`, `lenis` or `motion`, calls `requestAnimationFrame` or `useFrame`,
uses `FrameLoop`, or asks for `behavior: 'smooth'`. It must then call `prefersReducedMotion()` or query
`prefers-reduced-motion` in its code (comments and CSS don't count).

A file whose caller does the check goes in `CHECKED_BY_CALLER` in the test, which asserts that the caller still
has the check and that nothing else loads the file.

The test can't tell whether the check covers every animation in a file, and it doesn't see motion made only
with timers or CSS. Review those by hand, and add a row here for each new animated script.
