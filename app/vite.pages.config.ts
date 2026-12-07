import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Phase P3 (roadmap 2026-11-24): the static pages' prerenderer. `npx vite build --config vite.pages.config.ts` builds
// src/v4/pages/entry.ts (the whole TypeScript model, no DOM) for node into dist-pages/prerender.mjs. Then
// `node scripts/make-site-split.mjs` imports it and writes site/food/<slug>/, site/compare/<a>-vs-<b>/, site/method/,
// the two index pages and the sitemap; `node scripts/make-og-pages.mjs` (optional, cached) draws the preview images.
// Packages from node_modules stay external (node loads them at run time); everything in src/ is bundled.
export default defineConfig({
  plugins: [react()],
  json: { stringify: true },
  logLevel: 'warn',
  build: {
    ssr: 'src/v4/pages/entry.ts',
    outDir: 'dist-pages',
    emptyOutDir: true,
    target: 'node18',
    minify: false,
    rollupOptions: { output: { format: 'es', entryFileNames: 'prerender.mjs' } },
  },
});
