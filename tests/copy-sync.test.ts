// docs/COPY.md must hold the same words the site shows.
//   - The home page (homepage v4): one "## <Component>" section per home section, in the page's order
//     (src/lib/home.ts), and every heading on the built home page inside its own component's section. Each
//     component's root element carries data-home="<Component>". Until v4 this test held the v3 home page's FAQ
//     (src/lib/faqs.ts), which v4 retired with the old chapters; Task 11 brings the questions back.
//   - The press description.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { HOME_SECTIONS } from '../src/lib/home.ts';
import { pressDescription } from '../src/lib/press.ts';
import { decodeEntities } from '../src/lib/words.ts';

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

test('COPY.md holds the press description', () => {
  assert.ok(copy.includes(norm(pressDescription)), 'COPY.md is missing the press description');
});
