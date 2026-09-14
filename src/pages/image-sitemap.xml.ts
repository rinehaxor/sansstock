import type { APIRoute } from 'astro';
import sql from '../lib/db';

export const GET: APIRoute = async () => {
   // Fetch data using PostgreSQL. NOTE: this used to also pull `media_metadata` directly and
   // point every one of those entries at `${siteUrl}/media` as the parent <loc> -- but no
   // `/media` page exists on this site (it 404s), so all ~500 of those rows both duplicated the
   // same broken <loc> and violated the image-sitemap protocol (each <url> must be a real,
   // indexable page). Article thumbnails already give every image sitemap entry a real,
   // existing parent page, so that's the only source we emit here.
   const articles = await sql`
         SELECT
            a.id, a.slug, a.title, a.thumbnail_url, a.published_at, a.updated_at,
            json_build_object('slug', c.slug) as categories
         FROM articles a
         LEFT JOIN categories c ON c.id = a.category_id
         WHERE a.status = 'published'
           AND a.thumbnail_url IS NOT NULL
         ORDER BY a.published_at DESC
         LIMIT 1000
      `;

   // Helper function to normalize URL (remove trailing slash)
   const normalizeUrl = (urlStr: string): string => {
      return urlStr.replace(/\/$/, ''); // Remove trailing slash if exists
   };

   const rawSiteUrl = import.meta.env.SITE_URL || 'https://emitenhub.com';
   const siteUrl = normalizeUrl(rawSiteUrl); // Normalize to prevent double slashes

   // Helper function
   function escapeXml(unsafe: string | null | undefined): string {
      if (!unsafe) return '';
      return unsafe.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
   }

   // Build image sitemap XML. One <url> per distinct article page (deduped by id, since
   // an article can only have one thumbnail_url today) with an ISO 8601 <lastmod> -- the prior
   // version interpolated the raw Postgres Date object into the template literal, which calls
   // its implicit .toString() and emits a non-standard "Mon Sep 14 2026 ... GMT+0800 (China
   // Standard Time)" string instead of a proper timestamp.
   const imageEntries = [];
   const seenArticleIds = new Set<number>();

   if (articles) {
      for (const article of articles) {
         if (!article.thumbnail_url || seenArticleIds.has(article.id)) continue;
         seenArticleIds.add(article.id);

         const articleUrl = `${siteUrl}/${article.categories?.slug || 'artikel'}/${article.id}/${article.slug}`;
         const imageUrl = article.thumbnail_url.startsWith('http') ? article.thumbnail_url : `${siteUrl}${article.thumbnail_url}`;
         const lastmod = new Date(article.updated_at || article.published_at).toISOString();

         imageEntries.push(`
  <url>
    <loc>${articleUrl}</loc>
    <image:image>
      <image:loc>${escapeXml(imageUrl)}</image:loc>
      <image:title>${escapeXml(article.title)}</image:title>
      <image:caption>${escapeXml(article.title)}</image:caption>
    </image:image>
    <lastmod>${lastmod}</lastmod>
  </url>`);
      }
   }

   const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
${imageEntries.join('\n')}
</urlset>`;

   return new Response(xml, {
      headers: {
         'Content-Type': 'application/xml; charset=utf-8',
         'Cache-Control': 'public, max-age=3600, s-maxage=7200',
      },
   });
};
