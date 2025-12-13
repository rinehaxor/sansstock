export const prerender = false;

import type { APIRoute } from 'astro';
import { getAuthenticatedSupabase, isAdmin } from '../../../lib/auth';
import { apiRateLimit } from '../../../lib/ratelimit';
import { createErrorResponse } from '../../../lib/error-handler';

// GET /api/media - Get all uploaded images from storage
export const GET: APIRoute = async (context) => {
   const rateLimitError = apiRateLimit(context);
   if (rateLimitError) {
      return rateLimitError;
   }

   // Get authenticated Supabase client
   const authenticatedClient = await getAuthenticatedSupabase(context);
   if (!authenticatedClient) {
      return createErrorResponse('UNAUTHORIZED', 401, 'GET /api/media');
   }

   // Check if user is admin
   const admin = await isAdmin(context);
   if (!admin) {
      return createErrorResponse('FORBIDDEN', 403, 'GET /api/media');
   }

   try {
      const searchParams = context.url.searchParams;
      const search = searchParams.get('search') || '';
      const limit = parseInt(searchParams.get('limit') || '50');
      const offset = parseInt(searchParams.get('offset') || '0');

      // List all files in the thumbnails folder (get all, then filter/paginate)
      const { data: files, error } = await authenticatedClient.storage.from('article-thumbnails').list('thumbnails', {
         limit: 1000, // Get all files (Supabase default limit)
         offset: 0,
         sortBy: { column: 'created_at', order: 'desc' },
      });

      if (error) {
         return createErrorResponse(error, 500, 'GET /api/media - list storage');
      }

      // Filter out folders
      const allFiles = (files || []).filter((file) => !file.name.endsWith('/'));

      // Get metadata from database first (for search by alt_text and description)
      const allFilePaths = allFiles.map((file) => `thumbnails/${file.name}`);

      const { data: metadataRecords } = await authenticatedClient.from('media_metadata').select('*').in('file_path', allFilePaths);

      // Create a map of file_path -> metadata for quick lookup
      const metadataMap = new Map((metadataRecords || []).map((meta) => [meta.file_path, meta]));

      // Filter by search term if provided (search in name, alt_text, and description)
      let filteredFiles = allFiles;
      if (search) {
         const searchLower = search.toLowerCase();
         filteredFiles = allFiles.filter((file) => {
            const filePath = `thumbnails/${file.name}`;
            const metadata = metadataMap.get(filePath);

            // Search in file name
            const nameMatch = file.name.toLowerCase().includes(searchLower);

            // Search in alt_text
            const altTextMatch = metadata?.alt_text?.toLowerCase().includes(searchLower);

            // Search in description
            const descMatch = metadata?.description?.toLowerCase().includes(searchLower);

            return nameMatch || altTextMatch || descMatch;
         });
      }

      // Apply pagination
      const paginatedFiles = filteredFiles.slice(offset, offset + limit);

      // Get public URLs for all files and merge with metadata
      const mediaItems = await Promise.all(
         paginatedFiles.map(async (file) => {
            // All files in thumbnails folder, path is "thumbnails/filename"
            const filePath = `thumbnails/${file.name}`;

            const { data: urlData } = authenticatedClient.storage.from('article-thumbnails').getPublicUrl(filePath);

            const metadata = metadataMap.get(filePath);

            return {
               id: metadata?.id || file.id || filePath,
               name: file.name,
               url: urlData.publicUrl,
               size: file.metadata?.size || metadata?.file_size || 0,
               alt_text: metadata?.alt_text || null,
               description: metadata?.description || null,
               created_at: metadata?.created_at || file.created_at || file.updated_at || new Date().toISOString(),
               updated_at: metadata?.updated_at || file.updated_at || file.created_at || new Date().toISOString(),
               file_path: filePath,
            };
         })
      );

      // Sort by created_at descending
      mediaItems.sort((a, b) => {
         const dateA = new Date(a.created_at).getTime();
         const dateB = new Date(b.created_at).getTime();
         return dateB - dateA;
      });

      return new Response(
         JSON.stringify({
            data: mediaItems,
            total: filteredFiles.length, // Total after search filter
            limit,
            offset,
         }),
         {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
         }
      );
   } catch (error) {
      return createErrorResponse(error, 500, 'GET /api/media');
   }
};
