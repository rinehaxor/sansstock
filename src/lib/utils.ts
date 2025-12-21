import { type ClassValue, clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { supabase } from '../db/supabase';

export function cn(...inputs: ClassValue[]) {
   return twMerge(clsx(inputs));
}

/**
 * Batch fetch alt text untuk multiple thumbnail URLs
 * Mengoptimasi N+1 query problem dengan single batch query
 */
export async function batchGetAltText(thumbnailUrls: (string | null)[]): Promise<Map<string, string | null>> {
   // Filter out null/empty URLs
   const validUrls = thumbnailUrls.filter((url): url is string => url !== null && url !== '');

   if (validUrls.length === 0) {
      return new Map();
   }

   try {
      // Batch query untuk semua URLs sekaligus
      const { data: mediaMetadata } = await supabase.from('media_metadata').select('file_url, alt_text').in('file_url', validUrls);

      // Create a map for quick lookup
      const altTextMap = new Map<string, string | null>();

      if (mediaMetadata) {
         mediaMetadata.forEach((meta: any) => {
            altTextMap.set(meta.file_url, meta.alt_text || null);
         });
      }

      // Add null entries for URLs that don't have metadata
      validUrls.forEach((url) => {
         if (!altTextMap.has(url)) {
            altTextMap.set(url, null);
         }
      });

      return altTextMap;
   } catch (error) {
      console.error('Error batch fetching alt text:', error);
      // Return empty map on error
      return new Map();
   }
}

/**
 * Helper function untuk mendapatkan site URL
 * Prioritas:
 * 1. Environment variable SITE_URL (jika ada)
 * 2. Astro.site?.href (dari config)
 * 3. Fallback ke request URL (untuk development)
 */
export function getSiteUrl(site?: URL | string, requestUrl?: URL | string): string {
   // 1. Cek environment variable
   if (import.meta.env.SITE_URL) {
      return import.meta.env.SITE_URL;
   }

   // 2. Cek dari Astro site config
   if (site) {
      const siteUrl = typeof site === 'string' ? site : site.href;
      if (siteUrl) return siteUrl;
   }

   // 3. Fallback ke request URL (untuk development)
   if (requestUrl) {
      const requestUrlString = typeof requestUrl === 'string' ? requestUrl : requestUrl.href;
      return requestUrlString;
   }

   // 4. Fallback terakhir (untuk development)
   return 'http://localhost:4321';
}

/**
 * Convert Supabase image URL ke Astro optimized _image endpoint
 * @param imageUrl - Original image URL (Supabase storage URL)
 * @param width - Target width (default: 192 for thumbnails, 800 for featured)
 * @param height - Target height (optional)
 * @param quality - Image quality 1-100 (default: 60 for thumbnails, 75 for hero)
 * @returns Optimized image URL via _image endpoint
 */
export function getOptimizedImageUrl(
   imageUrl: string | null | undefined,
   width: number = 192,
   height?: number,
   quality: number = 60 // Lower default quality to save egress
): string | null {
   if (!imageUrl) return null;

   // Reject base64 data URIs - they're too large and cause 431 errors
   if (imageUrl.startsWith('data:image')) {
      // Return base64 as-is (don't optimize, it will cause 431 error)
      return imageUrl;
   }

   // Jika sudah melalui _image endpoint, return as-is
   if (imageUrl.startsWith('/_image?')) {
      return imageUrl;
   }

   // Jika sudah relative URL, return as-is (local assets)
   if (imageUrl.startsWith('/')) {
      return imageUrl;
   }

   // Hanya optimize images dari Supabase storage
   // External images (Unsplash, dll) di-serve langsung untuk avoid 403 errors
   try {
      const url = new URL(imageUrl);
      const isSupabase = url.hostname.includes('supabase.co') || url.hostname.includes('supabase.storage');

      if (!isSupabase) {
         // Return original URL untuk external images (tidak di-optimize)
         return imageUrl;
      }
   } catch {
      // Invalid URL, return as-is
      return imageUrl;
   }

   // Convert Supabase URL ke _image endpoint
   // Encode URL dengan benar untuk menghindari 403 error
   const params = new URLSearchParams();
   params.set('href', encodeURI(imageUrl));
   params.set('w', String(width));
   if (height) {
      params.set('h', String(height));
   }
   // Clamp quality between 1-100
   const clampedQuality = Math.max(1, Math.min(100, quality));
   params.set('q', String(clampedQuality));
   params.set('f', 'webp');

   return `/_image?${params.toString()}`;
}

/**
 * Truncate text to a specific character length
 * @param text - Text to truncate
 * @param maxLength - Maximum character length (default: 150)
 * @returns Truncated text with ellipsis if needed
 */
export function truncateText(text: string | null | undefined, maxLength: number = 150): string {
   if (!text) return 'Tidak ada ringkasan tersedia...';

   if (text.length <= maxLength) {
      return text;
   }

   // Potong di karakter maxLength dan tambahkan ellipsis
   return text.substring(0, maxLength).trim() + '...';
}
