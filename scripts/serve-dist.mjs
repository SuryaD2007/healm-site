// Serves the built site (dist/) at its base, /healm-site/, the way GitHub Pages does, for the checks that drive
// headless Chrome against a local build (scripts/frame-check.mjs, scripts/screens.mjs). Never the live site.
// Vite's preview server (already a dependency through Astro): static files, video range requests, no build step.
//
//   const site = await serveDist();   // site.url is "http://127.0.0.1:<port>/healm-site/"
//   ...; await site.close();
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { preview } from 'vite';

const root = fileURLToPath(new URL('..', import.meta.url));

export async function serveDist({ port = 4399 } = {}) {
  if (!existsSync(`${root}dist/index.html`)) throw new Error('no build in dist/: run npm run build first');
  const server = await preview({
    configFile: false,
    root,
    base: '/healm-site/',
    appType: 'mpa',
    logLevel: 'error',
    build: { outDir: 'dist' },
    preview: { host: '127.0.0.1', port, strictPort: false, open: false },
  });
  const url = server.resolvedUrls?.local[0];
  if (!url) throw new Error('the preview server did not start');
  return {
    url,
    close: () => new Promise((resolve) => server.httpServer.close(() => resolve(undefined))),
  };
}
