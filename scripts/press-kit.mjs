// The press kit's files (src/pages/press.astro): node scripts/press-kit.mjs
//
// - The app icon: the App Store icon, Healm/Resources/Assets.xcassets/AppIcon.appiconset/AppIcon-light.png,
//   1024 x 1024, copied as it is.
// - Twelve screenshots, light and dark, copied as they are from the Footage agent's stills
//   (~/Developer/healm-content/stills, 1320 x 2868).
// - The logo PNGs: the SVGs from scripts/press-logo.py, rendered at 2x on a transparent ground in headless
//   Chrome (scripts/cdp.mjs).
// Both source folders are only read.
import { copyFileSync, mkdirSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { launch } from './cdp.mjs';

const root = new URL('../', import.meta.url).pathname;
const out = `${root}public/press/`;
const stills = `${homedir()}/Developer/healm-content/stills/`;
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
for (const [name, still] of SCREENS) {
  for (const theme of ['light', 'dark']) copyFileSync(`${stills}${still}-${theme}.png`, `${out}healm-${name}-${theme}.png`);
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
