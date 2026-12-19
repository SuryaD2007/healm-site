/**
 * pinStory's options for How the Cuff knows (src/lib/scroll-story.ts, Task 5). No lead: the light is there from the
 * start of the pin. `needs3d` asks for the pin only where the live 3D could run: this story has no 3D, but CLAUDE.md's
 * rule for a low-power phone or a browser without WebGL is "the static render and plain fades", so there it is the
 * three static panels, as under Reduce Motion (as src/lib/sick-warning.ts does).
 *
 * Its own module because src/components/home/HowItKnows.astro's browser script needs only this: src/lib/how-it-knows.ts
 * works out the drawings when it loads, and importing it from the browser would ship that work in the page's
 * first-load JavaScript (scripts/check-bundle.mjs keeps that under its budget).
 */
import type { PinStoryOptions } from './scroll-story.ts';

export const STORY_OPTIONS: PinStoryOptions = { lead: 0, needs3d: true };
