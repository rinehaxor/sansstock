export const prerender = false;

import type { APIRoute } from 'astro';
import sql from '../../../lib/db';
import { isAdmin, getAuthenticatedUser } from '../../../lib/auth';
import { csrfProtection } from '../../../lib/csrf';
import { tagSchema, safeValidateAndSanitize } from '../../../lib/validation';
import { apiRateLimit } from '../../../lib/ratelimit';

// GET /api/tags - Public (semua bisa akses)
export const GET: APIRoute = async ({ url }) => {
   try {
      const searchParams = url.searchParams;
      const search = searchParams.get('search');

      let data;
      if (search) {
         const sanitizedSearch = search.replace(/[%_\\]/g, '').trim();
         if (sanitizedSearch.length > 0) {
            const searchPattern = `%${sanitizedSearch}%`;
            data = await sql`
               SELECT id, name, slug, description, created_at
               FROM tags
               WHERE name ILIKE ${searchPattern} 
                  OR slug ILIKE ${searchPattern} 
                  OR description ILIKE ${searchPattern}
               ORDER BY name ASC
            `;
         } else {
            data = await sql`
               SELECT id, name, slug, description, created_at
               FROM tags
               ORDER BY name ASC
            `;
         }
      } else {
         data = await sql`
            SELECT id, name, slug, description, created_at
            FROM tags
            ORDER BY name ASC
         `;
      }

      return new Response(
         JSON.stringify({
            data: data || [],
         }),
         {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
         }
      );
   } catch (error) {
      return new Response(JSON.stringify({ error: error instanceof Error ? error.message : 'Internal server error' }), {
         status: 500,
         headers: { 'Content-Type': 'application/json' },
      });
   }
};

// POST /api/tags - Admin only (RLS enforced)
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
      return new Response(JSON.stringify({ error: 'Forbidden - Admin access required' }), {
         status: 403,
         headers: { 'Content-Type': 'application/json' },
      });
   }

   try {
      const body = await context.request.json();

      // Support both full schema and simple name-only input
      let name: string;
      let slug: string;
      let description: string | null = null;

      if (body.name && typeof body.name === 'string') {
         // Simple mode: only name provided, auto-generate slug
         name = body.name.trim();
         if (name.length < 2) {
            return new Response(JSON.stringify({ error: 'Tag name must be at least 2 characters' }), {
               status: 400,
               headers: { 'Content-Type': 'application/json' },
            });
         }

         // Generate slug from name
         slug = name
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/(^-|-$)/g, '');

         description = body.description || null;
      } else {
         // Full validation mode
         const validationResult = safeValidateAndSanitize(tagSchema, body);

         if (!validationResult.success) {
            const errors = validationResult.error.errors.map((err) => `${err.path.join('.')}: ${err.message}`).join(', ');
            return new Response(JSON.stringify({ error: 'Validation failed', details: errors }), {
               status: 400,
               headers: { 'Content-Type': 'application/json' },
            });
         }

         const validatedData = validationResult.data as any;
         name = validatedData.name;
         slug = validatedData.slug;
         description = validatedData.description || null;
      }

      // Sanitize name
      name = name.replace(/[\x00-\x1F\x7F]/g, '').trim();
      if (name.length < 2) {
         return new Response(JSON.stringify({ error: 'Tag name must be at least 2 characters' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json' },
         });
      }

      // Check if tag with same name or slug already exists using PostgreSQL
      const existingByName = await sql`
         SELECT id, name FROM tags WHERE LOWER(name) = LOWER(${name}) LIMIT 1
      `;

      const existingBySlug = await sql`
         SELECT id, name FROM tags WHERE slug = ${slug} LIMIT 1
      `;

      const existingTag = existingByName[0] || existingBySlug[0];

      if (existingTag) {
         // Return existing tag ID
         return new Response(JSON.stringify({ data: existingTag }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
         });
      }

      // Create tag using PostgreSQL
      const tags = await sql`
         INSERT INTO tags (name, slug, description)
         VALUES (${name}, ${slug}, ${description || null})
         RETURNING *
      `;

      const tag = tags[0];

      return new Response(JSON.stringify({ data: tag }), {
         status: 201,
         headers: { 'Content-Type': 'application/json' },
      });
   } catch (error) {
      return new Response(JSON.stringify({ error: error instanceof Error ? error.message : 'Internal server error' }), {
         status: 500,
         headers: { 'Content-Type': 'application/json' },
      });
   }
};
