export const prerender = false;

import type { APIRoute } from 'astro';
import sql from '../lib/db';

export const GET: APIRoute = async ({ site, url }) => {
   // Helper function to normalize URL (remove trailing slash)
   const normalizeUrl = (urlStr: string): string => {
      return urlStr.replace(/\/$/, ''); // Remove trailing slash if exists
   };

   const rawSiteUrl = site?.href || `${url.protocol}//${url.host}`;
   const siteUrl = normalizeUrl(rawSiteUrl); // Normalize to prevent double slashes
   const currentDate = new Date().toISOString();

   // Function to escape XML special characters
   const escapeXml = (unsafe: string): string => {
      if (!unsafe) return '';
      return unsafe.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
   };

   try {
      // Fetch latest 20 published articles with category slugs
      const articles = await sql<any[]>`
         SELECT 
            a.id, a.title, a.slug, a.summary, a.thumbnail_url, a.published_at, a.created_at, a.updated_at,
            json_build_object('slug', c.slug) as categories
         FROM articles a
         LEFT JOIN categories c ON c.id = a.category_id
         WHERE a.status = 'published'
         ORDER BY a.published_at DESC
         LIMIT 20
      `;

      const items = (articles || [])
         .map((article: any) => {
            const categorySlug = article.categories?.slug || 'artikel';
            const articleUrl = `${siteUrl}/${categorySlug}/${article.id}/${article.slug}`;
            const pubDate = new Date(article.published_at || article.created_at).toUTCString();
            const description = article.summary || article.title || '';
            const imageTag = article.thumbnail_url ? `<enclosure url="${escapeXml(article.thumbnail_url)}" type="image/jpeg" />` : '';

            return `  <item>
    <title><![CDATA[${article.title || ''}]]></title>
    <link>${escapeXml(articleUrl)}</link>
    <guid isPermaLink="true">${escapeXml(articleUrl)}</guid>
    <description><![CDATA[${description}]]></description>
    <pubDate>${pubDate}</pubDate>
    ${imageTag}
  </item>`;
         })
         .join('\n');

      const rss = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:content="http://purl.org/rss/1.0/modules/content/">
  <channel>
    <title>EmitenHub - Berita Ekonomi &amp; Analisis Pasar</title>
    <link>${escapeXml(siteUrl)}</link>
    <description>Portal berita ekonomi, saham, dan analisis pasar terpercaya. Dapatkan insight terbaru tentang pasar modal Indonesia, analisis saham, dan berita ekonomi terkini.</description>
    <language>id-ID</language>
    <lastBuildDate>${currentDate}</lastBuildDate>
    <atom:link href="${escapeXml(siteUrl)}/rss.xml" rel="self" type="application/rss+xml" />
    <image>
      <url>${escapeXml(siteUrl)}/logo.png</url>
      <title>EmitenHub</title>
      <link>${escapeXml(siteUrl)}</link>
    </image>
${items}
  </channel>
</rss>`;

      return new Response(rss, {
         headers: {
            'Content-Type': 'application/xml; charset=utf-8',
            'Cache-Control': 'public, max-age=3600', // Cache for 1 hour
         },
      });
   } catch (error) {
      console.error('Error generating RSS feed:', error);
      return new Response('Error generating RSS feed', { status: 500 });
   }
};
