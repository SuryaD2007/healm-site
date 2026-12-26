# Facts choices: ready words for the owner's decisions

Each row under "Needs an owner decision" in [FACTS-OPEN.md](FACTS-OPEN.md) has a section here with the words on the site now and up to three choices. The evidence is in [FACTS-AUDIT.md](FACTS-AUDIT.md). Nothing here has been applied to a page.

- **Option A** keeps the words shown under "On the site now", so it adds no new words.
- **Option B** labels the claim as planned or coming later.
- **Option C** rewords it so it is true today.

An option that makes no sense for a row is left out, with the reason. To answer, write A, B, C or your own words in the last column. Any price is the price from [vendor/healm/PRICING.md](../vendor/healm/PRICING.md), which the site reads through `src/lib/pricing.ts`. No price is written here.

Some rows need the same answer, so read them together: F29 and P47 (safety help stays free), F33, Z3 and P51 (the launch email), F30, P25 and P26 (the year of membership), P11, P17 and P31 (breathing rate on the Cuff).

| ID | Recommendation | Owner's answer |
| --- | --- | --- |
| F29 | A, keep as is | |
| F30 | B, say it is planned | |
| F33 | A, keep as is | |
| S12 | A, keep as is | |
| Z3 | A, keep as is | |
| Z5 | C, reword | |
| P2 | B, soften the promise and keep the label | |
| P11 | B, say it is planned, without breathing | |
| P13 | B, label it coming later | |
| P17 | C, reword | |
| P19 | C, reword | |
| P20 | B, say it is planned, with the iPhone listening | |
| P23 | B, keep only the buzz and cut the rest | |
| P25 | B, say it is planned | |
| P26 | B, say it is planned | |
| P31 | B, say it is planned, without breathing | |
| P37 | C, reword | |
| P40 | B, tag the card "Coming at launch" | |
| P41 | B, tag the card "Coming at launch" | |
| P42 | B, tag the card "Coming at launch" | |
| P43 | B, tag the card and label family profiles | |
| P47 | A, keep as is | |
| P51 | C, reword | |

### F29

**On the site now:** the home page FAQ, "What does it cost?" (`src/lib/faqs.ts`): "Emergency warnings and crisis help stay free on every plan."

**Not settled:** plans are not live, so the code can only show that the settings list emergency warnings and crisis help as always free.

**Option A, keep as is.** True if every plan launches with emergency warnings and crisis help free, as the settings and PRICING.md say.

**Option B is left out:** this help is free today, so calling it planned would be wrong.

**Option C, reword so it is true today.**

Words (C): "The app is free while it’s in beta, and that includes emergency warnings and crisis help."

**Recommendation: A.** Safety help staying free is already your rule, and PRICING.md says the same.

### F30

**On the site now:** the home page FAQ, in a part labelled "Coming 2027" (`src/lib/faqs.ts`): "Each Cuff comes with a year of membership: Cuff Slim … with 1 year of Plus, Cuff Pro … with 1 year of Pro, and Cuff Max … with 1 year of Max." Each gap holds the price from vendor/healm/PRICING.md.

**Not settled:** the Cuff is not in the app and its membership bundles are switched off, though the settings match these words.

**Option A, keep as is.** True if every Cuff ships with that year and the app can grant it when the Cuff is paired.

**Option B, label as planned.** The prices stay where they are, filled in by the page.

Words (B): "Each Cuff is planned to come with a year of membership: Cuff Slim with 1 year of Plus, Cuff Pro with 1 year of Pro, and Cuff Max with 1 year of Max."

**Option C is left out:** the Cuff has not launched, so nothing about its year of membership is true today.

**Recommendation: B.** PRICING.md still lists open points about the year, such as what happens when it ends.

### F33

**On the site now:** the home page FAQ (`src/lib/faqs.ts`): "Leave your email below and we’ll email you when Healm is on the App Store. It’s a waitlist only. We don’t take deposits, and we never ask for a card." Only the first sentence is open.

**Not settled:** the email is a future act, and only you sending it makes it true.

**Option A, keep as is.** True if the waitlist address is set, so emails are saved, and you email everyone on the list when Healm is on the App Store.

**Option B is left out:** the sentence already speaks about the future.

**Option C, reword so it is true today.** This also needs the waitlist address to be set, because the form cannot save an email until then.

Words (C): "Leave your email below to join the waitlist. It’s a waitlist only. We don’t take deposits, and we never ask for a card."

**Recommendation: A.** Sending that email is fully in your hands, and it is the reason people join.

### S12

**On the site now:** the support page (`src/pages/support.astro`): "When the beta opens, its link will be on the home page. Until then, you can join the waitlist there."

**Not settled:** no public beta link is set yet, and adding it is your step.

**Option A, keep as is.** True if you set `testFlightUrl` in `src/lib/site.ts` when the beta opens. The home page then shows the link, and this line changes to say the beta is open.

**Option B is left out:** the sentence already says the beta is still to come.

**Option C, reword so it is true today.**

Words (C): "There’s no public beta link yet. You can join the waitlist on the home page."

**Recommendation: A.** The site already does what the sentence says as soon as the link is set.

### Z3

**On the site now:** the waitlist form, under the email box and again after someone joins (`src/components/WaitlistForm.astro`): "We’ll email you when Healm is on the App Store."

**Not settled:** the same as F33, a future email that only you can send.

**Option A, keep as is.** True under the same conditions as F33.

**Option B is left out:** the sentence already speaks about the future.

**Option C, reword so it is true today.** The first line goes under the email box and the second shows after someone joins.

Words (C): "This is a waitlist only. We never ask for a card."

Words (C): "You’re on the waitlist."

**Recommendation: A.** It makes the same promise as F33, so one launch email keeps both.

### Z5

**On the site now:** the waitlist form's message while the waitlist address is not set (`src/lib/waitlist-form.ts`): "The waitlist opens soon. Until then, email gethealm@gmail.com and you’re on it." The page fills in the address.

**Not settled:** "you’re on it" is true only if someone reads that inbox and adds each person by hand.

**Option A, keep as is.** True if you add every person who emails to the waitlist.

**Option B is left out:** "opens soon" already says the waitlist is still to come.

**Option C, reword so it is true today.**

Words (C): "The waitlist isn’t open yet. If you have a question, email gethealm@gmail.com."

**Recommendation: C.** It drops a promise that depends on work by hand. Once the waitlist address is set, nobody sees this message.

### P2

**On the site now:** the home page headline (`src/lib/home-hero.ts`): "Know before you feel it. A doctor in one tap." The line under it says "Coming 2027. Renders are concept designs."

**Not settled:** the app has no doctor booking or video visit, only a waitlist for clinicians, and nothing in the code shows that Healm can tell you something before you feel it.

**Option A, keep as is.** True only if doctor visits launch as described and you have evidence for "before you feel it".

**Option B, label as planned.** The first line is the new headline. The second is the label under it, unchanged.

Words (B): "Know when you drift from your normal. A doctor visit in one tap."

Words (B): "Coming 2027. Renders are concept designs."

**Option C, reword so it is true today.** This describes the app, not the Cuff. The morning line needs a watch and about two weeks of wear.

Words (C): "Know your own usual. See your day in one plain line."

**Recommendation: B.** A "Coming 2027" label covers a feature that is not built yet, but not a health promise with no evidence behind it.

This is your own headline from December 14, 2026. A change also touches `docs/COPY.md`, `tests/home-hero.test.ts` and the share image.

### P11

**On the site now:** the Sick Warning story, labelled "Coming 2027" (`src/lib/sick-warning.ts`): "While you sleep, the Cuff notices your breathing and resting heart rate drifting from your normal."

**Not settled:** the screens are concepts, and the plan's warning uses skin temperature, HRV, resting heart rate and a voice check, not breathing rate.

**Option A, keep as is.** True if breathing rate is added to the Cuff's plan and the Cuff launches with it.

**Option B, label as planned.**

Words (B): "While you sleep, the Cuff is planned to notice when your resting heart rate drifts from your normal."

**Option C, reword so it is true today.** This describes the app, not the Cuff.

Words (C): "With an Apple Watch, Healm compares your resting heart rate with your own usual every morning."

**Recommendation: B.** Resting heart rate is in both the plan and the story, while breathing rate is only in the story.

With B or C, the chart, the alert and the picture descriptions in the same file must drop breathing too. "How the Cuff knows" (`src/lib/how-it-knows.ts`) also says the Cuff reads breathing, so give it the same answer.

### P13

**On the site now:** the last step of the Sick Warning story, labelled "Coming 2027" (`src/lib/sick-warning.ts`): "If you want a doctor’s view, start a video visit right from your plan."

**Not settled:** the app has no video visit code, so this is only a plan.

**Option A, keep as is.** True if video visits launch by 2027 and open from the plan screen.

**Option B, label as coming later.**

Words (B): "Coming later: if you want a doctor’s view, start a video visit right from your plan."

**Option C, reword so it is true today.** The step's name, picture and button would change too.

Words (C): "When an answer needs a clinician’s attention, Healm says how soon to see one."

**Recommendation: B.** It keeps your four steps and does not tie video visits to a year.

### P17

**On the site now:** the Cuff features list, labelled "Coming with the Cuff in 2027" (`src/lib/cuff-features.ts`): "Counts your breaths a minute while you sleep, so Healm knows your normal."

**Not settled:** the plan's list of Cuff readings has no breathing rate, and today the phone reads breathing rate from Apple Health.

**Option A, keep as is.** True if breathing rate is added to the Cuff's plan and the Cuff launches with it.

**Option B, label as planned.** Use this only if you first add breathing rate to the Cuff's plan.

Words (B): "Planned: counts your breaths a minute while you sleep, so Healm knows your normal."

**Option C, reword so it is true today.** This describes the app, so it should not sit in the list as something the Cuff measures.

Words (C): "Healm reads your breathing rate from Apple Health."

**Recommendation: C.** Apple Health is the only source of breathing rate that the code backs.

### P19

**On the site now:** the Cuff features list, labelled "Coming with the Cuff in 2027" (`src/lib/cuff-features.ts`): "Notices when stress builds up and nudges you to take a slow breath."

**Not settled:** the app has no stress reading, though it does have Calm breath and compares sleep, resting heart rate and HRV with your own last 28 days.

**Option A, keep as is.** True if Healm gains a stress reading and a nudge that follows it.

**Option B, label as planned.** Use this only if you plan to build a stress reading.

Words (B): "Planned: notices when stress builds up and nudges you to take a slow breath."

**Option C, reword so it is true today.**

Words (C): "Calm breath guides you through a slow breath whenever you want one."

**Recommendation: C.** Calm breath is real today, and the line no longer claims to read stress.

### P20

**On the site now:** two lines in the Cuff features list, labelled "Coming with the Cuff in 2027" (`src/lib/cuff-features.ts`): "Say a few words, and Healm listens for how rested or tired you sound." and "Hold the Cuff and ask."

**Not settled:** in the plan the Cuff has no microphone, and the iPhone does the listening while the Cuff shows sound bars.

**Option A, keep as is.** True if the Cuff's design gains a microphone, which the page's picture of its parts already shows.

**Option B, label as planned.** The first line is for the voice check and the second is for asking out loud.

Words (B): "Planned: say a few words to your iPhone, and Healm listens for how rested or tired you sound."

Words (B): "Planned: ask Healm out loud. Your iPhone listens, and the Cuff shows sound bars."

**Option C, reword so it is true today.** This covers only the second line. The first has no version that is true today.

Words (C): "Ask Healm a question in the app on your iPhone."

**Recommendation: B.** It matches the plan, where the iPhone listens and the audio is never kept.

With B or C, the microphone also comes out of the Cuff's parts list and the 3D model.

### P23

**On the site now:** the Cuff features list, labelled "Coming with the Cuff in 2027" (`src/lib/cuff-features.ts`): "Pay with a tap, find it if it’s lost, hold to call for help, and sync with friends." The tiles say "Tap to pay", "Find My", "SOS" and "Friend sync". The list's opening line ends "to paying with a tap."

**Not settled:** in the plan the Cuff's tap chip holds only its ID, finding it means a buzz from the app, and calling for help and friend sync are not there at all.

**Option A, keep as is.** True only if all four are added to the plan and launch with the Cuff.

**Option B, label as planned.** The first line replaces the sentence, the second replaces the "Find My" tile, and the third replaces the opening line. The other three tiles are cut.

Words (B): "Planned: make your Cuff buzz from the app when you can’t find it."

Words (B): "Find my Cuff"

Words (B): "Each part inside the band has a job, like reading your heartbeat at night."

**Option C is left out:** none of the four exists today.

**Recommendation: B.** Nobody should count on a call for help that is not even planned.

### P25

**On the site now:** the Cuff lineup, with the note "Coming 2027. Renders are concept designs." (`src/components/home/CuffLineup.astro`): "Slim, Pro or Max, in gold, silver or black. Each comes with a year of Healm membership that starts when you pair it."

**Not settled:** the same as F30. The settings say the year starts at pairing, but the bundles are switched off.

**Option A, keep as is.** True under the same conditions as F30.

**Option B, label as planned.**

Words (B): "Slim, Pro or Max, in gold, silver or black. Each is planned to come with a year of Healm membership that starts when you pair it."

**Option C is left out:** the Cuff has not launched, as in F30.

**Recommendation: B.** It should match F30, because both describe the same year of membership.

### P26

**On the site now:** the three Cuff cards in the lineup (`src/lib/cuff-lineup.ts`): "Includes 1 year of Plus", "Includes 1 year of Pro" and "Includes 1 year of Max". Each card also shows the price from vendor/healm/PRICING.md.

**Not settled:** the same as F30. The settings match, but the bundles are switched off.

**Option A, keep as is.** True under the same conditions as F30.

**Option B, label as planned.** One line for each card.

Words (B): "Planned to include 1 year of Plus"

Words (B): "Planned to include 1 year of Pro"

Words (B): "Planned to include 1 year of Max"

**Option C is left out:** the Cuff has not launched, as in F30.

**Recommendation: B.** It should match F30 and P25, because all three describe the same year of membership.

### P31

**On the site now:** the Sick Warning card, labelled "Coming 2027" (`src/components/home/WhatHealmDoes.astro`): "Overnight, the Healm Cuff watches your breathing, resting heart rate and skin temperature. When they drift from your normal, Healm tells you in the morning and shows you why, with your own numbers."

**Not settled:** the screen is a concept, and the plan's morning card uses skin temperature, HRV, resting heart rate and a voice check, not breathing.

**Option A, keep as is.** True if breathing rate is added to the Cuff's plan and the morning card launches with it.

**Option B, label as planned.**

Words (B): "Overnight, the Healm Cuff is planned to watch your resting heart rate and skin temperature. When they drift from your normal, Healm tells you in the morning and shows you why, with your own numbers."

**Option C, reword so it is true today.** This describes the app, not the Cuff, and needs a watch and about two weeks of wear.

Words (C): "Every morning Healm reads your sleep, resting heart rate and HRV from Apple Health, compares them with your own usual, and sums up the day in one plain line."

**Recommendation: B.** It matches the plan and keeps the card about the Cuff. Option C would repeat a line the page already has.

### P37

**On the site now:** the exam card, labelled "Coming soon" (`src/components/home/WhatHealmDoes.astro`): "Add your exam dates and Healm plans the days around them, with a bedtime that protects your sleep and Calm breath before you study."

**Not settled:** the app and its docs have no exam mode, though Calm breath and a bedtime reminder each exist.

**Option A, keep as is.** True if you decide to build exam mode and it is close enough to call "soon".

**Option B, label as coming later.** Use this only if you plan to build exam mode. The card's label would change to "Coming later".

Words (B): "Planned: add your exam dates and Healm plans the days around them, with a bedtime that protects your sleep and Calm breath before you study."

**Option C, reword so it is true today.** The "Coming soon" label comes off, and the concept screen needs a picture of the real app.

Words (C): "Set a bedtime reminder for the nights before an exam, and use Calm breath before you study."

**Recommendation: C.** Students can do both of these today, and nothing shows that exam mode is planned.

### P40

**On the site now:** the Free plan card (`src/components/home/Membership.astro`): "Ask Healm about your sleep, skin and habits", "A face, hair or body scan each week", "Basic Apple Health trends" and "Try lab results once".

**Not settled:** plans are not live. The settings match the card, but today the app uses daily limits.

**Option A, keep as is.** True if the Free plan launches with these limits. The line above the cards already says membership has not started.

**Option B, label as planned.** Add this tag to the card. The section's notes already use it. The four lines stay the same.

Words (B): "Coming at launch"

**Option C, reword so it is true today.** This replaces the card's four lines.

Words (C): "Healm is free while it’s in beta. Questions, scans, label reads and lab readings each have a daily limit, shown in the app."

**Recommendation: B.** One small tag shows that these limits are not the ones people have today.

### P41

**On the site now:** the Plus plan card (`src/components/home/Membership.astro`): "Everything in Free, with much more usage", "More scans each week", "Full Apple Health trends" and "Lab results in plain words".

**Not settled:** plans are not live, so the code can only show that the settings match the card.

**Option A, keep as is.** True if the Plus plan launches with these limits.

**Option B, label as planned.** Add this tag to the card and keep the four lines.

Words (B): "Coming at launch"

**Option C is left out:** nobody can have the Plus plan today.

**Recommendation: B.** All four plan cards should carry the same tag, as in P40.

### P42

**On the site now:** the Pro plan card (`src/components/home/Membership.astro`): "Everything in Plus, with more usage again", "More scans each week" and "Healm’s smartest model, for deeper answers".

**Not settled:** plans are not live, so the code can only show that the settings match the card.

**Option A, keep as is.** True if the Pro plan launches with these limits and that model.

**Option B, label as planned.** Add this tag to the card and keep the three lines.

Words (B): "Coming at launch"

**Option C is left out:** nobody can have the Pro plan today.

**Recommendation: B.** All four plan cards should carry the same tag, as in P40.

### P43

**On the site now:** the Max plan card (`src/components/home/Membership.astro`): "Everything in Pro, with the most usage" and "Up to 4 family profiles". The page fills in the number from vendor/healm/PRICING.md.

**Not settled:** plans are not live, and the app has no code for family profiles.

**Option A, keep as is.** True if the Max plan launches with this usage and family profiles are built by then.

**Option B, label as planned.** The first line is a tag for the card. The second replaces the family line.

Words (B): "Coming at launch"

Words (B): "Up to 4 family profiles, coming later"

**Option C is left out:** nobody can have the Max plan or family profiles today.

**Recommendation: B.** Family profiles are not built, so they need their own label as well as the tag.

### P47

**On the site now:** the note under the plans (`src/components/home/Membership.astro`): "Emergency warnings and crisis help stay free on every plan."

**Not settled:** the same as F29. Plans are not live, though the settings list this help as always free.

**Option A, keep as is.** True under the same conditions as F29.

**Option B is left out:** this help is free today, so calling it planned would be wrong.

**Option C, reword so it is true today.**

Words (C): "Emergency warnings and crisis help are free."

**Recommendation: A.** It is the same promise as F29, so both should say the same thing.

### P51

**On the site now:** the home page waitlist section (`src/components/home/FaqWaitlist.astro`): "Leave your email and you’ll hear the day Healm lands." An unused older section, `src/components/chapters/DownloadChapter.astro`, has it too.

**Not settled:** the same as F33, a future email that only you can send, but this one also promises the exact day.

**Option A, keep as is.** True if the waitlist address is set and you email everyone on the day Healm is on the App Store.

**Option B is left out:** the sentence already speaks about the future.

**Option C, reword so it is true today.** Like F33, this needs the waitlist address to be set.

Words (C): "Leave your email to join the waitlist."

**Recommendation: C.** The form just below already promises the email (Z3), and this drops the promise of an exact day.
