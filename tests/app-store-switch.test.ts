// One setting, site.appStoreId, moves the site's main action from the waitlist to the App Store (docs/GO_LIVE.md):
//   - the helper (src/lib/app-store.ts) for no ID, an empty ID and a made-up one;
//   - no component keeps its own waitlist label or link, except the Cuff lineup's button: the Cuff is not sold in the
//     App Store, so that one stays on the waitlist until the owner chooses;
//   - the words beside the actions stop talking about a waitlist or a form once there is an ID.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { appStoreLink, mainAction } from '../src/lib/app-store.ts';
import { faqItems, plainAnswer } from '../src/lib/faqs.ts';
import { appStoreUrl, site } from '../src/lib/site.ts';

/** Made up: used in this test only. */
const SAMPLE_ID = '1234567890';
const SAMPLE_URL = 'https://apps.apple.com/app/id1234567890';
const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('main action: the waitlist with no ID or an empty one', () => {
  for (const id of [null, '']) {
    assert.equal(appStoreLink(id), null);
    assert.deepEqual(mainAction(id), { label: 'Join the waitlist', href: '#waitlist' });
    assert.deepEqual(mainAction(id, { short: true, home: '/healm-site/' }), {
      label: 'Join the waitlist',
      href: '/healm-site/#waitlist',
    });
  }
});

test('main action: the App Store with an ID', () => {
  assert.equal(appStoreLink(SAMPLE_ID), SAMPLE_URL);
  assert.deepEqual(mainAction(SAMPLE_ID), { label: 'Get Healm on the App Store', href: SAMPLE_URL });
  assert.deepEqual(mainAction(SAMPLE_ID, { short: true, home: '/healm-site/' }), { label: 'Get the app', href: SAMPLE_URL });
});

test('site.ts builds its App Store address with the helper', () => {
  assert.equal(appStoreUrl, appStoreLink(site.appStoreId));
  assert.doesNotMatch(read('src/lib/site.ts'), /apps\.apple\.com/);
});

// ---- No component decides for itself ----------------------------------------------------------------------------

const withoutComments = (s: string) => s.replace(/\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->/g, ' ').replace(/^\s*\/\/.*$/gm, ' ');

/** Each waitlist label, waitlist link and App Store label or address typed in a source. */
const typedActions = (source: string): string[] =>
  withoutComments(source)
    .replace(/\s+/g, ' ')
    .match(/join the waitlist|#waitlist|get the app\b|get healm on the app store|apps\.apple\.com/gi) ?? [];

const USES_HELPER = [
  'src/components/SiteHeader.astro',
  'src/components/SiteFooter.astro',
  'src/components/home/PromoBar.astro',
  'src/components/home/HomeHero.astro',
  'src/components/home/Membership.astro',
  'src/pages/index.astro',
];

for (const file of USES_HELPER) {
  test(`${file} takes its action from the helper and types none`, () => {
    const source = read(file);
    assert.match(withoutComments(source), /\bmainAction\(site\.appStoreId\b/);
    assert.deepEqual(typedActions(source), []);
  });
}

test('src/lib/faqs.ts types no waitlist label or link', () => {
  assert.deepEqual(typedActions(read('src/lib/faqs.ts')), []);
});

test('the one exception: the Cuff lineup button in CuffLineup.astro stays on the waitlist', () => {
  const source = read('src/components/home/CuffLineup.astro');
  const button = '<a class="btn btn-primary" href="#waitlist">Join the waitlist</a>';
  assert.equal(source.split(button).length, 2, 'CuffLineup.astro has its waitlist button once');
  assert.deepEqual(typedActions(source.replace(button, '')), []);
});

test('typed actions: catches a label, a link and a wrapped label, and skips comments', () => {
  assert.deepEqual(typedActions('<a href="#waitlist">Join the\n  waitlist</a>'), ['#waitlist', 'Join the waitlist']);
  assert.deepEqual(typedActions('<a href={`${url()}#waitlist`}>{label}</a>'), ['#waitlist']);
  assert.deepEqual(typedActions('/* Join the waitlist */\n// #waitlist\n<!-- Get the app -->'), []);
});

// ---- The words beside the actions -------------------------------------------------------------------------------

const GONE = /waitlist|your email|deposit/i;

test('the questions: about the waitlist with no ID, about getting the app with one', () => {
  const before = faqItems(null);
  assert.deepEqual(faqItems(null, null), before);
  assert.deepEqual(faqItems(null, ''), before);
  assert.equal(before.find((f) => f.id === 'waitlist')?.q, 'How does the waitlist work?');
  const after = faqItems(null, SAMPLE_ID);
  for (const f of after) assert.doesNotMatch(`${f.q} ${plainAnswer(f)}`, GONE);
  // Only that one question changes.
  assert.deepEqual(after.filter((f) => f.id !== 'waitlist'), before.filter((f) => f.id !== 'waitlist'));
  assert.match(plainAnswer(after.find((f) => f.id === 'waitlist')!), /^Healm is on the App Store\./);
});

test('the page description fits a search result with an ID too (tests/titles.test.ts checks the built one)', () => {
  const m = /const description =\s*`([^`$]*)\$\{mainAction\(site\.appStoreId, \{ short: true \}\)\.label\}\.`;/.exec(read('src/pages/index.astro'));
  assert.ok(m, 'index.astro ends its description with the short label');
  for (const id of [null, SAMPLE_ID]) {
    const text = `${m[1]}${mainAction(id, { short: true }).label}.`;
    assert.ok(text.length <= 160, `${text.length} characters: ${text}`);
  }
});

test('the App Store badge at the end of the page is lazy, so it never joins the first load', () => {
  assert.match(read('src/components/home/FaqWaitlist.astro'), /<img src=\{url\('badges\/app-store-black\.svg'\)\}[^>]*\sloading="lazy"/);
});

test('the page passes the ID to the questions', () => {
  assert.match(read('src/components/home/FaqWaitlist.astro'), /\bfaqItems\(.*, site\.appStoreId\);/);
});

test('the lineup line: no waitlist once there is an ID', () => {
  const m = /const buyLine = appStoreUrl\s*\?\s*'([^']+)'\s*:\s*'([^']+)';/.exec(read('src/components/home/CuffLineup.astro'));
  assert.ok(m, 'CuffLineup.astro picks its line by appStoreUrl');
  assert.doesNotMatch(m[1]!, GONE);
  assert.match(m[2]!, /waitlist/);
});
