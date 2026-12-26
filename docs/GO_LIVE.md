# Going live: the waitlist and the TestFlight link

Two switches, both in `src/lib/site.ts`. Do them one at a time, each in its own commit.

## 1. The live waitlist

**Change:** the `site.waitlistUrl` line in `src/lib/site.ts`. Today it holds a placeholder address (its host
starts with the words "replace with project ref" in capitals). Replace the whole value with the Healm project's
endpoint: `https://<project-ref>.supabase.co/functions/v1/web-waitlist`. Never put keys or secrets in the site.

`waitlistReady` (a separate export of site.ts) turns true by itself once the placeholder text is gone; do not
edit it.

**Signal that it took effect:** while the placeholder is there, `npm run build && node scripts/check-dist.mjs`
prints a warning that the waitlist URL is still the placeholder. After the switch and a rebuild, that warning is gone.

**Tests to check:** `tests/waitlist.test.ts` follows the URL by itself (its last test only asserts the off state
while the placeholder is there), so it should need no change. If any other test fails because it expected the
placeholder, update it in the same commit.

## 2. The TestFlight link

**Change:** the `site.testFlightUrl` line in `src/lib/site.ts`, from `null` to the public join link,
`'https://testflight.apple.com/join/<code>'`. It must pass `src/lib/testflight.ts` (https, that host, `/join/`
and a code, no query, hash or trailing slash). It is ignored once `site.appStoreId` is set: the App Store wins.

**Tests to update:** `tests/testflight.test.ts` has the test "the link is off today", which asserts the link is
null. Change it in the same commit to expect the new link.

`tests/support-beta.test.ts` has the test "built support page has the beta section and no TestFlight link". After
the switch and a rebuild, the support page (src/pages/support.astro) shows the TestFlight join link and "The beta
is open: join it on TestFlight" instead of "When the beta opens, its link will be on the home page.", so this test
fails in `npm test`. Change it in the same commit to expect the join link and the "The beta is open" sentence.

## The waitlist count (optional)

**Change:** the two values under `site.waitlistCount` in `src/lib/site.ts`, both `null` today and set by the
owner. The count stays hidden until both are set: while either is `null`, `countToShow` (src/lib/waitlist-count.ts)
returns null and no count shows.

- `minToShow`: no count shows below this number.
- `roundTo`: the count shown is rounded down to a multiple of this number.

A count that rounds down to 0 (for example 60 with `roundTo` 100) never shows, so the line never says "0 people".

The count is read from the live waitlist, so it only works after the live `site.waitlistUrl` is set (step 1).
Once both hold, the waitlist form shows one line under it ("1,200 people have joined the waitlist.", docs/COPY.md)
after the page loads; if the count can't be read, the line stays hidden. Turning it on adds about 0.1 KB gzip to
the home page's first-load JavaScript, which is at its budget today, so run `npm run build && node
scripts/check-bundle.mjs` and make room if it fails.

**Tests to check:** `tests/waitlist-count.test.ts`, `tests/waitlist-count-show.test.ts` and `tests/go-live-doc.test.ts`.

**Turn it back off:** set either value back to `null` and rebuild (`npm run build`).

## Checks for either switch

`node scripts/go-live-status.mjs` shows what is still unset.
`node scripts/go-live-status.mjs --require waitlist` prints the same lines and exits 1 until the waitlist settings are set.

1. `npm test` (it builds first when needed and ends with the after-build check, scripts/check-cuff-images.mjs).
2. `npm run check`.
3. `npm run build` (which runs `npm run postbuild` by itself), then, on the fresh build:
   `node scripts/check-third-party.mjs` (the waitlist `fetch` is the only allowed outside call),
   `node scripts/check-store.mjs` and `node scripts/check-placeholders.mjs`.

## Preview locally

`npm run build && npm run preview`, then open the local address it prints. Never check the live site.

On a phone-sized window (375 px wide) and on desktop:

- Waitlist: send a test address. The form submits and shows the success message, or the error message if the
  server refuses. The honeypot field ("website") stays hidden. Before the switch, the form says to email instead.
- TestFlight: "Try the beta on TestFlight" shows above the waitlist in the Download chapter, and the link opens
  the TestFlight join page.

## Undo

Put the placeholder back in `site.waitlistUrl`, or `null` back in `site.testFlightUrl`, revert any test you
changed, and rebuild (`npm run build`).

## Privacy

The privacy page (`src/content/legal/privacy.html`) already covers the website waitlist email. Nothing to change
there.

## Publishing

Pushing main is the owner's "Push healm-site main live?" approval on their phone. A worker never pushes.
