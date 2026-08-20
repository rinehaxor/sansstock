export const prerender = false;

import type { APIRoute } from 'astro';
import sql from '../../../../lib/db';
import { isAdmin, getAuthenticatedUser } from '../../../../lib/auth';
import { csrfProtection } from '../../../../lib/csrf';
import { apiRateLimit } from '../../../../lib/ratelimit';
import { createErrorResponse, createSuccessResponse, ErrorMessages } from '../../../../lib/error-handler';
import { submitArticleToIndexNow } from '../../../../lib/indexnow';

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

   // Check if user is admin
   const admin = await isAdmin(context);
   if (!admin) {
      return createErrorResponse(ErrorMessages.FORBIDDEN, 403, 'POST /api/articles/[id]/toggle-status');
   }

   const user = await getAuthenticatedUser(context);
   if (!user) {
      return createErrorResponse(ErrorMessages.UNAUTHORIZED, 401, 'POST /api/articles/[id]/toggle-status');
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

      // Get current article status using PostgreSQL
      const articles = await sql`
         SELECT status, published_at FROM articles WHERE id = ${articleId}
      `;
      const article = articles[0];

      if (!article) {
         return createErrorResponse(new Error('Article not found'), 404, 'POST /api/articles/[id]/toggle-status');
      }

      // Toggle status
      const newStatus = article.status === 'published' ? 'draft' : 'published';

      let updatedArticle;
      if (newStatus === 'published' && !article.published_at) {
         updatedArticle = await sql`
            UPDATE articles 
            SET 
               status = ${newStatus},
               published_at = NOW(),
               updated_at = NOW(),
               updated_by = ${user.id}
            WHERE id = ${articleId}
            RETURNING *
         `;
      } else {
         updatedArticle = await sql`
            UPDATE articles 
            SET 
               status = ${newStatus},
               updated_at = NOW(),
               updated_by = ${user.id}
            WHERE id = ${articleId}
            RETURNING *
         `;
      }

      const result = updatedArticle[0];

      if (result.status === 'published') {
         const category = await sql`SELECT slug FROM categories WHERE id = ${result.category_id}`;
         const categorySlug = category[0]?.slug;
         if (categorySlug) {
            submitArticleToIndexNow(categorySlug, result.id, result.slug).catch((e) => console.error('[INDEXNOW] Submit failed:', e));
         }
      }

      return createSuccessResponse(result);
   } catch (error) {
      console.error('[POST /api/articles/[id]/toggle-status] Error:', error);
      return createErrorResponse(error, 500, 'POST /api/articles/[id]/toggle-status');
   }
};
