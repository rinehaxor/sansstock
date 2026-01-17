export const prerender = false;

import type { APIRoute } from 'astro';
import { isAdmin } from '../../../lib/auth';
import { apiRateLimit } from '../../../lib/ratelimit';
// Dynamic import to prevent browser bundling
// import { uploadToR2 } from '../../../lib/r2';
import { supabaseAdmin } from '../../../db/supabase';
import sql from '../../../lib/db';

// POST /api/media/upload-r2 - Upload image to R2 (with Supabase fallback)
export const POST: APIRoute = async (context) => {
   // Rate limiting
   const rateLimitError = apiRateLimit(context);
   if (rateLimitError) {
      return rateLimitError;
   }

   // Check if user is admin
   const admin = await isAdmin(context);
   if (!admin) {
      return new Response(JSON.stringify({ error: 'Forbidden - Admin access required' }), {
         status: 403,
         headers: { 'Content-Type': 'application/json' },
      });
   }

   try {
      const formData = await context.request.formData();
      const file = formData.get('file') as File | null;
      const altText = formData.get('alt_text') as string | null;
      const description = formData.get('description') as string | null;

      if (!file) {
         return new Response(JSON.stringify({ error: 'No file provided' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json' },
         });
      }

      // Validate file type
      if (!file.type.startsWith('image/')) {
         return new Response(JSON.stringify({ error: 'File must be an image' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json' },
         });
      }

      // Validate file size (max 5MB)
      const maxSize = 5 * 1024 * 1024; // 5MB
      if (file.size > maxSize) {
         return new Response(JSON.stringify({ error: 'File size must be less than 5MB' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json' },
         });
      }

      // Generate unique filename
      const timestamp = Date.now();
      const randomString = Math.random().toString(36).substring(2, 8);
      const fileExtension = file.name.split('.').pop() || 'jpg';
      const fileName = `${timestamp}-${randomString}.${fileExtension}`;
      const filePath = `thumbnails/${fileName}`;

      // Convert file to buffer
      const arrayBuffer = await file.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);

      let publicUrl: string;
      let storageType: 'r2' | 'supabase' = 'r2';

      try {
         // Try to upload to R2 first (dynamic import to prevent browser bundling)
         const { uploadToR2 } = await import('../../../lib/r2');
         publicUrl = await uploadToR2(buffer, filePath, file.type);
         console.log('[UPLOAD] Successfully uploaded to R2:', publicUrl);
      } catch (r2Error) {
         console.error('[UPLOAD] R2 upload failed, falling back to Supabase:', r2Error);

         // Fallback to Supabase Storage
         if (!supabaseAdmin) {
            return new Response(JSON.stringify({ error: 'R2 upload failed and Supabase not available' }), {
               status: 500,
               headers: { 'Content-Type': 'application/json' },
            });
         }

         const { data: supabaseData, error: supabaseError } = await supabaseAdmin.storage.from('article-thumbnails').upload(filePath, buffer, {
            contentType: file.type,
            upsert: false,
         });

         if (supabaseError) {
            console.error('[UPLOAD] Supabase upload also failed:', supabaseError);
            return new Response(JSON.stringify({ error: 'Failed to upload to both R2 and Supabase' }), {
               status: 500,
               headers: { 'Content-Type': 'application/json' },
            });
         }

         const { data: urlData } = supabaseAdmin.storage.from('article-thumbnails').getPublicUrl(filePath);
         publicUrl = urlData.publicUrl;
         storageType = 'supabase';
         console.log('[UPLOAD] Successfully uploaded to Supabase Storage:', publicUrl);
      }

      // Save metadata to PostgreSQL
      try {
         await sql`
            INSERT INTO media_metadata (
               file_path, 
               file_name, 
               file_url, 
               file_size,
               alt_text, 
               description,
               storage_type
            ) VALUES (
               ${filePath},
               ${fileName},
               ${publicUrl},
               ${file.size},
               ${altText || null},
               ${description || null},
               ${storageType}
            )
         `;
      } catch (dbError) {
         console.error('[UPLOAD] Failed to save metadata to database:', dbError);
         // Continue anyway, file is already uploaded
      }

      return new Response(
         JSON.stringify({
            success: true,
            url: publicUrl,
            file_path: filePath,
            file_name: fileName,
            storage_type: storageType,
         }),
         {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
         }
      );
   } catch (error) {
      console.error('[UPLOAD] Error:', error);
      return new Response(JSON.stringify({ error: error instanceof Error ? error.message : 'Internal server error' }), {
         status: 500,
         headers: { 'Content-Type': 'application/json' },
      });
   }
};
