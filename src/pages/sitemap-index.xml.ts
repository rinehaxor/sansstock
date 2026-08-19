export const prerender = false;

import type { APIRoute } from 'astro';

export const GET: APIRoute = async ({ site, url }) => {
   const rawSiteUrl = site?.href || `${url.protocol}//${url.host}`;
   const siteUrl = rawSiteUrl.replace(/\/$/, '');
   const currentDate = new Date().toISOString();

   const sitemapIndex = `<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <sitemap>
    <loc>${siteUrl}/sitemap.xml</loc>
    <lastmod>${currentDate}</lastmod>
  </sitemap>
  <sitemap>
    <loc>${siteUrl}/news-sitemap.xml</loc>
    <lastmod>${currentDate}</lastmod>
  </sitemap>
  <sitemap>
    <loc>${siteUrl}/image-sitemap.xml</loc>
    <lastmod>${currentDate}</lastmod>
  </sitemap>
</sitemapindex>`;

   return new Response(sitemapIndex, {
      headers: {
         'Content-Type': 'application/xml; charset=utf-8',
         'Cache-Control': 'public, max-age=3600',
      },
   });
};
