# Press facts: the press page and press kit, checked against the facts audit

[FACTS-AUDIT.md](FACTS-AUDIT.md) checked the home, FAQ and support words against the app's code and left out the press kit ("What was not audited"). This file lists every factual claim on the press page and in the press kit's text and matches each to the audit row that already settled the same claim. The app's own open list is [FACTS-OPEN.md](FACTS-OPEN.md); the approved press words are in [COPY.md](COPY.md) (the /press part).

- **Press page:** `src/pages/press.astro`. The description is `pressDescription` in `src/lib/press.ts:6-7`.
- **Press kit text:** the zip's `README.txt` (`src/pages/healm-press-kit.zip.ts:15-25`), which reuses `pressDescription`, the founder line and `pressUsage`. The files in `scripts/press-kit.mjs` are copies of the app's icon and the Footage agent's stills; the script itself makes no claim.
- **Audit it relies on:** FACTS-AUDIT.md, Healm main at 366e303 (December 23, 2026). No row here is a new check of the app's code: each verdict is the matching audit row's verdict. "Not audited" means no audit row covers the claim.
- **Written:** December 26, 2026. The press page has no price, no Cuff, no doctor or video-visit claim and no feature marked coming, so PRICING.md and the `data-future` labels do not apply to it.

## Claims

| Claim | File and line | Audit id | Verdict | What to do |
| --- | --- | --- | --- | --- |
| "Healm is an iPhone app" | src/lib/press.ts:7 (shown at src/pages/press.astro:34; README in src/pages/healm-press-kit.zip.ts:18) | F1 | Confirmed: iPhone only, iOS 17 or later (`project.yml:9`, `:29`) | Nothing. |
| "that reads your Apple Health data" | src/lib/press.ts:7 (same places) | F21, P29, P32 | Confirmed: the file holds the Apple Health readings and each morning's read uses them | Nothing. |
| "scans your skin, hair, and body" | src/lib/press.ts:7 (same places) | P34, P35 (also F9 to F11 for where the photos go) | Confirmed: face, hair and body scans all exist and are voice-guided | Nothing. |
| "and answers health questions from your own health file" | src/lib/press.ts:7 (same places) | F21, F12, P30 | Confirmed: Ask builds its context from the health file | Nothing. |
| "It gives health information, not diagnosis or treatment" | src/lib/press.ts:7 (same places) | Z1 (the footer's identical words), F23 | Confirmed: the same sentence as the site footer; the app labels itself as not a doctor | Nothing. |
| "and keeps your health file on your phone." | src/lib/press.ts:7 (same places) | F4, F7, F8 (F5 is the reworded FAQ answer) | Confirmed: the store is on device only, with no iCloud sync and no copy on Healm's server. The press line does not say "encrypted" or "iOS file encryption", the part of the FAQ that FACTS-OPEN had reworded (F5), so it needs no matching change | Nothing. |
| "Real screens from the app, in light and dark." | src/pages/press.astro:70 | Not audited | Can't tell from this repo: the stills are the Footage agent's recordings (`scripts/press-kit.mjs:3-6`, `:22-29`); nothing here compares them with the build that goes out | For the owner, item 1. |
| The six screen names: Today, Ask, Face scan, Food, Live steps, Calm breath | src/lib/press.ts:18-25 (shown at src/pages/press.astro:74) | P32 and P38 (Today), P30 (Ask), P34 and P39 (Face scan), P36 (Food), F24 (Live steps), P33 (Calm breath) | Confirmed: each is a screen the app has | Nothing. |
| "Zip, … the icon, the logo, all twelve screenshots, and this description." | src/pages/press.astro:37 | Not audited (about the kit, not the app) | Matches the list: six screens in light and dark is twelve (`src/lib/press.ts:18-27`, `:37-39`) | Nothing. |
| Icon alt text: "a dark green H with one line through it, on white" | src/pages/press.astro:43 | Not audited (about the kit, not the app) | Matches `public/press/healm-app-icon.png`, which is a copy of the app's own icon | Nothing. |
| "Founder: Surya, a UT Austin student building Healm solo." | src/pages/press.astro:106; src/pages/healm-press-kit.zip.ts:21 | Not audited (the audit leaves out claims about the company or founder; its "What was not audited" paragraph names the same Students line) | Can't tell from code | Not changed. For the owner, item 2. |
| "Press questions: " and the contact address | src/pages/press.astro:105; src/pages/healm-press-kit.zip.ts:20 | Not audited (the address comes from `src/lib/site.ts`, which this task leaves alone) | Can't tell from code. Z5 covers the same inbox promise on the waitlist | For the owner, item 3. |

The page's other words make no claim about the app: the title and meta description list what can be downloaded, the headings and download labels describe files, and the usage line ("Use the icon and logo as they are. Please don’t recolor, stretch, or redraw them.", `src/lib/press.ts:9`) asks for something rather than states a fact.

## What was fixed

Nothing. Two things would have allowed a fix: an audit row marked Contradicted, or home or FAQ words reworded for a claim the press words also make. The audit's two Contradicted rows (C1 and C2) are on homepage cards the press page does not mention. The rewordings made since (F5, F23, P10, P15, P50) are about file encryption, "not a doctor" and the Cuff, and none of those phrases are on the press page: it says "not diagnosis or treatment", which is the footer's own approved sentence (Z1). So no press words or COPY.md lines changed and no test needed updating.

## For the owner

1. **"Real screens from the app."** The twelve screenshots were not checked against the build that goes out. Before the press kit is shared, confirm each still matches that build (and re-copy them with `scripts/press-kit.mjs` if the screens changed). The face scan still shows a blurred circle, with no recognisable face.
2. **The founder line.** "A UT Austin student building Healm solo" is a claim about the founder, which the audit and this task leave to the owner. COPY.md's /press part has the same line, and the Students section says something close ("Healm is built by a UT Austin student", `src/lib/students.ts:28`).
3. **The contact address.** `gethealm@gmail.com` is the address in `src/lib/site.ts`, and CLAUDE.md already says to switch it when a domain is bought. When that happens the press page and the zip's README change with it.
4. **The audit date.** The matches above rest on the app code at 366e303. If the TestFlight build differs, re-check the rows named here.
