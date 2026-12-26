// Every "Suggested wording the code confirms" in docs/FACTS-OPEN.md must already pass the site's own words rules
// (src/lib/words.ts): the owner may copy a suggestion onto a live page as it stands.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  MEDICAL_CLAIMS,
  NEGATED,
  NON_WELLNESS,
  RETIRED_WORDING,
  SOCIAL_PROOF,
  findCompetitors,
} from '../src/lib/words.ts';

const HEADING = '## Could be reworded to what the code confirms';
const COLUMN = 'Suggested wording the code confirms';

interface Suggestion {
  id: string;
  text: string;
}

/** The lines between the section's heading and the next "## " heading; null when the heading is missing. */
function sectionLines(doc: string): string[] | null {
  const lines = doc.split('\n');
  const start = lines.indexOf(HEADING);
  if (start < 0) return null;
  const rest = lines.slice(start + 1);
  const end = rest.findIndex((line) => line.startsWith('## '));
  return end < 0 ? rest : rest.slice(0, end);
}

const cellsOf = (line: string) => line.replace(/^\| /, '').replace(/ \|$/, '').split(' | ');

/** The last cell of every row whose first cell is an ID like F5 or P44, without its surrounding double quotes. */
function suggestions(lines: string[]): Suggestion[] {
  const found: Suggestion[] = [];
  for (const line of lines) {
    if (!line.startsWith('| ')) continue;
    const cells = cellsOf(line);
    if (!/^[A-Z]+\d+$/.test(cells[0]!)) continue;
    found.push({ id: cells[0]!, text: cells.at(-1)!.replace(/^"(.*)"$/, '$1') });
  }
  return found;
}

/** Every table line but the header and the |---| line, whatever its ID looks like: the parser must not lose one. */
const tableRows = (lines: string[]) => lines.filter((line) => line.trimStart().startsWith('|')).slice(2);

/** What banned() in src/lib/words.ts reports for these rules (it is not exported), plus prices. One line per problem. */
function checkSuggestion({ id, text }: Suggestion): string[] {
  const straight = text.replace(/[‘’]/g, "'");
  const problems: string[] = [];
  const report = (rule: string, patterns: RegExp[], skipNegated: boolean) => {
    for (const pattern of patterns) {
      for (const m of straight.matchAll(pattern)) {
        if (skipNegated && NEGATED.test(straight.slice(0, m.index))) continue;
        problems.push(`${id}: ${rule} "${m[0]}"`);
      }
    }
  };
  report('medical-claim', MEDICAL_CLAIMS, true);
  report('wellness-wording', NON_WELLNESS, true);
  report('social-proof', SOCIAL_PROOF, false);
  report('retired-wording', RETIRED_WORDING, false);
  for (const { snippet } of findCompetitors(text)) problems.push(`${id}: competitor "${snippet}"`);
  report('price', [/\$\d[\d.,]*|₹/g], false);
  // On its own as well as in NON_WELLNESS, and even when negated: the site never says it.
  report('abnormal', [/\babnormal/gi], false);
  return problems;
}

const section = sectionLines(readFileSync(new URL('../docs/FACTS-OPEN.md', import.meta.url), 'utf8'));

test("every suggested rewording in FACTS-OPEN.md passes the site's words rules", () => {
  assert.ok(section, `docs/FACTS-OPEN.md has no "${HEADING}" heading: keep it, even with no rows`);
  const problems = suggestions(section).flatMap(checkSuggestion);
  assert.deepEqual(problems, [], `reword the suggestion cell:\n${problems.join('\n')}`);
});

test("the parser finds every row of the section's table, and an empty section passes with 0", () => {
  assert.ok(section, `docs/FACTS-OPEN.md has no "${HEADING}" heading: keep it, even with no rows`);
  const rows = tableRows(section);
  const found = suggestions(section);
  if (rows.length === 0) {
    assert.equal(found.length, 0);
    return;
  }
  assert.ok(found.length >= 1, 'the table has rows but the parser found none');
  assert.equal(found.length, rows.length, 'a row does not start with "| " and an ID like F5 or P44');
  const header = cellsOf(section.find((line) => line.startsWith('| '))!);
  assert.equal(header.at(-1), COLUMN, 'the suggestion must stay the last column');
  for (const row of rows) assert.equal(cellsOf(row).length, header.length, `wrong number of cells: ${row}`);
  for (const { id, text } of found) assert.ok(text.trim(), `${id} has no suggested wording`);
});

test('the parser reads only its own section, with or without rows', () => {
  const head = [HEADING, '', `| ID | Claim | ${COLUMN} |`, '| --- | --- | --- |'];
  const row = '| X1 | "old" | "Healm says "hello" first." |';
  const after = ['', '## Next', '| X2 | "old" | "not in the section" |'];

  const full = sectionLines([...head, row, ...after].join('\n'))!;
  assert.deepEqual(suggestions(full), [{ id: 'X1', text: 'Healm says "hello" first.' }]);
  assert.equal(tableRows(full).length, 1);

  for (const empty of [[...head, ...after], [HEADING, ...after]]) {
    const lines = sectionLines(empty.join('\n'))!;
    assert.deepEqual(suggestions(lines), []);
    assert.equal(tableRows(lines).length, 0);
  }
});

test('the check catches planted bad suggestions and passes a clean one', () => {
  const check = (text: string) => checkSuggestion({ id: 'X1', text });
  assert.deepEqual(check('Your readings look abnormal.'), ['X1: wellness-wording "abnormal"', 'X1: abnormal "abnormal"']);
  assert.deepEqual(check('Clinically proven to catch illness early.'), ['X1: medical-claim "Clinically proven"']);
  assert.deepEqual(check('Pro for $5 a month.'), ['X1: price "$5"']);
  assert.deepEqual(check('Pro for ₹ a month.'), ['X1: price "₹"']);
  assert.deepEqual(check('Healm is not your doctor.'), ['X1: retired-wording "not your doctor"']);
  assert.deepEqual(check('Loved by students.'), ['X1: social-proof "Loved by"']);
  assert.deepEqual(check('Works with Garmin.'), ['X1: competitor "Works with Garmin."']);

  assert.deepEqual(check('Healm doesn’t diagnose or treat your symptoms. It says how soon to see a clinician.'), []);
});
