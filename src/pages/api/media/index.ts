export const prerender = false;

import type { APIRoute } from 'astro';
import sql from '../../../lib/db';
import { isAdmin } from '../../../lib/auth';
import { apiRateLimit } from '../../../lib/ratelimit';
import { createErrorResponse } from '../../../lib/error-handler';
import { S3Client, ListObjectsV2Command } from '@aws-sdk/client-s3';

// Initialize R2 client
const R2 = new S3Client({
   region: 'auto',
   endpoint: `https://${import.meta.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
   credentials: {
      accessKeyId: import.meta.env.R2_ACCESS_KEY_ID,
      secretAccessKey: import.meta.env.R2_SECRET_ACCESS_KEY,
   },
});

// GET /api/media - Get all uploaded images from R2 storage
export const GET: APIRoute = async (context) => {
   const rateLimitError = apiRateLimit(context);
   if (rateLimitError) {
      return rateLimitError;
   }

   // Check if user is admin (local auth)
   const admin = await isAdmin(context);
   if (!admin) {
      return createErrorResponse('FORBIDDEN', 403, 'GET /api/media');
   }

   try {
      const searchParams = context.url.searchParams;
      const search = searchParams.get('search') || '';
      const limit = parseInt(searchParams.get('limit') || '50');
      const offset = parseInt(searchParams.get('offset') || '0');

      // 1. List files from R2
      const listCommand = new ListObjectsV2Command({
         Bucket: import.meta.env.R2_BUCKET_NAME,
         Prefix: 'uploads/',
         MaxKeys: 1000,
      });

      const r2Response = await R2.send(listCommand);
      const allFiles = (r2Response.Contents || []).filter((file) => file.Key && !file.Key.endsWith('/'));

      // Get all file paths for metadata lookup
      const allFilePaths = allFiles.map((file) => file.Key!);

      // 2. Fetch metadata from PostgreSQL
      let metadataRecords = [];
      if (allFilePaths.length > 0) {
         metadataRecords = await sql`
            SELECT * FROM media_metadata 
            WHERE file_path = ANY(${allFilePaths})
         `;
      }

      const metadataMap = new Map((metadataRecords || []).map((meta: any) => [meta.file_path, meta]));

      // 3. Filter by search term
      let filteredFiles = allFiles;
      if (search) {
         const searchLower = search.toLowerCase();
         filteredFiles = allFiles.filter((file) => {
            const filePath = file.Key!;
            const metadata = metadataMap.get(filePath);

            const nameMatch = file.Key!.toLowerCase().includes(searchLower);
            const altTextMatch = metadata?.alt_text?.toLowerCase().includes(searchLower);
            const descMatch = metadata?.description?.toLowerCase().includes(searchLower);

            return nameMatch || altTextMatch || descMatch;
         });
      }

      // 4. Pagination
      const paginatedFiles = filteredFiles.slice(offset, offset + limit);

      // 5. Build public URLs and return
      const publicUrl = import.meta.env.R2_PUBLIC_URL;
      const mediaItems = paginatedFiles.map((file) => {
         const filePath = file.Key!;
         const metadata = metadataMap.get(filePath);

         // Extract filename from path
         const fileName = filePath.split('/').pop() || filePath;

         return {
            id: metadata?.id || filePath,
            name: fileName,
            url: `${publicUrl}/${filePath}`,
            size: file.Size || metadata?.file_size || 0,
            alt_text: metadata?.alt_text || null,
            description: metadata?.description || null,
            created_at: metadata?.created_at || file.LastModified?.toISOString() || new Date().toISOString(),
            updated_at: metadata?.updated_at || file.LastModified?.toISOString() || new Date().toISOString(),
            file_path: filePath,
         };
      });

      // Sort by created date descending
      mediaItems.sort((a, b) => {
         const dateA = new Date(a.created_at).getTime();
         const dateB = new Date(b.created_at).getTime();
         return dateB - dateA;
      });

      return new Response(
         JSON.stringify({
            data: mediaItems,
            total: filteredFiles.length,
            limit,
            offset,
         }),
         {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
         },
      );
   } catch (error) {
      console.error('[GET /api/media] Error:', error);
      return createErrorResponse(error, 500, 'GET /api/media');
   }
};
