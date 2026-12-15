/**
 * The home page's sections, in the owner's order (December 14, 2026; docs/superpowers/plans/2026-12-14-homepage-v4.md).
 * Each is a component in src/components/home/ whose root element carries data-home="<name>", and each has its own
 * "## <name>" section in docs/COPY.md. src/pages/index.astro renders them in this order inside <main id="main">;
 * tests/home-shell.test.ts and tests/copy-sync.test.ts hold them to it.
 */
export const HOME_SECTIONS = [
  'PromoBar',
  'HomeHero',
  'InsideStory',
  'SickWarningStory',
  'WhatHealmDoes',
  'CuffLineup',
  'Membership',
  'Students',
  'HowItKnows',
  'FaqWaitlist',
] as const;

export type HomeSection = (typeof HOME_SECTIONS)[number];
