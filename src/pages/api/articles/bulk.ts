export const prerender = false;

import type { APIRoute } from 'astro';
import sql from '../../../lib/db';
import { isAdmin, getAuthenticatedUser } from '../../../lib/auth';
import { csrfProtection } from '../../../lib/csrf';
import { apiRateLimit } from '../../../lib/ratelimit';
import { createErrorResponse, createSuccessResponse, ErrorMessages } from '../../../lib/error-handler';
import { submitArticleToIndexNow } from '../../../lib/indexnow';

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

   // Check if user is admin
   const admin = await isAdmin(context);
   if (!admin) {
      return createErrorResponse(ErrorMessages.FORBIDDEN, 403, 'POST /api/articles/bulk');
   }

   const user = await getAuthenticatedUser(context);
   if (!user) {
      return createErrorResponse(ErrorMessages.UNAUTHORIZED, 401, 'POST /api/articles/bulk');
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
         await sql`
            DELETE FROM articles 
            WHERE id = ANY(${ids})
         `;

         return createSuccessResponse({ deleted: ids.length });
      } else if (action === 'publish') {
         // Bulk publish
         const published = await sql`
            UPDATE articles
            SET
               status = 'published',
               published_at = NOW(),
               updated_at = NOW(),
               updated_by = ${user.id}
            WHERE id = ANY(${ids})
            RETURNING id, slug, category_id
         `;

         // Submit each newly-published article to IndexNow (fire-and-forget)
         if (published.length > 0) {
            (async () => {
               const categoryIds = [...new Set(published.map((a: any) => a.category_id))];
               const categories = await sql`SELECT id, slug FROM categories WHERE id = ANY(${categoryIds})`;
               const slugById = new Map(categories.map((c: any) => [c.id, c.slug]));
               for (const article of published) {
                  const categorySlug = slugById.get(article.category_id);
                  if (categorySlug) {
                     await submitArticleToIndexNow(categorySlug, article.id, article.slug).catch((e) => console.error('[INDEXNOW] Submit failed:', e));
                  }
               }
            })().catch((e) => console.error('[INDEXNOW] Bulk submit failed:', e));
         }

         return createSuccessResponse({ updated: ids.length });
      } else if (action === 'unpublish') {
         // Bulk unpublish (set to draft)
         await sql`
            UPDATE articles 
            SET 
               status = 'draft',
               updated_at = NOW(),
               updated_by = ${user.id}
            WHERE id = ANY(${ids})
         `;

         return createSuccessResponse({ updated: ids.length });
      } else if (action === 'archive') {
         // Bulk archive
         await sql`
            UPDATE articles 
            SET 
               status = 'archived',
               updated_at = NOW(),
               updated_by = ${user.id}
            WHERE id = ANY(${ids})
         `;

         return createSuccessResponse({ updated: ids.length });
      } else {
         return createErrorResponse(new Error('Invalid action'), 400, 'POST /api/articles/bulk');
      }
   } catch (error) {
      console.error('[POST /api/articles/bulk] Error:', error);
      return createErrorResponse(error, 500, 'POST /api/articles/bulk');
   }
};
