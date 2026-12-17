# 001 — Give the first-screen rise one shared CSS definition

- **Status**: TODO
- **Commit**: 74c30f6
- **Severity**: LOW
- **Category**: Cohesion & tokens
- **Estimated scope**: 3 files (`src/styles/home.css`, `src/components/home/HomeHero.astro`, `tests/home-hero.test.ts`), about 30 lines

## Problem

The motion kit's `reveal` (`src/lib/home-motion.ts:96`) fades a line in and rises it `RISE_PX` (16 px,
`src/lib/home-motion.ts:41`) on `--ease-reveal` over `--dur-reveal`, staggered by `--dur-stagger`. The hero cannot use
it, for two reasons that are by design and must stay:

1. `home-motion.ts` imports gsap and ScrollTrigger at the top (`src/lib/home-motion.ts:31-32`), about 49 KB gzip, and
   `scripts/check-bundle.mjs` allows 19 KB of first-load JavaScript.
2. `reveal` leaves anything already on screen after the first paint alone (`src/lib/home-motion.ts:17-18`, `alreadySeen`),
   so on the first screen it would do nothing anyway.

So the hero repeats the reveal in its own scoped CSS, with the rise typed as a number:

```css
/* src/components/home/HomeHero.astro, near the end of <style> — current */
@keyframes hero-rise {
  from { opacity: 0; transform: translate3d(0, 16px, 0); }
}
@media (prefers-reduced-motion: no-preference) {
  .hero-title,
  .hero-label {
    animation-name: hero-rise;
    animation-duration: var(--dur-reveal);
    animation-timing-function: var(--ease-reveal);
    animation-fill-mode: backwards;
  }
  .hero-label {
    animation-delay: var(--dur-stagger);
  }
}
```

It matches the kit today (`tests/home-hero.test.ts` pins 16 px to `RISE_PX`), but any other first-screen element
(Task 22's motion pass) would have to copy it again. One shared class keeps every first-screen entrance identical.

## Target

A shared, opt-in entrance in `src/styles/home.css`, used by the hero; the hero's scoped copy is deleted.

```css
/* src/styles/home.css — target (append at the end of the file) */

/*
 * The first screen's entrance: the motion kit's reveal (src/lib/home-motion.ts, RISE_PX) in CSS, for elements that are
 * on screen at the first paint, where reveal() leaves things alone and gsap would break the first-load budget.
 * Opacity and transform only, once, never under Reduce Motion. Add .home-rise; .home-rise-2 waits one stagger.
 */
@keyframes home-rise {
  from { opacity: 0; transform: translate3d(0, 16px, 0); }
}
@media (prefers-reduced-motion: no-preference) {
  .home-rise {
    animation-name: home-rise;
    animation-duration: var(--dur-reveal);
    animation-timing-function: var(--ease-reveal);
    animation-fill-mode: backwards;
  }
  .home-rise-2 {
    animation-delay: var(--dur-stagger);
  }
}
```

Values, exactly: rise 16 px (`RISE_PX`), duration `var(--dur-reveal)` (400 ms), curve `var(--ease-reveal)`
(`cubic-bezier(0.23, 1, 0.32, 1)`), stagger `var(--dur-stagger)` (60 ms), `animation-fill-mode: backwards`.

## Repo conventions to follow

- Tokens come from `src/styles/tokens.css` (`--dur-reveal`, `--dur-stagger`, `--ease-reveal`); never type a duration
  or a curve.
- Shared homepage classes live in `src/styles/home.css` with a `home-` prefix; exemplar: `.home-dusk-fade` and
  `@keyframes home-dusk-fade` (`src/styles/home.css:155-180`).
- Every motion rule sits inside `@media (prefers-reduced-motion: no-preference)` or a timeline that only runs there.

## Steps

1. Append the target block above to the end of `src/styles/home.css`.
2. In `src/components/home/HomeHero.astro`, add `home-rise` to the h1's class list
   (`class="home-display hero-title home-rise"`) and `home-rise home-rise-2` to the label
   (`class="home-note hero-label home-rise home-rise-2"`).
3. In the same file, delete the comment above `@keyframes hero-rise`, the `@keyframes hero-rise` block and the
   `@media (prefers-reduced-motion: no-preference)` block that follows it (the current code quoted in Problem).
4. In `tests/home-hero.test.ts`, change the test "the headline and the line under it fade and rise, like the motion
   kit reveal" to read `src/styles/home.css` instead of the component's CSS: `@keyframes home-rise` rises `RISE_PX`
   px, and `.home-rise` sits inside `@media (prefers-reduced-motion: no-preference)` with `--dur-reveal`,
   `--ease-reveal` and `animation-fill-mode: backwards`; `.home-rise-2` has `animation-delay: var(--dur-stagger)`.
   Then assert the built hero's h1 has class `home-rise` and its label `home-rise home-rise-2`.

## Boundaries

- Do NOT import `src/lib/home-motion.ts` (or gsap, ScrollTrigger, lenis) into the hero or any first-screen script.
- Do NOT touch `.home-dusk`, `.home-dusk-fade` or their keyframes.
- Do NOT add the class to the waitlist button, the picture or the pickers: only the headline and its line move.
- No new dependencies. Motion properties only: `opacity` and `transform`.
- If a step does not match the code you find (drift since 74c30f6), STOP and report instead of improvising.

## Verification

- **Mechanical**: `npm test && npm run check && npm run build`, then `node scripts/check-bundle.mjs` (eager JS
  unchanged, about 11 KB gzip of 19 KB) and `node --test tests/home-hero.test.ts tests/home-motion.test.ts`, all exit 0.
- **Feel check**: `npm run build && npm run preview`, open the homepage with the cache off and confirm:
  - the headline fades in rising 16 px, and the line under it follows 60 ms later; the button does not move;
  - in DevTools' Animations panel at 10%, the rise eases out (fast start, long settle), with no jump at the end;
  - with Rendering, "Emulate CSS prefers-reduced-motion: reduce", nothing moves and the words are there at first paint;
  - with JavaScript off, the entrance still plays once and ends with every word in place.
- **Done when**: `hero-rise` no longer appears anywhere in `src/`, `home-rise` appears in `src/styles/home.css` and on
  the hero's h1 and label, and the commands above pass.
