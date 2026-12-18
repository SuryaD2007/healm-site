// The owner's contact sheet (reports/homepage-v4/index.html, written by scripts/screens.mjs; homepage v4, Task 12):
// every section in the page order, phone beside desktop, with the skills, the gates and any image that could look
// AI-made under it. contactSheet() is pure, so it is tested here on made-up shots.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { contactSheet, shotName } from '../scripts/screens-sheet.mjs';
import { HOME_SECTIONS } from '../src/lib/home.ts';

const section = (n: number, id: string, extra: Record<string, unknown> = {}) => ({
  n,
  id,
  name: `Name of ${id}`,
  phone: [`phone/${shotName(n, id)}`],
  desktop: [`desktop/${shotName(n, id)}`],
  skills: { build: ['frontend-design'], check: ['interface-review'], confirmed: false, source: 'commit messages' },
  gates: ['interface-review: passed'],
  flags: [],
  ...extra,
});

const data = {
  title: 'Homepage v4',
  generated: '2026-12-17',
  sections: [
    section(1, 'PromoBar'),
    section(2, 'HomeHero', { flags: [{ file: 'desktop/02-HomeHero.png', why: 'a too-perfect render <check>' }] }),
    section(3, 'InsideStory', { pins: { points: ['start', 'middle', 'end'], phone: ['phone/03-InsideStory-pin-1.png'], desktop: ['desktop/03-InsideStory-pin-1.png'] } }),
  ],
  full: [{ label: 'Reduce Motion on', phone: 'phone/full-reduced-motion.png', desktop: 'desktop/full-reduced-motion.png' }],
  notes: ['Lighthouse could not run here'],
};

test('shot names: NN-<id>.png, two digits, in the page order', () => {
  assert.equal(shotName(1, 'PromoBar'), '01-PromoBar.png');
  assert.equal(shotName(12, 'FaqWaitlist', 2), '12-FaqWaitlist-2.png');
  assert.deepEqual(HOME_SECTIONS.map((id, i) => shotName(i + 1, id)).slice(0, 2), ['01-PromoBar.png', '02-HomeHero.png']);
});

test('the sheet shows every section in order, phone beside desktop', () => {
  const html = contactSheet(data);
  const at = (s: string) => html.indexOf(s);
  assert.ok(at('01-PromoBar') < at('02-HomeHero') && at('02-HomeHero') < at('03-InsideStory'), 'in the page order');
  for (const s of data.sections) {
    const phone = html.indexOf(`phone/${shotName(s.n, s.id)}`);
    const desktop = html.indexOf(`desktop/${shotName(s.n, s.id)}`);
    assert.ok(phone > 0 && desktop > phone, `${s.id}: the phone shot, then the desktop one beside it`);
  }
  assert.match(html, /data-pins[\s\S]*phone\/03-InsideStory-pin-1\.png[\s\S]*desktop\/03-InsideStory-pin-1\.png/);
  assert.match(html, /phone\/full-reduced-motion\.png[\s\S]*desktop\/full-reduced-motion\.png/);
});

test('under each section: the skills, marked when not confirmed, the gates, and the flagged images', () => {
  const html = contactSheet(data);
  assert.match(html, /frontend-design/);
  assert.match(html, /interface-review: passed/);
  assert.match(html, /not confirmed/i, 'skills read from commit messages are marked as not confirmed');
  assert.match(html, /Possibly AI-looking/);
  assert.ok(html.includes('a too-perfect render &lt;check&gt;'), 'text is escaped');
  assert.ok(!html.includes('<check>'));
  assert.match(html, /Lighthouse could not run here/);
});

test('the sheet loads nothing from another server', () => {
  const html = contactSheet(data);
  assert.ok(!/\b(?:src|href)\s*=\s*["']?(?:https?:)?\/\//i.test(html), 'only files beside it');
});
