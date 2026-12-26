/**
 * The site's main action, in one place: join the waitlist until the app is out, then the App Store. The owner flips it
 * with one setting, site.appStoreId (src/lib/site.ts; docs/GO_LIVE.md, "When the app is in the App Store"). Pure: it
 * takes the ID, so tests/app-store-switch.test.ts can check both cases. The words are in docs/COPY.md.
 *
 * The Cuff is not sold in the App Store, so the Cuff lineup's button (src/components/home/CuffLineup.astro) does not
 * use this.
 */

export interface MainAction {
  label: string;
  href: string;
}

export interface MainActionOptions {
  /** The header's short App Store label. */
  short?: boolean;
  /** The home page's address (url()), for a link on every page; leave it out on the home page itself. */
  home?: string;
}

/** The app's App Store page, or null while there is no ID (null or empty). */
export function appStoreLink(appStoreId: string | null): string | null {
  return appStoreId ? `https://apps.apple.com/app/id${appStoreId}` : null;
}

/** The main action's label and link. */
export function mainAction(appStoreId: string | null, { short = false, home = '' }: MainActionOptions = {}): MainAction {
  const store = appStoreLink(appStoreId);
  if (store) return { label: short ? 'Get the app' : 'Get Healm on the App Store', href: store };
  return { label: 'Join the waitlist', href: `${home}#waitlist` };
}
