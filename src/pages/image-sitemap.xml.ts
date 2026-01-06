import type { APIRoute } from 'astro';
import { supabase } from '../db/supabase';

export const GET: APIRoute = async () => {
   // Fetch all published articles with images
   const { data: articles } = await supabase
      .from('articles')
      .select(
         `
      id,
      slug,
      title,
      thumbnail_url,
      published_at,
      updated_at,
      categories:category_id (
        slug
      )
    `
      )
      .eq('status', 'published')
      .not('thumbnail_url', 'is', null)
      .order('published_at', { ascending: false })
      .limit(1000);

   // Fetch media library images
   const { data: mediaImages } = await supabase.from('media').select('url, alt_text, description, created_at').order('created_at', { ascending: false }).limit(500);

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

   // Build image sitemap XML
   const imageEntries = [];

   // Add article thumbnails
   if (articles) {
      for (const article of articles) {
         if (article.thumbnail_url) {
            const articleUrl = `${siteUrl}/${article.categories?.slug || 'artikel'}/${article.id}/${article.slug}`;
            const imageUrl = article.thumbnail_url.startsWith('http') ? article.thumbnail_url : `${siteUrl}${article.thumbnail_url}`;

            imageEntries.push(`
  <url>
    <loc>${articleUrl}</loc>
    <image:image>
      <image:loc>${imageUrl}</image:loc>
      <image:title>${escapeXml(article.title)}</image:title>
      <image:caption>${escapeXml(article.title)}</image:caption>
    </image:image>
    <lastmod>${article.updated_at || article.published_at}</lastmod>
  </url>`);
         }
      }
   }

   // Add media library images
   if (mediaImages) {
      for (const media of mediaImages) {
         if (media.url) {
            const imageUrl = media.url.startsWith('http') ? media.url : `${siteUrl}${media.url}`;

            imageEntries.push(`
  <url>
    <loc>${siteUrl}/media</loc>
    <image:image>
      <image:loc>${imageUrl}</image:loc>
      ${media.alt_text ? `<image:title>${escapeXml(media.alt_text)}</image:title>` : ''}
      ${media.description ? `<image:caption>${escapeXml(media.description)}</image:caption>` : ''}
    </image:image>
    <lastmod>${media.created_at}</lastmod>
  </url>`);
         }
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
