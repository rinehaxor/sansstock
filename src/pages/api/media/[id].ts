export const prerender = false;

import type { APIRoute } from 'astro';
import sql from '../../../lib/db';
import { isAdmin, getAuthenticatedUser } from '../../../lib/auth';
import { supabaseAdmin } from '../../../db/supabase';
import { csrfProtection } from '../../../lib/csrf';
import { apiRateLimit } from '../../../lib/ratelimit';
import { createErrorResponse, createSuccessResponse, createValidationErrorResponse, ErrorMessages } from '../../../lib/error-handler';
import { mediaMetadataSchema, safeValidateAndSanitize } from '../../../lib/validation';

function parseNumericId(id: string | undefined): number | null {
   if (!id) {
      return null;
   }

   const parsed = parseInt(id, 10);
   return !isNaN(parsed) && parsed.toString() === id ? parsed : null;
}

// PUT /api/media/[id] - Update media metadata (alt text, description)
export const PUT: APIRoute = async (context) => {
   const rateLimitError = apiRateLimit(context);
   if (rateLimitError) {
      return rateLimitError;
   }

   const csrfError = csrfProtection(context);
   if (csrfError) {
      return csrfError;
   }

   const user = await getAuthenticatedUser(context);
   if (!user) {
      return createErrorResponse(ErrorMessages.UNAUTHORIZED, 401, 'PUT /api/media/[id]');
   }

   const admin = await isAdmin(context);
   if (!admin) {
      return createErrorResponse(ErrorMessages.FORBIDDEN, 403, 'PUT /api/media/[id]');
   }

   try {
      const id = context.params.id;
      if (!id) {
         return createErrorResponse(ErrorMessages.MISSING_REQUIRED_FIELDS, 400, 'PUT /api/media/[id]');
      }

      const body = await context.request.json();
      const validationResult = safeValidateAndSanitize(mediaMetadataSchema, body);

      if (!validationResult.success) {
         return createValidationErrorResponse(validationResult.error.errors);
      }

      const { alt_text, description, file_path } = validationResult.data;
      const numericId = parseNumericId(id);
      const userId = user.id;

      let result;
      if (numericId !== null) {
         result = await sql`
            UPDATE media_metadata
            SET 
               alt_text = ${alt_text ?? null},
               description = ${description ?? null},
               updated_by = ${userId},
               updated_at = NOW()
            WHERE id = ${numericId}
            RETURNING *
         `;
      } else {
         const path = file_path || id;
         result = await sql`
            UPDATE media_metadata
            SET 
               alt_text = ${alt_text ?? null},
               description = ${description ?? null},
               updated_by = ${userId},
               updated_at = NOW()
            WHERE file_path = ${path}
            RETURNING *
         `;
      }

      const data = result[0];

      if (!data) {
         if (!file_path) {
            return createErrorResponse(ErrorMessages.NOT_FOUND, 404, 'PUT /api/media/[id] - missing file path');
         }

         const insertResult = await sql`
            INSERT INTO media_metadata (
               file_path,
               file_name,
               file_url,
               alt_text,
               description,
               created_by,
               updated_by
            ) VALUES (
               ${file_path},
               ${file_path.split('/').pop() || 'unknown'},
               '', -- URL might be populated by storage elsewhere
               ${alt_text ?? null},
               ${description ?? null},
               ${userId},
               ${userId}
            )
            RETURNING *
         `;

         return createSuccessResponse(insertResult[0]);
      }

      return createSuccessResponse(data);
   } catch (error) {
      console.error('[PUT /api/media/[id]] Error:', error);
      return createErrorResponse(error, 500, 'PUT /api/media/[id]');
   }
};

// DELETE /api/media/[id] - Delete media file and metadata
export const DELETE: APIRoute = async (context) => {
   const rateLimitError = apiRateLimit(context);
   if (rateLimitError) {
      return rateLimitError;
   }

   const csrfError = csrfProtection(context);
   if (csrfError) {
      return csrfError;
   }

   // Local Auth Check
   const user = await getAuthenticatedUser(context);
   if (!user) {
      return createErrorResponse(ErrorMessages.UNAUTHORIZED, 401, 'DELETE /api/media/[id]');
   }

   const admin = await isAdmin(context);
   if (!admin) {
      return createErrorResponse(ErrorMessages.FORBIDDEN, 403, 'DELETE /api/media/[id]');
   }

   // Use Admin client for Storage deletion (verified by isAdmin check above)
   const authenticatedClient = supabaseAdmin;

   try {
      const id = context.params.id;
      if (!id) {
         return createErrorResponse(ErrorMessages.MISSING_REQUIRED_FIELDS, 400, 'DELETE /api/media/[id]');
      }

      const numericId = parseNumericId(id);
      let filePath: string | null = null;

      if (numericId !== null) {
         const result = await sql`
            SELECT file_path FROM media_metadata WHERE id = ${numericId}
         `;
         if (result.length > 0) {
            filePath = result[0].file_path;
         }
      } else {
         filePath = id;
      }

      if (!filePath && id) {
         const result = await sql`
            SELECT file_path FROM media_metadata WHERE file_path = ${id}
         `;
         if (result.length > 0) {
            filePath = result[0].file_path;
         }
      }

      // 1. Delete from Storage (Supabase) if we have a path
      if (filePath && authenticatedClient) {
         const { error: storageError } = await authenticatedClient.storage.from('article-thumbnails').remove([filePath]);

         if (storageError) {
            console.error('Error deleting file from storage:', storageError);
         }
      }

      // 2. Delete from Database (PostgreSQL)
      let deleteResult;
      if (numericId !== null) {
         deleteResult = await sql`
            DELETE FROM media_metadata WHERE id = ${numericId}
            RETURNING id
         `;
      } else if (filePath) {
         deleteResult = await sql`
            DELETE FROM media_metadata WHERE file_path = ${filePath}
            RETURNING id
         `;
      } else {
         deleteResult = await sql`
            DELETE FROM media_metadata WHERE file_path = ${id}
            RETURNING id
         `;
      }

      return createSuccessResponse({ message: 'Media deleted successfully' });
   } catch (error) {
      console.error('[DELETE /api/media/[id]] Error:', error);
      return createErrorResponse(error, 500, 'DELETE /api/media/[id]');
   }
};
