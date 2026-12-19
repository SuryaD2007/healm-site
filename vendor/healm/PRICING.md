# Pricing

The owner's pricing, decided on 10 December 2026 and confirmed with the Cuff bundles on 12 December 2026, and the source every paywall task reads. Every usage limit and switch
lives in one file, `supabase/functions/_shared/plans.json`, read and checked by `_shared/plans.ts`: change a limit there,
with no code change. The owner's prices (decided 12 December 2026) live in four places only: App Store Connect, this doc,
that file (in whole cents), and `Healm.storekit` once it exists (none is in the repo yet). The app shows StoreKit's
`displayPrice` for subscriptions and never a number of its own.

Nothing uses the plans yet. The paywall is off (`paywall.enabled` is false in plans.json) until the owner turns it on,
and nothing users see has changed.

## The plans

One App Store subscription group, monthly and yearly. Each plan includes everything in the plan below it.

| | Free | Plus | Pro | Max |
| --- | --- | --- | --- | --- |
| Per month | $0 | $7.99 | $19.99 | $39.99 |
| Per year | $0 | not offered | $199 | $399 |
| Usage (the bar) | the base: a window that refills every 5 hours, and a weekly cap | 10x Free | 5x Plus | 4x Pro |
| Full assessments a week | 1 | 5 | 25 (proposed, owner to confirm: 5 x 5) | 100 (proposed, owner to confirm: 4 x 25) |
| Photo checks a week | 1 | 5 | 25 | 100 (proposed, owner to confirm: 4 x 25) |
| Lab results | one free try | included | included | included |
| Doctor-ready summaries | one free try | included | included | included |
| Apple Health trends | basic | full | full | full |
| Model | standard | standard | the smartest, with deep "doctor panel" assessments | the smartest, with deep "doctor panel" assessments |
| Family profiles | none | none | none | up to 4 |
| Doctor reviews | no plan includes any: a $49 add-on, bought one review at a time | same | same | same (Max used to include 2 a year; it no longer does) |

The model is a tier in plans.json (`standard` or `smartest`), never a model ID. Today `standard` is Claude Sonnet 5.5
(`DEFAULT_MODEL` in `_shared/anthropic.ts`); `smartest` is the most capable Claude model when the paywall is wired.

Proposed counts are written `"scaled"` in plans.json: the plan's usage multiplier times the plan below's count, so they
follow the multiplier. The owner can replace any of them with a number.

## Always free

On every plan, never counted against the bar or any count, even when the bar is empty. Their cost is still recorded,
to measure, but on no one's bar.

- **Red-flag warnings** (`red_flag`): a question that RuleTriage matches with kind `emergency` (go to the ER, call 911)
  or `today` (see a clinician today), on the phone or on the server (`_shared/triage.ts`, `triage_rules.json`). It gets
  its fixed line, its screen, and the model's answer.
- **Crisis help** (`crisis`): a question RuleTriage matches with kind `crisis`. It gets the 988 line and screen and the
  model's answer.
- **Finishing a conversation already in progress** (`conversation_finish`): when the bar runs out, a question in a thread
  whose last answer came within the last 30 minutes is still answered, up to 3 more answers in that thread
  (`conversationFinish` in plans.json: `turns` 3, `withinMinutes` 30). A spoken turn counts as one answer. A new thread
  is not in progress. An answer already streaming always finishes: the bar is charged after a call, never mid-answer.

## How usage is measured

Like Claude's usage bar: by AI cost, not by message count.

- **The meter.** Each call's cost in micro-dollars (`costMicros`, which `endpoint.ts` adds to the call's usage row) is
  added to the bar. A call is allowed while both budgets have room, and charged its real cost when it answers, so the
  last call before empty can go over by one call. The smartest model costs more a token, so it uses the bar up faster on
  its own, with no separate rule.
- **Two budgets.** A window that refills every 5 hours (`usage.windowHours`; it starts at the first counted call after
  the last window ended) and a weekly cap (`usage.weekDays`, 7 days from the week's first counted call). Assessments
  and photo checks count on the same week.
- **The multipliers.** Free's two budgets are the base. Plus is 10x Free, Pro 5x Plus, Max 4x Pro, kept as the owner's
  multipliers (`usageMultiplier`), so changing one number changes every plan above it.

### Calls that report a cost today

Only the voice coach's spoken turns (the ask function's voice mode, `voiceCostMicros` in `_shared/voice.ts`). These model
calls report no cost yet, so the meter would not see them: the ask function's typed answers (JSON and streamed, with the
fit and agree second calls), note, scan, read, labs, food's parse, meds' summary, skin (it puts `cost_cents` in its reply,
but sets no `costMicros`), skin_insight, hair, and body. Outside, food's barcode and autocomplete, products, waitlist,
and delete call no model. Wiring them is a follow-up, before the paywall turns on. `voiceCostMicros` prices input and
output tokens only; `costCents` in anthropic.ts also prices cache writes and reads, and the smartest model needs its own
prices.

### Starting Free budgets

Starting values, to set after the AI cost measurement. From the code's prices (Claude Sonnet 5.5: $2 a million tokens
in and $10 out, `SONNET_5_5_PRICES`, which is 2 and 10 micro-dollars a token; ElevenLabs Flash: 40 micro-dollars a
character, `VOICE_PRICES`) and the measured sizes in docs/VOICE_COACH.md:

- A typed answer: about 4,500 tokens in (the file and prompt) and 470 out: 4,500 x 2 + 470 x 10 = 13,700 micro-dollars,
  about 1.4 cents. At ask's 800 token cap, 17,000.
- A voice minute: about 3 turns of 4,235 in and 237 out (10,840 each) and 400 characters spoken (16,000):
  3 x 10,840 + 16,000 = 48,520, about 5 cents.

| Plan | Per 5 hours | Per week | Typed answers, 5 hours / week | Voice minutes, 5 hours / week |
| --- | --- | --- | --- | --- |
| Free | 80,000 ($0.08) | 250,000 ($0.25) | about 6 / 18 | about 1.6 / 5 |
| Plus | 800,000 ($0.80) | 2,500,000 ($2.50) | about 58 / 182 | about 16 / 51 |
| Pro | 4,000,000 ($4) | 12,500,000 ($12.50) | about 290 / 910 on the standard model, fewer on the smartest | about 82 / 257 |
| Max | 16,000,000 ($16) | 50,000,000 ($50) | about 1,170 / 3,650 on the standard model | about 330 / 1,030 |

At a full weekly cap every week (52 / 12 = 4.33 weeks a month), the most a person could cost a month on the bar is Free
$1.08, Plus $10.83, Pro $54.17, and Max $216.67, before assessments and photo checks (a skin scan is about 6 to 7 cents,
docs/SKIN.md). The bar grows 200x from Free to Max while the price grows 5x, so a heavy Plus, Pro, or Max user costs more
than their price after Apple's commission (Plus $6.79, Pro $16.99, Max $33.99 a month at 15%, to be confirmed). The caps
are ceilings; PRD.md's aim is model spend under $3 per active user a month on average. Today's founders' 20 questions a
day are about 274,000 a day, a little over Free's week.

## Today's code mapped onto the plans

Every kind in `UsageKind` (`_shared/limits.ts`):

| Kind | Becomes | Why |
| --- | --- | --- |
| `ask` | chat, on the bar | Every typed question: Ask, a scan's conversation, I feel sick, a food question |
| `voice` | chat, on the bar | The voice coach; its cost per minute is already recorded |
| `scan` | photo check | Older builds' single photo of skin, hair, or body |
| `read` | photo check | Point at anything: a label photo the model reads |
| `skin` | full assessment | The face scan: nine crops, two or three analyses |
| `hair` | full assessment | Three to four photos, one analysis, red flags on the server |
| `body` | full assessment | Numbers only, no photo |
| `labs` | lab result | Free: one try ever; then 10 a day, fair use |
| (none yet) | doctor-ready summary | Not built; it needs a new kind. Free: one try ever |
| `note` | fair use, 3 a day | Healm asks for Today's note, not the person, so it never uses their bar |
| `skin_insight` | fair use, 5 a day | Follows a scan, numbers only |
| `meds` | fair use, 20 a day | A lookup; the photo never leaves the phone, the model writes one line |
| `food` | fair use, 60 a day | Parse and barcode are lookups; a food question goes through `ask` |
| `autocomplete` | fair use, 300 a day | No model |
| `outside` | fair use, 30 a day | No model; the pollen service bills each call |

The fair-use caps are `fairUseDaily` in plans.json, the same on every plan, at today's values. What changes from the
daily counts in `DAILY_LIMITS`:

- Ask's 20 questions and the voice coach's 30 minutes a day become the bar (the window and the week), so the limit line
  "20 questions today. More tomorrow." becomes the bar with its reset time.
- Skin, hair, and body's 3 a day each become one weekly count of assessments, shared across the three.
- Scan's 5 and read's 10 a day become one weekly count of photo checks.
- Labs' 10 a day becomes one free try for Free, then 10 a day on Plus and up.
- The fair-use kinds keep their daily counts.
- The usage table needs the window's and the week's start and spend per person, and a counter for the founding offer:
  a migration, written when the paywall is wired.

## App Store setup

One subscription group, Healm, with Max, Pro, and Plus as its levels from the top. Product IDs come from the bundle ID
(`com.healm.app`), one per plan and period, listed in plans.json's `products`:

| Product ID | Plan | Period | Price to enter |
| --- | --- | --- | --- |
| `com.healm.app.plus.monthly` | Plus | month | $7.99 |
| `com.healm.app.pro.monthly` | Pro | month | $19.99 |
| `com.healm.app.pro.yearly` | Pro | year | $199 |
| `com.healm.app.pro.yearly.founding` | Pro | year | $99 |
| `com.healm.app.max.monthly` | Max | month | $39.99 |
| `com.healm.app.max.yearly` | Max | year | $399 |
| Student offer code on `com.healm.app.pro.monthly` | Pro | month | $9.99 |

Prices are set in App Store Connect, and the app shows StoreKit's `displayPrice`, never a price written in code. The
prices above are the US prices to enter there.

- **Founding members** (`offers.founding`, on): its own Pro yearly product at $99, sold only until 1,000 have been
  bought (`seats`), which needs a counter on the server; the app offers it only while the server says seats are left.
  Those subscribers keep that price while they stay subscribed. Whether a lapsed founding member can resubscribe at it
  is to be confirmed.
- **Students** (`offers.student`, off): Pro at $9.99 a month through Apple offer codes on the Pro monthly product, given
  out after a student check that isn't chosen yet. How long an offer code's price can last, and how many codes can be made,
  are to be confirmed in App Store Connect.
- **Doctor reviews** (`doctorReviews`, off): a $49 add-on (`doctorReviews.addOnPriceCents`, 4900), bought one review at a time. No plan includes any. Off until a telehealth partner is signed.

## Healm Cuff bundles

The owner's prices of 12 December 2026. A Cuff is a physical product, so it can't be sold with App Store in-app
purchase, and **no bundle is a StoreKit product** (none is in `products`, and plans.json refuses a bundle that names
one). Each bundle is an entitlement: buying the Cuff grants its year of a plan **when that Cuff is paired**. The grant is
keyed by the Cuff's ID in Healm Connect's device registry (`cuffBundles.keyedBy` is `cuffId`; `cuffGrant(bundleId, cuffId)`
in `_shared/plans.ts` is the grant a paired Cuff earns), never by a product ID. The server checks it beside StoreKit's
subscription, the higher plan winning.

| Bundle (`cuffBundles.bundles`) | Cuff price | Includes |
| --- | --- | --- |
| `slim`, Cuff Slim | $179 | 1 year of Plus |
| `pro`, Cuff Pro | $249 | 1 year of Pro |
| `max`, Cuff Max | $399 | 1 year of Max |

`cuffBundles.enabled` is false until the Cuff is for sale. The prices are stored in whole cents (`cuffPriceCents`). What
happens when the year ends (the plan is bought in the App Store, or drops to Free) and whether a Cuff that changes hands
keeps its grant are to be decided. That a bought device may unlock a plan is to be confirmed against the App Review
Guidelines.

**Open question: where the Cuff itself is sold** (Healm's own site, a retailer, Amazon). It is not chosen here, and
nothing in plans.json names a store.

## UI rules

- A "usage left" bar with the next reset time, like Claude's. Never a count of credits or messages.
- The full price and the renewal date on a confirm step before any purchase.
- A reminder 2 days before each renewal.
- A one-tap Manage or cancel row in Settings.
- Nothing charged before the person has seen exactly what they get.
- The paywall stays off (`paywall.enabled` false) until the owner turns it on.

## Open questions

1. Every number proposed here: Free's budgets (80,000 per 5 hours, 250,000 a week), to set after the AI cost
   measurement; Pro's 25 assessments a week; Max's 100 assessments and 100 photo checks a week; the fair-use caps kept
   at today's daily counts.
2. Plus yearly: not offered. Is there a price?
3. The founding offer's 1,000: it needs a server counter of founding purchases. Does a refund give the seat back?
4. Students: Apple's offer-code limits (how long a discounted price can last, how many codes), to confirm in App Store
   Connect, and whether a student re-verifies when the offer ends.
5. The student check provider.
6. Where the Cuff itself is sold (Healm's own site, a retailer, Amazon). Not chosen. And how a Cuff's plan year reaches
   the person: it is granted when the Cuff is paired, keyed by its ID in Healm Connect's device registry.
7. The conversation-finish bound: 3 more answers within 30 minutes of the last.
8. Red-flag warnings: are `today` matches (see a clinician today) free as well as `emergency`? Proposed yes.
9. Is a full assessment the guided Face, Hair, and Body scans, as mapped above, or a new assessment feature? What
   makes Pro's "doctor panel" deeper: the smartest model, more analyses, or both?
10. At a full weekly cap, Plus, Pro, and Max cost more than their price. Keep the multipliers and rely on average use,
    or lower the base?
11. Which plans can buy the doctor-review add-on ($49 a review). Until the owner says: Max, as before. Is that right,
    or can every plan buy it?
12. How the add-on is paid. A doctor review is a real-time person-to-person service, so App Review Guideline 3.1.3(d)
    may allow a payment outside in-app purchase. No StoreKit product is added and no payment provider is picked here.
