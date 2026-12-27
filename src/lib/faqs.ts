/**
 * The home page's questions (homepage v4, Task 11), one list for the page (src/components/home/FaqWaitlist.astro) and
 * its FAQPage structured data (the launched questions and parts only). The words are in docs/COPY.md (## FaqWaitlist); tests/support-faq.test.ts and
 * tests/copy-sync.test.ts hold them to their rules.
 *
 * - Answers that were in the v3 questions keep their approved words, each checked against the app's code and its
 *   privacy policy. When the app, the terms or the privacy policy change, change the answer here too.
 * - Wellness wording only: Healm gives information, not diagnosis or treatment, and in an emergency you call 911.
 * - The Cuff, video visits and doctor reviews are not launched. A question or part about them carries `future`, its
 *   visible label, and the page renders it as a data-future block (src/lib/future.ts).
 * - No price is typed here. The price answer reads `pricing` and `formatUsd` from src/lib/pricing.ts (Task 1, which
 *   reads vendor/healm/PRICING.md) through `pricingFrom`. Until that file exists the answer shows no figure.
 */

/** A label the future check accepts on a data-future block (src/lib/future.ts). */
export type FutureLabel = 'Coming 2027' | 'Coming later';

export interface FaqPart {
  /** Plain words, no markup. */
  text: string;
  /** Not launched: the part is a data-future block, its label shown before the words. */
  future?: FutureLabel;
  /** A small note under the answer, such as the Cuff's concept line. */
  note?: boolean;
}

export interface Faq {
  /** The answer's anchor on the page: #faq-<id>. A link to it opens the question. */
  id: string;
  q: string;
  /** The whole question is about something not launched: the label shows beside it and the question is a data-future block. */
  future?: FutureLabel;
  parts: FaqPart[];
}

/** What the price answer reads from src/lib/pricing.ts: the part of Task 1's `pricing` it shows, and `formatUsd`. */
export interface FaqPricing {
  pricing: {
    cuff: Record<'slim' | 'pro' | 'max', { cents: number; includes: string }>;
    doctorReviewCents: number;
  };
  formatUsd: (cents: number) => string;
}

const CUFFS = ['slim', 'pro', 'max'] as const;
const isCents = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v > 0;
const objectAt = (v: unknown): Record<string, unknown> | undefined =>
  v && typeof v === 'object' ? (v as Record<string, unknown>) : undefined;

/**
 * The prices from src/lib/pricing.ts, given as the page loads it: `import.meta.glob('/src/lib/pricing.ts', { eager:
 * true })`, which is `{}` until the file exists. Then this is null and the price answer shows no figure. Once the file
 * is there, a value the answer needs that is missing or not whole cents throws, so the build fails rather than show a
 * wrong price.
 */
export function pricingFrom(modules: Record<string, unknown>): FaqPricing | null {
  const found = Object.values(modules);
  if (found.length === 0) return null;
  if (found.length > 1) throw new Error('faqs: expected one src/lib/pricing.ts module');
  const mod = objectAt(found[0]) ?? {};
  const fail = (what: string): never => {
    throw new Error(`faqs: src/lib/pricing.ts has no ${what}, which the FAQ's price answer shows`);
  };
  const pricing = objectAt(mod.pricing) ?? fail('pricing');
  const cuff = objectAt(pricing.cuff) ?? fail('pricing.cuff');
  for (const k of CUFFS) {
    const c = objectAt(cuff[k]) ?? fail(`pricing.cuff.${k}`);
    if (!isCents(c.cents)) fail(`pricing.cuff.${k}.cents in whole cents`);
    if (typeof c.includes !== 'string' || !c.includes) fail(`pricing.cuff.${k}.includes`);
  }
  if (!isCents(pricing.doctorReviewCents)) fail('pricing.doctorReviewCents in whole cents');
  if (typeof mod.formatUsd !== 'function') fail('formatUsd');
  return { pricing: pricing as unknown as FaqPricing['pricing'], formatUsd: mod.formatUsd as FaqPricing['formatUsd'] };
}

/**
 * The questions, in the order the page shows them. `prices` is `pricingFrom(...)`: null shows no figure. `appStoreId` is
 * site.appStoreId: once there is one, the waitlist question becomes how to get the app.
 */
export function faqItems(prices: FaqPricing | null, appStoreId: string | null = null): Faq[] {
  const cost: FaqPart[] = [
    {
      text: 'The app is free while it’s in beta. When membership starts, you’ll see the price in the app before you’re asked to pay for anything. Emergency warnings and crisis help stay free on every plan.',
    },
  ];
  if (prices) {
    const { pricing, formatUsd } = prices;
    const { slim, pro, max } = pricing.cuff;
    cost.push(
      {
        future: 'Coming 2027',
        text: `Each Cuff comes with a year of membership: Cuff Slim ${formatUsd(slim.cents)} with 1 year of ${slim.includes}, Cuff Pro ${formatUsd(pro.cents)} with 1 year of ${pro.includes}, and Cuff Max ${formatUsd(max.cents)} with 1 year of ${max.includes}.`,
      },
      { future: 'Coming later', text: `Doctor reviews: a ${formatUsd(pricing.doctorReviewCents)} add-on, per review.` },
    );
  }
  cost.push({ future: 'Coming later', text: 'Video visits with a doctor don’t have a price yet.' });

  return [
    {
      id: 'cuff',
      q: 'What is the Healm Cuff?',
      future: 'Coming 2027',
      parts: [
        {
          text: 'A slim metal band for your wrist, in gold, silver or black, and in three widths: Slim, Pro and Max. Sensors on the inside read your heart rate, heart rate variability, blood oxygen and skin temperature, and Healm tells you when they drift from your normal.',
        },
        { text: 'You don’t need it to use Healm. The app works with your iPhone today, and with an Apple Watch if you have one.' },
        { note: true, text: 'Coming 2027. Renders are concept designs.' },
      ],
    },
    {
      id: 'doctor',
      q: 'Is Healm a doctor?',
      parts: [
        {
          text: 'No. Healm gives health information based on what you tell it and what Apple Health records. Healm is not a doctor. When something may need care, it says so under the answer: worth watching, see a clinician this week, see a clinician today, or call 911 now.',
        },
      ],
    },
    { id: 'cost', q: 'What does it cost?', parts: cost },
    {
      id: 'waitlist',
      q: appStoreId ? 'How do I get Healm?' : 'How does the waitlist work?',
      parts: [
        {
          text: appStoreId
            ? 'Healm is on the App Store. On your iPhone, tap the App Store badge below to download it.'
            : 'Leave your email below and we’ll email you when Healm is on the App Store. It’s a waitlist only. We don’t take deposits, and we never ask for a card.',
        },
      ],
    },
    {
      id: 'apple-watch',
      q: 'Do I need an Apple Watch?',
      parts: [
        {
          text: 'No. Without one, Healm counts your steps from your iPhone, and Ask, scans, food, and guided sessions all work. With an Apple Watch, Healm adds sleep, resting heart rate, and HRV, and, after about two weeks of wear, gives you a number each morning.',
        },
      ],
    },
    {
      id: 'data',
      q: 'Is my data safe?',
      parts: [
        {
          text: 'Your health file lives on your iPhone, behind Healm’s Face ID lock. Scan photos, lab thumbnails and exports are protected by iOS file encryption. It isn’t synced to iCloud or copied to Healm’s server. Face and hair scan photos stay on your phone, encrypted, and never go to our servers except for analysis, where they are not kept. Body scan photos never leave your phone. When you ask something, only what that one answer needs goes to the AI model, with your permission, and Healm keeps none of it.',
        },
      ],
    },
    {
      id: 'emergency',
      q: 'What happens in an emergency?',
      parts: [
        {
          text: 'Before any question is sent, and when you answer “I feel sick”, Healm checks your words on your phone against a list of warning signs. If they suggest an emergency, it shows a Call 911 button at once. If they suggest thoughts of self-harm, it shows the 988 Suicide and Crisis Lifeline, to call or text. If you think you’re having an emergency, call 911.',
        },
      ],
    },
    {
      id: 'delete',
      q: 'Can I delete my data?',
      parts: [
        {
          text: 'Yes, any time. In Healm, open You, then Settings. Export everything gives you a zip of your file. Delete everything removes your account from Healm’s server and everything from your phone.',
        },
      ],
    },
    {
      id: 'who',
      q: 'Who is it for?',
      parts: [
        {
          text: 'Adults 18 and older in the United States who want to understand their own health: their sleep, their skin, their habits. You need an iPhone with iOS 17 or later.',
        },
      ],
    },
  ];
}

/** An answer as one plain string, every part, each not-launched one after its label. */
export function plainAnswer(f: Faq): string {
  const parts = f.parts.map((p) => (p.future ? `${p.future}: ${p.text}` : p.text));
  const labelled = !f.future || parts.some((p) => p.includes(f.future!));
  return (labelled ? parts : [`${f.future}.`, ...parts]).join(' ');
}

/**
 * The FAQPage structured data: the launched questions, each with its launched parts, word for word. A search result
 * shows this text with no label beside it, and the future check reads JSON-LD too, so nothing about the Cuff, video
 * visits or doctor reviews goes in. No ratings or reviews.
 */
export function faqPage(items: readonly Faq[]): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: items
      .filter((f) => !f.future)
      .map((f) => ({
        '@type': 'Question',
        name: f.q,
        acceptedAnswer: { '@type': 'Answer', text: f.parts.filter((p) => !p.future).map((p) => p.text).join(' ') },
      })),
  };
}

/**
 * The questions as plain text with no figures, for src/components/Faq.astro (the v3 component, on no page since
 * homepage v4). The home page uses faqItems.
 */
export const faqs: readonly { q: string; a: string }[] = faqItems(null).map((f) => ({ q: f.q, a: plainAnswer(f) }));
