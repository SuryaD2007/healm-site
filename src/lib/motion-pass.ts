// The home page's motion pass (homepage v4, Task 22 of docs/superpowers/plans/2026-12-14-homepage-v4.md). A section
// marks what fades and rises as it comes into view with `data-reveal`, and a fact the page states that counts up with
// `data-count` (only the founding seats, "10 to 14 days" and "1 to 2 days", never a price; tests/motion-pass.test.ts).
// This finds them and hands them to the motion kit (src/lib/home-motion.ts). The HTML is the end state: with
// JavaScript off, every line and number is there, and the kit sets each start state only for what is still below the
// view.
//
// A story that pins (src/lib/scroll-story.ts) shows its own steps while it pins, so its steps are marked apart:
// `data-story-reveal` fades and rises only once the story shows them as a list instead (data-story="static": no WebGL,
// a low-power phone, a window too short), and a `data-story-count` fact counts as its step comes into place while it
// pins (data-story-step="current"), or as it comes into view when it doesn't. The pass learns both from the story's
// own attributes, so the stories' first-load scripts carry none of this.
//
// src/scripts/home-motion-pass.ts loads this module and calls `start()` after first paint, and never under Reduce
// Motion; `start()` loads the kit. So none of it, gsap included, is in the page's first-load JavaScript
// (scripts/check-bundle.mjs).

/** What fades and rises once as it comes into view. */
export const REVEAL = '[data-reveal]';
/** A fact the page states that counts up as it comes into view. */
export const COUNT = '[data-count]';
/** A story's step: fades and rises only when the story doesn't pin. */
export const STORY_REVEAL = '[data-story-reveal]';
/** A fact in a story's step: counts as its step comes into place, or as it comes into view without the pin. */
export const STORY_COUNT = '[data-story-count]';

type Undo = () => void;

/** The part of the motion kit the pass uses. Each returns its undo. */
export interface PassKit {
  reveal(els: Element[]): Undo;
  countUp(el: HTMLElement, o?: { now?: boolean }): Undo;
}

/** Reveals every [data-reveal] under `root` in one batch, in page order, and counts each [data-count]. Returns an undo. */
export function motionPass(root: ParentNode, kit: PassKit): Undo {
  const undo: Undo[] = [];
  const lines = [...root.querySelectorAll(REVEAL)];
  if (lines.length) undo.push(kit.reveal(lines));
  for (const fact of root.querySelectorAll<HTMLElement>(COUNT)) undo.push(kit.countUp(fact));
  return () => {
    for (const u of undo.splice(0)) u();
  };
}

/** Calls `changed` with each element whose data-story or data-story-step changes; returns a stop. */
export type StoryWatch = (changed: (el: HTMLElement) => void) => Undo;

/** The page's watch: one MutationObserver on <main>, for the stories' two attributes only. */
export const watchStories: StoryWatch = (changed) => {
  const observer = new MutationObserver((list) => {
    for (const m of list) changed(m.target as HTMLElement);
  });
  observer.observe(document.querySelector('main') ?? document.body, { subtree: true, attributes: true, attributeFilter: ['data-story', 'data-story-step'] });
  return () => observer.disconnect();
};

/**
 * The stories' steps and facts, by what each story decides: a story that shows its steps as a list (and never pinned)
 * reveals its [data-story-reveal] in one batch and counts its [data-story-count]; a pinned story counts the facts of
 * each step as it comes into place (countUp's `now`), stopping the last one's. Stories already decided are handled at
 * once. Returns an undo.
 */
export function storyPass(root: ParentNode, kit: PassKit, watch: StoryWatch): Undo {
  const undo: Undo[] = [];
  const pinned = new Set<HTMLElement>();
  const shown = new Set<HTMLElement>();
  const counting = new Map<HTMLElement, Undo>();

  const changed = (el: HTMLElement) => {
    const mode = el.dataset?.story;
    if (mode === 'pinned') pinned.add(el);
    else if (mode === 'static' && !pinned.has(el) && !shown.has(el)) {
      shown.add(el);
      const steps = [...el.querySelectorAll(STORY_REVEAL)];
      if (steps.length) undo.push(kit.reveal(steps));
      for (const fact of el.querySelectorAll<HTMLElement>(STORY_COUNT)) undo.push(kit.countUp(fact));
    }
    if (el.dataset?.storyStep !== 'current') return;
    const story = el.closest<HTMLElement>('[data-story]');
    if (story?.dataset.story !== 'pinned') return;
    counting.get(story)?.();
    counting.delete(story);
    const facts = [...el.querySelectorAll<HTMLElement>(STORY_COUNT)].map((fact) => kit.countUp(fact, { now: true }));
    if (facts.length) counting.set(story, () => facts.forEach((u) => u()));
  };

  for (const el of root.querySelectorAll<HTMLElement>('[data-story], [data-story-step="current"]')) changed(el);
  const stop = watch(changed);
  return () => {
    stop();
    for (const u of counting.values()) u();
    counting.clear();
    for (const u of undo.splice(0)) u();
  };
}

/** Loads the kit and runs both passes over the page. */
export async function start(): Promise<Undo> {
  const kit = await import('./home-motion.ts');
  const page = motionPass(document, kit);
  const stories = storyPass(document, kit, watchStories);
  return () => {
    page();
    stories();
  };
}
