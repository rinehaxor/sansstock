export const prerender = false;

import type { APIRoute } from 'astro';
import sql from '../../../lib/db';
import { isAdmin, getAuthenticatedUser } from '../../../lib/auth';
import { csrfProtection } from '../../../lib/csrf';
import { articleSchema, safeValidateAndSanitize } from '../../../lib/validation';
import { apiRateLimit, publicRateLimit } from '../../../lib/ratelimit';
import { createErrorResponse, createSuccessResponse, createValidationErrorResponse, ErrorMessages, handleRouteError } from '../../../lib/error-handler';
import { sanitizeArticleContent } from '../../../lib/sanitize';
import { generateUniqueSlug } from '../../../lib/slug-utils';
import { submitArticleToIndexNow } from '../../../lib/indexnow';

// Upper bound on rows a single GET can return, so one request can't pull the
// whole table into memory (PM2 runs a single fork with max_memory_restart 1G).
const MAX_PAGE_SIZE = 50;

// GET /api/articles - Public (semua bisa akses)
export const GET: APIRoute = async (context) => {
   // Lenient threshold (200/min) so shared and CGNAT IPs are not affected
   const rateLimitError = publicRateLimit(context);
   if (rateLimitError) {
      return rateLimitError;
   }

   const { url } = context;

   try {
      const searchParams = url.searchParams;
      const page = Math.max(parseInt(searchParams.get('page') || '1') || 1, 1);
      const limit = Math.min(Math.max(parseInt(searchParams.get('limit') || '10') || 10, 1), MAX_PAGE_SIZE);
      const categoryId = searchParams.get('category_id');
      const tagId = searchParams.get('tag_id');
      const status = searchParams.get('status') || 'published'; // Default hanya published untuk public
      const search = searchParams.get('search');

      // If filtering by tag, we need to get article_ids first from article_tags
      let articleIds: number[] | null = null;
      if (tagId) {
         const articleTags = await sql`
            SELECT article_id 
            FROM article_tags 
            WHERE tag_id = ${parseInt(tagId)}
         `;

         articleIds = articleTags?.map((at: any) => at.article_id) || [];

         // If no articles found with this tag, return empty result
         if (articleIds.length === 0) {
            return new Response(
               JSON.stringify({
                  data: [],
                  total: 0,
                  page,
                  limit,
                  totalPages: 0,
               }),
               {
                  status: 200,
                  headers: { 'Content-Type': 'application/json' },
               }
            );
         }
      }

      // Build WHERE conditions as separate pieces
      const whereParts: string[] = [];
      const whereParams: any[] = [];
      let paramIndex = 1;

      whereParts.push(`a.status = $${paramIndex++}`);
      whereParams.push(status);

      if (categoryId) {
         const categoryIdNum = parseInt(categoryId);
         if (isNaN(categoryIdNum)) {
            return new Response(
               JSON.stringify({
                  data: [],
                  total: 0,
                  page,
                  limit,
                  totalPages: 0,
                  error: 'Invalid category_id',
               }),
               {
                  status: 400,
                  headers: { 'Content-Type': 'application/json' },
               }
            );
         }
         whereParts.push(`a.category_id = $${paramIndex++}`);
         whereParams.push(categoryIdNum);
      }

      if (tagId && articleIds && articleIds.length > 0) {
         whereParts.push(`a.id = ANY($${paramIndex++})`);
         whereParams.push(articleIds);
      }

      if (search) {
         const sanitizedSearch = search.replace(/[%_\\]/g, '').trim();
         if (sanitizedSearch.length > 0) {
            const searchPattern = `%${sanitizedSearch}%`;
            whereParts.push(`(a.title ILIKE $${paramIndex} OR a.summary ILIKE $${paramIndex} OR a.content ILIKE $${paramIndex})`);
            whereParams.push(searchPattern);
            paramIndex++;
         }
      }

      const whereClause = whereParts.length > 0 ? `WHERE ${whereParts.join(' AND ')}` : '';

      // Main query with joins - build full SQL
      const offset = (page - 1) * limit;
      const mainQuery = `
         SELECT 
            a.id,
            a.title,
            a.slug,
            a.summary,
            a.thumbnail_url,
            a.status,
            a.published_at,
            a.created_at,
            a.featured,
            a.views_count,
            json_build_object(
               'id', c.id,
               'name', c.name,
               'slug', c.slug
            ) as categories,
            json_build_object(
               'id', s.id,
               'name', s.name
            ) as sources
         FROM articles a
         LEFT JOIN categories c ON a.category_id = c.id
         LEFT JOIN sources s ON a.source_id = s.id
         ${whereClause}
         ORDER BY a.published_at DESC
         LIMIT $${paramIndex++} OFFSET $${paramIndex++}
      `;

      const data = await sql.unsafe(mainQuery, [...whereParams, limit, offset]);

      // Debug logging
      if (categoryId) {
         console.log(`GET /api/articles - Category ${categoryId}: Found ${data?.length || 0} articles`);
      }

      // Get total count for pagination
      const countQuery = `
         SELECT COUNT(*) as count
         FROM articles a
         ${whereClause}
      `;
      const countResult = await sql.unsafe(countQuery, whereParams);
      const totalCount = parseInt(countResult[0]?.count || '0');

      return new Response(
         JSON.stringify({
            data: data || [],
            total: totalCount,
            page,
            limit,
            totalPages: Math.ceil(totalCount / limit),
         }),
         {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
         }
      );
   } catch (error) {
      return createErrorResponse(error, 500, 'GET /api/articles');
   }
};

// POST /api/articles - Admin only
export const POST: APIRoute = async (context) => {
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
      return createErrorResponse(ErrorMessages.FORBIDDEN, 403, 'POST /api/articles');
   }

   const user = await getAuthenticatedUser(context);
   if (!user) {
      return createErrorResponse(ErrorMessages.UNAUTHORIZED, 401, 'POST /api/articles');
   }

   try {
      const body = await context.request.json();

      // Validate and sanitize input using Zod schema
      const validationResult = safeValidateAndSanitize(articleSchema, body);

      if (!validationResult.success) {
         return createValidationErrorResponse(validationResult.error.errors, validationResult.error.errors.map((err) => `${err.path.join('.')}: ${err.message}`).join(', '));
      }

      const {
         title,
         slug,
         summary,
         meta_title,
         meta_description,
         meta_keywords,
         content,
         thumbnail_url,
         thumbnail_alt,
         thumbnail_description,
         category_id,
         source_id,
         status = 'draft',
         tag_ids = [],
         url_original,
         featured = false,
      } = validationResult.data;

      // Ensure content is a string (not object or Promise)
      const contentString = typeof content === 'string' ? content : content ? String(content) : '';

      // Validate thumbnail_url - reject base64 data URIs (they're too large and cause 431 errors)
      if (thumbnail_url && thumbnail_url.startsWith('data:image')) {
         return createErrorResponse(new Error('Base64 images are not allowed. Please upload the image to the server first.'), 400, 'POST /api/articles - invalid thumbnail_url');
      }

      // Sanitize article content to prevent XSS
      const sanitizedContent = await sanitizeArticleContent(contentString);

      // Generate unique slug to prevent duplicates
      const uniqueSlug = await generateUniqueSlug(slug);

      // Insert article using native PostgreSQL
      const publishedAt = status === 'published' ? new Date().toISOString() : null;

      // Extract nullable values to satisfy TypeScript
      const metaTitle: string | null = meta_title ?? null;
      const metaDescription: string | null = meta_description ?? null;
      const metaKeywords: string | null = meta_keywords ?? null;
      const thumbnailUrl: string | null = thumbnail_url ?? null;
      const thumbnailAlt: string | null = thumbnail_alt ?? null;
      const sourceId: number | null = source_id ?? null;
      const urlOriginal: string | null = url_original ?? null;

      const articles = await sql`
         INSERT INTO articles (
            title, slug, summary, meta_title, meta_description, meta_keywords,
            content, thumbnail_url, thumbnail_alt, category_id, source_id,
            status, url_original, featured, author_id, published_at
         ) VALUES (
            ${title}, ${uniqueSlug}, ${summary}, ${metaTitle as any}, 
            ${metaDescription as any}, ${metaKeywords as any},
            ${sanitizedContent}, ${thumbnailUrl as any}, ${thumbnailAlt as any},
            ${category_id}, ${sourceId as any}, ${status}, ${urlOriginal as any},
            ${featured}, 2, ${publishedAt as any}
         )
         RETURNING *
      `;

      const article = articles[0];

      if (!article) {
         return createErrorResponse(new Error('Failed to create article'), 500, 'POST /api/articles - insert');
      }

      // Submit to IndexNow if published on creation (not just when later updated via PUT)
      if (article.status === 'published') {
         const category = await sql`SELECT slug FROM categories WHERE id = ${article.category_id}`;
         const categorySlug = category[0]?.slug;
         if (categorySlug) {
            submitArticleToIndexNow(categorySlug, article.id, article.slug).catch((e) => console.error('[INDEXNOW] Submit failed:', e));
         }
      }

      // Add tags if provided
      if (tag_ids.length > 0) {
         const articleTags = tag_ids.map((tagId: number) => ({
            article_id: parseInt(article.id),
            tag_id: tagId,
         }));

         for (const tag of articleTags) {
            await sql`
               INSERT INTO article_tags (article_id, tag_id)
               VALUES (${tag.article_id}, ${tag.tag_id})
               ON CONFLICT DO NOTHING
            `;
         }
      }

      // Update media_metadata with thumbnail_alt and thumbnail_description if provided
      if (thumbnail_url && (thumbnail_alt || thumbnail_description)) {
         try {
            if (thumbnail_alt && thumbnail_description) {
               await sql`
                  UPDATE media_metadata
                  SET alt_text = ${thumbnail_alt}, description = ${thumbnail_description}
                  WHERE file_url = ${thumbnail_url}
               `;
            } else if (thumbnail_alt) {
               await sql`
                  UPDATE media_metadata
                  SET alt_text = ${thumbnail_alt}
                  WHERE file_url = ${thumbnail_url}
               `;
            } else if (thumbnail_description) {
               await sql`
                  UPDATE media_metadata  
                  SET description = ${thumbnail_description}
                  WHERE file_url = ${thumbnail_url}
               `;
            }
         } catch (metadataError) {
            // Non-critical error, just log it
            console.error('Failed to update media metadata:', metadataError);
         }
      }

      return createSuccessResponse(article, 201);
   } catch (error) {
      return createErrorResponse(error, 500, 'POST /api/articles');
   }
};
