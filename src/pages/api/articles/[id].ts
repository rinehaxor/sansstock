export const prerender = false;

import type { APIRoute } from 'astro';
import sql from '../../../lib/db';
import { isAdmin, getAuthenticatedUser } from '../../../lib/auth';
import { csrfProtection } from '../../../lib/csrf';
import { articleSchema, safeValidateAndSanitize } from '../../../lib/validation';
import { apiRateLimit } from '../../../lib/ratelimit';
import { createErrorResponse, createSuccessResponse, createValidationErrorResponse, ErrorMessages } from '../../../lib/error-handler';
import { sanitizeArticleContent } from '../../../lib/sanitize';
import { generateUniqueSlug } from '../../../lib/slug-utils';
import { purgeArticleCache } from '../../../lib/cloudflare-cache';
import { submitArticleToIndexNow } from '../../../lib/indexnow';

// GET /api/articles/[id] - Public
export const GET: APIRoute = async ({ params }) => {
   try {
      const id = params.id;

      if (!id) {
         return new Response(JSON.stringify({ error: 'Article ID is required' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json' },
         });
      }

      // Fetch article from PostgreSQL
      const articles = await sql`
         SELECT 
            a.*,
            c.name as category_name,
            c.slug as category_slug,
            s.name as source_name,
            s.slug as source_slug
         FROM articles a
         LEFT JOIN categories c ON a.category_id = c.id
         LEFT JOIN sources s ON a.source_id = s.id
         WHERE a.id = ${parseInt(id)}
      `;

      const data = articles[0];

      if (!data) {
         return createErrorResponse(ErrorMessages.ARTICLE_NOT_FOUND, 404, 'GET /api/articles/[id]');
      }

      // Get tags
      const tags = await sql`
         SELECT t.id, t.name, t.slug
         FROM tags t
         JOIN article_tags at ON t.id = at.tag_id
         WHERE at.article_id = ${parseInt(id)}
      `;

      data.tags = tags;

      // Increment view count for published articles (non-blocking)
      if (data && data.status === 'published') {
         // Don't await - fire and forget for better performance
         fetch(`/api/articles/${id}/view`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
         }).catch(() => {
            // Silently fail - view tracking is not critical
         });
      }

      // For public, only show published articles
      if (data.status !== 'published') {
         // Check if requester is admin to allow viewing drafts
         // But for the sake of simple public GET, we usually keep this strict
         return createErrorResponse(ErrorMessages.ARTICLE_NOT_FOUND, 404, 'GET /api/articles/[id]');
      }

      return createSuccessResponse(data);
   } catch (error) {
      return createErrorResponse(error, 500, 'GET /api/articles/[id]');
   }
};

// PUT /api/articles/[id] - Admin only
export const PUT: APIRoute = async (context) => {
   // Rate limiting - prevent DDoS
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
      return createErrorResponse(ErrorMessages.FORBIDDEN, 403, 'PUT /api/articles/[id]');
   }

   const user = await getAuthenticatedUser(context);
   if (!user) {
      return createErrorResponse(ErrorMessages.UNAUTHORIZED, 401, 'PUT /api/articles/[id]');
   }

   try {
      const id = context.params.id;
      if (!id) {
         return new Response(JSON.stringify({ error: 'Article ID is required' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json' },
         });
      }

      const body = await context.request.json();

      // Validate and sanitize input using Zod schema
      const validationResult = safeValidateAndSanitize(articleSchema, body);

      if (!validationResult.success) {
         return createValidationErrorResponse(validationResult.error.errors, validationResult.error.errors.map((err) => `${err.path.join('.')}: ${err.message}`).join(', '));
      }

      const { title, slug, summary, meta_title, meta_description, meta_keywords, content, thumbnail_url, thumbnail_alt, thumbnail_description, category_id, source_id, status, tag_ids, url_original, featured } = validationResult.data;

      // Ensure content is a string
      const contentString = content && typeof content === 'string' ? content : content ? String(content) : '';

      // Sanitize article content
      const sanitizedContent = contentString ? await sanitizeArticleContent(contentString) : undefined;

      // Parse id to integer
      const articleId = parseInt(id);
      if (isNaN(articleId)) {
         return new Response(JSON.stringify({ error: 'Invalid article ID' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json' },
         });
      }

      // 1. Update article table
      const updateObj: any = {
         updated_by: user.id,
         updated_at: new Date(),
      };

      if (title !== undefined) updateObj.title = title;
      if (slug !== undefined) {
         // Check if slug is different from current
         const currentArticle = await sql`SELECT slug FROM articles WHERE id = ${articleId}`;
         if (currentArticle[0] && currentArticle[0].slug !== slug) {
            // Check for uniqueness and potentially append suffix
            let uniqueSlug = slug;
            const existing = await sql`SELECT id FROM articles WHERE slug = ${slug} AND id != ${articleId}`;
            if (existing.length > 0) {
               uniqueSlug = `${slug}-${Date.now()}`;
            }
            updateObj.slug = uniqueSlug;
         }
      }
      if (summary !== undefined) updateObj.summary = summary;
      if (meta_title !== undefined) updateObj.meta_title = meta_title;
      if (meta_description !== undefined) updateObj.meta_description = meta_description;
      if (meta_keywords !== undefined) updateObj.meta_keywords = meta_keywords;
      if (sanitizedContent !== undefined) updateObj.content = sanitizedContent;

      if (thumbnail_url !== undefined) {
         if (thumbnail_url && thumbnail_url.startsWith('data:image')) {
            return createErrorResponse(new Error('Base64 images are not allowed. Please upload the image to the server first.'), 400, 'PUT /api/articles/[id] - invalid thumbnail_url');
         }
         updateObj.thumbnail_url = thumbnail_url;
      }
      if (thumbnail_alt !== undefined) updateObj.thumbnail_alt = thumbnail_alt || null;
      if (category_id !== undefined) updateObj.category_id = category_id;
      if (source_id !== undefined) updateObj.source_id = source_id;
      if (status !== undefined) {
         updateObj.status = status;
         if (status === 'published') {
            const checkPub = await sql`SELECT published_at FROM articles WHERE id = ${articleId}`;
            if (!checkPub[0]?.published_at) {
               updateObj.published_at = new Date();
            }
         }
      }
      if (url_original !== undefined) updateObj.url_original = url_original;
      if (featured !== undefined) updateObj.featured = featured;

      const updatedArticles = await sql`
         UPDATE articles 
         SET ${sql(updateObj)}
         WHERE id = ${articleId}
         RETURNING *
      `;

      const article = updatedArticles[0];

      if (!article) {
         return createErrorResponse(ErrorMessages.NOT_FOUND, 404, 'PUT /api/articles/[id]');
      }

      // 2. Update tags
      if (tag_ids !== undefined && Array.isArray(tag_ids)) {
         // Delete existing associations
         await sql`DELETE FROM article_tags WHERE article_id = ${articleId}`;

         // Insert new associations
         if (tag_ids.length > 0) {
            const tagRows = tag_ids.map((tid) => ({
               article_id: articleId,
               tag_id: parseInt(tid.toString()),
            }));
            await sql`INSERT INTO article_tags ${sql(tagRows)}`;
         }
      }

      // 3. Update media_metadata
      if (thumbnail_url && (thumbnail_alt !== undefined || thumbnail_description !== undefined)) {
         try {
            const metaUpdate: any = {};
            if (thumbnail_alt !== undefined) metaUpdate.alt_text = thumbnail_alt;
            if (thumbnail_description !== undefined) metaUpdate.description = thumbnail_description;

            await sql`
               UPDATE media_metadata 
               SET ${sql(metaUpdate)}
               WHERE file_url = ${thumbnail_url}
            `;
         } catch (e) {
            console.error('[MEDIA_METADATA] Update failed:', e);
         }
      }

      // 4. Cache Purge & IndexNow (if published)
      if (article.status === 'published') {
         const category = await sql`SELECT slug FROM categories WHERE id = ${article.category_id}`;
         const categorySlug = category[0]?.slug;

         if (categorySlug) {
            // Background tasks
            purgeArticleCache(categorySlug, article.id, article.slug).catch((e) => console.error('[CACHE] Purge failed:', e));
            submitArticleToIndexNow(categorySlug, article.id, article.slug).catch((e) => console.error('[INDEXNOW] Submit failed:', e));
         }
      }

      return createSuccessResponse(article);
   } catch (error) {
      console.error('[PUT /api/articles/[id]] Error:', error);
      return createErrorResponse(error, 500, 'PUT /api/articles/[id]');
   }
};

// DELETE /api/articles/[id] - Admin only
export const DELETE: APIRoute = async (context) => {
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
      return createErrorResponse(ErrorMessages.FORBIDDEN, 403, 'DELETE /api/articles/[id]');
   }

   try {
      const id = context.params.id;
      if (!id) {
         return new Response(JSON.stringify({ error: 'Article ID is required' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json' },
         });
      }

      const articleId = parseInt(id);
      if (isNaN(articleId)) {
         return new Response(JSON.stringify({ error: 'Invalid article ID' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json' },
         });
      }

      // Delete article_tags first
      await sql`DELETE FROM article_tags WHERE article_id = ${articleId}`;

      // Delete article
      const result = await sql`
         DELETE FROM articles 
         WHERE id = ${articleId}
         RETURNING id
      `;

      if (result.length === 0) {
         return createErrorResponse(ErrorMessages.NOT_FOUND, 404, 'DELETE /api/articles/[id]');
      }

      return createSuccessResponse({ message: 'Article deleted successfully' });
   } catch (error) {
      console.error('[DELETE /api/articles/[id]] Error:', error);
      return createErrorResponse(error, 500, 'DELETE /api/articles/[id]');
   }
};
