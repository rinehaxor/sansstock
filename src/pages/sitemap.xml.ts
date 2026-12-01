export const prerender = false;

import type { APIRoute } from 'astro';
import sql from '../lib/db';
import { sanitizeSlug } from '../lib/sanitize';

export const GET: APIRoute = async ({ site, url }) => {
   // Helper function to normalize URL (remove trailing slash)
   const normalizeUrl = (urlStr: string): string => {
      return urlStr.replace(/\/$/, ''); // Remove trailing slash if exists
   };

   // Use site URL from Astro config, fallback to current origin
   const rawSiteUrl = site?.href || `${url.protocol}//${url.host}`;
   const siteUrl = normalizeUrl(rawSiteUrl); // Normalize to prevent double slashes
   const currentDate = new Date().toISOString();

   // Function to escape XML special characters in URLs
   const escapeXml = (unsafe: string): string => {
      if (!unsafe) return '';
      return unsafe.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
   };

   try {
      // Fetch all required data in parallel using PostgreSQL
      const [articles, categories, tags, underwriters, emitens] = await Promise.all([
         sql`
            SELECT a.id, a.slug, a.updated_at, a.published_at, json_build_object('slug', c.slug) as categories
            FROM articles a
            LEFT JOIN categories c ON c.id = a.category_id
            WHERE a.status = 'published'
            ORDER BY a.published_at DESC
         `,
         // Only categories with published articles -- empty category pages are noindex
         sql`
            SELECT c.slug, c.updated_at FROM categories c
            WHERE EXISTS (SELECT 1 FROM articles a WHERE a.category_id = c.id AND a.status = 'published')
            ORDER BY c.name
         `,
         // Only tags with >=3 published articles, and only when the slug doesn't collide
         // with a category (that page already owns the topic) -- matches the noindex rules
         // applied on the tag page itself.
         sql`
            SELECT t.slug, t.updated_at
            FROM tags t
            JOIN article_tags at2 ON at2.tag_id = t.id
            JOIN articles a ON a.id = at2.article_id AND a.status = 'published'
            WHERE NOT EXISTS (SELECT 1 FROM categories c WHERE c.slug = t.slug)
            GROUP BY t.id, t.slug, t.updated_at
            HAVING COUNT(a.id) >= 3
            ORDER BY t.slug
         `,
         sql`SELECT name, created_at, updated_at FROM underwriters ORDER BY name`,
         sql`SELECT ticker FROM emiten WHERE is_active = true ORDER BY ticker ASC`,
      ]);

      // Build sitemap XML
      const urls: string[] = [];

      // Homepage
      urls.push(`  <url>
    <loc>${escapeXml(siteUrl)}</loc>
    <lastmod>${currentDate}</lastmod>
    <changefreq>daily</changefreq>
    <priority>1.0</priority>
  </url>`);

      // Articles index
      urls.push(`  <url>
    <loc>${escapeXml(siteUrl)}/artikel</loc>
    <lastmod>${currentDate}</lastmod>
    <changefreq>daily</changefreq>
    <priority>0.9</priority>
  </url>`);

      // FAQ page
      urls.push(`  <url>
    <loc>${escapeXml(siteUrl)}/faq</loc>
    <lastmod>${currentDate}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.7</priority>
  </url>`);

      // About page
      urls.push(`  <url>
    <loc>${escapeXml(siteUrl)}/tentang-kami</loc>
    <lastmod>${currentDate}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.6</priority>
  </url>`);

      // Disclaimer page
      urls.push(`  <url>
    <loc>${escapeXml(siteUrl)}/disclaimer</loc>
    <lastmod>${currentDate}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.5</priority>
  </url>`);

      // Editorial guidelines / corrections policy page
      urls.push(`  <url>
    <loc>${escapeXml(siteUrl)}/pedoman-editorial</loc>
    <lastmod>${currentDate}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.5</priority>
  </url>`);

      // Privacy Policy page
      urls.push(`  <url>
    <loc>${escapeXml(siteUrl)}/kebijakan-privasi</loc>
    <lastmod>${currentDate}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.5</priority>
  </url>`);

      // Contact page
      urls.push(`  <url>
    <loc>${escapeXml(siteUrl)}/kontak</loc>
    <lastmod>${currentDate}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.5</priority>
  </url>`);

      // Helper: normalize any date value to ISO 8601 string
      const toISO = (val: any): string => {
         if (!val) return currentDate;
         if (val instanceof Date) return val.toISOString();
         const s = String(val);
         // JS Date.toString() format contains "GMT" - parse and convert
         if (s.includes('GMT') || s.includes('UTC')) return new Date(s).toISOString();
         return s; // Already ISO or safe string
      };

      // Published articles (with category-based URL structure)
      if (articles && articles.length > 0) {
         articles.forEach((article: any) => {
            const lastmod = toISO(article.updated_at || article.published_at);
            const categorySlug = article.categories?.slug || 'artikel';
            urls.push(`  <url>
    <loc>${escapeXml(siteUrl)}/${escapeXml(categorySlug)}/${article.id}/${escapeXml(article.slug)}</loc>
    <lastmod>${lastmod}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.8</priority>
  </url>`);
         });
      }

      // Categories index
      urls.push(`  <url>
    <loc>${escapeXml(siteUrl)}/categories</loc>
    <lastmod>${currentDate}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.6</priority>
  </url>`);

      // Categories
      if (categories && categories.length > 0) {
         categories.forEach((category: any) => {
            const lastmod = toISO(category.updated_at);
            urls.push(`  <url>
    <loc>${escapeXml(siteUrl)}/categories/${escapeXml(category.slug)}</loc>
    <lastmod>${lastmod}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.7</priority>
  </url>`);
         });
      }

      // Tags index
      urls.push(`  <url>
    <loc>${escapeXml(siteUrl)}/tags</loc>
    <lastmod>${currentDate}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.6</priority>
  </url>`);

      // Tags
      if (tags && tags.length > 0) {
         tags.forEach((tag: any) => {
            const lastmod = toISO(tag.updated_at);
            urls.push(`  <url>
    <loc>${escapeXml(siteUrl)}/tags/${escapeXml(tag.slug)}</loc>
    <lastmod>${lastmod}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.6</priority>
  </url>`);
         });
      }

      for (const path of ['/tools', '/analisis', '/broker']) {
         urls.push('  <url>\n    <loc>' + escapeXml(siteUrl + path) + '</loc>\n  </url>');
      }

      // Calculator hub + calculators
      for (const [path, priority] of [['/kalkulator', '0.7'], ['/kalkulator/rights-issue', '0.7'], ['/kalkulator/average-price', '0.7']]) {
         urls.push(`  <url>
    <loc>${escapeXml(siteUrl)}${path}</loc>
    <lastmod>${currentDate}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>${priority}</priority>
  </url>`);
      }

      // IPO calendar/directory hub
      urls.push(`  <url>
    <loc>${escapeXml(siteUrl)}/jadwal-ipo</loc>
    <lastmod>${currentDate}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.8</priority>
  </url>`);

      // Emiten hub page
      urls.push(`  <url>
    <loc>${escapeXml(siteUrl)}/emiten</loc>
    <lastmod>${currentDate}</lastmod>
    <changefreq>daily</changefreq>
    <priority>0.8</priority>
  </url>`);

      // Emiten (ticker) profile pages
      if (emitens && emitens.length > 0) {
         emitens.forEach((emiten: any) => {
            const tickerLower = String(emiten.ticker).toLowerCase();
            urls.push(`  <url>
    <loc>${escapeXml(siteUrl)}/emiten/${escapeXml(tickerLower)}</loc>
    <lastmod>${currentDate}</lastmod>
    <changefreq>daily</changefreq>
    <priority>0.7</priority>
  </url>`);
         });
      }

      // Underwriters index page
      urls.push(`  <url>
    <loc>${escapeXml(siteUrl)}/underwriters</loc>
    <lastmod>${currentDate}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.8</priority>
  </url>`);

      // Underwriters analysis page
      urls.push(`  <url>
    <loc>${escapeXml(siteUrl)}/underwriters/analisis</loc>
    <lastmod>${currentDate}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.7</priority>
  </url>`);

      // NOTE: /search is intentionally omitted -- it's a query-driven results page
      // marked noindex,follow on-page, so it has no business being in the sitemap.

      // Underwriter detail pages. Multiple DB rows can produce the same slug (e.g.
      // duplicate underwriter entries with the same name) -- dedupe by slug so the
      // sitemap never lists the same URL twice.
      if (underwriters && underwriters.length > 0) {
         const seenSlugs = new Set<string>();
         underwriters.forEach((underwriter: any) => {
            const slug = sanitizeSlug(underwriter.name);
            if (seenSlugs.has(slug)) return;
            seenSlugs.add(slug);
            const lastmod = toISO(underwriter.updated_at || underwriter.created_at);
            urls.push(`  <url>
    <loc>${escapeXml(siteUrl)}/underwriters/${escapeXml(slug)}</loc>
    <lastmod>${lastmod}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.7</priority>
  </url>`);
         });
      }

      const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.join('\n')}
</urlset>`;

      return new Response(sitemap, {
         headers: {
            'Content-Type': 'application/xml; charset=utf-8',
            'Cache-Control': 'public, max-age=3600', // Cache for 1 hour
         },
      });
   } catch (error) {
      console.error('Error generating sitemap:', error);
      return new Response('Error generating sitemap', { status: 500 });
   }
};
