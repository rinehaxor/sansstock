export const prerender = false;

import type { APIRoute } from 'astro';
import { isAdmin } from '../../../lib/auth';
import { csrfProtection } from '../../../lib/csrf';

// POST /api/media/get-upload-url - Generate pre-signed URL for R2 upload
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
      const body = await context.request.json();
      const { filename, contentType, altText, description } = body;

      if (!filename || !contentType) {
         return new Response(JSON.stringify({ error: 'Missing filename or contentType' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json' },
         });
      }

      // Validate content type
      const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif'];
      if (!allowedTypes.includes(contentType)) {
         return new Response(JSON.stringify({ error: 'Invalid file type. Only images are allowed.' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json' },
         });
      }

      // Generate unique key
      const timestamp = Date.now();
      const randomString = Math.random().toString(36).substring(2, 15);
      const ext = filename.split('.').pop() || 'jpg';
      const key = `uploads/${timestamp}-${randomString}.${ext}`;

      // Dynamic import to avoid bundling in browser
      const { getPresignedUploadUrl } = await import('../../../lib/r2');
      const { uploadUrl, publicUrl } = await getPresignedUploadUrl(key, contentType);

      return new Response(
         JSON.stringify({
            success: true,
            uploadUrl,
            key,
            publicUrl,
            altText: altText || null,
            description: description || null,
         }),
         {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
         }
      );
   } catch (error) {
      console.error('[API] get-upload-url error:', error);
      return new Response(JSON.stringify({ error: error instanceof Error ? error.message : 'Internal server error' }), {
         status: 500,
         headers: { 'Content-Type': 'application/json' },
      });
   }
};
