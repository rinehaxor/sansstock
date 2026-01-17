export const prerender = false;

import type { APIRoute } from 'astro';
import { isAdmin } from '../../../lib/auth';
import { csrfProtection } from '../../../lib/csrf';
import sql from '../../../lib/db';

// POST /api/media/upload - Upload media to R2 via server (bypasses CORS issues)
export const POST: APIRoute = async (context) => {
   // CSRF Protection
   const csrfError = csrfProtection(context);
   if (csrfError) {
      return csrfError;
   }

   // Check if user is admin
   const admin = await isAdmin(context);
   if (!admin) {
      return new Response(JSON.stringify({ error: 'Unauthorized - Admin access required' }), {
         status: 401,
         headers: { 'Content-Type': 'application/json' },
      });
   }

   try {
      const formData = await context.request.formData();
      const file = formData.get('file') as File;
      const altText = (formData.get('alt_text') as string) || null;
      const description = (formData.get('description') as string) || null;

      if (!file) {
         return new Response(JSON.stringify({ error: 'No file provided' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json' },
         });
      }

      // Validate file type
      const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif'];
      if (!allowedTypes.includes(file.type)) {
         return new Response(JSON.stringify({ error: 'Invalid file type. Only images are allowed.' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json' },
         });
      }

      // Validate file size (max 10MB)
      const maxSize = 10 * 1024 * 1024;
      if (file.size > maxSize) {
         return new Response(JSON.stringify({ error: 'File size exceeds 10MB limit' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json' },
         });
      }

      // Generate unique filename
      const timestamp = Date.now();
      const randomString = Math.random().toString(36).substring(2, 15);
      const ext = file.name.split('.').pop() || 'jpg';
      const key = `uploads/${timestamp}-${randomString}.${ext}`;

      // Convert file to buffer
      const arrayBuffer = await file.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);

      // Dynamic import to keep r2.ts server-only
      const { uploadToR2 } = await import('../../../lib/r2');
      const publicUrl = await uploadToR2(buffer, key, file.type);

      // Save metadata to database (skip created_by/updated_by - UUID vs Integer type mismatch)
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
            ${key},
            ${file.name},
            ${publicUrl},
            ${file.size},
            ${altText},
            ${description},
            'r2'
         )
      `;

      console.log('[API] Media uploaded to R2:', publicUrl);

      return new Response(
         JSON.stringify({
            success: true,
            url: publicUrl,
            path: key,
            alt_text: altText,
            description: description,
         }),
         {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
         }
      );
   } catch (error) {
      console.error('[API] upload error:', error);
      return new Response(JSON.stringify({ error: error instanceof Error ? error.message : 'Internal server error' }), {
         status: 500,
         headers: { 'Content-Type': 'application/json' },
      });
   }
};
