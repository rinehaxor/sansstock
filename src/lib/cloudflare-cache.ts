/**
 * Cloudflare Cache Purge Utility
 *
 * This module provides functions to purge Cloudflare cache when articles are updated.
 * Requires CLOUDFLARE_ZONE_ID and CLOUDFLARE_API_TOKEN environment variables.
 */

const CLOUDFLARE_ZONE_ID = import.meta.env.CLOUDFLARE_ZONE_ID;
const CLOUDFLARE_API_TOKEN = import.meta.env.CLOUDFLARE_API_TOKEN;
const SITE_URL = import.meta.env.SITE_URL || 'https://emitenhub.com';

interface PurgeResponse {
   success: boolean;
   errors: Array<{ code: number; message: string }>;
   messages: string[];
   result: {
      id: string;
   };
}

/**
 * Purge specific article URL from Cloudflare cache
 *
 * @param articleUrl - Full URL of the article to purge
 * @returns Promise with purge result
 */
export async function purgeArticleUrl(articleUrl: string): Promise<{ success: boolean; error?: string }> {
   // Skip if Cloudflare credentials not configured
   if (!CLOUDFLARE_ZONE_ID || !CLOUDFLARE_API_TOKEN) {
      console.warn('Cloudflare cache purge skipped: credentials not configured');
      return { success: false, error: 'Cloudflare credentials not configured' };
   }

   try {
      const response = await fetch(`https://api.cloudflare.com/client/v4/zones/${CLOUDFLARE_ZONE_ID}/purge_cache`, {
         method: 'POST',
         headers: {
            Authorization: `Bearer ${CLOUDFLARE_API_TOKEN}`,
            'Content-Type': 'application/json',
         },
         body: JSON.stringify({
            files: [articleUrl],
         }),
      });

      const data = (await response.json()) as PurgeResponse;

      if (!response.ok || !data.success) {
         console.error('Cloudflare cache purge failed:', data.errors);
         return {
            success: false,
            error: data.errors?.[0]?.message || 'Unknown error',
         };
      }

      console.log('Cloudflare cache purged successfully for:', articleUrl);
      return { success: true };
   } catch (error) {
      console.error('Error purging Cloudflare cache:', error);
      return {
         success: false,
         error: error instanceof Error ? error.message : 'Unknown error',
      };
   }
}

/**
 * Purge article cache by article details
 * Constructs the article URL and purges it
 *
 * @param categorySlug - Article category slug (e.g., 'market', 'saham')
 * @param articleId - Article ID
 * @param articleSlug - Article slug
 */
export async function purgeArticleCache(categorySlug: string, articleId: number, articleSlug: string): Promise<{ success: boolean; error?: string }> {
   const articleUrl = `${SITE_URL}/${categorySlug}/${articleId}/${articleSlug}`;
   return purgeArticleUrl(articleUrl);
}

/**
 * Purge multiple URLs at once
 * Useful for purging related pages (e.g., category page, homepage)
 *
 * @param urls - Array of URLs to purge
 */
export async function purgeMultipleUrls(urls: string[]): Promise<{ success: boolean; error?: string }> {
   if (!CLOUDFLARE_ZONE_ID || !CLOUDFLARE_API_TOKEN) {
      console.warn('Cloudflare cache purge skipped: credentials not configured');
      return { success: false, error: 'Cloudflare credentials not configured' };
   }

   // Cloudflare allows max 30 URLs per request
   const urlBatches = [];
   for (let i = 0; i < urls.length; i += 30) {
      urlBatches.push(urls.slice(i, i + 30));
   }

   try {
      for (const batch of urlBatches) {
         const response = await fetch(`https://api.cloudflare.com/client/v4/zones/${CLOUDFLARE_ZONE_ID}/purge_cache`, {
            method: 'POST',
            headers: {
               Authorization: `Bearer ${CLOUDFLARE_API_TOKEN}`,
               'Content-Type': 'application/json',
            },
            body: JSON.stringify({
               files: batch,
            }),
         });

         const data = (await response.json()) as PurgeResponse;

         if (!response.ok || !data.success) {
            console.error('Cloudflare cache purge failed:', data.errors);
            return {
               success: false,
               error: data.errors?.[0]?.message || 'Unknown error',
            };
         }
      }

      console.log(`Cloudflare cache purged successfully for ${urls.length} URLs`);
      return { success: true };
   } catch (error) {
      console.error('Error purging Cloudflare cache:', error);
      return {
         success: false,
         error: error instanceof Error ? error.message : 'Unknown error',
      };
   }
}

/**
 * Purge entire cache for the zone (use with caution!)
 * This will purge ALL cached content
 */
export async function purgeAllCache(): Promise<{ success: boolean; error?: string }> {
   if (!CLOUDFLARE_ZONE_ID || !CLOUDFLARE_API_TOKEN) {
      console.warn('Cloudflare cache purge skipped: credentials not configured');
      return { success: false, error: 'Cloudflare credentials not configured' };
   }

   try {
      const response = await fetch(`https://api.cloudflare.com/client/v4/zones/${CLOUDFLARE_ZONE_ID}/purge_cache`, {
         method: 'POST',
         headers: {
            Authorization: `Bearer ${CLOUDFLARE_API_TOKEN}`,
            'Content-Type': 'application/json',
         },
         body: JSON.stringify({
            purge_everything: true,
         }),
      });

      const data = (await response.json()) as PurgeResponse;

      if (!response.ok || !data.success) {
         console.error('Cloudflare cache purge failed:', data.errors);
         return {
            success: false,
            error: data.errors?.[0]?.message || 'Unknown error',
         };
      }

      console.log('All Cloudflare cache purged successfully');
      return { success: true };
   } catch (error) {
      console.error('Error purging Cloudflare cache:', error);
      return {
         success: false,
         error: error instanceof Error ? error.message : 'Unknown error',
      };
   }
}
