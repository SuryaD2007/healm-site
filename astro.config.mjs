// @ts-check
import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';
import { site as siteSettings, waitlistReady } from './src/lib/site.ts';
import { countLineOn } from './src/lib/waitlist-count-show.ts';

// GitHub Pages serves the site at suryad2007.github.io/healm-site. For a custom domain later,
// set SITE_URL to the domain and SITE_BASE to "/" (and add public/CNAME).
const site = process.env.SITE_URL ?? 'https://suryad2007.github.io';
const base = process.env.SITE_BASE ?? '/healm-site';

// Every lazy `import()` on the site already waits for first paint or idle (the 3D stage, the Cuff lineup's
// carousel, the lifestyle strip's parallax), so listing its dependencies up front for early preloading buys
// nothing. Those lists ship in each component's eager script, and on the home page they cost about 0.75 KB gzip,
// enough to push it over check-bundle's first-load budget (19.4 KB against 19 KB after Tasks 10 and 17).
// Astro sets `build.modulePreload` itself after the user's `build`, so it is switched off for the browser build
// here. A lazy chunk's own imports then load when it runs, still after first paint; CSS dependencies are kept.
/** @returns {import('vite').Plugin} */
function noDependencyPreload() {
  return {
    name: 'healm:no-dependency-preload',
    configEnvironment(name) {
      if (name === 'client') return { build: { modulePreload: false } };
    },
  };
}

export default defineConfig({
  site,
  base,
  // "file" keeps the old URLs: privacy.html, terms.html, support.html. App Review links to privacy.html.
  build: { format: 'file', inlineStylesheets: 'auto' },
  trailingSlash: 'ignore',
  integrations: [
    // src/three is mounted by hand from src/scripts/hero.ts, not as an Astro island, so Fast Refresh has no
    // preamble there. Vite compiles its JSX itself (tsconfig: react-jsx). No component on the site is a
    // React island today; add an island's folder to `include` if one appears.
    react({ exclude: ['**/src/three/**'] }),
    // The style preview and the share image's page are tools, not pages. /investors is shared by link only
    // (noindex), and the press kit's zip is a file, not a page.
    sitemap({
      filter: (page) => !/styleguide|share-card|investors|\.zip/.test(page),
      // The pages are files (privacy.html), the same addresses the canonical links and App Review use.
      serialize: (item) => ({ ...item, url: item.url.endsWith('/') ? item.url : `${item.url}.html` }),
    }),
  ],
  vite: {
    plugins: [tailwindcss(), noDependencyPreload()],
    // The waitlist form's live count line (src/scripts/waitlist.ts) is built in only once the owner turns it on in
    // src/lib/site.ts (docs/GO_LIVE.md); until then its code is dropped, and the home page's first-load budget,
    // which main fills to about 26 bytes of headroom, is untouched.
    define: { __HEALM_WAITLIST_COUNT__: JSON.stringify(countLineOn(waitlistReady, siteSettings.waitlistCount)) },
  },
  devToolbar: { enabled: false },
});
