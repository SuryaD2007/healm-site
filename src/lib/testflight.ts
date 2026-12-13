import { site, appStoreUrl } from './site.ts';

const PREFIX = 'https://testflight.apple.com/join/';

/** Null when the URL is an acceptable TestFlight join link, otherwise what is wrong with it. */
export function testFlightProblem(url: string): string | null {
  const code = url.startsWith(PREFIX) ? url.slice(PREFIX.length) : '';
  if (code.length >= 8 && /^[A-Za-z0-9]+$/.test(code)) return null;
  return 'Use the TestFlight join link, with a code of 8 or more letters or digits and no query, hash or trailing slash.';
}

/** The beta link to show: only when set and valid, and never once the App Store link exists. */
export function pickTestFlightLink(testFlightUrl: string | null, appStore: string | null): string | null {
  if (appStore) return null;
  if (!testFlightUrl || testFlightProblem(testFlightUrl)) return null;
  return testFlightUrl;
}

export const testFlightLink = pickTestFlightLink(site.testFlightUrl, appStoreUrl);
