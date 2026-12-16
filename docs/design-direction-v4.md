# Homepage v4 design direction

Task 23 of `docs/superpowers/plans/2026-12-14-homepage-v4.md` (December 16, 2026). Every later homepage v4 task reads
this page and follows it. Where it disagrees with CLAUDE.md or the plan, they win.

It comes from a tastemaker study, reading only, of the 12 screenshots in `research/benchmark/`: the home page of a
premium wearable maker, 6 phone frames (390 × 844 at 2×) and 6 desktop frames (1440 × 900). We take its feel
(spacing, contrast, warmth), never its colors, words, pictures or code, and the brand is never named, here or on the
site. apple-design, grid-and-spacing, typography-system and better-layout turned the read into the rules below.

Each rule names its token in `src/styles/tokens.css`, with its homepage alias from `src/styles/home.css` in brackets:
`--space-5xl` (`--space-8`). No new colors, fonts or sizes. Sizes are CSS px. "Phone" is 390 × 844 and "desktop"
1440 × 900, Task 12's screenshot sizes. Benchmark numbers are measured on its frames (±4 px; contrast from sampled
pixels).

## The read

- **One idea per screen.** A screenful holds one statement, up to four lines of support and one action, beside one
  picture. Nothing competes with it.
- **Space is the luxury.** 80 to 124 px between sections on a phone, about 150 on desktop; 20 to 45 px inside a
  group. Space alone separates sections: no rules, no boxes.
- **A big quiet serif over a small calm sans.** Display is a condensed serif in one regular weight, leading about
  1.0, sentence case, about 3× its lede on every screen (56 to 64 over 20 on a phone, 63 to 88 over 20 at 1440). Body
  is a plain sans near 20 px on a 30 px line.
- **Pictures lead, words caption them.** Product shots on a seamless backdrop with air around the object, app screens
  in a fan, hands in warm light cropped close. A picture takes 30 to 70% of a phone screen's height; a desktop split
  gives it about 58% of the width, bleeding off the outer edge, and the words about a third.
- **Soft light, deep dark, straight edges.** Text on the light ground is about 8:1, softer than black on white.
  Panels sit one quiet step off the ground (1.10:1). Dark bands (about 15:1 against the light ground) hold pictures,
  not paragraphs. Light and dark meet at a straight edge, never a fade.
- **Warmth comes from light and material, not decoration:** daylight in the pictures, a serif voice, pill buttons,
  large soft corners, plain words to "you".

Don't carry over: all-caps eyebrows and tag pills, Title Case buttons, testimonials and avatars, member percentages,
the newsletter popup, the shipping-deadline bar, dark scrims behind words on photos, arrows after links, a second
brighter button color, centered paragraphs longer than three lines.

## 1. Section rhythm

| Level | Between | Phone (under 900 px) | From 900 px |
| --- | --- | --- | --- |
| 0. Unit | a picture and its note, an icon and its name, a number and its label | `--space-xs` 8 (`--space-2`) | same |
| 1. Group | a title and its lede; items in a grid, list or carousel | `--space-lg` 24 (`--space-4`) | same |
| 1. Group | a lede and its action | `--space-xl` 32 (`--space-5`) | same |
| 2. Head to body | a section's words and its picture, stage, grid or carousel | `--space-3xl` 64 (`--space-7`) | `--space-4xl` 96 (`--space-7`) |
| 3. Section | the last box of one section and the first box of the next | `--space-4xl` 96 (`--space-8`) | `--space-5xl` 144 (`--space-8`) |

- Each level is at least 1.5× the one below it, and no level borrows another's value. (The benchmark on a phone,
  levels 3, 2 and 1: 80 to 124, 48 to 72, 20 to 45.)
- **One level-3 space between neighbours on the same ground, not two.** `.home-section` pads both ends today, which
  leaves 192 px (phone) and 288 px (desktop) between two paper sections. The first task that puts two paper sections
  side by side collapses it (for example `.home-section + .home-section { padding-block-start: 0; }`). Measured: 96 ± 8
  on a phone, 144 ± 8 at 1440.
- Where the ground changes (night and paper), each band keeps level-3 padding inside it.
- The hero pads with `--space-7`, as `.home-hero` does. A pinned story counts as one section: level 3 around the pin,
  levels 0 to 2 inside each step.
- Cards pad `--size-card-padding` 20 on a phone and `--space-lg` 24 from 640 px, never more than the gap around them.
- Hairlines (`.rule`, `--hairline` (`--rule`)) only between the rows of a dense list such as the FAQ, never between
  sections.
- Across: words and controls stay inside `.wrap` (`--content-max` 1200 plus `--gutter` 16, 24 from 640, 40 from
  1024). Only pictures bleed.

## 2. Type scale

Two faces: Instrument Serif (`--font-serif` (`--font-display`)) for what Healm says and every number, at weight 400
only; the system face (`--font-sans` (`--font-body`)) for everything else. Sentence case.

| Role | Token | Phone | 1440 | Leading | Tracking | Face and ink | Longest line |
| --- | --- | --- | --- | --- | --- | --- | --- |
| h1, the hero only | `--type-hero` | 46 | 124 | 0.98 (`.home-display`) | -0.012em (`.home-display`) | serif, `--ink` | 13ch |
| Section title, h2 | `--type-section` | 36 | 76 | `--type-section-leading` 1.06 | `--tracking-display` | serif, `--ink` | 18ch (`.home-title`) |
| Card or step title, h3 | `--type-card-title`; `--type-display` from 900 px | 22 | 31 | 1.2; `--type-display-leading` 1.18 | `--type-display-tracking` | serif, `--ink` | its card |
| A fact that counts up | `--type-metric-value` | 48 | 48 | 1 | `--tracking-display` | serif, `.tabular` | |
| Lede | `--type-lede` | 18 | 21 | 1.5 | 0 | sans, `--ink2` (`--ink-soft`) | 34rem (`.home-lede`) |
| Body | `--type-body` | 17 | 17 | 1.55 | 0 | sans, `--ink` | 34rem |
| Secondary | `--type-secondary` | 15 | 15 | 1.5 | 0 | sans, `--ink2` | 34rem |
| Note, label | `--type-caption` | 13 | 13 | 1.45 | 0 | sans, `--ink2` | |
| Button | `--type-body-strong` | 16 | 16 | 1.2 | 0 | sans 500 (`.btn`) | |

- A section's title is 2 to 4× its lede (36 over 18 on a phone, 76 over 21 at 1440); the benchmark's is about 3×.
- Line counts: the h1 at most 4 lines on any screen; a section title at most 3 lines on a phone and 2 at 1440; a lede
  at most 3 lines on a phone (about 30 words).
- A section on screen shows at most three text sizes (title, lede or body, note), plus `--type-metric-value` where a
  fact counts up.
- The serif never sets a paragraph, button, label or note; the sans never sets a title or a number. Prices are numbers:
  serif, `.tabular`, and they never count up.
- Words align to the leading edge (`text-align: start`). Only a block of three lines or fewer under a centered picture
  may be centered.
- Nothing a visitor must read is under `--type-caption` 13. `--type-micro` 11 lives only inside app-screen mockups.
  `--type-numeral` 72 is the app's daily number, not a page size.
- Open gap: on a phone our section title (36) is about 60% of the benchmark's display, so it reads quieter; at 1440
  ours is larger (76 against about 63; the hero 124 against about 88). Keep to the line counts above. Changing
  `--type-section` is a tokens.css choice for the owner, never a section task's.

## 3. Picture and words on each screen

Measured on Task 12's screenshots with the section's lead picture in view. A picture is an image, video, canvas, phone
frame or chart; words are the boxes of text and controls; the rest is empty ground. On a phone, count shares of the
view's height; on desktop, columns of the grid in section 5.

| Section | Phone | Desktop |
| --- | --- | --- |
| Hero | Cuff stage 35 to 55%, words at most 40%; the h1, its note and the waitlist button all within the first 750 px (Safari's page on this phone) | stage at least 70% of the view's height; the words' box never overlaps the Cuff's box in the still |
| Picture-led: inside story, Sick Warning, What the Cuff tracks, What Healm does, the lineup (after launch: the lifestyle strip, How the Cuff knows) | picture at least 40%, words at most 35%, empty ground at least 20% | picture 7 of 12 columns, words 5 |
| Word-led: membership, FAQ and waitlist (after launch: students) | picture at most 25%, words at most 50%, empty ground at least 25% | words at most 8 of 12 columns |

- Each picture-led section has one lead picture; any other picture in it is smaller.
- A phone screen shows at most one title, one lede and one primary button (`.btn-primary`).
- No decorative picture: each shows the Cuff, the app, or a chart labeled as an illustration.
- The hero's pickers sit against the stage they change: under it, or inside its lower edge on flat night.

## 4. Dark and light

Grounds: paper, the light `--ground` (`--paper`), and night, the dark `--ground` (`--night`). Panels: the light
`--surface` (`--mist`) on paper, the dark `--surface` on night. Contrast, measured:

| Pair | Ratio | For |
| --- | --- | --- |
| `--ink` on paper / on mist | 14.15 / 12.87 | titles, numbers, body, the primary button |
| `--ink2` on paper / on mist | 5.35 / 4.86 | ledes, secondary text, notes |
| `--action` on paper | 7.53 | links |
| dark `--ink` / dark `--ink2` on night | 14.98 / 7.71 | every word on night |
| `--scan-tick-filled` (`--accent`) on night | 11.37 | "scanned", and Cuff parts lighting up |
| mist on paper; dark `--surface` on night | 1.10; 1.12 | the only panel step (the benchmark's is 1.10) |
| night against paper | 16.99 | the edge between bands |

- After the hero the page is paper. Full-bleed night is the promo bar with the hero, and at most the footer.
- Night inside the paper page comes as a night panel, the benchmark's dark product card: a picture panel filled with
  night, `--radius-card` corners, holding a 3D stage, a render or the face scan phone. On a phone, one per screen,
  plus the edge of the next in a carousel.
- Night turns to paper only through the hero's `.home-dusk` (a straight edge under Reduce Motion). Everywhere else
  grounds meet at a straight edge: no gradient, no rule.
- The accent appears only on night (the hero, night panels, the footer). On paper, emphasis is `--action` for links and
  `--ink` for the one button.
- Words sit on flat ground at 4.5:1 or more from the table, never on a render or photo, never behind a scrim.
- Calm without a new color: titles, numbers and whatever a visitor acts on or reads in full (FAQ answers, membership
  lines, form labels) use `--ink`; ledes, secondary text and notes use `--ink2`.
- Warmth without a new tint: the night is harbor green, never black; the inks are never pure black or white; buttons
  are `--radius-pill`, pictures `--radius-card`; every render has the same slightly warm key light (about 5000 K).
- `.grain` (`--grain-opacity` 0.05) only on full-bleed night. `--signal` amber only for flags, never body text on paper
  (4.42:1).

## 5. Photos and renders in the grid

- **Grid.** Under 900 px, one column inside `.wrap`. From 900 px, 12 columns inside `.wrap`, gap `--gutter`.
- **Splits.** Picture 7 columns, words 5. The words' first line aligns with the picture's top edge; in a pinned story
  the words center on the pinned stage. The picture's side alternates from one split to the next.
- **Bleed.** A split's picture may bleed past `.wrap` to the viewport edge on its outer side only. On a phone,
  pictures span the gutters, or the full width for the hero stage and the lifestyle strip. Words and controls never
  bleed.
- **Rows and carousels.** On a phone a card is 80% of the viewport wide, so the next peeks 16 to 32 px; gap
  `--space-lg`. From 900 px, three across at 4 columns each.
- **Corners.** Pictures in the column and night panels: `--radius-card` 18. Full-bleed pictures: square. App screens
  keep `PhoneFrame`. `--radius-pill` 24 is for buttons, chips and fields only.
- **One shape.** Every Cuff still, render or photo, is 4:5 (the owner's rule). App screens keep the phone's shape.
- **Renders (Task 16).** One backdrop for all: night (`--night`), flat and identical to the panel across the frame's
  outer 5%, so no edge shows. In a front view the Cuff fills 45 to 65% of the frame's width, centered, its contact
  shadow in the bottom third; close-ups fill the frame. A rim light keeps the black finish's edge at 3:1 or more
  against the night. One key light and one color grade for every render.
- **Photos (Task 15, after launch).** 4:5, close on the wrist and hand, on paper with `--radius-card` corners, graded
  to match the renders.
- **Notes.** The figcaption sits under its picture at level 0 (`--space-xs` (`--space-2`)), `--type-caption`,
  `--ink2`, aligned to the picture's leading edge. Never on the picture.
