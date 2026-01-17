export const prerender = false;

import type { APIRoute } from 'astro';
import { isAdmin, getAuthenticatedUser } from '../../../lib/auth';
import { csrfProtection } from '../../../lib/csrf';
import sql from '../../../lib/db';

// POST /api/media/confirm-upload - Save metadata after successful R2 upload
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
      const { key, publicUrl, filename, fileSize, contentType, altText, description } = body;

      if (!key || !publicUrl) {
         return new Response(JSON.stringify({ error: 'Missing key or publicUrl' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json' },
         });
      }

      // Get user for created_by
      const user = await getAuthenticatedUser(context);

      // Save metadata to database
      await sql`
         INSERT INTO media_metadata (
            file_path,
            file_name,
            file_url,
            file_size,
            alt_text,
            description,
            storage_type,
            created_by,
            updated_by
         ) VALUES (
            ${key},
            ${filename || key.split('/').pop()},
            ${publicUrl},
            ${fileSize || 0},
            ${altText || null},
            ${description || null},
            'r2',
            ${user?.id || null},
            ${user?.id || null}
         )
      `;

      console.log('[API] Media metadata saved:', key);

      return new Response(
         JSON.stringify({
            success: true,
            url: publicUrl,
            path: key,
         }),
         {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
         }
      );
   } catch (error) {
      console.error('[API] confirm-upload error:', error);
      return new Response(JSON.stringify({ error: error instanceof Error ? error.message : 'Internal server error' }), {
         status: 500,
         headers: { 'Content-Type': 'application/json' },
      });
   }
};
