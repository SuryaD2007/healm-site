// docs/FACTS-CHOICES.md must answer every "Needs an owner decision" row of docs/FACTS-OPEN.md once, in words the site may use.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MEDICAL_CLAIMS, NEGATED, NON_WELLNESS, RETIRED_WORDING, SOCIAL_PROOF, findCompetitors } from '../src/lib/words.ts';

const SECTION = '## Needs an owner decision';
const ID = /^[A-Z]+\d+$/;

/** First cell of each table row whose first cell is an id (F29, S12, P2), in order, doubles kept. */
function tableIds(lines: string[]): string[] {
  return lines
    .filter((line) => line.startsWith('| '))
    .map((line) => line.slice(2).split(' | ')[0]!.trim())
    .filter((cell) => ID.test(cell));
}

/** Ids of the rows under "## Needs an owner decision" in FACTS-OPEN.md, up to the next "## " heading. */
export function decisionIds(open: string): string[] {
  const lines = open.split('\n');
  const start = lines.findIndex((line) => line.trim() === SECTION);
  if (start === -1) return [];
  const rest = lines.slice(start + 1);
  const end = rest.findIndex((line) => line.startsWith('## '));
  return tableIds(end === -1 ? rest : rest.slice(0, end));
}

/** The text of every "### " heading in FACTS-CHOICES.md, in order, doubles kept. */
export function choiceHeadings(choices: string): string[] {
  return choices.split('\n').filter((line) => line.startsWith('### ')).map((line) => line.slice(4));
}

/** Ids in the table before the first "### " heading. */
export function topTableIds(choices: string): string[] {
  const lines = choices.split('\n');
  const first = lines.findIndex((line) => line.startsWith('### '));
  return tableIds(first === -1 ? lines : lines.slice(0, first));
}

export interface Wording {
  /** The heading the line sits under and its option, for example "F29 (A)". */
  where: string;
  text: string;
}

/** The text after every "Words (A|B|C): ". */
export function wordings(choices: string): Wording[] {
  const found: Wording[] = [];
  let id = 'top';
  for (const line of choices.split('\n')) {
    if (line.startsWith('### ')) id = line.slice(4);
    const match = /^Words \(([ABC])\): (.*)$/.exec(line);
    if (match) found.push({ where: `${id} (${match[1]})`, text: match[2]! });
  }
  return found;
}

/** The word rules of src/lib/words.ts on one wording, as tests/facts-open-words.test.ts applies them, and no price. */
export function checkWording({ where, text }: Wording): string[] {
  const straight = text.replace(/[‘’]/g, "'");
  const problems: string[] = [];
  const report = (rule: string, patterns: RegExp[], skipNegated: boolean) => {
    for (const pattern of patterns) {
      for (const match of straight.matchAll(pattern)) {
        if (skipNegated && NEGATED.test(straight.slice(0, match.index))) continue;
        problems.push(`${where}: ${rule} "${match[0]}"`);
      }
    }
  };
  report('medical-claim', MEDICAL_CLAIMS, true);
  report('wellness-wording', NON_WELLNESS, true);
  report('social-proof', SOCIAL_PROOF, false);
  report('retired-wording', RETIRED_WORDING, false);
  for (const { snippet } of findCompetitors(text)) problems.push(`${where}: competitor "${snippet}"`);
  report('price', [/\$\d[\d.,]*|₹/g], false);
  report('abnormal', [/\babnormal/gi], false);
  return problems;
}

export function checkFactsChoices(open: string, choices: string): string[] {
  const problems: string[] = [];
  const want = new Set(decisionIds(open));
  const headings = choiceHeadings(choices);
  const top = topTableIds(choices);
  for (const id of want) {
    const count = headings.filter((heading) => heading === id).length;
    if (count === 0) problems.push(`${id} needs an owner decision but has no "### ${id}" heading in FACTS-CHOICES.md: add it`);
    if (count > 1) problems.push(`${id} has ${count} headings in FACTS-CHOICES.md: keep one`);
    if (!top.includes(id)) problems.push(`${id} is missing from the table at the top of FACTS-CHOICES.md: add it`);
  }
  for (const heading of new Set(headings)) {
    if (!want.has(heading)) problems.push(`"### ${heading}" is not a row under "${SECTION}" in FACTS-OPEN.md: remove it`);
  }
  for (const wording of wordings(choices)) problems.push(...checkWording(wording));
  return problems;
}

const open = readFileSync(new URL('../docs/FACTS-OPEN.md', import.meta.url), 'utf8');
const choices = readFileSync(new URL('../docs/FACTS-CHOICES.md', import.meta.url), 'utf8');

test('FACTS-CHOICES.md has one section and one table row for every owner decision, in words the site may use', () => {
  const problems = checkFactsChoices(open, choices);
  assert.deepEqual(problems, [], problems.join('\n'));
  assert.ok(decisionIds(open).length > 0, 'found no owner decision rows: the parser is broken');
  assert.ok(wordings(choices).length > 0, 'found no "Words (A|B|C): " lines: the parser is broken');
});

const FAKE_OPEN = [
  '## Easy to settle',
  '| X9 | "a claim" | a.ts:9 | why |',
  SECTION,
  '| ID | Claim | Site | Why |',
  '| --- | --- | --- | --- |',
  '| X1 | "a claim" | a.ts:1 | why |',
  '| X2 | "a claim" | a.ts:2 | why |',
  '## Another section',
  '| X3 | "a claim" | a.ts:3 | why |',
].join('\n');
const TOP = ['| ID | Recommendation | Owner\'s answer |', '| --- | --- | --- |', '| X1 | A, keep as is | |', '| X2 | C, reword | |'];
const BODY = ['### X1', 'Words (B): "Coming at launch"', '### X2', 'Words (C): "Healm gives health information."'];
const fake = (top: string[], body: string[]) => [...top, ...body].join('\n');

test('the check reads only the owner decision rows and passes a good file', () => {
  assert.deepEqual(decisionIds(FAKE_OPEN), ['X1', 'X2']);
  assert.deepEqual(checkFactsChoices(FAKE_OPEN, fake(TOP, BODY)), []);
});

test('the check reports a missing, a doubled and an unknown heading, and an id missing from the top table', () => {
  const only = (top: string[], body: string[], start: string) => {
    const problems = checkFactsChoices(FAKE_OPEN, fake(top, body));
    assert.equal(problems.length, 1, problems.join('\n'));
    assert.ok(problems[0]!.startsWith(start), problems[0]);
  };
  only(TOP, BODY.slice(0, 2), 'X2 needs an owner decision but has no');
  only(TOP, [...BODY, '### X2'], 'X2 has 2 headings');
  only(TOP, [...BODY, '### X3'], '"### X3" is not a row');
  only(TOP.slice(0, 3), BODY, 'X2 is missing from the table at the top');
  // A row in a later table does not count as the top table.
  only(TOP.slice(0, 3), [...BODY, '| X2 | C, reword | |'], 'X2 is missing from the table at the top');
});

test('the check reports proposed words that break the word rules or name a price', () => {
  const planted: [string, string][] = [
    ['"Healm cures bad sleep."', 'medical-claim'],
    ['"Healm replaces your doctor."', 'medical-claim'],
    ['"Loved by students."', 'social-proof'],
    ['"Healm is not your doctor."', 'retired-wording'],
    ['"Your reading is abnormal."', 'abnormal'],
    ['"Plus is $5 a month."', 'price "$5"'],
    ['"Plus is ₹400 a month."', 'price "₹"'],
  ];
  for (const option of ['A', 'B', 'C']) {
    for (const [words, rule] of planted) {
      const problems = checkFactsChoices(FAKE_OPEN, fake(TOP, [...BODY, `Words (${option}): ${words}`]));
      assert.ok(problems.some((p) => p.startsWith(`X2 (${option}): ${rule}`)), `${words}: ${problems.join('; ') || 'nothing reported'}`);
    }
  }
});
