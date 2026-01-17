import sql from '../lib/db';

/**
 * Batch fetch alt text untuk multiple thumbnail URLs
 * Mengoptimasi N+1 query problem dengan single batch query
 * HANYA UNTUK SERVER-SIDE
 */
export async function batchGetAltText(thumbnailUrls: (string | null)[]): Promise<Map<string, string | null>> {
   // Filter out null/empty URLs
   const validUrls = thumbnailUrls.filter((url): url is string => url !== null && url !== '');

   if (validUrls.length === 0) {
      return new Map();
   }

   try {
      // Batch query untuk semua URLs sekaligus
      const mediaMetadata = await sql`
         SELECT file_url, alt_text 
         FROM media_metadata 
         WHERE file_url = ANY(${validUrls})
      `;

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
