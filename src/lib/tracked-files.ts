// Repo hygiene: no tracked env file, key, credential or raw/large media off the allow list.
export const ALLOWED_VIDEOS: string[] = [
  'public/media/ai-face.mp4',
  'public/media/ai-face.webm',
  'public/media/day/breath.mp4',
  'public/media/day/food.mp4',
  'public/media/day/steps.mp4',
  // Homepage v4's face scan demo (FaceScanDemo.astro, encoded by scripts/encode-face-scan.mjs).
  'public/media/ai-face-scan.mp4',
  'public/media/ai-face-scan.webm',
  // The owner's AI-generated source clip for those two (3.6 MB, under MAX_BYTES); scripts/encode-face-scan.mjs reads it.
  'research/cuff-3d/face-circle.mp4',
];
// Raw-media files allowed by exact path: the site's scan sounds.
export const ALLOWED_RAW: string[] = [
  'public/sounds/scan-tick.wav',
  'public/sounds/scan-complete.wav',
];
// Tracked files allowed to pass 5 MB (none today).
export const ALLOWED_LARGE: string[] = [];
export const MAX_BYTES = 5 * 1024 * 1024;
export const REQUIRED_IGNORE = ['node_modules', 'dist', '.env'];

export function checkTracked(
  paths: string[],
  gitignore: string,
  readFile: (p: string) => string = () => '',
  sizeOf: (p: string) => number = () => 0,
  allowedVideos: string[] = ALLOWED_VIDEOS,
  allowedLarge: string[] = ALLOWED_LARGE,
  allowedRaw: string[] = ALLOWED_RAW,
): string[] {
  const out: string[] = [];
  for (const p of paths) {
    const base = p.split('/').pop() ?? p;
    if (/^\.env(\..+)?$/.test(base) && base !== '.env.example') out.push(`${p}: env file is tracked`);
    if (/\.(pem|p8|p12|key)$/i.test(base) || /^id_rsa/.test(base)) out.push(`${p}: key file is tracked`);
    if (/^(credentials|service-account).*\.json$/i.test(base)) out.push(`${p}: credentials file is tracked`);
    if (base === '.npmrc' && /_authToken/.test(readFile(p))) out.push(`${p}: .npmrc holds an auth token`);
    if (/\.(mov|wav|m4a|psd|blend)$/i.test(base) && !allowedRaw.includes(p)) out.push(`${p}: raw media is tracked`);
    if (/\.zip$/i.test(base) && !p.startsWith('public/press/')) out.push(`${p}: zip outside the press kit`);
    if (/\.(mp4|webm)$/i.test(base) && !allowedVideos.includes(p)) out.push(`${p}: video is not on the allow list`);
    if (sizeOf(p) > MAX_BYTES && !allowedLarge.includes(p)) out.push(`${p}: over 5 MB`);
  }
  const lines = gitignore.split('\n').map((l) => l.trim().replace(/^\//, '').replace(/\/$/, ''));
  for (const r of REQUIRED_IGNORE) if (!lines.includes(r)) out.push(`.gitignore is missing ${r}`);
  return out;
}
