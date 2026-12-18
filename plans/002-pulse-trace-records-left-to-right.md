# 002 — Let the pulse trace record left to right in "Every heartbeat, timed"

- **Status**: TODO
- **Commit**: 185ba30
- **Severity**: LOW
- **Category**: Missed opportunities
- **Estimated scope**: 1 file (`src/components/home/HowItKnows.astro`), about 25 lines

## Problem

In the pinned story of How the Cuff knows, the second beat ("Every heartbeat, timed") fades its whole drawing in at
once, then its parts arrive in order: the guides grow down from each peak, the mint ticks and marks land, the bracket
fades in. The pulse trace itself has no part of its own, so the wave is complete before any beat is "timed". The idea
of the beat is that the Cuff follows the pulse as it happens; a trace that records from left to right, just ahead of
each mark, would show that without a word.

```astro
<!-- src/components/home/HowItKnows.astro:82 — current -->
<path class="hk-pulse" d={PULSE.path} />
```

The parts' timings now (src/components/home/HowItKnows.astro, the `@media (prefers-reduced-motion: no-preference)`
block near line 494): each current part fades in over `--dur-reveal` (400 ms) on `--ease-reveal`, starting at
`calc(var(--i, 0) * var(--dur-stagger) + var(--dur-arrival-delay))`, that is 150, 210, 270 and 330 ms for the four
peaks (`--i` 0 to 3).

## Target

A cover the colour of the panel lies over the trace and shrinks toward the right, uncovering the wave from left to
right over 400 ms, linear (a recording runs at a constant speed). It uses transform only.

The geometry, from `src/lib/how-it-knows.ts` (`PULSE`): the trace runs from x 16 to 304, between y 60 (the peaks) and
y 148 (its baseline); the time axis sits lower, at y 188, and stays uncovered. The peaks are at x 34, 106, 178 and
250. A cover from x 14 to 306 (292 wide) shrinking over 400 ms uncovers them at about 27, 126, 225 and 323 ms, each
before its mark starts (150, 210, 270, 330 ms), so a mark never lands on a part of the wave not yet drawn.

```astro
<!-- target, right after the hk-pulse path -->
<rect class="hk-cover" x={PULSE.axis.from - 2} y={PULSE.peaks[0]!.y - 4} width={PULSE.axis.to - PULSE.axis.from + 4} height="94" />
```

```css
/* target: the cover is unfilled (invisible) unless the story is pinned, so no JavaScript, Reduce Motion and the
   static panels never hide the trace */
.hk-cover {
  fill: none;
}
.hk-pin[data-story="pinned"] .hk-cover {
  fill: var(--night);
  transform-box: fill-box;
  transform-origin: 100% 50%;
}
.hk-pin[data-story="pinned"] .hk-beat[data-story-step="current"] .hk-cover {
  transform: scaleX(0);
}
@media (prefers-reduced-motion: no-preference) {
  .hk-pin[data-story="pinned"] .hk-cover {
    transition: transform 0s linear var(--dur-reveal);
  }
  .hk-pin[data-story="pinned"] .hk-beat[data-story-step="current"] .hk-cover {
    transition: transform var(--dur-reveal) linear;
  }
}
```

The panel's ground is `--night` (`.home-night`, src/styles/home.css:87, which sets the background to `--night`), so
the cover matches it exactly.

## Repo conventions to follow

- Tokens only: `--night`, `--dur-reveal` (src/styles/tokens.css:79, 400 ms). `linear` is the one easing keyword
  allowed here, for constant motion; everything else in the section uses `--ease-reveal`.
- Every hidden state lives under `.hk-pin[data-story="pinned"]` (tests/students-how.test.ts checks that no
  `opacity: 0`, `visibility: hidden`, `display: none` or `scale(0)` rule sits outside it). That is why the cover
  is `fill: none` by default and only gets its fill when pinned, and why its `scaleX(0)` sits under the pinned
  selector.
- Transitions only inside `@media (prefers-reduced-motion: no-preference)`, on `opacity` and `transform` only (the
  same test).
- Exemplar: the outgoing hold, `transition: opacity 0s linear var(--dur-reveal), transform 0s linear var(--dur-reveal)`
  on `.hk-pin[data-story="pinned"] [data-hk-part]`, in the same media block.

## Steps

1. In `src/components/home/HowItKnows.astro`, add the `<rect class="hk-cover" … />` line above right after
   `<path class="hk-pulse" d={PULSE.path} />` (line 82), before the ticks, so the ticks and marks draw above it.
   Do not give it `data-hk-part` (the parts' fade would fight its transform).
2. Add `.hk-cover { fill: none; }` next to the other drawing classes (after `.hk-pulse`, near line 300).
3. Add the two pinned rules (`fill`, `transform-box`, `transform-origin`; the current beat's `scaleX(0)`) after
   `.hk-pin[data-story="pinned"] .hk-beat:not([data-story-step="current"]) [data-hk-part="pop"]` (near line 381).
4. Add the two transition rules inside the existing `@media (prefers-reduced-motion: no-preference)` block.

## Boundaries

- Do NOT touch `src/lib/how-it-knows.ts`, the words, the other two beats, or any test's rules.
- Do NOT use `stroke-dasharray`/`stroke-dashoffset`, a clip path or a mask: the task allows transform and opacity
  only, and a cover is the one that works the same in every browser.
- Do NOT add dependencies.
- If line numbers or the markup above do not match (drift since 185ba30), STOP and report instead of improvising.

## Verification

- **Mechanical**: `npm test && npm run check && npm run build`, all exit 0; then `node scripts/check-bundle.mjs`
  (CSS only, so the eager JavaScript must not change).
- **Feel check**: `npm run build && npm run preview`, open the home page at 1440 x 900 and at 390 x 750 and scroll into
  How the Cuff knows until the second beat is current. Confirm:
  - the wave records from left to right, and each mint mark lands on a peak that is already drawn;
  - scrolling back to the first beat and down again replays it from the left, and a quick scroll past it never leaves
    a half-covered wave on screen once the beat is current;
  - in DevTools' Animations panel at 10%, the cover's left edge moves at a steady speed (linear), with no seam or
    visible edge against the panel (the cover is exactly the panel's colour);
  - with Reduce Motion on (Rendering panel) and with JavaScript off, the wave is whole at once, with no cover.
- **Done when**: the four checks above hold, and the gate passes.
