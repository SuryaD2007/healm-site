// Guards the legal pages in the built site: fixed addresses, safety lines, canonical links.
import { extractPage } from './words.ts';

const NEEDS: Record<string, string[][]> = {
  'privacy.html': [['not diagnosis or treatment', 'does not diagnose, treat, or prescribe'], ['911']],
  'terms.html': [['not diagnosis or treatment', 'does not diagnose, treat, or prescribe'], ['911'], ['988']],
  'support.html': [['988']],
};

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const FIRST_DATE = { year: 2026, month: 1, day: 1 };

export type CalendarDate = { year: number; month: number; day: number };

/** Today's local calendar date (year, month 1-12, day), no time. */
export function localToday(now: Date = new Date()): CalendarDate {
  return { year: now.getFullYear(), month: now.getMonth() + 1, day: now.getDate() };
}

const before = (a: CalendarDate, b: CalendarDate) =>
  a.year !== b.year ? a.year < b.year : a.month !== b.month ? a.month < b.month : a.day < b.day;

const show = (d: CalendarDate) =>
  `${d.year}-${String(d.month).padStart(2, '0')}-${String(d.day).padStart(2, '0')}`;

/**
 * The page text (from extractPage) must hold exactly one "Last updated <Month D, YYYY>" line: a full,
 * capitalised English month, a real calendar date, not after `today` and not before 2026-01-01.
 * Compares calendar dates only. Returns problem strings that start with the file name.
 */
export function checkLastUpdated(file: string, text: string, today: CalendarDate): string[] {
  const lines = [...text.matchAll(/last\s+updated\b/gi)];
  if (lines.length === 0) return [`${file}: missing a "Last updated <Month D, YYYY>" line`];
  if (lines.length > 1) return [`${file}: has ${lines.length} "Last updated" lines, needs exactly one`];
  const m = new RegExp(`\\bLast updated (${MONTHS.join('|')}) ([1-9]\\d?), (\\d{4})(?!\\d)`).exec(text);
  if (!m || m.index !== lines[0].index) {
    return [`${file}: "Last updated" must read "Last updated <full month name> <day>, <year>", for example "Last updated December 23, 2026"`];
  }
  const date = { year: Number(m[3]), month: MONTHS.indexOf(m[1]) + 1, day: Number(m[2]) };
  const real = new Date(Date.UTC(date.year, date.month - 1, date.day));
  if (real.getUTCFullYear() !== date.year || real.getUTCMonth() !== date.month - 1 || real.getUTCDate() !== date.day) {
    return [`${file}: "Last updated ${m[1]} ${m[2]}, ${m[3]}" is not a real calendar date`];
  }
  if (before(today, date)) return [`${file}: "Last updated" date ${show(date)} is in the future (today is ${show(today)})`];
  if (before(date, FIRST_DATE)) return [`${file}: "Last updated" date ${show(date)} is before ${show(FIRST_DATE)}`];
  return [];
}

/** Pass `today` to also check the "Last updated" date on privacy and terms (support needs none). */
export function checkLegal(pages: Map<string, string>, today?: CalendarDate): string[] {
  const problems: string[] = [];
  for (const [file, groups] of Object.entries(NEEDS)) {
    const html = pages.get(file);
    if (html === undefined) {
      problems.push(`${file}: missing from the top level of dist/`);
      continue;
    }
    const pageText = extractPage(html).text;
    const text = pageText.toLowerCase();
    for (const options of groups) {
      if (!options.some((o) => text.includes(o.toLowerCase()))) {
        problems.push(`${file}: missing safety line: ${options.join(' or ')}`);
      }
    }
    if (today && (file === 'privacy.html' || file === 'terms.html')) {
      problems.push(...checkLastUpdated(file, pageText, today));
    }
    const links = [...html.matchAll(/<link\b[^>]*>/gi)].map((m) => m[0]).filter((t) => /rel=["']?canonical/i.test(t));
    const hrefs = links.map((t) => /href=["']?([^"'\s>]+)/i.exec(t)?.[1] ?? '');
    if (!hrefs.some((h) => h.endsWith(`/${file}`))) {
      problems.push(`${file}: canonical link must end in ${file}`);
    }
  }
  return problems;
}
