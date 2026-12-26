# Healm site: the words

Status: **homepage v4, in progress** (December 14, 2026; plan: `docs/superpowers/plans/2026-12-14-homepage-v4.md`).
Built on its own branch and shown to the owner before anything goes live.

The home page is twelve sections, each a component in `src/components/home/`, in the owner's order
(`src/lib/home.ts`). Each has its own section below, named after its component, and the task that builds a section
writes its words there and nowhere else. The live version shows all twelve: Task 12 held the sections not built yet
(`HELD_SECTIONS`), Task 10 brought back Built for students and How the Cuff knows, and Task 17 brought back the
lifestyle strip after the hero. `tests/copy-sync.test.ts` checks that every heading and every visible line
of the built home page is in its own section here (on a build newer than the sources), and that every question and
answer in `src/lib/faqs.ts` is in ## FaqWaitlist.

- Prices are never typed, here or on the page: name them by their `src/lib/pricing.ts` field in backticks
  (for example `pricing.founding.yearlyCents`), which reads `vendor/healm/PRICING.md`. The check reads a backticked
  pricing field and a figure on the page as the same thing.
- The Cuff, video visits and doctor reviews are not launched: on the page they sit inside a block marked
  `data-future` with a visible "Coming 2027", "Coming with the Cuff in 2027", "Coming later" or "Coming soon".
  Wherever the Cuff is shown: **Coming 2027. Renders are concept designs.** Cuff features: **Coming with the Cuff
  in 2027.**
- Every image of the Cuff is a `<figure data-cuff-image>` with its note in the figcaption: a render's says
  **Concept design**, a lifestyle photo's says **Concept design. AI-generated image.** (`src/lib/cuff-images.ts`).
- Wellness wording only. No competitor names. No testimonials, press logos, athletes or member stats.

The v3 home page's words (the story, the problem, the seven chapters, a day with Healm, who it's for, try a question,
Healm or a clinic visit, where Healm is going, built by, and the twelve questions) left the page with homepage v4.
They are in git history: `docs/COPY.md` at commit 199c146.

---

## PromoBar

The founding offer, in the owner's words, on a strip of the night above the hero (Task 9). The seats and the price
come from `src/lib/pricing.ts`. The owner keeps PRICING.md's "while they stay subscribed". No countdown, no seats-left
count, no scarcity and no "offer ends".

**Line:** Founding `pricing.founding.seats`: Pro for `formatUsd(pricing.founding.yearlyCents)` a year, for as long as
you stay subscribed. Join the waitlist.

**Link:** Join the waitlist (to the waitlist below; the whole strip is its target). Once there is an App Store ID
(`src/lib/app-store.ts`): Get Healm on the App Store.

---

## HomeHero

The owner's headline beside the Cuff on the night (Task 4). The headline and the label live in
`src/lib/home-hero.ts` (`HERO_HEADLINE`, `HERO_LABEL`); the option names too (`FINISH_NAMES`, `SIZE_NAMES`).

**Heading (the page's one h1):** Know before you feel it. A doctor in one tap.

**Label (the line under it):** Coming 2027. Renders are concept designs.

**Button:** Join the waitlist (to the waitlist below). Once there is an App Store ID: Get Healm on the App Store.

**The picture:** the studio render of the picked finish and size, black and Pro first; the live Cuff turns in its
place where motion is welcome. Its alt text is the render's (`renderAlt` in `src/lib/renders.ts`), for example "A
black Healm Cuff, Pro width, lying on a dark green surface".

**Note under the picture:** Concept design

**Finish picker (named "Finish" for screen readers):** Gold, Silver, Black, each with a round swatch of its metal.

**Size picker (named "Size" for screen readers):** Slim, Pro, Max

**Note under the pickers:** Concept design (the swatches are cut from the renders, so they carry the note too; on a
wide screen it sits above them, under the Cuff)

---

## LifestyleStrip

The Cuff worn through a day, right after the hero, where the night hands over to the light page (Task 17). The whole
section is a `data-future` block, labelled by its line "Coming with the Cuff in 2027." above the photos. On a phone
the photos are one sideways strip that snaps photo by photo; from 900 px they sit in a grid, a row of three per
finish. It never moves on its own.

**Heading:** From first coffee to last set.

**Line:** The Healm Cuff in gold, silver or black, each in Slim, Pro and Max.

**Label:** Coming with the Cuff in 2027.

**The strip (named "Photos of the Healm Cuff, by finish" for screen readers):** nine lifestyle photos from Task 15
(`stripCrops()` in `src/lib/photos.ts`), in three groups named "Gold", "Silver" and "Black" for screen readers. Each
photo's caption is its finish and width, then its note; its alt text is `photoAlt` in `src/lib/photos.ts`.

- Gold, Slim. Concept design. AI-generated image. (alt: "A gold Healm Cuff, Slim width, stacked with two fine gold
  chains on a wrist in a café")
- Gold, Pro. Concept design. AI-generated image. (the same café, Pro width)
- Gold, Max. Concept design. AI-generated image. (the same café, Max width)
- Silver, Slim. Concept design. AI-generated image. (alt: "A silver Healm Cuff, Slim width, on a wrist resting on a
  wooden desk beside a laptop")
- Silver, Pro. Concept design. AI-generated image. (the same desk, Pro width)
- Silver, Max. Concept design. AI-generated image. (the same desk, Max width)
- Black, Slim. Concept design. AI-generated image. (alt: "A black Healm Cuff, Slim width, on a wrist, the hand
  gripping a black water bottle at the gym")
- Black, Pro. Concept design. AI-generated image. (the same gym, Pro width)
- Black, Max. Concept design. AI-generated image. (the same gym, Max width)

---

## InsideStory

The Cuff opens up as you scroll, and its four parts are named in turn, in the owner's order, each with a one-line
caption in wellness words (Task 5). The labels and captions live in `src/lib/inside-story.ts`. With Reduce Motion,
no WebGL or no JavaScript, the opened Cuff shows with all four at once.

**Heading:** Look inside the Cuff

**Line:** Four small parts under the metal work together, so Healm can notice when your body drifts from your normal.

**Label:** Coming 2027. Renders are concept designs.

**Note under the Cuff:** Concept design

**The parts, in order:**

1. **Heart and oxygen sensor**
   Uses light to read your pulse and blood oxygen.
2. **Temperature sensor**
   Learns your normal skin temperature, night by night.
3. **Main chip**
   Gathers every reading and hands it to Healm.
4. **Battery**
   Curves around the band and lasts 10 to 14 days.

---

## SickWarningStory

Four steps in the owner's order, told as you scroll, each with one line and a concept screen of that moment (Task 6).
The words and example numbers live in `src/lib/sick-warning.ts`. With Reduce Motion, no WebGL, a low-power phone or no
JavaScript, the four steps are a plain list, each with its screen. The section never says "sick" or "abnormal".

**Heading:** An early warning, while you sleep

**Line:** The Cuff learns your normal, night by night. When your body drifts from it, Healm tells you calmly.

**Label:** Coming 2027.

**The steps, in order:**

1. **1 AM**
   While you sleep, the Cuff notices your breathing and resting heart rate drifting from your normal.
2. **Morning**
   A calm alert explains what changed and why, with your own numbers.
3. **A care plan**
   A plan for today in plain steps, and a check-in tomorrow morning if you ask for one.
4. **A doctor video visit in one tap**
   If you want a doctor's view, start a video visit right from your plan.

**Note under each screen:** Example numbers. Concept design.

**The screens** (each a picture with its own description for screen readers, in `src/lib/sick-warning.ts`):

- 1 AM, a chart: **Last night** with a key for **Your normal**. **Breathing rate** and **Resting heart rate**, each
  marked **Above your normal**, across 11 PM, 1 AM, 3 AM and 5 AM.
- Morning, the alert: **Healm** at 7:02 AM. **Breathing and resting heart rate are up**. Both drifted above your normal
  overnight. That can happen when your body needs extra rest. **Breathing rate**: 17 breaths a minute, Your normal 13
  to 15. **Resting heart rate**: 64 beats a minute, Your normal 55 to 59.
- A care plan: **Today's plan**. Take it easy: a walk, not a hard workout. Water with every meal. Lights out by 10:30.
  Check in with Healm tomorrow morning.
- The visit: **Want a doctor's view?** Start a video visit and choose what to share. Last night: breathing 17, resting
  heart rate 64. Today's plan. **Button (drawn, not pressed):** Start a video visit

**Emergency line:** Chest pain or trouble breathing? Don't wait for an alert: call 911 now. Healm gives wellness
information, not diagnosis or treatment, and it isn't a doctor.

---

## CuffTracks

**Heading:** What the Cuff tracks

**Line:** Each part inside the band has a job, from reading your heartbeat at night to paying with a tap.

**Label:** Coming with the Cuff in 2027.

The owner's 14 features, in order, told as you scroll (Task 18). The words live in `src/lib/cuff-features.ts`. One 3D
Cuff holds still on a night panel while each feature's parts light up on it, and its icon, name and line come in
beside it. With Reduce Motion, no WebGL, a low-power phone or no JavaScript, each feature is a row beside a studio
render of the Cuff, its part marked. Every picture's note: Concept design. The owner's own words are kept for the
hidden dot display and Talk to Healm, and "day and night" and "10 to 14 days of battery" with them.

**The features, in order:**

1. **Sick Warning**
   Notices when your readings drift from your own normal.
2. **Heart rate and HRV**
   Follows your heart rate and the tiny shifts between beats, day and night.
3. **Blood oxygen**
   Reads your blood oxygen while you sleep, for your wellness.
4. **Skin temperature**
   Tracks small changes in your skin temperature from night to night.
5. **Breathing rate**
   Counts your breaths a minute while you sleep, so Healm knows your normal.
6. **Sleep and recovery**
   Shows how well you slept and how ready you are for the day.
7. **Steps and activity**
   Counts your steps and active minutes, all day long.
8. **Stress**
   Notices when stress builds up and nudges you to take a slow breath.
9. **Voice Check**
   Say a few words, and Healm listens for how rested or tired you sound.
10. **Hidden dot display**
    Time, alerts and heart rate show through the metal, invisible when off.
11. **Silent alarm and buzz alerts**
    A gentle buzz wakes you up and taps your wrist when something needs you.
12. **Talk to Healm**
    Hold the Cuff and ask.
13. **Tap to pay, Find My, SOS hold, friend sync**
    Pay with a tap, find it if it's lost, hold to call for help, and sync with friends.
14. **Ceramic charging dish**
    A full charge on its dish gives you 10 to 14 days of battery.

**Under the list:** Every reading is for your wellness, not a diagnosis. In an emergency, call 911.

**The charts** (Task 19): each feature has a small chart beside its icon, drawn from fixed points in
`src/lib/mini-charts.ts`, never from anyone's data. "10 to 14 days" counts up in its line.

**Note over the features, said once:** Illustrations, not real data.

**Each chart, for screen readers, in order:**

1. Illustration: a line running inside a shaded band, your normal, then rising out of it
2. Illustration: a pulse, beat by beat, with small shifts in the time between beats
3. Illustration: a steady line that stays inside its band
4. Illustration: a dot for each night, each close to a line for your normal
5. Illustration: a slow wave of breaths, in and out
6. Illustration: one night of sleep in stages, from awake to deep sleep
7. Illustration: bars of steps through the day
8. Illustration: a curve of stress building up, then easing after a slow breath
9. Illustration: the sound wave of a few spoken words
10. Illustration: the time, 7:30, in lit dots
11. Illustration: three sets of gentle buzzes, each a little stronger
12. Illustration: two soft waves of a voice talking
13. Illustration: arcs going out from a tap
14. Illustration: a battery filling up to 14 days (the chart shows **14 days** beside it)

**The grid, at the end of the section** (Task 19).

**Heading:** At a glance

**The 18 names, in the owner's order** (each tile shows its step's icon; hovering, focusing or tapping a tile shows its
step's line above it): Sick Warning, Heart rate and HRV, Blood oxygen, Skin temperature, Breathing rate, Sleep and
recovery, Steps and activity, Stress, Voice Check, Hidden dot display, Silent alarm and buzz alerts, Talk to Healm, Tap
to pay, Find My, SOS, Friend sync, Ceramic charging, 10 to 14 day battery.

---

## WhatHealmDoes

A carousel of the plan's five cards, in this order (the plan says six, but its list names five: "Skin, hair and food
scans" is one card). It moves only when the reader moves it: swipe, the previous and next buttons, or the arrow
keys. A card for something not in the app today is labelled as coming and shows a concept screen, called one.

**Heading:** What Healm does

**Line:** Healm reads your Apple Health each morning, answers from your own health file, and walks you through a
scan. Anything marked coming isn't in the app yet.

**Buttons (read aloud only):** Previous card. Next card.

1. **Ask Healm** (the Ask screen)
   Ask about last night's sleep, a sore throat or what to eat before a run. Healm answers from your own health
   file, shows the numbers it used, and says how soon to see someone. If a question sounds like an emergency, it
   points you to 911 first.

2. **Sick Warning** (label: Coming 2027; a concept screen)
   Overnight, the Healm Cuff watches your breathing, resting heart rate and skin temperature. When they drift from
   your normal, Healm tells you in the morning and shows you why, with your own numbers.
   Note: Concept screen. Example numbers.
   The concept screen: Sick Warning. Your body worked harder last night. Your breathing and resting heart rate ran
   above your normal. Plan an easy day and an early night. Each row, as it shows: Resting heart rate: 61, usual 54.
   Breathing: 17, usual 14. Example numbers.

3. **Your morning read** (the Today screen)
   Every morning Healm reads your sleep, resting heart rate and HRV from Apple Health, compares them with your own
   usual, and sums up the day in one plain line. On a heavy day, Calm breath and Sleep wind-down are a tap away.

4. **Skin, hair and food scans** (the face scan demo, in the face-scan slot: Task 21)
   Turn your head slowly and Healm's voice walks you through a face scan. Hair and body scans work the same way.
   For food, type what you ate or scan a barcode, and Healm logs the calories and protein.
   The phone: the app's face scan screen, with an AI-generated face turning in its circle and the ring filling
   round it. On the screen, above the circle: AI-generated face for demo. The app's line under the circle: Move
   your head slowly in a circle. At 7 seconds, as the ring closes: Scan done. With JavaScript off, and under
   Reduce Motion, the screen shows the finished scan: the full ring and Scan done.
   **Button (read aloud only):** Pause the face scan video. Play the face scan video.

5. **Exam mode for students** (label: Coming soon; a concept screen)
   Add your exam dates and Healm plans the days around them, with a bedtime that protects your sleep and Calm
   breath before you study.
   Note: Concept screen. Example plan.
   The concept screen: Exam mode. Three days to your chemistry final. Here's a plan to walk in rested. Each row, as
   it shows: Lights out: 11:00 PM. Up: 7:00 AM. Calm breath: Before you study. A walk: After lunch. Example plan.

---

## CuffLineup

Three cards in the owner's order, each with its own width's render, then the Cuff on its ceramic charging dish (Task 8).
The cards' words live in `src/lib/cuff-lineup.ts`: each price is `formatUsd(pricing.cuff.<width>.cents)` and the plan
in each "1 year of" is `pricing.cuff.<width>.includes`, both from `src/lib/pricing.ts`. The width is the band's, from
`SIZES` (`src/lib/cuff3d/options.ts`). The waitlist is the only action: nothing to buy, no deposit, no pick or badge.

**Heading:** Pick your width

**Line:** Slim, Pro or Max, in gold, silver or black. Each comes with a year of Healm membership that starts when you
pair it.

**Label:** Coming 2027. Renders are concept designs.

**The cards, in order** (name, price, width, what's included):

1. **Cuff Slim** `formatUsd(pricing.cuff.slim.cents)`
   4 mm wide
   Includes 1 year of Plus
2. **Cuff Pro** `formatUsd(pricing.cuff.pro.cents)`
   6 mm wide
   Includes 1 year of Pro
3. **Cuff Max** `formatUsd(pricing.cuff.max.cents)`
   8 mm wide
   Includes 1 year of Max

**Note under each picture:** Concept design

**Button:** Join the waitlist (to the waitlist below). It stays once there is an App Store ID, because the App Store
doesn't sell the Cuff; the owner chooses what it does then (`docs/GO_LIVE.md`).

**Beside it:** Nothing to buy yet. The waitlist is free, and we never ask for a card.

**Beside it, once there is an App Store ID:** Nothing to buy yet, and we never ask for a card.

**The dish:**

**Charges on a ceramic dish**
Set it down at night, the way you'd put down a ring. A full charge lasts 10 to 14 days.

---

## Membership

Four plans in the owner's order, then the usage window, Student Pro and the safety line (Task 9). Every price and
figure comes from `src/lib/pricing.ts`, each price with its own period; Plus has no yearly price ("not offered" in
PRICING.md), so it shows none. Pro carries the owner's pick. Doctor reviews are not launched: their line is a
`data-future` block, labelled coming later. The waitlist is the only button: no buying, no checkout, no deposit, no
trial, no countdown.

**Heading:** Choose how much Healm you want

**Line:** Healm is free while it’s in beta. When membership starts, you’ll see the price in the app before you pay for
anything.

**The plans, in order:**

1. **Free**
   For getting to know Healm.
   `formatUsd(pricing.plans.free.monthlyCents)` a month
   - Ask Healm about your sleep, skin and habits
   - A face, hair or body scan each week
   - Basic Apple Health trends
   - Try lab results once
2. **Plus**
   For checking in every day.
   `formatUsd(pricing.plans.plus.monthlyCents)` a month
   - Everything in Free, with much more usage
   - More scans each week
   - Full Apple Health trends
   - Lab results in plain words
3. **Pro**, with the label **Our pick**
   For going deeper.
   `formatUsd(pricing.plans.pro.monthlyCents)` a month, or `formatUsd(pricing.plans.pro.yearlyCents)` a year
   - Everything in Plus, with more usage again
   - More scans each week
   - Healm’s smartest model, for deeper answers
4. **Max**
   For you and your family.
   `formatUsd(pricing.plans.max.monthlyCents)` a month, or `formatUsd(pricing.plans.max.yearlyCents)` a year
   - Everything in Pro, with the most usage
   - Up to `pricing.familyProfiles` family profiles
   - Doctor reviews: a `formatUsd(pricing.doctorReviewCents)` add-on per review, coming later. (`data-future`)

**Below the plans:**

- **Label:** Coming at launch. Usage refills every `pricing.usageWindowHours` hours, up to a weekly limit. Each plan
  holds more than the one before it.
- **Label:** Coming at launch. Student Pro: Pro for students, at `formatUsd(pricing.student.monthlyCents)` a month.
- Emergency warnings and crisis help stay free on every plan.

**Button:** Join the waitlist (to the waitlist below). Once there is an App Store ID: Get Healm on the App Store.

---

## Students

Who Healm starts with (Task 10). The words live in `src/lib/students.ts`. UT Austin is named as where Healm starts,
never as a backer: no logo, no picture, and nothing that reads as an endorsement, a partnership or approval. No
counts, stats or quotes. Student Pro is Membership's line, word for word, with its "Coming at launch" label and its
price from `src/lib/pricing.ts`. No button: the waitlist is the next button down the page.

**Heading:** Built for students

**Line:** Early classes, late nights, exam weeks and a sleep schedule that never sits still. Healm is built by a
student, for that life.

**The points, in order:**

1. **UT Austin first**
   Healm is built by a UT Austin student, so it starts on that campus, with people who keep the same hours.
2. **Founding members shape the product**
   Join early and tell us what your week needs: founding members help decide what Healm builds next.

**Label:** Coming at launch. Student Pro: Pro for students, at `formatUsd(pricing.student.monthlyCents)` a month.

**Note:** Healm is independent: no university runs it.

---

## HowItKnows

How the Cuff reads your pulse and breathing, in three beats told as you scroll (Task 10). The words and the drawings'
numbers live in `src/lib/how-it-knows.ts`. With Reduce Motion, no WebGL, a low-power phone or no JavaScript, the three
beats are three static, labelled panels. The Cuff is not launched: the section is a `data-future` block. Wellness
words only: the Cuff follows your pulse and breathing; it never finds, names or scores a condition.

**Heading:** How the Cuff knows

**Line:** A little light, careful timing and your body’s own rhythm: that’s how the Cuff follows your pulse and
breathing from your wrist.

**Label:** Coming 2027. Renders are concept designs.

**The beats, in order:**

1. **A green light shines into the skin**
   With each beat, a little more blood passes under the light and soaks some of it up, so less bounces back.
2. **Every heartbeat is timed**
   The Cuff marks the peak of each pulse and the time from one beat to the next.
3. **Breathing is read from the small gaps between beats**
   Your heart quickens a touch as you breathe in and eases as you breathe out, so the gaps follow each breath.

**Under each drawing:** Illustration, not a real reading.

**The drawings** (line work on a night panel, no words inside; each has its own description for screen readers):

- The light: a green light on the underside of the band shines into the skin, and curves of light bounce back up to a
  sensor beside it.
- The timing: a pulse wave with a mark on the peak of each beat, and the time between two beats bracketed below.
- The breath: a row of heartbeats whose gaps narrow and widen, and below them a slow wave, rising and falling twice,
  that traces two breaths.

**Note:** Healm is not a doctor. It turns these readings into wellness information and says how soon to see a
clinician.

---

## FaqWaitlist

The questions, then the waitlist (Task 11). The questions live in `src/lib/faqs.ts`, one list for the page and its
FAQPage structured data (which holds only the launched questions and parts: a search result has no room for a
label). Answers that were in the v3 questions keep their approved words. A question or part about
something not launched is a `data-future` block with its label in view, shown here before a colon.

### The questions

**Heading:** Questions

**Line:** Something else? Email gethealm@gmail.com.

**What is the Healm Cuff?** Label: Coming 2027
A slim metal band for your wrist, in gold, silver or black, and in three widths: Slim, Pro and Max. Sensors on the
inside read your heart rate, heart rate variability, blood oxygen and skin temperature, and Healm tells you when they
drift from your normal.
You don't need it to use Healm. The app works with your iPhone today, and with an Apple Watch if you have one.
Note: Coming 2027. Renders are concept designs.

**Is Healm a doctor?**
No. Healm gives health information based on what you tell it and what Apple Health records. Healm is not a doctor.
When something may need care, it says so under the answer: worth watching, see a clinician this week, see a clinician
today, or call 911 now.

**What does it cost?**
The app is free while it's in beta. When membership starts, you'll see the price in the app before you're asked to
pay for anything. Emergency warnings and crisis help stay free on every plan.
Coming 2027: Each Cuff comes with a year of membership: Cuff Slim `formatUsd(pricing.cuff.slim.cents)` with 1 year
of Plus, Cuff Pro `formatUsd(pricing.cuff.pro.cents)` with 1 year of Pro, and Cuff Max
`formatUsd(pricing.cuff.max.cents)` with 1 year of Max.
Coming later: Doctor reviews: a `formatUsd(pricing.doctorReviewCents)` add-on, per review.
Coming later: Video visits with a doctor don't have a price yet.

The plan in each "1 year of" is `pricing.cuff.<width>.includes`. The Cuff and doctor-review lines show only once
`src/lib/pricing.ts` (Task 1) exists; until then the answer is its first paragraph and the video-visit line. Video
visits have no price: never write one.

**How does the waitlist work?**
Leave your email below and we'll email you when Healm is on the App Store. It's a waitlist only. We don't take
deposits, and we never ask for a card.

Once there is an App Store ID (`src/lib/site.ts`), this question takes its place:

**How do I get Healm?**
Healm is on the App Store. On your iPhone, tap the App Store badge below to download it.

**Do I need an Apple Watch?**
No. Without one, Healm counts your steps from your iPhone, and Ask, scans, food, and guided sessions all work. With
an Apple Watch, Healm adds sleep, resting heart rate, and HRV, and, after about two weeks of wear, gives you a number
each morning.

**Is my data safe?**
Your health file lives on your iPhone, behind Healm's Face ID lock. Scan photos, lab thumbnails and exports are
protected by iOS file encryption. It isn't synced to iCloud or copied to Healm's server. Face and hair scan photos
stay on your phone, encrypted, and never go to our servers except for analysis, where they are not kept. Body scan
photos never leave your phone. When you ask something, only what that one answer needs goes to the AI model, with your
permission, and Healm keeps none of it.

**What happens in an emergency?**
Before any question is sent, and when you answer "I feel sick", Healm checks your words on your phone against a list
of warning signs. If they suggest an emergency, it shows a Call 911 button at once. If they suggest thoughts of
self-harm, it shows the 988 Suicide and Crisis Lifeline, to call or text. If you think you're having an emergency,
call 911.

**Can I delete my data?**
Yes, any time. In Healm, open You, then Settings. Export everything gives you a zip of your file. Delete everything
removes your account from Healm's server and everything from your phone.

**Who is it for?**
Adults 18 and older in the United States who want to understand their own health: their sleep, their skin, their
habits. You need an iPhone with iOS 17 or later.

### The waitlist

The waitlist the v3 Download chapter carried, in its approved words, in one mist panel that closes the page.

**Heading:** Get Healm first.

**Line:** Leave your email and you'll hear the day Healm lands.

**Form:** Email. Button: Join the waitlist. Below it: We'll email you when Healm is on the App Store.

**Done:** You're on the list. We'll email you when Healm is on the App Store.

When there is a TestFlight link (`src/lib/site.ts`), a button above the form: Try the beta on TestFlight. Once there
is an App Store ID, the App Store badge takes the form's place and the line goes.

### The footer (every page)

Healm gives health information, not diagnosis or treatment. In an emergency, call 911.
If you are thinking about harming yourself, call or text 988, the Suicide and Crisis Lifeline.

**Links:** What Healm does, Questions, Join the waitlist (Get Healm on the App Store once there is an App Store ID),
Support, Press kit, Privacy policy, Terms of use. Contact: the email and the socials.

---

## /investors (noindex)

**Title:** Healm for investors
**Meta description:** The problem Healm works on, what's built, where it's going, and why now.

**Heading:** Healm for investors
Healm is an iPhone app that gives young adults a first place to take a health question. It reads their Apple Health
data, scans skin, hair, and body, and answers from their own health file, including how soon to see a doctor. One
founder built it, and it's in beta now.

**The problem**
- 40% of adults under 30 skipped or postponed care they needed because of cost in the past year. (KFF, 2026)
- 14.5% of people aged 19 to 25 had no health insurance in 2025, the highest rate of any working-age group. (U.S.
  Census Bureau, 2026)
- 18.8% of people aged 19 to 25 have no usual place to get care. (ASPE, HHS, 2023 data)
- 44.1% of people aged 19 to 25 worry about paying medical bills. (ASPE, HHS, 2023 data)
- An urgent care visit averages $220 with insurance from work. (Health Care Cost Institute, 2022 prices)
- A doctor visit takes about 2 hours with travel and waiting, for 20 minutes with the doctor. (2015 study, Ray et al.)

For a sore throat or a bad week of sleep, that's a lot of time and money to find out you're fine.

**What's built today**
Everything here is in the beta now.
- A health file built in about four minutes: basics, goals, habits, history, medications, supplements, and allergies.
- Apple Health, read each morning: sleep, resting heart rate, HRV, and steps.
- A daily number from 0 to 100 that compares you only with your own last 28 days (with an Apple Watch).
- Ask: answers from your own file, the facts each answer used, and how soon to see someone.
- An emergency check on the phone before every answer, with Call 911 and the 988 Lifeline.
- Face, hair, and body scans, guided by the camera and Healm's voice.
- Label and lab scans: supplements, skincare, prescription labels, and lab reports.
- Food logging in plain words, with calories and protein.
- Live steps on the lock screen during a walk.
- Guided sessions: Calm breath, Sleep wind-down, and Morning start.
- Privacy by design: the health file stays on the phone behind Face ID, and the server holds an account with no name.

**Where it's going**
- Now, in beta: scans, Ask, live steps, food, and guided sessions.
- Coming next: book a licensed doctor online, and get prescriptions delivered.
- Later: a doctor who comes to your home.
Plans can change.

**Who it's for**
Young adults in the U.S., starting with 18 to 24 year olds.
- 31.9 million people aged 18 to 24 live in the U.S. (U.S. Census Bureau, July 2025)
- 97% of adults 18 to 29 own a smartphone. (Pew Research Center, 2026)

**Why now**
- 36% of adults 18 to 29 used AI for information about their physical health in the past year. (KFF, March 2026)
- 38% of those young AI users said a major reason was having no regular provider or not getting an appointment.
  (KFF, March 2026)
- 36% of U.S. adults used a wearable health device in 2022, up from 28 to 30% in 2019. (Journal of Medical Internet
  Research, 2025)

Young adults already ask AI about their health, and many of them wear a device that measures it. Healm answers from
their own data and says when it's time to see a doctor.

**Built by**
Surya, a UT Austin student building Healm solo.

**Request the deck** (button: opens an email to gethealm@gmail.com, subject "Healm deck request")

---

## /press

**Title:** Healm press kit
**Meta description:** Healm's app icon, logo, screenshots, and a short description, ready to download.

**Heading:** Press kit

Healm is an iPhone app that reads your Apple Health data, scans your skin, hair, and body, and answers health
questions from your own health file. It gives health information, not diagnosis or treatment, and keeps your health
file on your phone.

**Downloads**
- App icon: PNG, 1024 × 1024
- Logo: SVG and PNG, for light and dark backgrounds
- Screenshots: Today, Ask, Face scan, Food, Live steps, and Calm breath, in light and dark
- Everything in one zip

**Contact**
Press questions: gethealm@gmail.com
Founder: Surya, a UT Austin student building Healm solo.

Use the icon and logo as they are. Please don't recolor, stretch, or redraw them.

---

## Waitlist form

The words of the waitlist form, one per line, as the source has them (src/components/WaitlistForm.astro,
src/scripts/waitlist.ts, src/lib/waitlist-form.ts, src/lib/waitlist-reply.ts, src/lib/waitlist-count-show.ts). tests/copy-waitlist.test.ts keeps
them in step. A 400, 409 or 422 reply is about the email: the form shows the server's own words as it sent them when they are
short plain text (those are not listed), otherwise the "Server reply refused" line below. A 413 is about the email too and
always shows the "Server reply refused" line. Any other 4xx (401, 403, 404, 405, 408 and so on) is not about the email: it
shows the "Failed" line, never the server's words. 429 has its own line.

- Label: Email
- Placeholder: you@example.com…
- Honeypot label (people never see it): Website (leave empty)
- Button: Join the waitlist
- Button while sending: Joining…
- Help line: We'll email you when Healm is on the App Store.
- Done title: You're on the list.
- Done line: We'll email you when Healm is on the App Store.
- Timed out or no connection: That didn't go through. Check your connection and try again.
- Email left empty: Enter your email, like name@example.com.
- Email incomplete: That email looks incomplete. Check it, like name@example.com.
- Waitlist not open yet: The waitlist opens soon. Until then, email {email} and you're on it.
- Failed: That didn't go through. Try again in a moment.
- Rate limited (429): Too many tries just now. Wait a minute and try again.
- Server reply refused (400, 409, 413, 422): That email didn't go through. Check it and try again.
- Count line: {n} people have joined the waitlist.
