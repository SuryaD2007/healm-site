import { appStoreLink } from './app-store.ts';

/**
 * Facts about Healm that appear on more than one page. Change them here only.
 */
export const site = {
  name: 'Healm',
  /** Switch to an address on Healm's own domain when there is one (see CLAUDE.md, Contact). */
  email: 'gethealm@gmail.com',
  /**
   * The App Store ID (only the digits after "id" in the App Store link). While it is null the site shows the
   * waitlist; once set, every main action links to the App Store (src/lib/app-store.ts), the App Store badge
   * replaces the form and the Smart App Banner turns on. See docs/GO_LIVE.md before setting it.
   */
  appStoreId: null as string | null,
  /**
   * The public TestFlight link (https://testflight.apple.com/join/<code>). While it is null nothing shows; once
   * set (and valid, see src/lib/testflight.ts) the Download chapter adds "Try the beta on TestFlight" above the
   * waitlist. Ignored once appStoreId is set: the App Store wins.
   */
  testFlightUrl: null as string | null,
  /**
   * The `web-waitlist` endpoint the Healm app project is building. POST JSON
   * {email, source: "web", website} (website is the honeypot); it answers {ok: true} or {ok: false, error}.
   * A placeholder until the owner sends the real URL; while it is, the form says to email instead.
   */
  waitlistUrl: 'https://REPLACE-WITH-PROJECT-REF.supabase.co/functions/v1/web-waitlist',
  /**
   * When the live waitlist count may show (src/lib/waitlist-count.ts, countToShow). The owner sets these: the
   * smallest count worth showing, and the step it is rounded down to (a whole number, 1 or more). While either is
   * null the count never shows.
   */
  waitlistCount: {
    minToShow: null as number | null,
    roundTo: null as number | null,
  },
  socials: [
    { name: 'TikTok', handle: '@healm.health', url: 'https://www.tiktok.com/@healm.health' },
    { name: 'Instagram', handle: '@healm.health', url: 'https://www.instagram.com/healm.health/' },
    { name: 'X', handle: '@healmhealth', url: 'https://x.com/healmhealth' },
  ],
} as const;

export const appStoreUrl = appStoreLink(site.appStoreId);

/** False while the waitlist URL is still the placeholder. */
export const waitlistReady = !site.waitlistUrl.includes('REPLACE-WITH');
