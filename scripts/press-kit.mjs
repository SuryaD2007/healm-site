// The press kit's files (src/pages/press.astro): node scripts/press-kit.mjs
//
// - The app icon: the App Store icon, Healm/Resources/Assets.xcassets/AppIcon.appiconset/AppIcon-light.png,
//   1024 x 1024, copied as it is.
// - Twelve screenshots, light and dark, copied as they are from the Footage agent's stills
//   (~/Developer/healm-content/stills, 1320 x 2868). Two exceptions come from a clip frame instead (1080 x 2346),
//   until better stills land (FROM_CLIP below): stills/live-steps-light.png caught the step count mid-roll, and
//   stills/today-dark.png is the iOS home screen, not Healm.
// - The logo PNGs: the SVGs from scripts/press-logo.py, rendered at 2x on a transparent ground in headless
//   Chrome (scripts/cdp.mjs).
// Both source folders are only read.
import { copyFileSync, mkdirSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { homedir } from 'node:os';
import { launch } from './cdp.mjs';

const root = new URL('../', import.meta.url).pathname;
const out = `${root}public/press/`;
const stills = `${homedir()}/Developer/healm-content/stills/`;
const clips = `${homedir()}/Developer/healm-content/clips/`;
mkdirSync(out, { recursive: true });

copyFileSync(`${homedir()}/Developer/Healm/Healm/Resources/Assets.xcassets/AppIcon.appiconset/AppIcon-light.png`, `${out}healm-app-icon.png`);

/** [file name on the site, still in healm-content] */
export const SCREENS = [
  ['today', 'today'],
  ['ask', 'ask-conversation'],
  ['face-scan', 'face-scan'],
  ['food', 'food-day'],
  ['live-steps', 'live-steps'],
  ['calm-breath', 'calm-breath'],
];
/** Screens taken from a clip frame: [clip, seconds]. */
const FROM_CLIP = {
  'live-steps-light': ['live-steps-light.mp4', 8], // the count settled at 8,440
  'today-dark': ['today-dark.mp4', 4],
};
for (const [name, still] of SCREENS) {
  for (const theme of ['light', 'dark']) {
    const to = `${out}healm-${name}-${theme}.png`;
    const clip = FROM_CLIP[`${name}-${theme}`];
    if (clip) {
      execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-ss', String(clip[1]), '-i', `${clips}${clip[0]}`, '-frames:v', '1', to]);
    } else {
      copyFileSync(`${stills}${still}-${theme}.png`, to);
    }
  }
}

// Thumbnails for the press page (public/press/thumbs/), so the page stays light: WebP, 300 and 600 wide. sharp is
// already installed as Astro's image service.
const { default: sharp } = await import('sharp');
mkdirSync(`${out}thumbs`, { recursive: true });
for (const [name] of SCREENS) {
  for (const theme of ['light', 'dark']) {
    for (const width of [300, 600]) {
      await sharp(`${out}healm-${name}-${theme}.png`).resize({ width }).webp({ quality: 74 }).toFile(`${out}thumbs/healm-${name}-${theme}-${width}.webp`);
    }
  }
}

const chrome = await launch({ width: 1000, height: 300, scale: 2, webgl: false });
try {
  await chrome.send('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } });
  for (const tone of ['on-light', 'on-dark']) {
    const svg = readFileSync(`${out}healm-logo-${tone}.svg`, 'utf8');
    const [, w, h] = /width="(\d+)" height="(\d+)"/.exec(svg);
    await chrome.goto(`data:text/html,${encodeURIComponent(`<style>html,body{margin:0;background:transparent}svg{display:block}</style>${svg}`)}`);
    await chrome.screenshot(`${out}healm-logo-${tone}.png`, { x: 0, y: 0, width: Number(w), height: Number(h) });
  }
} finally {
  await chrome.close();
}
console.log('press kit files in public/press/');
