// docs/COPY.md's "## Waitlist form" section must hold the waitlist form's words as the source has them:
//   - every listed line appears in the file it came from (WaitlistForm.astro, scripts/waitlist.ts,
//     lib/waitlist-form.ts, lib/waitlist-reply.ts), after the same normalising as tests/copy-sync.test.ts;
//   - every message src/lib/waitlist-form.ts and src/lib/waitlist-reply.ts export or return is listed.
// It reads source files only, never dist/, so it runs without a build.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { OFFLINE_MESSAGE, emailProblem, notReadyMessage } from '../src/lib/waitlist-form.ts';
import { FAILED_MESSAGE, RATE_LIMITED_MESSAGE, REFUSED_MESSAGE } from '../src/lib/waitlist-reply.ts';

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

const read = (rel: string) => readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8');

const SOURCES = {
  form: 'src/components/WaitlistForm.astro',
  script: 'src/scripts/waitlist.ts',
  formLib: 'src/lib/waitlist-form.ts',
  reply: 'src/lib/waitlist-reply.ts',
  countShow: 'src/lib/waitlist-count-show.ts',
} as const;
type Source = keyof typeof SOURCES;

/** Which file each listed line comes from, by its label in COPY.md. */
const FROM: Record<string, Source> = {
  Label: 'form',
  Placeholder: 'form',
  'Honeypot label (people never see it)': 'form',
  Button: 'form',
  'Button while sending': 'script',
  'Help line': 'form',
  'Done title': 'form',
  'Done line': 'form',
  'Timed out or no connection': 'formLib',
  'Email left empty': 'formLib',
  'Email incomplete': 'formLib',
  'Waitlist not open yet': 'formLib',
  Failed: 'reply',
  'Rate limited (429)': 'reply',
  'Server reply refused (400, 409, 413, 422)': 'reply',
  'Count line': 'countShow',
};

/** The contact placeholder COPY.md writes for notReadyMessage's address. */
const CONTACT = '{email}';
/** The number placeholder COPY.md writes for countLine's count, which the source writes as ${n}. */
const COUNT = '{n}';

const sourceText: Record<Source, string> = Object.fromEntries(
  Object.entries(SOURCES).map(([k, rel]) => [k, norm(read(`../${rel}`))]),
) as Record<Source, string>;

/** The "## Waitlist form" section's body: up to the next "## " or "# " heading, or the end. */
function waitlistSection(md: string): string {
  const part = md.split(/^## +/m).slice(1).find((p) => p.slice(0, p.indexOf('\n')).trim() === 'Waitlist form');
  if (part === undefined) return '';
  return part.slice(part.indexOf('\n') + 1).split(/^# /m)[0]!;
}

/** The section's "- Label: text" lines. */
function entries(section: string): { label: string; text: string }[] {
  return [...section.matchAll(/^- ([^:\n]+): (.+)$/gm)].map((m) => ({ label: m[1]!.trim(), text: norm(m[2]!) }));
}

/** The user-facing strings the two lib modules export or return. */
function libMessages(): string[] {
  return [
    OFFLINE_MESSAGE,
    emailProblem('')!,
    emailProblem('name@')!,
    notReadyMessage(CONTACT),
    FAILED_MESSAGE,
    RATE_LIMITED_MESSAGE,
    REFUSED_MESSAGE,
  ].map(norm);
}

function problems(md: string, sources: Record<Source, string> = sourceText): string[] {
  const section = waitlistSection(md);
  if (!section.trim()) return ['COPY.md has no ## Waitlist form section'];
  const out: string[] = [];
  const listed = entries(section);
  for (const { label, text } of listed) {
    const from = FROM[label];
    if (!from) {
      out.push(`COPY.md's ## Waitlist form line "${label}" names no known source`);
      continue;
    }
    // notReadyMessage writes its contact as ${contact}; COPY.md writes {email}.
    // countLine writes its number as ${n}; COPY.md writes {n}.
    const want = text.replace(CONTACT, '${contact}').replace(COUNT, '${n}');
    if (!sources[from].includes(want)) out.push(`"${text}" (${label}) is not in ${SOURCES[from]}`);
  }
  const texts = new Set(listed.map((e) => e.text));
  for (const msg of libMessages()) {
    if (!texts.has(msg)) out.push(`COPY.md's ## Waitlist form is missing "${msg}"`);
  }
  return out;
}

const copyRaw = read('../docs/COPY.md');

test('COPY.md ## Waitlist form matches the form, script and lib sources', () => {
  assert.deepEqual(problems(copyRaw), []);
});

test('COPY.md ## Waitlist form lists every line it knows a source for', () => {
  const labels = entries(waitlistSection(copyRaw)).map((e) => e.label);
  assert.deepEqual([...labels].sort(), Object.keys(FROM).sort());
});

test('self-test: a changed word and a missing message both fail', () => {
  const changed = copyRaw.replace('Wait a minute and try again.', 'Wait an hour and try again.');
  assert.notEqual(changed, copyRaw);
  const p1 = problems(changed);
  assert.ok(p1.some((p) => p.includes('Wait an hour') && p.includes('waitlist-reply.ts')), p1.join('\n'));
  assert.ok(p1.some((p) => p.includes('missing') && p.includes('Wait a minute')), p1.join('\n'));

  const dropped = copyRaw.replace(/^- Failed: .*\n/m, '');
  assert.notEqual(dropped, copyRaw);
  const p2 = problems(dropped);
  assert.ok(p2.some((p) => p.includes('missing') && p.includes(norm(FAILED_MESSAGE))), p2.join('\n'));

  const count = copyRaw.replace('{n} people have joined the waitlist.', '{n} people joined the waitlist.');
  assert.notEqual(count, copyRaw);
  const p3 = problems(count);
  assert.ok(p3.some((p) => p.includes('people joined') && p.includes('waitlist-count-show.ts')), p3.join('\n'));

  assert.deepEqual(problems('# Copy\n\n## /press\nPress.\n'), ['COPY.md has no ## Waitlist form section']);
});
