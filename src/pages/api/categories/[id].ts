// With `output: 'static'` configured:
export const prerender = false;

import type { APIRoute } from 'astro';
import sql from '../../../lib/db';
import { isAdmin } from '../../../lib/auth';
import { csrfProtection } from '../../../lib/csrf';

// GET /api/categories/[id] - Public read
export const GET: APIRoute = async (context) => {
   try {
      const id = context.params.id;
      if (!id) {
         return new Response(JSON.stringify({ error: 'Category ID is required' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json' },
         });
      }

      const categories = await sql`
         SELECT id, name, slug, description, created_at, updated_at
         FROM categories
         WHERE id = ${parseInt(id)}
      `;

      const category = categories[0];

      if (!category) {
         return new Response(JSON.stringify({ error: 'Category not found' }), {
            status: 404,
            headers: { 'Content-Type': 'application/json' },
         });
      }

      return new Response(JSON.stringify({ data: category }), {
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

// PUT /api/categories/[id] - Admin only
export const PUT: APIRoute = async (context) => {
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
      const id = context.params.id;
      if (!id) {
         return new Response(JSON.stringify({ error: 'Category ID is required' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json' },
         });
      }

      const categoryId = parseInt(id);
      const body = await context.request.json();
      const { name, slug, description } = body;

      // Build update object
      const updateData: any = {
         updated_at: new Date(),
      };

      if (name) updateData.name = name;
      if (slug) {
         // Check if slug already exists (excluding current category)
         const existing = await sql`
            SELECT id FROM categories WHERE slug = ${slug} AND id != ${categoryId}
         `;

         if (existing.length > 0) {
            return new Response(JSON.stringify({ error: 'Category with this slug already exists' }), {
               status: 400,
               headers: { 'Content-Type': 'application/json' },
            });
         }

         updateData.slug = slug;
      }
      if (description !== undefined) updateData.description = description || null;

      // Update category using PostgreSQL
      const categories = await sql`
         UPDATE categories
         SET ${sql(updateData)}
         WHERE id = ${categoryId}
         RETURNING *
      `;

      const category = categories[0];

      if (!category) {
         return new Response(JSON.stringify({ error: 'Category not found' }), {
            status: 404,
            headers: { 'Content-Type': 'application/json' },
         });
      }

      return new Response(JSON.stringify({ data: category }), {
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

// DELETE /api/categories/[id] - Admin only
export const DELETE: APIRoute = async (context) => {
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
      const id = context.params.id;
      if (!id) {
         return new Response(JSON.stringify({ error: 'Category ID is required' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json' },
         });
      }

      const categoryId = parseInt(id);

      // Check if category is used in articles
      const articles = await sql`
         SELECT id FROM articles WHERE category_id = ${categoryId} LIMIT 1
      `;

      if (articles.length > 0) {
         return new Response(JSON.stringify({ error: 'Cannot delete category that is being used by articles' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json' },
         });
      }

      // Delete category
      const result = await sql`
         DELETE FROM categories 
         WHERE id = ${categoryId}
         RETURNING id
      `;

      if (result.length === 0) {
         return new Response(JSON.stringify({ error: 'Category not found' }), {
            status: 404,
            headers: { 'Content-Type': 'application/json' },
         });
      }

      return new Response(JSON.stringify({ success: true }), {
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
