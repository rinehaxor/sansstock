export const prerender = false;

import type { APIRoute } from 'astro';
import { supabase } from '../db/supabase';

export const GET: APIRoute = async ({ site, url }) => {
   // Helper function to normalize URL (remove trailing slash)
   const normalizeUrl = (urlStr: string): string => {
      return urlStr.replace(/\/$/, ''); // Remove trailing slash if exists
   };

   // Use site URL from Astro config, fallback to current origin
   const rawSiteUrl = site?.href || `${url.protocol}//${url.host}`;
   const siteUrl = normalizeUrl(rawSiteUrl); // Normalize to prevent double slashes

   // Function to escape XML special characters
   const escapeXml = (unsafe: string): string => {
      if (!unsafe) return '';
      return unsafe.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
   };

   try {
      // Fetch articles from last 2 days (Google News requirement)
      const twoDaysAgo = new Date();
      twoDaysAgo.setDate(twoDaysAgo.getDate() - 2);
      const twoDaysAgoISO = twoDaysAgo.toISOString();

      const { data: articles, error: articlesError } = await supabase
         .from('articles')
         .select('id, slug, title, published_at, updated_at, categories:category_id(slug)')
         .eq('status', 'published')
         .gte('published_at', twoDaysAgoISO)
         .order('published_at', { ascending: false });

      if (articlesError) {
         console.error('Error fetching articles for news sitemap:', articlesError);
         return new Response('Error generating news sitemap', { status: 500 });
      }

      // Build Google News Sitemap XML
      const urls: string[] = [];

      if (articles && articles.length > 0) {
         articles.forEach((article: any) => {
            const publicationDate = article.published_at || article.updated_at;

            // Google News requires ISO 8601 format (YYYY-MM-DDTHH:MM:SSZ)
            const formattedDate = new Date(publicationDate).toISOString();

            const categorySlug = article.categories?.slug || 'artikel';

            urls.push(`  <url>
    <loc>${escapeXml(siteUrl)}/${escapeXml(categorySlug)}/${article.id}/${escapeXml(article.slug)}</loc>
    <news:news>
      <news:publication>
        <news:name>EmitenHub</news:name>
        <news:language>id</news:language>
      </news:publication>
      <news:publication_date>${formattedDate}</news:publication_date>
      <news:title>${escapeXml(article.title)}</news:title>
    </news:news>
  </url>`);
         });
      }

      const newsSitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">
${urls.join('\n')}
</urlset>`;

      return new Response(newsSitemap, {
         headers: {
            'Content-Type': 'application/xml; charset=utf-8',
            'Cache-Control': 'public, max-age=600', // Cache for 10 minutes (news changes frequently)
         },
      });
   } catch (error) {
      console.error('Error generating news sitemap:', error);
      return new Response('Error generating news sitemap', { status: 500 });
   }
};
