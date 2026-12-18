# Homepage v4 on main: what would fail

- v4 commit tested: `7c09abf` (`foreman/homepage-v4`, a snapshot: v4 tasks were still merging).
- main commit compared: `16f0af8` (the commit this task branch is now based on). Merge base: `b40ee4d` (December 14). Main has 86 commits since.
- Since `6fbed3b` (the main commit this doc was first written against), main added exactly one test, `tests/a11y.test.ts` (in main's `package.json` test list), with its rules in `src/lib/a11y-check.ts` and its doc `docs/A11Y.md`. It is covered below.
- Written December 18, 2026 by task t-1218-1608-40be (it restarts t-1217-1609-a113).

## How this was tested

1. `git archive foreman/homepage-v4` into a git-ignored folder, `npm ci`, `npm run build` (8 pages built; v4's own
   `postbuild`, `scripts/check-cuff-images.mjs`, passes).
2. That folder was turned into what the merge would give. Main's files that v4 never touched (77 files: its tests,
   `scripts/check-*.mjs`, `scripts/page-weight.budget.json`, `src/lib/{image-sizes,names,placeholders,safe-html,
   test-focus,tracked-files}.ts`, `public/media/ai-face.*`, `public/.well-known/security.txt` and the v3 components)
   were copied over it. For the four files both sides changed: `package.json` got the union of both test lists
   (v4's `renders` and `postbuild` scripts kept, v4's two closing steps kept at the end), `CLAUDE.md` got main's
   two new command lines (secrets scan and share image), `src/pages/styleguide.astro` got main's one added
   attribute, `docs/SKILLS.md` was left alone (no check reads it). Then `npm run build` again.
3. Every `tests/*.test.ts` (72 files, with `tests/a11y.test.ts` added in a second pass) was run on its own with `node --test`, and every `scripts/check-*.mjs`
   (20 files) on its own, from inside that folder, against its `dist/`. Nothing used the network.
4. After the first run, small fixes (seven edits; the typed-price one in four files) were tried in that throwaway folder only (not committed here), the site
   was rebuilt and everything re-run. The fixes marked "tried" in the Fix list passed. Nothing in v4 or main was changed.

Totals over all 92 checks (72 test files and 20 scripts): 80 pass, 12 fail, 0 can't tell. The 12 fails are listed below.
Two caveats, neither a "can't tell": `tests/pricing.test.ts` and `scripts/check-pricing-source.mjs` found no Healm
app repo (`HEALM_REPO` pointed nowhere), so the byte comparison of `vendor/healm/PRICING.md` with the app repo's copy
printed "skipped" and passed, as it does on GitHub's build; and `npm run check` (`astro check`) was not run.

## Checks on main that v4 lacks

Tests (24, all in `tests/`, all listed in main's `package.json` test script):

- `tests/a11y.test.ts`: every built `<img>` has an `alt` attribute (empty is fine for a decorative image) and every form `input`, `select` and `textarea` has an accessible label (rules in `src/lib/a11y-check.ts`, notes in `docs/A11Y.md`). Added to main after the first version of this doc.
- `tests/asset-refs.test.ts`: every local asset a built page points at exists in `dist/`.
- `tests/claude-commands.test.ts`: every npm script is named in `CLAUDE.md` as `npm run <name>`, every npm command it names exists, and its safety lines stay.
- `tests/contrast.test.ts`: WCAG contrast of the site's text colors, read from `src/styles/tokens.css`.
- `tests/cuff-facts.test.ts`: every Cuff model and size on a built page matches the locked Cuff facts.
- `tests/deploy-workflow.test.ts`: the deploy workflow keeps pinned actions, least permissions, safe triggers and ordered steps (fixtures in `tests/fixtures/deploy-workflow/`).
- `tests/dist-files.test.ts`: `dist/` ships only allowed file types, nothing oversized, and still builds `privacy.html`.
- `tests/focus-visible.test.ts`: no outline is removed without a `:focus-visible` style.
- `tests/fonts.test.ts`: web fonts are local woff2 with `font-display: swap`, preloads are right, every family is used.
- `tests/icons.test.ts`: every page links a favicon and an apple-touch-icon of the right size, served by the site.
- `tests/ids.test.ts`: no duplicate ids; every label, aria reference and `#` link points at an id that exists.
- `tests/image-sizes.test.ts`: the image rules for built pages (width and height, loading attribute, at most 2 eager images, no off-site src), using `src/lib/image-sizes.ts`.
- `tests/lang-viewport.test.ts`: every page sets `html lang` and one zoomable viewport.
- `tests/names.test.ts`: every link and button has an accessible name; no link is only "click here" or "read more" (`src/lib/names.ts`).
- `tests/no-skip.test.ts`: no test file may skip or focus a test unless `tests/skip-allow.json` lists it with a reason (shrink-only).
- `tests/outbound-links.test.ts`: every link to another host uses https and a host on `tests/outbound-links-allow.json`.
- `tests/page-weight.test.ts`: the build is within `scripts/page-weight.budget.json`, plus planted fixtures.
- `tests/placeholders.test.ts`: no placeholder text or template marker shows on a built page (`src/lib/placeholders.ts`).
- `tests/safe-html.test.ts`: no inline `on*` handler, no `javascript:` URL, no `target="_blank"` without `rel="noopener"` (`src/lib/safe-html.ts`).
- `tests/security-txt.test.ts`: `dist/.well-known/security.txt` follows RFC 9116 and has not expired.
- `tests/signal-use.test.ts`: the signal and skin marker colors never color ordinary text (they fail text contrast on white).
- `tests/titles.test.ts`: indexable pages have one title (10 to 60) and one description (50 to 160), unique across pages.
- `tests/tracked-files.test.ts`: no tracked env file, key, credential, raw media, video off the allow list, or file over 5 MB (`src/lib/tracked-files.ts`).
- `tests/video-tags.test.ts`: every `<video>` is muted if it autoplays, plays inline, has a poster, never preloads everything, points at files that exist, and has a name or is decorative.

After-build check scripts (6, all in `scripts/`):

- `scripts/check-face-loop.mjs`: the face-circle video files (WebM and MP4, size limits, no sound).
- `scripts/check-image-sizes.mjs`: the same image rules as the test, on the built pages.
- `scripts/check-names.mjs`: accessible names, on the built pages.
- `scripts/check-page-weight.mjs`: bytes per page and bucket against `scripts/page-weight.budget.json`.
- `scripts/check-placeholders.mjs`: placeholder text and template markers, on the built pages.
- `scripts/check-safe-html.mjs`: the safe-HTML rules, on the built pages.

Helper files on main that v4 also lacks and that the checks need: `scripts/page-weight.budget.json`,
`tests/skip-allow.json`, `tests/outbound-links-allow.json`, `tests/fixtures/deploy-workflow/*.yml`,
`tests/fixtures/no-skip/*.ts`, `src/lib/{image-sizes,names,placeholders,safe-html,test-focus,tracked-files}.ts`,
`scripts/encode-face-loop.sh`, `scripts/render-face-loop-sheet.mjs`. All of them come with the merge without a conflict.

Checks v4 has that main also changed: `tests/media.test.ts` and `tests/v3.test.ts` (rows below). No
`scripts/check-*.mjs` that v4 has was changed by main.

## Checks on main that v4 would fail

Result per check, from running it on the merged tree described above (before any fix). First the 24 + 6 checks v4 lacks,
then the two v4 has that main changed, then three that v4 already has and that fail only because of files coming from main.

| Check | Result | Where and why |
| --- | --- | --- |
| `tests/a11y.test.ts` | pass | 9 of 9 cases pass on the rebuilt merged tree: every `<img>` has `alt` and every form control has a label on all 8 pages. Its helper `src/lib/a11y-check.ts:20` is what trips the typed-price rule in the `scripts/check-words.mjs` row below. |
| `tests/asset-refs.test.ts` | pass | |
| `tests/claude-commands.test.ts` | fail | v4 `package.json:13` adds the script `postbuild`; `CLAUDE.md` says "through `postbuild`" in prose but never writes `npm run postbuild`, which the test looks for. (v4's other new script, `renders`, is named in `CLAUDE.md` and passes. Main's lines for `secrets:scan` and `share-image` arrive with the merge.) |
| `tests/contrast.test.ts` | pass | |
| `tests/cuff-facts.test.ts` | pass | |
| `tests/deploy-workflow.test.ts` | pass | |
| `tests/dist-files.test.ts` | fail | 14 built files in `dist/_astro/` end in `.jpeg` (for example `black-pro.*.jpeg`, `gold-display.*.jpeg`); the allowed extension is `jpg`. They come from `format: 'jpeg'` at `src/components/home/HomeHero.astro:72` and `src/components/home/CuffPicture.astro:60`. |
| `tests/focus-visible.test.ts` | pass | |
| `tests/fonts.test.ts` | pass | |
| `tests/icons.test.ts` | pass | |
| `tests/ids.test.ts` | pass | |
| `tests/image-sizes.test.ts` | pass | The test itself uses fixtures; the real-build rule is in `scripts/check-image-sizes.mjs` below. |
| `tests/lang-viewport.test.ts` | pass | |
| `tests/names.test.ts` | pass | |
| `tests/no-skip.test.ts` | fail | Twelve skips in v4's tests, none on the allow list: `tests/copy-sync.test.ts:88` and `:202`, `tests/cuff-lineup.test.ts:723`, `tests/cuff-tracks.test.ts:1153`, `tests/cuff3d.test.ts:596`, `tests/face-scan.test.ts:281` and `:300`, `tests/home-shell.test.ts:143` and `:286`, `tests/pricing.test.ts:193`, `:200`, `:207`. Each skips when `dist/` is missing or old, or when `ffprobe`, `ffmpeg` or `git` is missing. |
| `tests/outbound-links.test.ts` | pass | |
| `tests/page-weight.test.ts` | fail | The real build is over budget on all 8 pages, see `scripts/check-page-weight.mjs` below. The three planted-fixture cases pass. |
| `tests/placeholders.test.ts` | pass | |
| `tests/safe-html.test.ts` | pass | |
| `tests/security-txt.test.ts` | pass | |
| `tests/signal-use.test.ts` | fail | `src/components/home/MiniChart.astro:115` (`.mc-flag`) and `src/components/home/SickWarningStory.astro:362` (`.sw-flag`) set `color: var(--signal)`. `.sw-flag` is a text span (`SickWarningStory.astro:91`) on the dark panel; `.mc-flag` colors a mark in the Cuff tracks chart. The test says never to change a color to pass; see the open questions. |
| `tests/titles.test.ts` | pass | |
| `tests/tracked-files.test.ts` | fail | The test reads `git ls-files`, which is empty in the throwaway folder, so it passes there without checking anything. Its rule (`checkTracked`) was run on v4's file list plus main's instead: 3 problems. `public/media/ai-face-scan.mp4` (1,470,191 bytes), `public/media/ai-face-scan.webm` (822,930 bytes) and `research/cuff-3d/face-circle.mp4` (3,556,857 bytes) are videos not on `ALLOWED_VIDEOS` (`src/lib/tracked-files.ts:2`). |
| `tests/video-tags.test.ts` | fail | `<video>` at `src/components/home/FaceScanDemo.astro:87` has no `poster` attribute (reported as `index.html:8 no poster`). v4 chose that on purpose: `tests/face-scan-demo.test.ts:446` requires "no poster" and shows the poster as a `<picture>` under the video. |
| `tests/media.test.ts` (v4 has it, main changed it) | pass | |
| `tests/v3.test.ts` (v4 has it, main changed it) | pass | |
| `tests/face-scan-demo.test.ts` (v4's own) | fail | Its two `check-words` cases (`:549` and `:614`) fail for the typed-price reason in the `scripts/check-words.mjs` row. They pass once that is fixed. |
| `tests/prices.test.ts` (v4's own) | fail | The "no price typed in `src/`" test finds the same four places as the `scripts/check-words.mjs` row: `src/lib/a11y-check.ts:20`, `src/lib/image-sizes.ts:20`, `src/lib/names.ts:15` and `src/lib/safe-html.ts:9`. |
| `scripts/check-face-loop.mjs` | pass | |
| `scripts/check-image-sizes.mjs` | fail | `index.html` has 5 images with no `loading` attribute (limit 2). Three are the finish swatches at `src/components/home/HomeHero.astro:191-197` (`fetchpriority="low"`, no `loading`), one is the hero's empty swap image at `HomeHero.astro:164`, one is the hero Cuff still. |
| `scripts/check-names.mjs` | pass | |
| `scripts/check-page-weight.mjs` | fail | 13 findings on 8 pages (bytes on disk against budget). `index.html`: page 180,493 (102,400), assets 170,781 (157,696), lazy 333,435 (304,128), media 822,930 (630,784; the 822,930-byte `ai-face-scan.webm`). `investors`, `press`, `privacy`, `support`, `terms`: assets 83,494 (67,584) each, because the one shared stylesheet is 62,146 bytes (main's build measured 54,273 for the same pages, font included). `share-card.html`: assets 92,194 (78,848). `styleguide.html`: page 65,963 (57,344), assets 96,698 (78,848), lazy 168,871 (11,264). `src/pages/index.astro:23` imports the new `src/styles/home.css`, but only the index imports it, so why every page's stylesheet grew was not traced. |
| `scripts/check-placeholders.mjs` | pass | |
| `scripts/check-safe-html.mjs` | pass | |
| `scripts/check-words.mjs` (v4 has it, v4 changed it) | fail | v4's new rule "no price typed in `src/`" (a dollar sign followed by a digit) trips on four regex replacement strings in main's new helper files: `src/lib/a11y-check.ts:20`, `src/lib/image-sizes.ts:20`, `src/lib/names.ts:15` and `src/lib/safe-html.ts:9` (each has the two group references in its `.replace(..., '...')` call). Built pages themselves pass the words check. |

Every other check passed on the merged tree: the other 44 test files and 13 after-build scripts that v4 already has
(`scripts/check-bundle.mjs`, `check-cuff-images.mjs`, `check-dist.mjs`, `check-contact.mjs`, `check-footnotes.mjs`,
`check-future.mjs`, `check-head.mjs`, `check-hidden-links.mjs`, `check-legal.mjs`, `check-press-kit.mjs`,
`check-pricing-source.mjs` (skipped, see above), `check-store.mjs`, `check-third-party.mjs`).

Counts by row of the table above: 35 rows, 23 pass, 12 fail, 0 can't tell.

## Merge conflicts

From a trial merge of `foreman/homepage-v4` into main (on a throwaway branch, aborted afterwards). Files both sides
changed since the merge base `b40ee4d`:

- `package.json`: **conflict.** Both sides edited the single long `"test"` line (main added 24 tests, v4 added 21 tests and a trailing `&& node scripts/check-pricing-source.mjs && node scripts/check-cuff-images.mjs`), and v4 added the `postbuild` and `renders` scripts next to it. Resolve by keeping every test from both lists and v4's two closing steps; `tests/test-list.test.ts` then passes. The lockfile and dependencies are unchanged on both sides.
- `CLAUDE.md`: merged cleanly (different paragraphs: main added the check-script lines and the skills section, v4 added the 3D Cuff, prices and `check-cuff-images` lines). Needs one more line for `npm run postbuild` (Fix list 2). The privacy-path safety line is intact in both.
- `docs/SKILLS.md`: merged cleanly.
- `src/pages/styleguide.astro`: merged cleanly (main added `decoding="async"` to one badge image; v4 added two Cuff sections elsewhere in the file).

Every other changed file is on one side only, so nothing else conflicts. The merge's worst case is not a conflict but the
list above: all of main's after-build checks start running on v4's pages.

## Fix list

In the order to do them. Items marked "tried" were applied in the throwaway folder, the site rebuilt and the check re-run: they pass.

1. Merge `package.json`: union of both test lists, keep `postbuild` and `renders`, keep `&& node scripts/check-pricing-source.mjs && node scripts/check-cuff-images.mjs` at the end. This is the only textual conflict.
2. `CLAUDE.md`: add one short line that writes `npm run postbuild` (it runs `scripts/check-cuff-images.mjs` after each build). Fixes `tests/claude-commands.test.ts`. Not tried (it is one line; the other two missing lines come from main in the merge).
3. In main's four helper files `src/lib/a11y-check.ts:20`, `src/lib/image-sizes.ts:20`, `src/lib/names.ts:15` and `src/lib/safe-html.ts:9`, replace the `'...'` replacement string with a function that returns the open and close tags, for example `(_all, open, _tag, close) => open + close`, so no dollar-and-digit text remains in `src/`. Fixes `scripts/check-words.mjs`, `tests/prices.test.ts` and the two `tests/face-scan-demo.test.ts` cases. Tried on all four files: with `a11y-check.ts` still unfixed, `scripts/check-words.mjs` printed exactly the two findings for `src/lib/a11y-check.ts:20`; after the fourth fix it prints "ok: 8 pages", and `tests/a11y.test.ts`, `tests/prices.test.ts` and `tests/face-scan-demo.test.ts` pass.
4. `format: 'jpeg'` to `format: 'jpg'` at `src/components/home/HomeHero.astro:72` and `src/components/home/CuffPicture.astro:60`. Fixes `tests/dist-files.test.ts`. Tried (all 14 files now end in `.jpg`; `scripts/check-cuff-images.mjs` and the Cuff image tests still pass).
5. Add `loading="lazy"` to the three swatch images at `src/components/home/HomeHero.astro:191-197`. That leaves two eager images (the limit). Fixes `scripts/check-image-sizes.mjs`. Tried.
6. `src/components/home/FaceScanDemo.astro:87`: give the `<video>` a `poster` (the same file the `<picture>` above it shows), and change `tests/face-scan-demo.test.ts:446` to expect it; or exempt this video in `tests/video-tags.test.ts`. Needs the owner's pick (open question 2). Fixes `tests/video-tags.test.ts`. Not tried.
7. `tests/signal-use.test.ts`: for `.mc-flag` (`MiniChart.astro:115`) and `.sw-flag` (`SickWarningStory.astro:362`), either stop using `color` where the mark is a drawn shape (use `stroke` or `fill`), or add an `ALLOWED` entry with reason and large-type note. Needs the owner's pick (open question 3). Not tried.
8. `tests/no-skip.test.ts`: remove the twelve skips, or list each file in `tests/skip-allow.json` with its reason. Needs the owner's pick (open question 4). Not tried.
9. `src/lib/tracked-files.ts`: add `public/media/ai-face-scan.mp4` and `public/media/ai-face-scan.webm` to `ALLOWED_VIDEOS`; and decide `research/cuff-3d/face-circle.mp4` (allow it, or stop tracking it). Needs the owner's pick (open question 5). Not tried.
10. Last, once 1 to 9 are in and the site is rebuilt: `node scripts/check-page-weight.mjs --write` to re-measure `scripts/page-weight.budget.json`, after the owner accepts the new sizes (open question 1). Without it, `tests/page-weight.test.ts` and `scripts/check-page-weight.mjs` fail on all 8 pages.
11. Then run the full gate on the merged tree: `npm ci`, `npm run build`, `npm test`, and each `node scripts/check-*.mjs` from `CLAUDE.md`. The checks that read git (`tests/tracked-files.test.ts`) only mean something in a real checkout; this doc's run used a file list instead.

## Open questions for the owner

1. **Page weight.** v4's home page is 180,493 bytes of HTML against a 102,400 budget, and the shared stylesheet grew by about 29 KB on every page (privacy, support, terms, press and investors too). The budget file rule is "measured, rounded up to 10 KB, plus 10%". Do you accept v4's sizes and re-measure the budget (`--write`), or should v4 get smaller first (for example the home page's 822,930-byte face video in the media bucket, or the stylesheet that every page loads)? The styleguide's lazy bucket went from 11,264 to 168,871 because it now shows the Cuff stages.
2. **Video poster.** The page-wide rule says every video has a poster. v4's face-scan demo deliberately has none, so a visitor who never scrolls to it downloads no video bytes, and the still is a `<picture>` under it. Adding a `poster` attribute makes the browser fetch that same still a second time. Change v4's design and test, or add an exception to the check?
3. **Signal color on text.** The check says amber (`--signal`) must not color ordinary text (4.42:1 on white). `.sw-flag` is a small caption on the dark panel, `.mc-flag` colors a mark in a chart. Is amber on the dark panel fine and worth an allow-list entry (the test file says it is read-only for colors), or should the flag text use the ink color with an amber mark beside it?
4. **Skips in v4's tests.** Main's rule says no test may skip unless allow-listed, and the allow list is shrink-only. Should the built-page tests (`copy-sync`, `cuff-lineup`, `cuff-tracks`, `cuff3d`, `home-shell`) fail when there is no fresh build, as main's other after-build tests do, and the tool-dependent ones (`ffprobe`, `ffmpeg`, `git`) get allow-list entries with reasons?
5. **Videos in git.** The two face-scan videos (1,470,191 and 822,930 bytes) are real site media and fit the 5 MB limit: allow-list them? `research/cuff-3d/face-circle.mp4` (3,556,857 bytes) is a research file in v4; keep it tracked on the allow list, or remove it from git (a deletion needs your OK)?
6. **Not covered by this run.** `npm run check` (types), Lighthouse and the accessibility pass were not run here, and the Healm app repo was not read, so the byte match of `vendor/healm/PRICING.md` with the app repo's `docs/PRICING.md` was not checked. They belong to the bring-v4-onto-main task.
