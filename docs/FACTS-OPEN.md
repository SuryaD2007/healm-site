# Open facts: site claims the app's code cannot settle

This list is written by hand from [FACTS-AUDIT.md](FACTS-AUDIT.md) and must stay in step with it: every row there whose verdict is "Can't tell from code" (56 of them) appears here once, under the heading for what would settle it, and no other row does. `tests/facts-open.test.ts` checks that. The audit's ids, site lines and app evidence are the source; this file only sorts them for the owner's decisions before the public TestFlight and App Store links go up. Nothing here has been applied to a page. Where a price is involved, the price is the one in docs/PRICING.md and is never written here.

## Settled in App Store Connect

These are decided by what is set up for the app in App Store Connect (where it can be downloaded, which products and prices exist), which the code cannot show.

| ID | Claim | Site file:line | Why the code can't tell |
| --- | --- | --- | --- |
| F3 | "in the United States" | src/lib/faqs.ts:169 | The app has no country check or lock. Where it can be downloaded is an App Store Connect setting. |
| F28 | "When membership starts, you’ll see the price in the app before you’re asked to pay for anything." | src/lib/faqs.ts:80 | There is no paywall or StoreKit code. The plan is for the app to show the store's own display price, which exists only once the products are set up. |
| F31 | "Doctor reviews: a … add-on, per review." | src/lib/faqs.ts:91 | Off in the config; nothing in the app buys one. It is true once the product and its price (the price from docs/PRICING.md) exist in App Store Connect. |
| P1 | "Founding 1,000: Pro for … a year, for as long as you stay subscribed." | v4:src/components/home/PromoBar.astro:31 | Prices and offers live in App Store Connect and the app has no StoreKit. The config agrees on the offer (the price from docs/PRICING.md), but nothing in code settles "for as long as you stay subscribed". |
| P45 | "Student Pro: Pro for students, at … a month." | v4:src/components/home/Membership.astro:129-130 | The offer is off in the config at the owner's price (the price from docs/PRICING.md); it becomes real only as a product in App Store Connect. |
| P46 | "Doctor reviews: a … add-on per review, coming later." | v4:src/components/home/Membership.astro:113 | Same as F31. |

## Needs an owner decision

These are promises, plans and product choices that only the owner can settle: keep, change, label as later, or hold the line.

| ID | Claim | Site file:line | Why the code can't tell |
| --- | --- | --- | --- |
| F29 | "Emergency warnings and crisis help stay free on every plan." | src/lib/faqs.ts:80 | Plans are not live. The config lists the emergency and crisis features as always free, and the app charges for nothing today, but it is the owner's promise to keep. |
| F30 | "Each Cuff comes with a year of membership: Cuff Slim … with 1 year of Plus, …" | src/lib/faqs.ts:89 | The Cuff is not in the app and its bundles are switched off in the config. The config matches the claim, but the offer is the owner's to make. |
| F33 | "Leave your email below and we’ll email you when Healm is on the App Store." | src/lib/faqs.ts:124 | A future email. Only the owner sending it makes it true. |
| S12 | "When the beta opens, its link will be on the home page." | src/pages/support.astro:71-76 | About the site, not the app. It depends on the owner setting the TestFlight link; the page switches wording once the link is set. |
| Z3 | "We’ll email you when Healm is on the App Store." (form and done state) | src/components/WaitlistForm.astro:43 and :54 | A future email; same as F33. |
| Z5 | "The waitlist opens soon. Until then, email gethealm@gmail.com and you’re on it." | src/lib/waitlist-form.ts:34 | A promise about the owner's inbox, shown while the waitlist address is a placeholder. |
| P2 | "Know before you feel it. A doctor in one tap." (labelled "Coming 2027") | v4:src/lib/home-hero.ts:9, :12 | The app has no doctor feature, booking or video visit, only a clinician waitlist, and no code shows "before you feel it". Whether to keep the headline is the owner's call. |
| P11 | "While you sleep, the Cuff notices your breathing and resting heart rate drifting from your normal." | v4:src/lib/sick-warning.ts:111, :56-57 | Concept screens. The plan's four signals do not include breathing rate, and the Cuff's metric list has none. |
| P13 | "If you want a doctor’s view, start a video visit right from your plan." | v4:src/lib/sick-warning.ts:130, :69, :74 | No video-visit code exists in the app; it is planned only. Keep as a labelled future item or cut. |
| P17 | "Counts your breaths a minute while you sleep, so Healm knows your normal." | v4:src/lib/cuff-features.ts:100 | The plan's Cuff metrics have no breathing rate; the phone reads breathing rate from Apple Health. |
| P19 | "Notices when stress builds up and nudges you to take a slow breath." | v4:src/lib/cuff-features.ts:121 | The app has no stress reading today (the audit's C1 finding), so the Cuff claim has nothing in the app to rest on. |
| P20 | "Say a few words, and Healm listens for how rested or tired you sound." and "Hold the Cuff and ask." | v4:src/lib/cuff-features.ts:128, :149 | The plan says the Cuff has no microphone and the phone's microphone does this work, so the site's wording differs from the plan. |
| P23 | "Pay with a tap, find it if it’s lost, hold to call for help, and sync with friends." | v4:src/lib/cuff-features.ts:156, :193-196, :216 | The plan's NFC tag only holds the Cuff's ID, "Find my Cuff" is a buzz from the app, and the plan has no emergency-call or friend-sync feature. |
| P25 | "Slim, Pro or Max, in gold, silver or black. Each comes with a year of Healm membership that starts when you pair it." | v4:src/components/home/CuffLineup.astro:53 | The Cuff and its plan grant are not live. The config says the year is granted at pairing. |
| P26 | "Includes 1 year of Plus" / "Pro" / "Max", with each Cuff's price | v4:src/lib/cuff-lineup.ts:61 | Same as F30: the config matches but is not live. The prices are the ones from docs/PRICING.md. |
| P31 | "Overnight, the Healm Cuff watches your breathing, resting heart rate and skin temperature. When they drift from your normal, Healm tells you in the morning …" | v4:src/components/home/WhatHealmDoes.astro:91-92 | The Cuff is not in the app, and the plan's signals differ (see P11). |
| P37 | "Add your exam dates and Healm plans the days around them …" (Exam mode, "Coming soon") | v4:src/components/home/WhatHealmDoes.astro:148-150 | No exam mode or exam dates exist in the app or docs. Calm breath and a bedtime reminder exist separately. |
| P40 | "Free: Ask Healm about your sleep, skin and habits; A face, hair or body scan each week; …" | v4:src/components/home/Membership.astro:52 | Plans are not live. The config agrees, but today the app's limits are daily, not weekly. |
| P41 | "Plus: Everything in Free, with much more usage; More scans each week; …" | v4:src/components/home/Membership.astro:60 | Plans are not live; the config agrees. |
| P42 | "Pro: Everything in Plus, with more usage again; … Healm’s smartest model, for deeper answers" | v4:src/components/home/Membership.astro:69 | Plans are not live; the config agrees. |
| P43 | "Max: Everything in Pro, with the most usage; Up to 4 family profiles" | v4:src/components/home/Membership.astro:77 | The config says 4 family profiles, but the app has no family-profile code. |
| P47 | "Emergency warnings and crisis help stay free on every plan." | v4:src/components/home/Membership.astro:132 | Same as F29. |
| P51 | "Leave your email and you’ll hear the day Healm lands." | v4:src/components/home/FaqWaitlist.astro:74 | A future email; same as F33. |

## Needs a fact from outside the code

These need a vendor, a device, Apple's own service or code the audit did not have (the frozen Ask function, the waitlist function).

| ID | Claim | Site file:line | Why the code can't tell |
| --- | --- | --- | --- |
| F13 | "and Healm keeps none of it." | src/lib/faqs.ts:142 | Questions are handled by the frozen Ask function, which was not opened. The app's own words say the same, and the skin and hair functions are in-memory only, but that does not settle Ask. |
| F35 | "A slim metal band for your wrist, in gold, silver or black, and in three widths: … Sensors on the inside read your heart rate, … " | src/lib/faqs.ts:103 | Hardware; the app has no Cuff code. The plan lists the four readings and three sizes, but not the finishes. |
| S11 | "The beta runs through TestFlight, Apple’s free app for trying early builds." | src/pages/support.astro:70 | Apple's service. |
| S13 | "A TestFlight build stops working 90 days after it’s uploaded." | src/pages/support.astro:75-76 | Apple's TestFlight rule; no app code is involved. |
| S14 | "Take a screenshot in the app and share it as beta feedback, or open TestFlight, choose Healm and use Send Beta Feedback." | src/pages/support.astro:80-81 | Apple's TestFlight feature; the app has no feedback code of its own. |
| S15 | "Open TestFlight, choose Healm and tap Stop Testing." | src/pages/support.astro:84 | Apple's TestFlight screens. |
| Z4 | "You’re on the list." | src/components/WaitlistForm.astro:53 | It depends on the web waitlist function, which is not in the audited export (only its table is), and the site's waitlist address is still a placeholder. |
| P3 | "The Healm Cuff in gold, silver or black, each in Slim, Pro and Max." | v4:src/components/home/LifestyleStrip.astro:44 | Hardware. The plan has the sizes but not the finishes. |
| P4 | "Four small parts under the metal work together, so Healm can notice when your body drifts from your normal." | v4:src/components/home/InsideStory.astro:49 | Hardware. |
| P5 | "Uses light to read your pulse and blood oxygen." | v4:src/lib/inside-story.ts:22 | Hardware. The plan has heart rate from green light and oxygen from red and infrared. |
| P6 | "Learns your normal skin temperature, night by night." | v4:src/lib/inside-story.ts:23 | Hardware. |
| P7 | "Gathers every reading and hands it to Healm." | v4:src/lib/inside-story.ts:24 | Hardware. The plan has the Cuff sending readings to the phone over Bluetooth. |
| P8 | "Curves around the band and lasts 10 to 14 days." (and the other battery lines) | v4:src/lib/inside-story.ts:26 | No battery figure is in code or docs; the plan lists battery life as an open question. It needs a measured figure from the hardware. |
| P9 | "Charges on a ceramic dish" | v4:src/components/home/CuffLineup.astro:100 | Hardware; nothing in the docs mentions a ceramic dish. |
| P16 | "Follows your heart rate and the tiny shifts between beats, day and night." and the blood oxygen and skin temperature lines | v4:src/lib/cuff-features.ts:79, :86, :93 | Hardware. The plan lists these four readings. |
| P18 | "Shows how well you slept and how ready you are for the day." and "Counts your steps and active minutes, all day long." | v4:src/lib/cuff-features.ts:107, :114 | Hardware. The plan has steps and motion from the accelerometer. |
| P21 | "Time, alerts and heart rate show through the metal, invisible when off." | v4:src/lib/cuff-features.ts:135 | Hardware. The plan has LED screens the app commands. |
| P22 | "A gentle buzz wakes you up and taps your wrist when something needs you." | v4:src/lib/cuff-features.ts:142 | Hardware. The plan has an alarm and haptic patterns. |
| P27 | "4 mm wide", "6 mm wide", "8 mm wide" | v4:src/lib/cuff-lineup.ts:63 | Hardware. The plan has these numbers but says what the millimetres measure is not settled. |
| P49 | "A green light shines into the skin", "The Cuff marks the peak of each pulse …", "Breathing is read from the small gaps between beats" | v4:src/lib/how-it-knows.ts:42-43, :50, :55-56 | Hardware and physiology. The plan has no breathing rate from the Cuff. |

## Could be reworded to what the code confirms

For each, the code confirms a narrower or differently worded version. The suggestions are only suggestions; nothing is applied, and any change to site words still goes through the owner.

| ID | Claim | Site file:line | Why the code can't tell | Suggested wording the code confirms |
| --- | --- | --- | --- | --- |
| F5 | "protected by iOS file encryption" | src/lib/faqs.ts:142 | The code sets complete file protection on scan photos, lab thumbnails and exports, but sets no class on the health-file database itself; it would rely on iOS's default, which the code does not show. | "Scan photos, lab thumbnails and exports are protected by iOS file encryption, and your health file is behind Healm’s Face ID lock." |
| F23 | "It doesn’t diagnose, treat, or prescribe, and it isn’t a substitute for a clinician." | src/lib/faqs.ts:114 | What an Ask answer says is written by the model through the frozen Ask function; the code only checks wording on the skin function. | "Healm is not your doctor. Under each answer it says how soon to see a clinician, and if it sounds like an emergency it points you to 911 first." |
| P10 | "The Cuff learns your normal, night by night. When your body drifts from it, Healm tells you calmly, before you feel it." | v4:src/lib/sick-warning.ts:17-18 | The Cuff is not in the app, and the plan calls how well the signals predict anything unverified. | "The Cuff learns your normal, night by night. When your body drifts from it, Healm tells you calmly." |
| P12 | "A plan for today in plain steps, with a check-in tonight to see how you feel." | v4:src/lib/sick-warning.ts:118, :124 | Concept. The app's check-in is "Check on me tomorrow", a notification at 9 the next morning that the person asks for. | "A plan for today in plain steps, and a check-in tomorrow morning if you ask for one." |
| P15 | "Notices when your body drifts from your normal, 1 to 2 days before you feel it." | v4:src/lib/cuff-features.ts:72 | Hardware and a lead-time claim; nothing in code or docs gives "1 to 2 days". | "Notices when your readings drift from your own normal." |
| P44 | "Usage refills every 5 hours, up to a weekly limit. Each plan holds more than the one before it." | v4:src/components/home/Membership.astro:125-126 | The config says this, but the live app uses daily limits that reset at midnight. | "Questions, scans, label reads and lab readings each have a daily limit, shown in the app, and they reset at your midnight." |
| P50 | "Healm turns these readings into wellness information, not a diagnosis." | v4:src/lib/how-it-knows.ts:25 | Same claim as F23. | "Healm is not your doctor. It turns these readings into wellness information and says how soon to see a clinician." |
