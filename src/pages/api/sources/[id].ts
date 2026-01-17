export const prerender = false;

import type { APIRoute } from 'astro';
import sql from '../../../lib/db';
import { isAdmin, getAuthenticatedUser } from '../../../lib/auth';
import { csrfProtection } from '../../../lib/csrf';
import { apiRateLimit } from '../../../lib/ratelimit';
import { createErrorResponse, createSuccessResponse, ErrorMessages } from '../../../lib/error-handler';
import { sanitizeString } from '../../../lib/validation';

// PUT /api/sources/[id] - Update a source
export const PUT: APIRoute = async (context) => {
   const rateLimitError = apiRateLimit(context);
   if (rateLimitError) {
      return rateLimitError;
   }

   const csrfError = csrfProtection(context);
   if (csrfError) {
      return csrfError;
   }

   const admin = await isAdmin(context);
   if (!admin) {
      return createErrorResponse(ErrorMessages.FORBIDDEN, 403, 'PUT /api/sources/[id]');
   }

   try {
      const id = context.params.id;
      if (!id) {
         return createErrorResponse(ErrorMessages.MISSING_REQUIRED_FIELDS, 400, 'PUT /api/sources/[id]');
      }

      const body = await context.request.json();
      const { name, is_active } = body;

      if (!name || typeof name !== 'string' || name.trim().length === 0) {
         return createErrorResponse('Source name is required', 400, 'PUT /api/sources/[id]');
      }

      const sanitizedName = sanitizeString(name.trim());

      // Update source
      const result = await sql`
         UPDATE sources
         SET 
            name = ${sanitizedName},
            is_active = ${is_active !== undefined ? !!is_active : true},
            updated_at = NOW()
         WHERE id = ${parseInt(id)}
         RETURNING *
      `;

      if (result.length === 0) {
         return createErrorResponse(ErrorMessages.NOT_FOUND, 404, 'PUT /api/sources/[id]');
      }

      return createSuccessResponse(result[0]);
   } catch (error) {
      console.error('[PUT /api/sources/[id]] Error:', error);
      return createErrorResponse(error, 500, 'PUT /api/sources/[id]');
   }
};

// DELETE /api/sources/[id] - Delete a source (soft delete by setting is_active = false)
export const DELETE: APIRoute = async (context) => {
   const rateLimitError = apiRateLimit(context);
   if (rateLimitError) {
      return rateLimitError;
   }

   const csrfError = csrfProtection(context);
   if (csrfError) {
      return csrfError;
   }

   const admin = await isAdmin(context);
   if (!admin) {
      return createErrorResponse(ErrorMessages.FORBIDDEN, 403, 'DELETE /api/sources/[id]');
   }

   try {
      const id = context.params.id;
      if (!id) {
         return createErrorResponse(ErrorMessages.MISSING_REQUIRED_FIELDS, 400, 'DELETE /api/sources/[id]');
      }

      // Check for usage in articles before deleting (optional, but good practice)
      const usage = await sql`
         SELECT id FROM articles WHERE source_id = ${parseInt(id)} LIMIT 1
      `;

      if (usage.length > 0) {
         // Soft delete if in use
         await sql`
            UPDATE sources SET is_active = false, updated_at = NOW() WHERE id = ${parseInt(id)}
         `;
         return createSuccessResponse({ message: 'Source deactivated (in use by articles)' });
      }

      // Hard delete if not in use
      const result = await sql`
         DELETE FROM sources WHERE id = ${parseInt(id)} RETURNING id
      `;

      if (result.length === 0) {
         return createErrorResponse(ErrorMessages.NOT_FOUND, 404, 'DELETE /api/sources/[id]');
      }

      return createSuccessResponse({ message: 'Source deleted successfully' });
   } catch (error) {
      console.error('[DELETE /api/sources/[id]] Error:', error);
      return createErrorResponse(error, 500, 'DELETE /api/sources/[id]');
   }
};
