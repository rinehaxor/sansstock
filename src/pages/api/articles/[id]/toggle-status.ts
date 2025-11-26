export const prerender = false;

import type { APIRoute } from 'astro';
import { supabase } from '../../../../db/supabase';
import { isAdmin, getAuthenticatedSupabase } from '../../../../lib/auth';
import { csrfProtection } from '../../../../lib/csrf';
import { apiRateLimit } from '../../../../lib/ratelimit';
import { createErrorResponse, createSuccessResponse, ErrorMessages } from '../../../../lib/error-handler';

// POST /api/articles/[id]/toggle-status - Quick action: toggle publish/unpublish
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
      return createErrorResponse(ErrorMessages.UNAUTHORIZED, 401, 'POST /api/articles/[id]/toggle-status');
   }

   // Check if user is admin
   const admin = await isAdmin(context);
   if (!admin) {
      return createErrorResponse(ErrorMessages.FORBIDDEN, 403, 'POST /api/articles/[id]/toggle-status');
   }

   try {
      const id = context.params.id;
      if (!id) {
         return createErrorResponse(new Error('Article ID is required'), 400, 'POST /api/articles/[id]/toggle-status');
      }

      const articleId = parseInt(id);
      if (isNaN(articleId)) {
         return createErrorResponse(new Error('Invalid article ID'), 400, 'POST /api/articles/[id]/toggle-status');
      }

      // Get current article status
      const { data: article, error: fetchError } = await authenticatedClient
         .from('articles')
         .select('status')
         .eq('id', articleId)
         .single();

      if (fetchError || !article) {
         return createErrorResponse(fetchError || new Error('Article not found'), 404, 'POST /api/articles/[id]/toggle-status');
      }

      // Toggle status
      const newStatus = article.status === 'published' ? 'draft' : 'published';
      const updateData: any = {
         status: newStatus,
      };

      if (newStatus === 'published' && !article.published_at) {
         updateData.published_at = new Date().toISOString();
      }

      const { data: updatedArticle, error: updateError } = await authenticatedClient
         .from('articles')
         .update(updateData)
         .eq('id', articleId)
         .select()
         .single();

      if (updateError) {
         return createErrorResponse(updateError, 500, 'POST /api/articles/[id]/toggle-status - update');
      }

      return createSuccessResponse(updatedArticle);
   } catch (error) {
      return createErrorResponse(error, 500, 'POST /api/articles/[id]/toggle-status');
   }
};

