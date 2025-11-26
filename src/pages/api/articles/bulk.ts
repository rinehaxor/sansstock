export const prerender = false;

import type { APIRoute } from 'astro';
import { supabase } from '../../../db/supabase';
import { isAdmin, getAuthenticatedSupabase } from '../../../lib/auth';
import { csrfProtection } from '../../../lib/csrf';
import { apiRateLimit } from '../../../lib/ratelimit';
import { createErrorResponse, createSuccessResponse, ErrorMessages } from '../../../lib/error-handler';

// POST /api/articles/bulk - Bulk actions (delete, update status)
export const POST: APIRoute = async (context) => {
   // Rate limiting
   const rateLimitError = apiRateLimit(context);
   if (rateLimitError) {
      return rateLimitError;
   }

   // CSRF Protection
   const csrfError = csrfProtection(context);
   if (csrfError) {
      return csrfError;
   }

   // Get authenticated Supabase client
   const authenticatedClient = await getAuthenticatedSupabase(context);
   if (!authenticatedClient) {
      return createErrorResponse(ErrorMessages.UNAUTHORIZED, 401, 'POST /api/articles/bulk');
   }

   // Check if user is admin
   const admin = await isAdmin(context);
   if (!admin) {
      return createErrorResponse(ErrorMessages.FORBIDDEN, 403, 'POST /api/articles/bulk');
   }

   try {
      const body = await context.request.json();
      const { action, articleIds } = body;

      if (!action || !Array.isArray(articleIds) || articleIds.length === 0) {
         return createErrorResponse(new Error('Action and articleIds are required'), 400, 'POST /api/articles/bulk');
      }

      const ids = articleIds.map((id: any) => parseInt(id.toString())).filter((id: number) => !isNaN(id));

      if (ids.length === 0) {
         return createErrorResponse(new Error('Invalid article IDs'), 400, 'POST /api/articles/bulk');
      }

      if (action === 'delete') {
         // Bulk delete
         const { error } = await authenticatedClient
            .from('articles')
            .delete()
            .in('id', ids);

         if (error) {
            return createErrorResponse(error, 500, 'POST /api/articles/bulk - delete');
         }

         return createSuccessResponse({ deleted: ids.length });
      } else if (action === 'publish') {
         // Bulk publish
         const { error } = await authenticatedClient
            .from('articles')
            .update({
               status: 'published',
               published_at: new Date().toISOString(),
            })
            .in('id', ids);

         if (error) {
            return createErrorResponse(error, 500, 'POST /api/articles/bulk - publish');
         }

         return createSuccessResponse({ updated: ids.length });
      } else if (action === 'unpublish') {
         // Bulk unpublish (set to draft)
         const { error } = await authenticatedClient
            .from('articles')
            .update({
               status: 'draft',
            })
            .in('id', ids);

         if (error) {
            return createErrorResponse(error, 500, 'POST /api/articles/bulk - unpublish');
         }

         return createSuccessResponse({ updated: ids.length });
      } else if (action === 'archive') {
         // Bulk archive
         const { error } = await authenticatedClient
            .from('articles')
            .update({
               status: 'archived',
            })
            .in('id', ids);

         if (error) {
            return createErrorResponse(error, 500, 'POST /api/articles/bulk - archive');
         }

         return createSuccessResponse({ updated: ids.length });
      } else {
         return createErrorResponse(new Error('Invalid action'), 400, 'POST /api/articles/bulk');
      }
   } catch (error) {
      return createErrorResponse(error, 500, 'POST /api/articles/bulk');
   }
};

