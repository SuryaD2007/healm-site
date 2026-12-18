/**
 * The home page's sections (docs/superpowers/plans/2026-12-14-homepage-v4.md).
 *
 * OWNER_ORDER is the owner's order (December 14, 2026): the afternoon's ten sections plus the evening's two (Task 13).
 * The lifestyle strip carries the dark hero into the light page; What the Cuff tracks follows Sick Warning, the
 * feature it leads with.
 *
 * HOME_SECTIONS is the first live page (the plan's "The first live version", the owner, December 16, 2026; Task 12):
 * the owner's order without the sections that are not built yet, so no placeholder ships. HELD_SECTIONS come back,
 * each in its place in OWNER_ORDER, with their own tasks after launch: Built for students and How the Cuff knows
 * (Task 10). Their component files stay in src/components/home/ for those tasks. The lifestyle strip came back after
 * the hero with Task 17 (its photos from Task 15).
 *
 * Each section is a component in src/components/home/ whose root element carries data-home="<name>", and each has its
 * own "## <name>" section in docs/COPY.md. src/pages/index.astro renders HOME_SECTIONS in this order inside
 * <main id="main">; tests/home-shell.test.ts and tests/copy-sync.test.ts hold them to it.
 */
export const OWNER_ORDER = [
  'PromoBar',
  'HomeHero',
  'LifestyleStrip',
  'InsideStory',
  'SickWarningStory',
  'CuffTracks',
  'WhatHealmDoes',
  'CuffLineup',
  'Membership',
  'Students',
  'HowItKnows',
  'FaqWaitlist',
] as const;

/** Out of the first live page until their tasks land after launch (Task 12). */
export const HELD_SECTIONS = ['Students', 'HowItKnows'] as const;

/** The first live page, in the owner's order. */
export const HOME_SECTIONS = [
  'PromoBar',
  'HomeHero',
  'LifestyleStrip',
  'InsideStory',
  'SickWarningStory',
  'CuffTracks',
  'WhatHealmDoes',
  'CuffLineup',
  'Membership',
  'FaqWaitlist',
] as const;

export type HomeSection = (typeof HOME_SECTIONS)[number];
export type HeldSection = (typeof HELD_SECTIONS)[number];
