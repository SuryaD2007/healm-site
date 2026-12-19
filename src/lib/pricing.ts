/**
 * Healm's prices, from one source: `vendor/healm/PRICING.md`, a byte copy of the app repo's `docs/PRICING.md`
 * (scripts/check-pricing-source.mjs keeps it equal to Healm main's). The owner approved showing prices on
 * December 14, 2026. Every price the site shows comes from here, formatted by `formatUsd`; no other file types one
 * (src/lib/prices.ts checks the source and the built pages). Video visits have no price, so there is none to read.
 *
 * Read once at import, from the project folder, the way press.astro reads public/press. Build time only: import it
 * in .astro frontmatter or a page, never in a browser script (src/scripts). Hand a script the formatted price
 * through the HTML.
 *
 * The parse throws when a value it needs is missing, or when PRICING.md disagrees with itself (the plans table and
 * the App Store table, a bullet and its product), so a changed PRICING.md fails the build instead of showing a
 * wrong price.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export type PlanName = 'Plus' | 'Pro' | 'Max';

export interface Plan {
  readonly monthlyCents: number;
  /** Absent when the plan has no yearly price ("not offered"). */
  readonly yearlyCents?: number;
}

export interface CuffBundle {
  readonly cents: number;
  /** The plan a year of which the Cuff includes. */
  readonly includes: PlanName;
}

export interface Pricing {
  readonly plans: { readonly free: Plan; readonly plus: Plan; readonly pro: Plan; readonly max: Plan };
  readonly cuff: { readonly slim: CuffBundle; readonly pro: CuffBundle; readonly max: CuffBundle };
  readonly founding: { readonly yearlyCents: number; readonly seats: number };
  readonly student: { readonly monthlyCents: number };
  /** The doctor review add-on, per review. No plan includes any. */
  readonly doctorReviewCents: number;
  /** The usage window refills every this many hours. */
  readonly usageWindowHours: number;
  /** Max's family profiles. */
  readonly familyProfiles: number;
}

/** The vendored copy, relative to the project folder. */
export const PRICING_PATH = 'vendor/healm/PRICING.md';

/** `$19.99`, `$249`, `$1,000`: whole dollars without cents, otherwise two digits of cents. */
export function formatUsd(cents: number): string {
  if (!Number.isSafeInteger(cents) || cents < 0) throw new RangeError(`formatUsd: ${cents} is not a whole number of cents`);
  const dollars = String(Math.floor(cents / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const rest = cents % 100;
  return rest === 0 ? `$${dollars}` : `$${dollars}.${String(rest).padStart(2, '0')}`;
}

function fail(what: string): never {
  throw new Error(`PRICING.md: ${what}. Check the new PRICING.md with the owner before changing src/lib/pricing.ts.`);
}

/** A dollar amount as PRICING.md writes it: `$7.99`, `$199`, `$1,000`. */
const MONEY = String.raw`\$(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{2})?`;

function cents(cell: string, what: string): number {
  const m = new RegExp(`^${MONEY}$`).exec(cell.trim());
  if (!m) fail(`${what} is "${cell}", not a price like $19.99`);
  const [whole, part = '0'] = m[0].slice(1).replace(/,/g, '').split('.');
  return Number(whole) * 100 + Number(part);
}

/** Every dollar amount in `text`, formatted the way the site shows it. */
function amountsIn(text: string): string[] {
  return [...text.matchAll(new RegExp(MONEY, 'g'))].map((m) => formatUsd(cents(m[0], 'an amount')));
}

interface Table {
  header: string[];
  rows: string[][];
}

function cellsOf(line: string): string[] {
  const t = line.trim();
  return t
    .slice(1, t.endsWith('|') ? -1 : undefined)
    .split('|')
    .map((c) => c.trim());
}

/** Every Markdown table: a header row, a `| --- |` row, then rows. */
function tablesOf(lines: string[]): Table[] {
  const out: Table[] = [];
  for (let i = 0; i < lines.length - 1; i++) {
    if (!lines[i].trim().startsWith('|') || !/^\|(?:\s*:?-{3,}:?\s*\|)+$/.test(lines[i + 1].trim())) continue;
    const rows: string[][] = [];
    let j = i + 2;
    for (; j < lines.length && lines[j].trim().startsWith('|'); j++) rows.push(cellsOf(lines[j]));
    out.push({ header: cellsOf(lines[i]), rows });
    i = j - 1;
  }
  return out;
}

const plain = (cell: string) => cell.replace(/`/g, '').trim();

function tableWith(tables: Table[], name: string, columns: string[]): Table & { col: (c: string) => number } {
  const found = tables.filter((t) => columns.every((c) => t.header.includes(c)));
  if (found.length !== 1) fail(`expected one ${name} table (columns ${columns.join(', ')}), found ${found.length}`);
  const [table] = found;
  return { ...table, col: (c: string) => table.header.indexOf(c) };
}

function rowWhere(table: Table, name: string, label: string, match: (first: string) => boolean): string[] {
  const found = table.rows.filter((r) => match(plain(r[0])));
  if (found.length !== 1) fail(`the ${name} table has ${found.length === 0 ? 'no' : 'more than one'} ${label} row`);
  return found[0];
}

/** A bullet that starts with `- **title**`, with its continuation lines, as one line of text. */
function bulletOf(lines: string[], title: string): string {
  const starts = lines.flatMap((l, i) => (l.startsWith(`- **${title}**`) ? [i] : []));
  if (starts.length !== 1) fail(`expected one "${title}" bullet, found ${starts.length}`);
  const parts = [lines[starts[0]]];
  for (let j = starts[0] + 1; j < lines.length && /^\s+\S/.test(lines[j]); j++) parts.push(lines[j].trim());
  return parts.join(' ');
}

function deepFreeze<T>(value: T): T {
  if (value && typeof value === 'object') {
    for (const v of Object.values(value)) deepFreeze(v);
    Object.freeze(value);
  }
  return value;
}

const PLANS = { free: 'Free', plus: 'Plus', pro: 'Pro', max: 'Max' } as const;
const CUFFS = { slim: 'Slim', pro: 'Pro', max: 'Max' } as const;
const PLAN_NAMES: readonly PlanName[] = ['Plus', 'Pro', 'Max'];

/** Parses PRICING.md's text. Throws when a value the site needs is missing or disagrees with itself. */
export function parsePricing(md: string): Pricing {
  const lines = md.split(/\r?\n/);
  const tables = tablesOf(lines);

  // The plans: one column a plan, a row a price.
  const planTable = tableWith(tables, 'plans', Object.values(PLANS));
  const planRow = (label: string) => rowWhere(planTable, 'plans', `"${label}"`, (first) => first === label);
  const perMonth = planRow('Per month');
  const perYear = planRow('Per year');

  // The App Store products: each must name the same price as the plans table.
  const store = tableWith(tables, 'App Store', ['Product ID', 'Plan', 'Period', 'Price to enter']);
  const product = (id: string, plan: string, period: 'month' | 'year'): number => {
    const row = rowWhere(store, 'App Store', `\`${id}\``, (first) => first === id);
    if (row[store.col('Plan')] !== plan || row[store.col('Period')] !== period) {
      fail(`\`${id}\` is not ${plan} a ${period} in the App Store table`);
    }
    return cents(row[store.col('Price to enter')], `\`${id}\`'s price`);
  };
  const hasProduct = (id: string) => store.rows.some((r) => plain(r[0]) === id);

  const plans = {} as Record<keyof typeof PLANS, Plan>;
  for (const [key, name] of Object.entries(PLANS) as [keyof typeof PLANS, string][]) {
    const monthlyCents = cents(perMonth[planTable.col(name)], `${name}'s price per month`);
    const yearCell = perYear[planTable.col(name)];
    const yearlyCents = yearCell === 'not offered' ? undefined : cents(yearCell, `${name}'s price per year`);
    if (key !== 'free') {
      const monthly = `com.healm.app.${key}.monthly`;
      if (product(monthly, name, 'month') !== monthlyCents) fail(`\`${monthly}\` and the plans table name different prices`);
      const yearly = `com.healm.app.${key}.yearly`;
      if (yearlyCents === undefined) {
        if (hasProduct(yearly)) fail(`the App Store table has \`${yearly}\`, but the plans table says ${name} yearly is not offered`);
      } else if (product(yearly, name, 'year') !== yearlyCents) {
        fail(`\`${yearly}\` and the plans table name different prices`);
      }
    }
    plans[key] = yearlyCents === undefined ? { monthlyCents } : { monthlyCents, yearlyCents };
  }

  // Max's family profiles: "up to 4".
  const family = /^up to (\d+)$/.exec(planRow('Family profiles')[planTable.col('Max')]);
  if (!family) fail('the plans table\'s "Family profiles" row has no "up to N" for Max');
  const familyProfiles = Number(family[1]);

  // The usage window, from the line that names its setting, and the plans table's usage row.
  const windowLine = /refills every (\d+) hours \(`usage\.windowHours`/.exec(md);
  if (!windowLine) fail('no "refills every N hours (`usage.windowHours`" line');
  const usageWindowHours = Number(windowLine[1]);
  const usageCell = /refills every (\d+) hours/.exec(planRow('Usage (the bar)')[planTable.col('Free')]);
  if (!usageCell || Number(usageCell[1]) !== usageWindowHours) {
    fail('the plans table\'s usage row and `usage.windowHours` name different windows');
  }

  // The founding offer: its own product, and its bullet's price and seats.
  const foundingCents = product('com.healm.app.pro.yearly.founding', 'Pro', 'year');
  const foundingBullet = bulletOf(lines, 'Founding members');
  if (!amountsIn(foundingBullet).includes(formatUsd(foundingCents))) {
    fail('the "Founding members" bullet and `com.healm.app.pro.yearly.founding` name different prices');
  }
  const seats = /(\d{1,3}(?:,\d{3})+|\d+)\s+[a-z ]*\(`seats`\)/.exec(foundingBullet);
  if (!seats) fail('the "Founding members" bullet has no "N ... (`seats`)"');

  // Students: an offer code on Pro monthly, and its bullet.
  const studentRow = rowWhere(store, 'App Store', '"Student offer code"', (first) => first.startsWith('Student offer code'));
  if (studentRow[store.col('Plan')] !== 'Pro' || studentRow[store.col('Period')] !== 'month') {
    fail('the student offer is not Pro a month in the App Store table');
  }
  const studentCents = cents(studentRow[store.col('Price to enter')], 'the student offer\'s price');
  if (!amountsIn(bulletOf(lines, 'Students')).includes(formatUsd(studentCents))) {
    fail('the "Students" bullet and the student offer row name different prices');
  }

  // The doctor review add-on: its dollars and its cents setting must agree.
  const doctor = bulletOf(lines, 'Doctor reviews');
  const addOn = new RegExp(`(${MONEY}) add-on`).exec(doctor);
  const addOnCents = /`doctorReviews\.addOnPriceCents`,\s*(\d+)\)/.exec(doctor);
  if (!addOn || !addOnCents) fail('the "Doctor reviews" bullet has no "$N add-on (`doctorReviews.addOnPriceCents`, N)"');
  const doctorReviewCents = cents(addOn[1], 'the doctor review add-on');
  if (Number(addOnCents[1]) !== doctorReviewCents) fail('the doctor review add-on\'s dollars and `addOnPriceCents` disagree');

  // The Cuff bundles: a price and the plan a year of which it includes.
  const cuffTable = tableWith(tables, 'Healm Cuff bundles', ['Cuff price', 'Includes']);
  const cuff = {} as Record<keyof typeof CUFFS, CuffBundle>;
  for (const [key, name] of Object.entries(CUFFS) as [keyof typeof CUFFS, string][]) {
    const row = rowWhere(cuffTable, 'Healm Cuff bundles', `\`${key}\`, Cuff ${name}`, (first) => first === `${key}, Cuff ${name}`);
    const includes = /^1 year of (\w+)$/.exec(row[cuffTable.col('Includes')])?.[1];
    if (!includes || !(PLAN_NAMES as readonly string[]).includes(includes)) {
      fail(`Cuff ${name} includes "${row[cuffTable.col('Includes')]}", not 1 year of Plus, Pro or Max`);
    }
    cuff[key] = { cents: cents(row[cuffTable.col('Cuff price')], `Cuff ${name}'s price`), includes: includes as PlanName };
  }

  return deepFreeze({
    plans,
    cuff,
    founding: { yearlyCents: foundingCents, seats: Number(seats[1].replace(/,/g, '')) },
    student: { monthlyCents: studentCents },
    doctorReviewCents,
    usageWindowHours,
    familyProfiles,
  });
}

/** Healm's prices, parsed from vendor/healm/PRICING.md when this module is first imported. */
export const pricing: Pricing = parsePricing(readFileSync(join(process.cwd(), PRICING_PATH), 'utf8'));

/** Every price the site may show, formatted, each once: the plans, the Cuffs, founding, student, the doctor review. */
export function pricedAmounts(): string[] {
  const all = [
    ...Object.values(pricing.plans).flatMap((p) => (p.yearlyCents === undefined ? [p.monthlyCents] : [p.monthlyCents, p.yearlyCents])),
    ...Object.values(pricing.cuff).map((c) => c.cents),
    pricing.founding.yearlyCents,
    pricing.student.monthlyCents,
    pricing.doctorReviewCents,
  ];
  return [...new Set(all.map(formatUsd))];
}

/** The prices that are charged a month (the plans, student) or a year (the plans, founding), formatted. */
export function pricedAmountsPer(period: 'month' | 'year'): string[] {
  const plans = Object.values(pricing.plans);
  const all =
    period === 'month'
      ? [...plans.map((p) => p.monthlyCents), pricing.student.monthlyCents]
      : [...plans.flatMap((p) => (p.yearlyCents === undefined ? [] : [p.yearlyCents])), pricing.founding.yearlyCents];
  return [...new Set(all.map(formatUsd))];
}
