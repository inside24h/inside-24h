// Phase P3: structured data, kept conservative (roadmap: FAQ + Breadcrumb, plus the WebPage itself with its date and
// publisher). No Recipe, MenuItem, MedicalWebPage or health-claim types: these pages estimate, they do not advise.
// Without SITE_URL there is no absolute address, so `url` / `item` are left out rather than written relative.
import { CONTENT_UPDATED, urlOf, type PageCtx } from './site';

export interface Crumb { name: string; path: string }
export interface Faq { q: string; a: string }

/** The JSON-LD graph of one page. */
export function jsonLd(ctx: PageCtx, o: { path: string; title: string; description: string; crumbs: Crumb[]; faq?: Faq[] }): Record<string, unknown> {
  const abs = (p: string) => (ctx.site ? { url: urlOf(ctx, p) } : {});
  const graph: Record<string, unknown>[] = [
    { '@type': 'WebPage', name: o.title, description: o.description, inLanguage: 'en', dateModified: CONTENT_UPDATED, ...abs(o.path),
      isPartOf: { '@type': 'WebSite', name: 'Inside 24h', ...abs('/') }, publisher: { '@type': 'Organization', name: 'Inside 24h' } },
    { '@type': 'BreadcrumbList', itemListElement: o.crumbs.map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c.name, ...(ctx.site ? { item: urlOf(ctx, c.path) } : {}) })) },
  ];
  if (o.faq?.length) graph.push({ '@type': 'FAQPage', mainEntity: o.faq.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) });
  return { '@context': 'https://schema.org', '@graph': graph };
}

/** The <script type="application/ld+json"> block ("<" escaped, so no text can close the script). */
export const jsonLdTag = (o: Record<string, unknown>) => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, '\u003c')}</script>`;
