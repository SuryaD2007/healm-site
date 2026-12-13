/**
 * The home page's questions (src/components/Faq.astro) and their FAQPage structured data: the twelve approved in
 * v3 step 2 (docs/COPY.md, section 11), each checked against the app's code and its privacy policy (privacy.html,
 * the app's November 20 version). When the app, the terms or the privacy policy change, change the answer here
 * too. No medical claims: Healm does not diagnose, treat or cure.
 */
export const faqs = [
  {
    q: 'Is Healm a doctor?',
    a: 'No. Healm gives health information based on what you tell it and what Apple Health records. It doesn’t diagnose, treat, or prescribe, and it isn’t a substitute for a clinician. When something may need care, it says so under the answer: worth watching, see a clinician this week, see a clinician today, or call 911 now.',
  },
  {
    q: 'Is my data safe?',
    a: 'Your health file lives on your iPhone, protected by iOS file encryption and Healm’s Face ID lock. It isn’t synced to iCloud or copied to Healm’s server. Face and hair scan photos stay on your phone, encrypted, and never go to our servers except for analysis, where they are not kept. Body scan photos never leave your phone. When you ask something, only what that one answer needs goes to the AI model, with your permission, and Healm keeps none of it.',
  },
  {
    q: 'What does it cost?',
    a: 'Healm is free while it’s in beta. Pricing comes at launch, and you’ll be told in the app before you’re asked to pay for anything.',
  },
  {
    q: 'Who is it for?',
    a: 'Adults 18 and older in the United States with an iPhone who want to understand their own health: their sleep, their skin, their habits.',
  },
  {
    q: 'Do I need an Apple Watch?',
    a: 'No. Without one, Healm counts your steps from your iPhone, and Ask, scans, food, and guided sessions all work. With an Apple Watch, Healm adds sleep, resting heart rate, and HRV, and gives you a number each morning.',
  },
  {
    q: 'Which phones does it work on?',
    a: 'iPhones with iOS 17 or later.',
  },
  {
    q: 'What does a scan look at?',
    a: 'The face scan takes five photos as you turn your head and reads your skin, area by area. The hair scan takes photos of your hairline, the top of your head, and your part, plus the back of your head if someone takes it for you. The body scan reads your posture, and measurements once you add your height. Results describe what a photo looks like. They’re not a diagnosis.',
  },
  {
    q: 'What happens in an emergency?',
    a: 'Before any question is sent, and when you answer “I feel sick”, Healm checks your words on your phone against a list of warning signs. If they suggest an emergency, it shows a Call 911 button at once. If they suggest thoughts of self-harm, it shows the 988 Suicide and Crisis Lifeline, to call or text. If you think you’re having an emergency, call 911.',
  },
  {
    q: 'Can I delete my data?',
    a: 'Yes, any time. In Healm, open You, then Settings. Export everything gives you a zip of your file. Delete everything removes your account from Healm’s server and everything from your phone.',
  },
  {
    q: 'Which AI writes the answers?',
    a: 'Claude, an AI model made by Anthropic. Healm asks your permission before the first answer, sends only what each answer needs, and keeps none of it. You can turn AI answers off in Settings.',
  },
  {
    q: 'Will it send me a lot of notifications?',
    a: 'One a day at most, with your daily note, and you can switch it off in Settings. If you track food, one line about the day’s food can arrive in the evening on days you log something, and you can turn that off too. Any other reminder, like bedtime, a rescan, a walk, or Check on me tomorrow, comes only if you ask for it.',
  },
  {
    q: 'When is it out?',
    a: 'Healm is in testing now. Join the waitlist and you’ll get an email the day it’s in the App Store.',
  },
] as const;
