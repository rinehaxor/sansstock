/**
 * IndexNow Submission Utility for Bing & Yandex
 *
 * Automatically submit URLs to search engines when content is updated
 * Supports: Bing, Yandex (via IndexNow protocol)
 */

// Helper function to normalize URL (remove trailing slash)
function normalizeUrl(url: string): string {
   return url.replace(/\/$/, ''); // Remove trailing slash if exists
}

const INDEX_NOW_API_KEY = import.meta.env.INDEX_NOW_API_KEY;
const RAW_SITE_URL = import.meta.env.SITE_URL || 'https://emitenhub.com';
const SITE_URL = normalizeUrl(RAW_SITE_URL); // Normalize to prevent double slashes

// IndexNow endpoint (can use Bing, Yandex, or api.indexnow.org)
const INDEX_NOW_ENDPOINT = 'https://api.indexnow.org/indexnow';

interface IndexNowResponse {
   success: boolean;
   error?: string;
   statusCode?: number;
}

/**
 * Submit single URL to IndexNow (Bing, Yandex, etc.)
 *
 * @param url - Full URL to submit (e.g., https://emitenhub.com/market/123/slug)
 * @returns Promise with submission result
 */
export async function submitToIndexNow(url: string): Promise<IndexNowResponse> {
   // Skip if API key not configured
   if (!INDEX_NOW_API_KEY) {
      console.warn('IndexNow submission skipped: API key not configured');
      return { success: false, error: 'API key not configured' };
   }

   try {
      const hostname = new URL(SITE_URL).hostname;

      const response = await fetch(INDEX_NOW_ENDPOINT, {
         method: 'POST',
         headers: {
            'Content-Type': 'application/json; charset=utf-8',
         },
         body: JSON.stringify({
            host: hostname,
            key: INDEX_NOW_API_KEY,
            keyLocation: `${SITE_URL}/${INDEX_NOW_API_KEY}.txt`,
            urlList: [url],
         }),
      });

      // IndexNow returns 200 for success, 202 for accepted
      if (response.ok || response.status === 202) {
         console.log('IndexNow submission successful:', url);
         return { success: true, statusCode: response.status };
      }

      // Handle errors
      const errorText = await response.text().catch(() => 'Unknown error');
      console.error('IndexNow submission failed:', response.status, errorText);

      return {
         success: false,
         error: `HTTP ${response.status}: ${errorText}`,
         statusCode: response.status,
      };
   } catch (error) {
      console.error('Error submitting to IndexNow:', error);
      return {
         success: false,
         error: error instanceof Error ? error.message : 'Unknown error',
      };
   }
}

/**
 * Submit article URL by constructing from article details
 *
 * @param categorySlug - Category slug (e.g., 'market', 'saham')
 * @param articleId - Article ID
 * @param articleSlug - Article slug
 */
export async function submitArticleToIndexNow(categorySlug: string, articleId: number, articleSlug: string): Promise<IndexNowResponse> {
   const articleUrl = `${SITE_URL}/${categorySlug}/${articleId}/${articleSlug}`;
   return submitToIndexNow(articleUrl);
}

/**
 * Submit multiple URLs at once
 * IndexNow supports up to 10,000 URLs per request
 *
 * @param urls - Array of full URLs to submit
 */
export async function submitMultipleUrlsToIndexNow(urls: string[]): Promise<IndexNowResponse> {
   if (!INDEX_NOW_API_KEY) {
      console.warn('IndexNow submission skipped: API key not configured');
      return { success: false, error: 'API key not configured' };
   }

   // Limit to 10,000 URLs as per IndexNow spec
   const urlsToSubmit = urls.slice(0, 10000);

   try {
      const hostname = new URL(SITE_URL).hostname;

      const response = await fetch(INDEX_NOW_ENDPOINT, {
         method: 'POST',
         headers: {
            'Content-Type': 'application/json; charset=utf-8',
         },
         body: JSON.stringify({
            host: hostname,
            key: INDEX_NOW_API_KEY,
            keyLocation: `${SITE_URL}/${INDEX_NOW_API_KEY}.txt`,
            urlList: urlsToSubmit,
         }),
      });

      if (response.ok || response.status === 202) {
         console.log(`IndexNow: Submitted ${urlsToSubmit.length} URLs successfully`);
         return { success: true, statusCode: response.status };
      }

      const errorText = await response.text().catch(() => 'Unknown error');
      console.error('IndexNow submission failed:', response.status, errorText);

      return {
         success: false,
         error: `HTTP ${response.status}: ${errorText}`,
         statusCode: response.status,
      };
   } catch (error) {
      console.error('Error submitting to IndexNow:', error);
      return {
         success: false,
         error: error instanceof Error ? error.message : 'Unknown error',
      };
   }
}
