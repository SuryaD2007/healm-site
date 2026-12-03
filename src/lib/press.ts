/**
 * The press kit (src/pages/press.astro, src/pages/healm-press-kit.zip.ts): the approved words (docs/COPY.md, /press)
 * and the files in public/press/, made by scripts/press-logo.py and scripts/press-kit.mjs. The page and the zip both
 * read this list, so they always offer the same files.
 */
export const pressDescription =
  'Healm is an iPhone app that reads your Apple Health data, scans your skin, hair, and body, and answers health questions from your own health file. It gives health information, not diagnosis or treatment, and keeps your health file on your phone.';

export const pressUsage = 'Use the icon and logo as they are. Please don’t recolor, stretch, or redraw them.';

export const pressIcon = { file: 'healm-app-icon.png', label: 'App icon', format: 'PNG, 1024\u00A0×\u00A01024' };

export const pressLogos = [
  { tone: 'on-light', label: 'Logo for light backgrounds' },
  { tone: 'on-dark', label: 'Logo for dark backgrounds' },
] as const;

export const pressScreens = [
  { name: 'today', label: 'Today' },
  { name: 'ask', label: 'Ask' },
  { name: 'face-scan', label: 'Face scan' },
  { name: 'food', label: 'Food' },
  { name: 'live-steps', label: 'Live steps' },
  { name: 'calm-breath', label: 'Calm breath' },
] as const;

export const pressThemes = ['light', 'dark'] as const;

export const pressZip = 'healm-press-kit.zip';

/** Every file in the kit, as [path in public/press/, path inside the zip]. */
export function pressFiles(): [string, string][] {
  const files: [string, string][] = [[pressIcon.file, `healm-press-kit/${pressIcon.file}`]];
  for (const l of pressLogos) {
    for (const ext of ['svg', 'png']) files.push([`healm-logo-${l.tone}.${ext}`, `healm-press-kit/logo/healm-logo-${l.tone}.${ext}`]);
  }
  for (const s of pressScreens) {
    for (const t of pressThemes) files.push([`healm-${s.name}-${t}.png`, `healm-press-kit/screenshots/healm-${s.name}-${t}.png`]);
  }
  return files;
}
