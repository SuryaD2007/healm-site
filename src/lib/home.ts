/**
 * The home page's sections, in the owner's order (December 14, 2026; docs/superpowers/plans/2026-12-14-homepage-v4.md):
 * the afternoon's ten sections plus the evening's two (Task 13). The lifestyle strip carries the dark hero into the
 * light page; What the Cuff tracks follows Sick Warning, the feature it leads with.
 * Each is a component in src/components/home/ whose root element carries data-home="<name>", and each has its own
 * "## <name>" section in docs/COPY.md. src/pages/index.astro renders them in this order inside <main id="main">;
 * tests/home-shell.test.ts and tests/copy-sync.test.ts hold them to it.
 */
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
  'Students',
  'HowItKnows',
  'FaqWaitlist',
] as const;

export type HomeSection = (typeof HOME_SECTIONS)[number];
