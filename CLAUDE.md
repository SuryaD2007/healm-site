# Healm site

The marketing site for Healm, an iPhone app that scans your skin, hair and body, reads your Apple Health data, and
coaches you through the day. The idea of the site: **the site is a scan**. It must look and feel like the app.

Served by GitHub Pages at https://suryad2007.github.io/healm-site/. `privacy.html` must keep loading at that exact
URL, because App Review links to it. Its source is `src/content/legal/privacy.html`: it must stay at exactly that
path because the App Store links to it. Edit it in place only; never move, rename or delete it.

## Stack

- Astro 7, static output, `build.format: 'file'` (pages are `privacy.html`, `support.html`, `terms.html`).
  `base` is `/healm-site`; for a custom domain set `SITE_URL` and `SITE_BASE=/` and add `public/CNAME`.
- Tailwind CSS 4, driven by `src/styles/tokens.css`. Plain CSS components live in `src/styles/global.css`.
- Interactive pieces are small custom elements in `src/scripts/` (no framework). React islands only where React
  earns it: the 3D scan scene (React Three Fiber + drei, lazy-loaded after first paint).
- Every component is written here from the app's own code. No component libraries (no React Bits, no
  Aceternity, no shadcn registries), and nothing copied from one.
- GSAP + ScrollTrigger for the scroll chapters, Lenis for smooth scrolling, Motion for micro-interactions.
- No other heavy library without asking the owner.
- Commands: `npm run dev` (Astro 7 runs it as a daemon: `npx astro dev stop` / `status` / `logs`),
  `npm run build`, `npm run check`, `npm run poster` (with the dev server running).
- Bundle check: `npm run build && node scripts/check-bundle.mjs` fails if three.js loads before first paint or the eager JS passes its gzip budget.
  Vite's dependency preload lists are off for the browser build (`noDependencyPreload` in astro.config.mjs): every
  lazy import waits for first paint anyway, and the lists cost the home page about 0.75 KB of that budget.
- The hero's 3D: `src/three/head.ts` builds a generic bust from simple shapes and samples it as scan lines
  (seeded, so it is the same every time); `src/three/HeadScene.tsx` draws it; `src/scripts/hero.ts` decides
  when to load it. Change anything that affects the first frame (shape, camera, light, point size), then run
  `npm run poster` so the static render (`src/assets/hero/`) matches the live scene again.
- The 3D Cuff (homepage v4): `src/lib/cuff3d/model.ts` builds it from simple shapes (ported from `research/cuff-3d/`),
  `stage.ts` draws it (one live WebGL renderer per page, shared), `options.ts` holds finishes, sizes, parts and stills
  with no three.js. `src/components/home/CuffStage.astro` shows a still and loads the stage lazily through
  `src/scripts/cuff-stage.ts`. Change anything that affects a first frame (shape, camera, light, finish), then run
  `node scripts/render-cuff.mjs` so the stills (`src/assets/cuff/`) match again; `--qa` writes a check sheet to
  `reports/cuff-qa/`. The style preview (`styleguide.html`) shows the stages.
- The Cuff's studio renders: `npm run renders` (`scripts/render-studio-page.ts`, about half an hour each in software
  WebGL; `--preview` for quick looks into `reports/cuff-renders/`) writes `src/assets/cuff/renders/`, which
  `src/lib/renders.ts` hands out and `src/components/home/CuffPicture.astro` shows with its "Concept design" note.
  Change the model or a finish, then run it again; `tests/renders.test.ts` checks the frame, ground and sizes.
- `src/three` is excluded from Astro's React plugin (astro.config.mjs) because it is mounted by hand, not as
  an island; Fast Refresh would fail there in dev.
- `scripts/cdp.mjs` drives headless Chrome with software WebGL for renders and checks. The gstack browse
  binary has no WebGL, so it only ever sees the static fallback.
- Packages are pinned exactly, each at least two weeks old when added. See docs/SKILLS.md.
- `npm ci` must pass from a clean clone (the deploy runs it). The `overrides` in package.json exist for that:
  `@astrojs/react` 7.1.2 asks for `oxc-transform-react` ^0.145, but `@vitejs/plugin-react` 6.2.1 needs
  0.152 to 0.156, so the override holds both to the direct dependency (0.156.0). Drop it when
  `@astrojs/react` catches up.
- The deploy pins Node 24.13.0 (npm 11.6.2), the version the site is tested on. Newer npm checks the lockfile
  more strictly, so after any dependency change run `npx npm@11.19.1 install --package-lock-only` too and
  check `npm ci` from a clean clone with both before pushing to main.

- `public/.well-known/security.txt` (RFC 9116, contact from `src/lib/site.ts`) is checked by `tests/security-txt.test.ts`: renew its `Expires` (yearly) before it passes.

## Tests and build

- `npm test`: runs `node --test` over `tests/scan.test.ts`, `tests/media.test.ts`, `tests/v3.test.ts`,
  `tests/press.test.ts`, `tests/secrets.test.ts`, `tests/words.test.ts`, `tests/reduced-motion.test.ts`,
  `tests/support-beta.test.ts` and `tests/head.test.ts`.
- Every `tests/*.test.ts` must be listed in package.json's test script; `tests/test-list.test.ts` enforces it.
- `npm run pretest` (npm runs it before every `npm test`): `scripts/ensure-build.mjs` runs `npm run build` when
  `dist/` is missing or older than a source (`src/lib/build-fresh.ts`), because the deploy runs `npm test` on a fresh
  checkout before `npm run build`. The deploy installs ffmpeg for `tests/face-scan.test.ts`. A test must never need a
  local-only file or tool the deploy lacks; `tests/ci-state.test.ts` guards both.
- Prices (`tests/pricing.test.ts`, `tests/prices.test.ts`, run by `npm test`): `src/lib/pricing.ts` throws when
  PRICING.md lacks a value it needs or disagrees with itself, and no file in `src/**/*.{astro,ts,tsx,mdx}` but
  `src/lib/pricing.ts` may write a `$` followed by a digit, except the two sourced figures (urgent care's average
  $220 and the founder's own $300 story, `ALLOWED` in `src/lib/prices.ts`).
- `node scripts/check-pricing-source.mjs` (the end of `npm test`): `vendor/healm/PRICING.md` must equal
  `git -C ~/Developer/Healm show main:docs/PRICING.md` byte for byte (read only; `HEALM_REPO` points it elsewhere).
  Without the Healm repo (GitHub's build) it prints `skipped: Healm repo not here` and passes. When it differs,
  copy Healm main's file again, byte for byte, in a commit that names the Healm commit.
- `npm run build`: `astro build`, the static site into `dist/`.
- `node scripts/check-words.mjs` (run after `npm run build`): checks the built pages for medical claims, fake
  social proof, emoji, competitor names (on every built page, tools too), the footer's safety line and the AI face
  label on any page that shows the face (rules in `src/lib/words.ts`), and prices: a built page may show only
  PRICING.md's prices, each with its own period ("a month", "/yr"), and the two sourced figures, and no price may
  be typed in `src/` (rules in `src/lib/prices.ts`).
- `node scripts/check-head.mjs` (run after `npm run build`): checks each built page's share and search tags (title,
  description, canonical, Open Graph, JSON-LD without ratings, sitemap, robots.txt; rules in `src/lib/head-check.ts`,
  which names the site's address, so change it there too for a custom domain).
- `node scripts/check-third-party.mjs` (run after `npm run build`): fails if a built page would load anything from
  another server; only the waitlist's `fetch` is allowed (rules in `src/lib/third-party.ts`).
- `node scripts/check-safe-html.mjs` (run after `npm run build`): fails if a built page has an inline `on*` handler, a
  `javascript:` URL, or an `<a target="_blank">` without `rel="noopener"` (rules in `src/lib/safe-html.ts`).
- `node scripts/check-names.mjs` (run after `npm run build`): fails if a built `a[href]`, `button` or `role=button` has no
  accessible name (text, aria-label, aria-labelledby, img alt, svg title) or a link is only "click here" or "read more"
  (rules in `src/lib/names.ts`).
- `node scripts/check-placeholders.mjs` (run after `npm run build`): fails if a built page shows TODO, FIXME, TBD, lorem ipsum, undefined, null, NaN, `[object Object]`, a `{{` or `${` marker or an empty `$` slot in visible text or alt, title, aria-label, placeholder or content attributes (rules and the shrink-only allow list in `src/lib/placeholders.ts`).
- `node scripts/check-image-sizes.mjs` (run after `npm run build`): fails if a built `<img>` lacks numeric width and
  height or a loading/decoding attribute, a page has more than 2 eager images, or a src points off the site (rules in `src/lib/image-sizes.ts`).
- `node scripts/check-hidden-links.mjs` (run after `npm run build`): fails if a public page links to a noindex page
  (investors, the tools; rules in `src/lib/hidden-links.ts`, known exceptions in the script's `KNOWN` list).
- `node scripts/check-waitlist-forms.mjs` (run after `npm run build`): fails if a `<healm-waitlist>` has a `data-url` other than
  `site.waitlistUrl` or a `data-ready` that is not `waitlistReady`, a form with an email input sits outside one, a form posts to
  another host, a page links to `#waitlist` without a target, or no page has a waitlist (rules in `src/lib/waitlist-forms-check.ts`).
- `sh scripts/check-doc-links.sh` (no build needed; `--self-test` runs its fixtures): fails if a relative link in
  `docs/*.md`, `CLAUDE.md` or `README.md` points at a missing file; known breaks go in `scripts/doc-links-allow.txt`
  (`file -> target # reason`, shrink only). `npm test` runs both (self-test and real check) through `tests/doc-links.test.ts`.
- `node scripts/check-cuff-images.mjs`: runs at the end of `npm test` (its page rules only on a build newer than
  `src/` and `docs/COPY.md`) and after every `npm run build` through `postbuild`. Every Cuff image sits in a
  `<figure data-cuff-image>` whose visible caption says "Concept design" ("Concept design. AI-generated image." for a
  photo), and every file under `src/assets/home/photos/` and `src/assets/cuff/` is listed in `IMAGE_SOURCES` (rules
  in `src/lib/cuff-images.ts`).
- `npm run postbuild`: npm runs it by itself after every `npm run build` (it is `node scripts/check-cuff-images.mjs`).
- `npm run check`: `astro check` (types and Astro diagnostics).
- `npm run preview`: serves the built site locally, for Lighthouse and accessibility checks.
- `npm run secrets:scan`: gitleaks over the repo's history; needs gitleaks installed. A worker may run it.
- `npm run share-image`: renders `public/share/healm.png` from the share card; needs the dev server running. Run it only when the share card changes.
- `tests/tracked-files.test.ts`: fails if a tracked file is an env file, key, credential, an `.npmrc` token, raw media, a video off the allow list or over 5 MB (rules and allow list in `src/lib/tracked-files.ts`).
- Before merging, `npm test` and `npm run build` must both pass.
- Checking the build: `npm run build && node scripts/check-dist.mjs` (pages, internal links, image alt text, one h1,
  waitlist form labels). It warns, not fails, while the waitlist URL is the REPLACE-WITH placeholder.

## Design rules (from the app)

The app is the source of truth: `~/Developer/Healm` (read-only). Every token in `src/styles/tokens.css` names the
Swift file it came from. Change the app first, then the tokens.

- Use only tokens and the components in `src/styles/global.css` and `src/components/`. No raw colors, sizes or fonts.
- **No shadows, no gradients, no emoji.** Hairlines and space carry hierarchy. Depth in dark sections comes from the
  3D scene and the fixed `.grain` texture. Tailwind's shadow utilities are switched off.
- Type: Instrument Serif for what Healm says and for numbers; the system font for everything else. Sentence case
  everywhere. No all-caps labels, no eyebrow labels, no middle-dot meta strings, no arrows appended to links.
  Numbers use tabular figures (`.tabular`).
- Color: dark (harbor green `#0D1F22`) by default, light sections with `.theme-light`, legal pages `.theme-auto`.
  **Mint `#8FE3CF` (scanTickFilled) is the only accent and it means "scanned".** It stays on dark grounds
  (1.49:1 on white). Signal is amber, never red, for flags only; light signal is 4.42:1, so never body text in it.
- 44 px minimum targets. Visible focus (`:focus-visible`, action color). Pill 24, card 18, callout 14, small 8.
- Motion: the app's curves (`--ease-reveal`, `--ease-move`) and springs (`src/lib/motion.ts`). Motion answers a tap
  or a scroll; the exceptions are the hero's first scan and the breathing head. Every loop goes through
  `FrameLoop`, which pauses off screen and in hidden tabs.
- The scan ring is 60 ticks, filled at most 15 a second, never faster than 4 s for a full ring, one 1.06 pulse.
  The breath square is 4 s per side, in up the left, hold across the top, out down the right, hold across the bottom.
- Reduce Motion: no 3D motion, no pinning, no smooth scroll, only fades. The ring becomes a progress stroke.
- Low power or no WebGL: the static render of the scene and plain fades.
- Mobile first: perfect at 375 px with no sideways scroll. Fewer points and shorter pins on phones.
  Test phones at real browser heights, not only 375 x 812: Safari leaves about 550 (SE) to 750 px of page. The
  pin holds the whole hero from the first scroll, so it must fit; Hero.astro sizes the stage from what's left.
- Budgets: Lighthouse mobile 90+ and desktop 95+ for performance, 95+ for accessibility, best practices and SEO.
  First load under 1.5 MB; the 3D chunk is lazy.
- Run Lighthouse and accessibility checks against a local build (`npm run build && npm run preview`), never
  against the live site.

## Contact

- The contact email is **gethealm@gmail.com**, set once in `src/lib/site.ts` and used everywhere (also in the
  old `index.html`, `privacy.html` and `terms.html`).
- **When the owner buys a domain, switch to an address on it**: change `src/lib/site.ts`, search the repo for
  `gethealm@gmail.com`, and update the app repo's `docs/site/` and in-app contact to match.
- The public TestFlight link goes in `testFlightUrl` in `src/lib/site.ts` (`https://testflight.apple.com/join/<code>`);
  it shows in the Download chapter above the waitlist until `appStoreId` is set.

## App footage

- Real screens come from `~/Developer/healm-content/stills/` and `clips/` (the marketing Footage agent).
  Today (light and dark) exists. The scan, Ask, Live Activity, food quick add, Calm breath and privacy screens
  are being recorded there. Until each appears, its chapter uses a clean placeholder drawn from tokens; check
  that folder at the start of each session and swap in what has landed (AVIF/WebP with fallbacks).

- Clips are cut and encoded with ffmpeg (installed with Homebrew). Screen recordings compress very well
  as H.264. The face in chapter 1 is AI-generated (source in `ai-face-source/`, not committed; recipe in
  docs/AI-FACE.md, `scripts/encode-face-loop.sh`): `face-circle.mp4`, a seamless square loop in which she turns
  left, up, right and down, WebM (VP9) first and MP4 (H.264), each under 1,500,000 bytes, no sound, on the app's
  scan screen with its circle painted out (`src/assets/chapters/scan-screen-clear.png`). The ring is drawn in code
  and follows her head on the video's own clock (`FACE_LOOP` in src/lib/v3.ts); `node scripts/check-face-loop.mjs`
  checks the files, and the face is labelled "AI-generated face for demo" on the screen. Any AI-generated person is labelled as one and never
  presented as a real user. Never show a result screen with a severity, a face map or a product pick: those read
  as medical claims on a marketing page. Any looping video longer than 5 seconds, or looping on, gets a pause
  button.

## Words

- Clear, warm, a bit playful, Gen Z friendly but not slangy. Use the copywriting skill.
- **No medical claims.** Healm does not diagnose, treat or cure, and is not a doctor. No appearance scores.
- No fake testimonials, reviews, ratings or user counts.
- Apple's App Store badge only as Apple supplies it (`public/badges/`), at least 40 px tall.
- Privacy page words change only with the owner's approval. The app repo's `docs/site/` is their source.
- **Prices only from PRICING.md.** The owner approved showing prices (December 14, 2026). Every price comes from
  `src/lib/pricing.ts`, which reads `vendor/healm/PRICING.md`, a byte copy of the app repo's `docs/PRICING.md`;
  never type a price. Video visits have no price yet: never write one. Waitlist only: no deposits, no checkout.
- **Wellness wording only.** Never say "abnormal". Never say "you have X" or name a disease or condition as the
  reader's. Never say "you're sick". Healm gives information, not diagnosis or treatment, and never talks anyone
  out of the ER: emergencies mean call 911.
- **Describe only what exists.** The Healm Cuff, booking a doctor, video visits and home visits are not launched.
  They appear only inside an element marked `data-future` that carries a label `src/lib/future.ts` accepts, and
  never as something you can do today. Roadmap list items (`<li data-future>`): "Coming next", "Later",
  "Coming soon", "Plans can change". Any other `data-future` block: "Coming 2027", "Coming with the Cuff in 2027",
  "Coming later", "Coming soon".

## Skills

Project skills in `.claude/skills/` (sources, commits and licenses in docs/SKILLS.md):

- `web-design-guidelines`: run as a review after each section; rules are pinned in `guidelines.md`.
  Healm overrides its Title Case rule with sentence case.
- `vercel-react-best-practices`: for the React islands.
- `copywriting`, `cro`, `aso`, `ai-seo`, `site-architecture`: for words, structure and SEO.
- The `frontend-design` plugin for every page and component.

### The owner's web skills (December 16, 2026)

47 more skills in `.claude/skills/`, copied from the app repo (`~/Developer/Healm/skills-library/web/` and
`~/Developer/Healm/.claude/skills/`); sources and notes in docs/SKILLS.md.

**Standing rule (the owner):** before solving any problem, check the installed skills and use the ones that
match. Name the skills you used in each task report.

Which skills, by job (the owner's list):

- Planning: superpowers:writing-plans. Building and site checks: superpowers:test-driven-development. Any bug or
  failed check: superpowers:systematic-debugging first, never guess.
- Overall design and layout: frontend-design, web-design-engineer, landing-page-design,
  build-awwwards-quality-sites, apple-design, brand-identity-and-design-principles, grid-and-spacing, better-layout.
- Look and feel benchmark: tastemaker on the screenshots in `research/benchmark/` to capture a premium mood
  (spacing, contrast, warmth). Borrow the feel, never their colors, text or assets, and never name them on the site.
- Type and color: typography-system, better-typography, better-colors.
- 3D Cuff: threejs, webgl-3d-object, add-mouse-driven-orbit, beautiful-shadows.
- Scroll and motion: cinematic-gsap-lenis-motion-system, gsap-scrolltrigger-storytelling,
  cinematic-scroll-storytelling, scroll-scrubbed-visual-sequence, staggered-word-reveal, masked-reveal,
  number-details, emil-design-eng, animation-vocabulary. Then review-animations and improve-animations on every
  animated section.
- Imagery: iconography-and-imagery, image-first-grid-layout, progressive-blur, no-ai-design-slop.
- Pricing and waitlist: pricing-page, laws-of-ux-and-psychology, ethical-design-and-dark-patterns (no pressure
  tricks).
- Words: ux-writing-and-content, better-writing, with copywriting.
- Quality gates on every section before it is done: interface-review, audit-ai-design-slop,
  better-accessibility, accessibility-and-inclusive-design, responsive-and-multi-device,
  performance-and-perceived-speed.

**This file wins over any skill.** A read of all 47 (December 16, 2026; the table is in docs/SKILLS.md) found these
conflicts, so where a skill says otherwise:

1. Skills never override this file or `tokens.css`. When a skill gives a color, font, size, spacing value, easing
   curve or component, use the site's token or component instead. Fonts and the palette are fixed by the app: no
   new pairings, no generated colors. A skill's palette (clean-minimal-beige-light-mode, landing-page-design,
   web-design-engineer, brand-identity-and-design-principles) is never used; take only its spacing and calm.
2. No CSS shadow, drop-shadow, gradient (masks and text gradients too), glass or frosted blur, and no emoji, whatever a
   skill (beautiful-shadows, progressive-blur, apple-design, better-ui) suggests. Inside the 3D scene and its renders
   a soft contact shadow and real metal reflections are fine (the owner's render brief): baked or contact shadows, not
   live shadow maps.
3. Sentence case. No uppercase labels, eyebrows, badges or numbered markers (01, 02, 03), whatever number-details or
   any other skill shows.
4. Never run a skill's scripts (tastemaker's `fetch_photos.py`, `fetch_icons.py`, `check_domains.py` and the rest),
   `npx`, `npm i` or `pip` commands, and never fetch from Iconify, Openverse, Pixabay, Unsplash, Google Fonts,
   jsDelivr, unpkg, cdnjs, `cdn.tailwindcss.com` or any component registry. Packages come only from the
   exact-pinned list in `package.json`; no new heavy library without asking the owner.
5. Never copy from a skill's `demo/`, `assets/` or `source.json` (they bundle other three.js builds, fonts and
   photos). Skills are for ideas; code is written here from the app's own code.
6. No stock photos, photo avatars, logo walls, testimonials, ratings, user counts, trial or guarantee lines,
   countdowns, scarcity or "offer ends" wording, even where a skill recommends them (landing-page, pricing-page,
   image-first-grid-layout, laws-of-ux-and-psychology). Prices only from PRICING.md.
7. No preloader, custom cursor, magnetic hover or autoplaying intro. Motion answers a tap or a scroll, except the
   hero's first scan and the breathing head.
8. Every animation loop goes through `FrameLoop`. Under Reduce Motion: no pinning, no scrub, no smooth scroll, no
   3D motion, fades only, whichever skill's snippet says otherwise (gsap-scrolltrigger-storytelling and
   animation-on-scroll have none).
9. Any video that loops, or runs longer than 5 seconds, gets a pause button.
10. interface-review runs on the local diff only: no `gh`, no fetch of pull-request refs, no new worktrees.
11. Skills never write outside the repo (tastemaker's `~/.tastemaker` and `~/.ideagram`); improve-animations writes
    only under `plans/`.
12. The 3D uses three.js through React Three Fiber and drei in the lazy chunk (and the Cuff module's own code). A
    skill's raw three.js (threejs, webgl-3d-object) is read for ideas only, with colors from tokens.
13. The mengto-web-design skills are drafts (their README says so).

## Read-only sources

- `~/Developer/Healm`: tokens, sounds (`Healm/Resources/Sounds`), icon, the `waitlist` edge function.
  Never edit it. The Supabase plugin is read-only here: never change anything in Supabase.
- `~/Developer/healm-content`: stills and clips from the marketing footage agent.
- The guard hook (`.claude/hooks/bash_guard.py`, from the app) asks before broad deletes, paths outside this repo,
  any write into those two folders, and git history changes outside this repo.

## Git

- `~/Developer/healm-site` is its own repo. **The home folder `/Users/gunnu` is a separate git repo; never commit
  to it.** Check with `git rev-parse --show-toplevel` before any commit.
- Work on `site-v3`. Merge to `main` only after the owner approves. Never force-push. Delete the branch after merge.
- GitHub Pages deploys from `main` through a GitHub Action.
- Never commit `.env*`, `.claude/settings.local.json`, or anything with a key.
- The repos stay private: never make healm-site or any other Healm repo public.

## Never do

- Never move, rename or delete `src/content/legal/privacy.html`.
- Never run Lighthouse or accessibility checks against the live site; use a local build.
- Never make healm-site or any other Healm repo public.
- Never edit `~/Developer/Healm` or `~/Developer/healm-content`.
- Never change anything in Supabase.
- Never commit to the home-folder repo `/Users/gunnu`.
- Never force-push, and never merge to `main` without the owner's approval.
- Never commit `.env*`, `.claude/settings.local.json` or keys.
- No medical claims, no fake testimonials, reviews or user counts.
- No shadows, no gradients, no emoji.
- Never type a price: every price on the site comes from `src/lib/pricing.ts` (`vendor/healm/PRICING.md`). Video
  visits have no price: never write one. Waitlist only: no deposits, no checkout.
- Never say "abnormal", "you have X" or "you're sick", and never talk anyone out of the ER: emergencies mean call 911.
- Never describe the Cuff, doctor booking, video visits or home visits as available today; only inside a `data-future` element with a label `src/lib/future.ts` accepts: "Coming next", "Later", "Coming soon", "Plans can change" (roadmap `<li>`), or "Coming 2027", "Coming with the Cuff in 2027", "Coming later", "Coming soon" (any other block).
