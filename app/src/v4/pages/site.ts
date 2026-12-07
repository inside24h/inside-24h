// Phase P3 (roadmap 2026-11-24): shared bits of the static pages (/food/<slug>/, /compare/<a>-vs-<b>/, /method/).
// Everything in pages/ is pure: no DOM, no Date, no randomness (pages.test.ts greps for window/document), so the same
// data always gives the same HTML and node can prerender it (vite.pages.config.ts → dist-pages/prerender.mjs).
import { DEFAULT_PROFILE, type Profile } from '../../science/profile';

/** The date the page content was last reviewed (shown as "Last updated" on every page). Bump it when the food data, the
 *  model or the page text change; a fixed date keeps rebuilds byte-identical (no churn in git, OG images stay cached). */
export const CONTENT_UPDATED = '2026-12-06';

/** The body every page is computed for: the app's default adult, having it at 16:00, in bed at 23:00. No city: the
 *  hydration model would read today's weather, and a page must not change with the day it was built. */
export const PAGE_PROFILE: Profile = { ...DEFAULT_PROFILE, city: undefined };

/** Build settings. `site` is SITE_URL ("https://example.org", no trailing slash) or '' when the domain is not set yet:
 *  then canonical links and og:url stay relative and JSON-LD leaves out `url` (absolute addresses switch on by
 *  themselves once SITE_URL is set; see DEPLOY.md). `og` gives a page's own preview image path, or null for /og.png. */
export interface PageCtx { site: string; og: (key: string) => string | null }
export const NO_SITE: PageCtx = { site: '', og: () => null };

/** One built page. `path` always starts and ends with "/" ("/food/cola/"). */
export interface Page { path: string; html: string; title: string; description: string; noindex: boolean; kind: 'food' | 'compare' | 'method' | 'index'; key: string }

/** HTML-escape text (and attribute values). */
export const esc = (s: string | number) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** An address on this site: absolute with SITE_URL, else the path. */
export const urlOf = (ctx: PageCtx, path: string) => `${ctx.site}${path}`;
