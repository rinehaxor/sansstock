export const prerender = false;

import type { APIRoute, APIContext } from 'astro';
import sql from '../../../../lib/db';
import { viewRateLimit } from '../../../../lib/ratelimit';

/**
 * Check if user has already viewed this article (cookie-based)
 * Returns true if already viewed, false otherwise
 */
const VIEW_COOKIE_NAME = 'viewed_articles';
const VIEW_WINDOW_HOURS = 24;
const MAX_VIEWED_ARTICLES = 20;

type StoredView = [number, number];

function getStoredViews(context: APIContext): StoredView[] {
   const cookie = context.cookies.get(VIEW_COOKIE_NAME);
   if (!cookie?.value) return [];

   try {
      const value = cookie.value.trim();

      // Try compact format first (new format: "id1:timestamp1,id2:timestamp2,...")
      if (value.includes(':') && !value.startsWith('[')) {
         return value
            .split(',')
            .map((entry): StoredView | null => {
               const parts = entry.trim().split(':');
               if (parts.length === 2) {
                  const id = Number(parts[0]);
                  const timestamp = Number(parts[1]);
                  if (Number.isFinite(id) && Number.isFinite(timestamp)) {
                     return [id, timestamp];
                  }
               }
               return null;
            })
            .filter((entry): entry is StoredView => entry !== null);
      }

      // Fallback to JSON format (legacy support)
      const parsed = JSON.parse(value);
      if (!Array.isArray(parsed)) {
         return [];
      }

      return parsed
         .map((entry: unknown): StoredView | null => {
            if (Array.isArray(entry) && entry.length === 2 && Number.isFinite(Number(entry[0])) && Number.isFinite(Number(entry[1]))) {
               return [Number(entry[0]), Number(entry[1])];
            }
            return null;
         })
         .filter((entry): entry is StoredView => entry !== null);
   } catch (error) {
      console.warn('Failed to parse viewed_articles cookie', error);
      return [];
   }
}

function persistStoredViews(context: APIContext, views: StoredView[]): void {
   const now = Date.now();
   const freshViews = views.filter(([_, timestamp]) => {
      const hoursSinceView = (now - timestamp) / (1000 * 60 * 60);
      return hoursSinceView < VIEW_WINDOW_HOURS;
   });

   const trimmedViews = freshViews.length > MAX_VIEWED_ARTICLES ? freshViews.slice(freshViews.length - MAX_VIEWED_ARTICLES) : freshViews;

   // Optimize cookie size: use compact format instead of JSON
   const compactValue = trimmedViews.map(([id, timestamp]) => `${id}:${timestamp}`).join(',');

   const isSecure = context.url.protocol === 'https:' || import.meta.env.PROD;

   context.cookies.set(VIEW_COOKIE_NAME, compactValue, {
      httpOnly: true,
      secure: isSecure,
      sameSite: 'lax',
      maxAge: VIEW_WINDOW_HOURS * 60 * 60,
      path: '/',
   });
}

function hasViewedArticle(context: APIContext, articleId: number): boolean {
   const storedViews = getStoredViews(context);
   const now = Date.now();
   return storedViews.some(([storedId, timestamp]) => {
      if (storedId !== articleId) return false;
      const hoursSinceView = (now - timestamp) / (1000 * 60 * 60);
      return hoursSinceView < VIEW_WINDOW_HOURS;
   });
}

function markArticleAsViewed(context: APIContext, articleId: number): void {
   const now = Date.now();
   const storedViews = getStoredViews(context).filter(([storedId]) => storedId !== articleId);
   storedViews.push([articleId, now]);
   persistStoredViews(context, storedViews);

   cleanupLegacyViewCookies(context);
}

function cleanupLegacyViewCookies(context: APIContext): void {
   const cookieHeader = context.request.headers.get('cookie');
   if (!cookieHeader) {
      return;
   }

   const legacyNames = Array.from(
      new Set(
         cookieHeader
            .split(';')
            .map((part) => part.trim().split('=')[0])
            .filter((name) => name && name.startsWith('viewed_') && name !== VIEW_COOKIE_NAME)
      )
   );

   if (legacyNames.length === 0) {
      return;
   }

   for (const name of legacyNames) {
      context.cookies.set(name, '', {
         httpOnly: true,
         sameSite: 'lax',
         maxAge: 0,
         path: '/',
      });
   }
}

function isValidReferer(context: APIContext, articleId: number): boolean {
   const referer = context.request.headers.get('referer');

   if (!referer) {
      return true;
   }

   try {
      const refererUrl = new URL(referer);
      const siteUrl = new URL(context.url.origin);

      if (refererUrl.origin !== siteUrl.origin) {
         if (refererUrl.pathname.startsWith('/artikel/')) {
            return true;
         }
         return false;
      }

      return true;
   } catch (e) {
      return true;
   }
}

// POST /api/articles/[id]/view - Public endpoint to increment view count
export const POST: APIRoute = async (context: APIContext) => {
   try {
      // 1. Rate limiting
      const rateLimitResponse = viewRateLimit(context);
      if (rateLimitResponse) {
         return rateLimitResponse;
      }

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

      // Get article status and current views using PostgreSQL
      const articles = await sql`
         SELECT views_count, id, status FROM articles WHERE id = ${articleId}
      `;
      const articleData = articles[0];

      if (!articleData) {
         return new Response(JSON.stringify({ error: 'Article not found' }), {
            status: 404,
            headers: { 'Content-Type': 'application/json' },
         });
      }

      // 2. Check if article is published
      if (articleData.status !== 'published') {
         return new Response(
            JSON.stringify({
               success: false,
               message: 'Can only track views for published articles',
               views_count: articleData.views_count || 0,
            }),
            {
               status: 403,
               headers: { 'Content-Type': 'application/json' },
            }
         );
      }

      // 3. Validate referer
      if (!isValidReferer(context, articleId)) {
         return new Response(
            JSON.stringify({
               success: false,
               message: 'Invalid referer',
               views_count: articleData.views_count,
            }),
            {
               status: 403,
               headers: { 'Content-Type': 'application/json' },
            }
         );
      }

      // 4. Cookie-based duplicate view prevention
      if (hasViewedArticle(context, articleId)) {
         return new Response(
            JSON.stringify({
               success: true,
               message: 'View already tracked (cookie)',
               views_count: articleData.views_count,
               already_viewed: true,
            }),
            {
               status: 200,
               headers: { 'Content-Type': 'application/json' },
            }
         );
      }

      // Atomic increment using PostgreSQL
      const updatedArticle = await sql`
         UPDATE articles 
         SET views_count = COALESCE(views_count, 0) + 1 
         WHERE id = ${articleId}
         RETURNING views_count
      `;

      const finalViewsCount = updatedArticle[0]?.views_count || articleData.views_count + 1;

      // 5. Mark article as viewed
      markArticleAsViewed(context, articleId);

      return new Response(
         JSON.stringify({
            success: true,
            views_count: finalViewsCount,
         }),
         {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
         }
      );
   } catch (error) {
      console.error('Unexpected error in view endpoint:', error);
      return new Response(
         JSON.stringify({
            error: error instanceof Error ? error.message : 'Internal server error',
         }),
         {
            status: 500,
            headers: { 'Content-Type': 'application/json' },
         }
      );
   }
};
