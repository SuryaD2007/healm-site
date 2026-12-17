// docs/COPY.md must hold the same words the site shows.
//   - The home page (homepage v4): one "## <Component>" section per home section, in the page's order
//     (src/lib/home.ts), and every heading on the built home page inside its own component's section. Each
//     component's root element carries data-home="<Component>".
//   - Every word (Task 11): every visible line of the built home page is in its own component's section, and every
//     question and answer in src/lib/faqs.ts is in ## FaqWaitlist. COPY.md never types a price: it names the
//     src/lib/pricing.ts field in backticks (`pricing.cuff.max`), so figures are compared as "#" on both sides.
//   - The press description.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { HOME_SECTIONS } from '../src/lib/home.ts';
import { pressDescription } from '../src/lib/press.ts';
import { decodeEntities } from '../src/lib/words.ts';
import { faqItems } from '../src/lib/faqs.ts';
import type { Faq } from '../src/lib/faqs.ts';

const norm = (s: string) =>
  s
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/ /g, ' ')
    .split('\n')
    .map((l) => l.replace(/^\s*\d+\.\s+/, '').replace(/^\s+/, ''))
    .join(' ')
    .replace(/\*\*/g, '')
    .replace(/\s+/g, ' ')
    .trim();

const copyRaw = readFileSync(fileURLToPath(new URL('../docs/COPY.md', import.meta.url)), 'utf8');
const copy = norm(copyRaw);

/** COPY.md's "## " sections, in order: the heading and the text up to the next "## " or "# " heading. */
function sections(md: string): { name: string; body: string }[] {
  const out: { name: string; body: string }[] = [];
  const parts = md.split(/^## +/m).slice(1);
  for (const part of parts) {
    const nl = part.indexOf('\n');
    const name = (nl < 0 ? part : part.slice(0, nl)).trim();
    out.push({ name, body: nl < 0 ? '' : part.slice(nl + 1).split(/^# /m)[0]! });
  }
  return out;
}

function sectionProblems(md: string): string[] {
  const names = sections(md).map((s) => s.name).filter((n) => (HOME_SECTIONS as readonly string[]).includes(n));
  const problems: string[] = [];
  if (JSON.stringify(names) !== JSON.stringify(HOME_SECTIONS)) {
    problems.push(`COPY.md's home sections are ${names.join(', ') || 'missing'}; want ## ${HOME_SECTIONS.join(', ## ')}`);
  }
  return problems;
}

/** The headings inside each data-home section of a built page: from each data-home root to the next, or </main>. */
function homeHeadings(html: string): { name: string; heading: string }[] {
  const page = html.replace(/<!--[\s\S]*?-->|<(script|style|template)\b[\s\S]*?<\/\1>/gi, '');
  const end = page.search(/<\/main\s*>/i);
  const main = end < 0 ? page : page.slice(0, end);
  const roots = [...main.matchAll(/<[a-zA-Z][^>]*\sdata-home="([^"]+)"[^>]*>/g)];
  return roots.flatMap((r, i) => {
    const part = main.slice(r.index, roots[i + 1]?.index ?? main.length);
    return [...part.matchAll(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/gi)].map((h) => ({
      name: r[1]!,
      heading: norm(decodeEntities(h[2]!.replace(/<[^>]*>/g, ' '))),
    }));
  });
}

function headingProblems(html: string, md: string): string[] {
  const bodies = new Map(sections(md).map((s) => [s.name, norm(s.body)]));
  return homeHeadings(html)
    .filter(({ name, heading }) => heading && !(bodies.get(name) ?? '').includes(heading))
    .map(({ name, heading }) => `COPY.md's ## ${name} is missing the heading "${heading}"`);
}

test('COPY.md has a section for each home section, in the page order', () => {
  assert.deepEqual(sectionProblems(copyRaw), []);
});
test('sections: catches a missing and a swapped section', () => {
  const md = (names: readonly string[]) => names.map((n) => `## ${n}\nWords.\n`).join('\n');
  assert.deepEqual(sectionProblems(`# Title\n${md(HOME_SECTIONS)}## /press\nPress.\n`), []);
  assert.equal(sectionProblems(md(HOME_SECTIONS.slice(1))).length, 1);
  assert.equal(sectionProblems(md([HOME_SECTIONS[1], HOME_SECTIONS[0], ...HOME_SECTIONS.slice(2)])).length, 1);
});

const built = new URL('../dist/index.html', import.meta.url);
test('every heading on the built home page is in its own section of COPY.md', { skip: !existsSync(built) && 'not built' }, () => {
  assert.deepEqual(headingProblems(readFileSync(built, 'utf8'), copyRaw), []);
});
test('headings: catches a heading missing from its section, or written under another one', () => {
  const html = `<main id="main"><section data-home="HomeHero"><h1>Know <span>before</span> you&#39;re there.</h1></section>
    <section id="waitlist" data-home="FaqWaitlist"><h2>Get Healm first.</h2></section></main><footer><h2>Not checked</h2></footer>`;
  assert.deepEqual(headingProblems(html, "## HomeHero\n**Heading:** Know before you're there.\n## FaqWaitlist\nGet Healm first.\n"), []);
  assert.deepEqual(headingProblems(html, "## HomeHero\nGet Healm first.\n## FaqWaitlist\nKnow before you're there.\n"), [
    `COPY.md's ## HomeHero is missing the heading "Know before you're there."`,
    `COPY.md's ## FaqWaitlist is missing the heading "Get Healm first."`,
  ]);
});

/**
 * Figures as "#": a page shows "$399" or "1 year" where COPY.md names the pricing field (`pricing.cuff.max`), so a
 * backticked pricing or formatUsd reference and every number count as the same thing on both sides.
 */
const figures = (s: string) =>
  s.replace(/`[^`]*\b(?:pricing|formatUsd)\b[^`]*`/g, '#').replace(/[$₹]?\d[\d,]*(?:\.\d+)?/g, '#');

const sectionBody = (md: string, name: string) => figures(norm(sections(md).find((s) => s.name === name)?.body ?? ''));

// Elements with no closing tag.
const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);

/** `html` without the elements nobody sees: aria-hidden="true" (decoration, the waitlist's honeypot). */
function withoutAriaHidden(html: string): string {
  let out = html;
  for (let m = /<([a-zA-Z][\w-]*)\b[^>]*\saria-hidden="true"[^>]*>/.exec(out); m; m = /<([a-zA-Z][\w-]*)\b[^>]*\saria-hidden="true"[^>]*>/.exec(out)) {
    const name = m[1]!.toLowerCase();
    let end = m.index + m[0].length;
    if (!VOID.has(name) && !m[0].endsWith('/>')) {
      const tags = new RegExp(`<(/?)${name}\\b[^>]*>`, 'gi');
      tags.lastIndex = end;
      let depth = 1;
      end = out.length;
      for (let t = tags.exec(out); t; t = tags.exec(out)) {
        depth += t[1] ? -1 : 1;
        if (depth === 0) {
          end = t.index + t[0].length;
          break;
        }
      }
    }
    out = `${out.slice(0, m.index)} ${out.slice(end)}`;
  }
  return out;
}

// Formatting tags sit inside a line (src/lib/words.ts does the same); every other tag ends one.
const INLINE = /^<\/?(?:b|i|em|strong|u|mark|small)[\s/>]/i;

/** Every visible line inside each data-home section of a built page: the text between tags, per section. */
function homeLines(html: string): { name: string; line: string }[] {
  const page = withoutAriaHidden(html.replace(/<!--[\s\S]*?-->|<(script|style|template|svg)\b[\s\S]*?<\/\1\s*>/gi, ' '));
  const end = page.search(/<\/main\s*>/i);
  const main = end < 0 ? page : page.slice(0, end);
  const roots = [...main.matchAll(/<[a-zA-Z][^>]*\sdata-home="([^"]+)"[^>]*>/g)];
  return roots.flatMap((r, i) =>
    main
      .slice(r.index, roots[i + 1]?.index ?? main.length)
      .replace(/<[a-zA-Z/!](?:[^<>"']|"[^"]*"|'[^']*')*>/g, (tag) => (INLINE.test(tag) ? '' : '\u0000'))
      .split('\u0000')
      .map((line) => norm(decodeEntities(line)))
      .filter((line) => /[A-Za-z0-9]/.test(line))
      .map((line) => ({ name: r[1]!, line })),
  );
}

function lineProblems(html: string, md: string): string[] {
  return homeLines(html)
    .filter(({ name, line }) => !sectionBody(md, name).includes(figures(line)))
    .map(({ name, line }) => `COPY.md's ## ${name} is missing "${line}"`);
}

/** Every question, label and answer of the home page's questions (src/lib/faqs.ts) is in ## FaqWaitlist. */
function faqProblems(items: readonly Faq[], md: string): string[] {
  const body = sectionBody(md, 'FaqWaitlist');
  return items
    .flatMap((f) => [f.q, f.future, ...f.parts.flatMap((p) => [p.future, p.text])])
    .filter((s): s is string => Boolean(s))
    .filter((s) => !body.includes(figures(norm(s))))
    .map((s) => `COPY.md's ## FaqWaitlist is missing "${norm(s)}"`);
}

// Made-up figures in the shape of src/lib/pricing.ts (Task 1): the price answer's parts that only show with prices.
const someFigures = {
  pricing: {
    cuff: { slim: { cents: 100, includes: 'Plus' }, pro: { cents: 200, includes: 'Pro' }, max: { cents: 300, includes: 'Max' } },
    doctorReviewCents: 400,
  },
  formatUsd: (cents: number) => `$${cents / 100}`,
};

test('every question and answer on the home page is in COPY.md, with and without prices', () => {
  assert.deepEqual([...faqProblems(faqItems(null), copyRaw), ...faqProblems(faqItems(someFigures), copyRaw)], []);
});
test('questions: catches a changed answer, and figures match a named pricing field', () => {
  const items: Faq[] = [{ id: 'x', q: 'What does it cost?', parts: [{ text: 'Cuff Max $399 with 1 year of Max.', future: 'Coming 2027' }] }];
  const md = (body: string) => `## FaqWaitlist\n${body}\n## Next\n`;
  assert.deepEqual(faqProblems(items, md('**What does it cost?**\nComing 2027: Cuff Max `pricing.cuff.max` with 1 year of Max.')), []);
  assert.deepEqual(faqProblems(items, md('**What does it cost?**\nComing 2027: Cuff Max is a deal.')), [
    `COPY.md's ## FaqWaitlist is missing "Cuff Max $399 with 1 year of Max."`,
  ]);
});

// npm test runs before npm run build in the gate, so dist/ can hold words from before the last change: compare only a
// build made after every source it shows and after COPY.md.
const newest = (dir: string): number =>
  Math.max(...readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => statSync(`${e.parentPath}/${e.name}`).mtimeMs));
const builtPath = fileURLToPath(built);
const fresh =
  existsSync(builtPath) &&
  statSync(builtPath).mtimeMs >= Math.max(newest(fileURLToPath(new URL('../src', import.meta.url))), statSync(fileURLToPath(new URL('../docs/COPY.md', import.meta.url))).mtimeMs);
test('every visible line of the built home page is in its own section of COPY.md', { skip: !fresh && 'no build newer than the sources (run npm run build)' }, () => {
  assert.deepEqual(lineProblems(readFileSync(built, 'utf8'), copyRaw), []);
});
test('lines: catches a line missing from its section, skips hidden parts, and reads figures as pricing fields', () => {
  const html = `<main id="main"><section data-home="HomeHero"><h1>Know <em>before</em>.</h1><a class="btn">Join the waitlist</a>
    <svg aria-hidden="true"><title>Ring</title></svg><div aria-hidden="true"><label>Website (leave empty)</label></div></section>
    <div data-home="FaqWaitlist"><p data-future><span>Coming 2027</span> Cuff Max $399 with 1 year of Max.</p></div></main><footer><p>Not checked</p></footer>`;
  const md = "## HomeHero\n**Heading:** Know before.\n**Button:** Join the waitlist\n## FaqWaitlist\nComing 2027: Cuff Max `formatUsd(pricing.cuff.max.cents)` with 1 year of Max.\n";
  assert.deepEqual(lineProblems(html, md), []);
  assert.deepEqual(lineProblems(html, md.replace('Join the waitlist', 'Join')), [`COPY.md's ## HomeHero is missing "Join the waitlist"`]);
  assert.deepEqual(lineProblems(html.replace('Join the waitlist', 'Join now'), md), [`COPY.md's ## HomeHero is missing "Join now"`]);
});

test('COPY.md holds the press description', () => {
  assert.ok(copy.includes(norm(pressDescription)), 'COPY.md is missing the press description');
});
