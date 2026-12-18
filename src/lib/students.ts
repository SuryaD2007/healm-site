/**
 * Built for students: its words (homepage v4, Task 10; docs/superpowers/plans/2026-12-14-homepage-v4.md).
 * src/components/home/Students.astro shows them; docs/COPY.md ## Students holds the same words;
 * tests/students-how.test.ts holds the rules. Every word the section shows lives here, so the test can check them all.
 *
 * UT Austin is named only as where Healm starts: Healm is built by a UT Austin student (the press kit and the
 * investors page say the same). Nothing here says or hints that the university endorses, partners with or speaks for
 * Healm, and the section shows no logo. No counts, stats or quotes: founding members are the founding offer in
 * Membership, and their number is not repeated here. The student plan is not on sale yet, so it carries Membership's
 * "Coming at launch" label, and its price comes from src/lib/pricing.ts in the component, never typed.
 */

export const TITLE = 'Built for students';

export const LEDE =
  'Early classes, late nights, exam weeks and a sleep schedule that never sits still. Healm is built by a student, for that life.';

export interface StudentPoint {
  /** The point, in the owner's words. */
  name: string;
  /** One line under it. */
  line: string;
}

export const POINTS: readonly StudentPoint[] = [
  {
    name: 'UT Austin first',
    line: 'Healm is built by a UT Austin student, so it starts on that campus, with people who keep the same hours.',
  },
  {
    name: 'Founding members shape the product',
    line: 'Join early and tell us what your week needs: founding members help decide what Healm builds next.',
  },
];

/** Membership's label for the student plan (src/components/home/Membership.astro): it is not on sale yet. */
export const PLAN_TAG = 'Coming at launch';

/** Membership's student line, word for word. `price` is formatUsd(pricing.student.monthlyCents). */
export const planLine = (price: string) => `Student Pro: Pro for students, at ${price} a month.`;

/** Said plainly, so no one reads the campus as a backer. */
export const INDEPENDENT = 'Healm is independent: no university runs it.';
