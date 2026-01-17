// With `output: 'static'` configured:
export const prerender = false;

import type { APIRoute } from 'astro';
import sql from '../../../lib/db';
import { isAdmin, getAuthenticatedUser } from '../../../lib/auth';
import { csrfProtection } from '../../../lib/csrf';
import { categorySchema, safeValidateAndSanitize } from '../../../lib/validation';
import { apiRateLimit } from '../../../lib/ratelimit';

// GET /api/categories - Public read (untuk dropdown, dll)
export const GET: APIRoute = async () => {
   try {
      const categories = await sql`
         SELECT id, name, slug, description, created_at, updated_at
         FROM categories
         ORDER BY name ASC
      `;

      return new Response(JSON.stringify({ data: categories }), {
         status: 200,
         headers: { 'Content-Type': 'application/json' },
      });
   } catch (error) {
      return new Response(JSON.stringify({ error: error instanceof Error ? error.message : 'Internal server error' }), {
         status: 500,
         headers: { 'Content-Type': 'application/json' },
      });
   }
};

// POST /api/categories - Admin only (RLS enforced)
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

      // Validate and sanitize input using Zod schema
      const validationResult = safeValidateAndSanitize(categorySchema, body);

      if (!validationResult.success) {
         const errors = validationResult.error.errors.map((err) => `${err.path.join('.')}: ${err.message}`).join(', ');
         return new Response(JSON.stringify({ error: 'Validation failed', details: errors }), {
            status: 400,
            headers: { 'Content-Type': 'application/json' },
         });
      }

      const { name, slug, description } = validationResult.data;

      // Check if slug already exists
      const existing = await sql`
         SELECT id FROM categories WHERE slug = ${slug}
      `;

      if (existing.length > 0) {
         return new Response(JSON.stringify({ error: 'Category with this slug already exists' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json' },
         });
      }

      // Create category using PostgreSQL
      const categories = await sql`
         INSERT INTO categories (name, slug, description)
         VALUES (${name}, ${slug}, ${description || null})
         RETURNING *
      `;

      const category = categories[0];

      return new Response(JSON.stringify({ data: category }), {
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
