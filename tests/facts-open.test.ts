// docs/FACTS-OPEN.md must stay in step with docs/FACTS-AUDIT.md: it lists every "Can't tell from code" row once, and only those.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const CANT_TELL = "Can't tell from code";

/** Cells of a markdown table row split on " | ", with the leading and trailing pipes removed; null for a non-row line. */
export function rowCells(line: string): string[] | null {
  if (!line.startsWith('| ')) return null;
  return line.replace(/^\| /, '').replace(/ \|$/, '').split(' | ');
}

/** Ids (first cell, like F3, S11, Z4, P8) of audit rows whose fourth cell is exactly "Can't tell from code". */
export function auditCantTellIds(audit: string): string[] {
  const ids: string[] = [];
  for (const line of audit.split('\n')) {
    const cells = rowCells(line);
    if (cells && /^[A-Z]+\d+$/.test(cells[0]!) && cells[3] === CANT_TELL) ids.push(cells[0]!);
  }
  return ids;
}

/** Ids (first cell of each table row that starts with a letter-and-number id) in FACTS-OPEN.md, in order, doubles kept. */
export function openIds(open: string): string[] {
  const ids: string[] = [];
  for (const line of open.split('\n')) {
    const cells = rowCells(line);
    if (cells && /^[A-Z]+\d+$/.test(cells[0]!)) ids.push(cells[0]!);
  }
  return ids;
}

export function checkFactsOpen(audit: string, open: string): string[] {
  const problems: string[] = [];
  const want = new Set(auditCantTellIds(audit));
  const have = openIds(open);
  for (const id of want) {
    if (!have.includes(id)) problems.push(`${id} is a "${CANT_TELL}" row in FACTS-AUDIT.md but is missing from FACTS-OPEN.md: add it`);
  }
  for (const id of new Set(have)) {
    if (!want.has(id)) problems.push(`${id} is in FACTS-OPEN.md but is not a "${CANT_TELL}" row in FACTS-AUDIT.md: remove it`);
  }
  for (const id of new Set(have.filter((x, i) => have.indexOf(x) !== i))) {
    problems.push(`${id} appears more than once in FACTS-OPEN.md: keep one row`);
  }
  if (/\$\d/.test(open)) problems.push('FACTS-OPEN.md has a dollar sign followed by a digit: say "the price from docs/PRICING.md" instead');
  return problems;
}

const audit = readFileSync(new URL('../docs/FACTS-AUDIT.md', import.meta.url), 'utf8');
const open = readFileSync(new URL('../docs/FACTS-OPEN.md', import.meta.url), 'utf8');

test('FACTS-OPEN.md lists every "Can\'t tell from code" row of FACTS-AUDIT.md once, and nothing else', () => {
  const problems = checkFactsOpen(audit, open);
  assert.deepEqual(problems, [], problems.join('\n'));
  assert.ok(auditCantTellIds(audit).length > 0, 'found no "Can\'t tell" rows: the parser is broken');
});

test('the check reports a missing id, an unknown id, a doubled id and a dollar amount', () => {
  const fakeAudit = [
    '| ID | Claim | Site | Verdict | Evidence |',
    '| --- | --- | --- | --- | --- |',
    "| X1 | a claim | a.ts:1 | Can't tell from code | nothing |",
    "| X2 | a claim | a.ts:2 | Can't tell from code | nothing |",
    '| X3 | a claim | a.ts:3 | Confirmed | something |',
    "| X4 | a claim | a.ts:4 | Confirmed (first sentence) | something |",
  ].join('\n');
  const good = ['| X1 | "a claim" | a.ts:1 | why |', '| X2 | "a claim" | a.ts:2 | why |'].join('\n');
  assert.deepEqual(checkFactsOpen(fakeAudit, good), []);
  assert.deepEqual(auditCantTellIds(fakeAudit), ['X1', 'X2']);

  const missing = checkFactsOpen(fakeAudit, '| X1 | "a claim" | a.ts:1 | why |');
  assert.equal(missing.length, 1);
  assert.ok(missing[0]!.startsWith('X2 is a'), missing[0]);

  const unknown = checkFactsOpen(fakeAudit, `${good}\n| X3 | "a claim" | a.ts:3 | why |`);
  assert.equal(unknown.length, 1);
  assert.ok(unknown[0]!.startsWith('X3 is in FACTS-OPEN.md but is not'), unknown[0]);

  const doubled = checkFactsOpen(fakeAudit, `${good}\n| X2 | "a claim" | a.ts:2 | why |`);
  assert.equal(doubled.length, 1);
  assert.ok(doubled[0]!.startsWith('X2 appears more than once'), doubled[0]);

  const price = checkFactsOpen(fakeAudit, `${good}\nIt costs $5 a month.`);
  assert.equal(price.length, 1);
  assert.ok(price[0]!.includes('dollar sign'), price[0]);
});
