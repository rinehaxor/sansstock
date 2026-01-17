export const prerender = false;

import type { APIRoute } from 'astro';
import sql from '../../../lib/db';
import { isAdmin } from '../../../lib/auth';
import { csrfProtection } from '../../../lib/csrf';

// GET /api/tags/[id] - Public
export const GET: APIRoute = async ({ params }) => {
   try {
      const id = params.id;

      if (!id) {
         return new Response(JSON.stringify({ error: 'Tag ID is required' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json' },
         });
      }

      const tags = await sql`
         SELECT * FROM tags WHERE id = ${parseInt(id)}
      `;

      const data = tags[0];

      if (!data) {
         return new Response(JSON.stringify({ error: 'Tag not found' }), {
            status: 404,
            headers: { 'Content-Type': 'application/json' },
         });
      }

      return new Response(JSON.stringify({ data }), {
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

// PUT /api/tags/[id] - Admin only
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
         return new Response(JSON.stringify({ error: 'Tag ID is required' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json' },
         });
      }

      const tagId = parseInt(id);
      const body = await context.request.json();
      const { name, slug, description } = body;

      // Build update object
      const updateData: any = {
         updated_at: new Date(),
      };

      if (name) updateData.name = name;
      if (slug) {
         // Check if slug already exists (excluding current tag)
         const existing = await sql`
            SELECT id FROM tags WHERE slug = ${slug} AND id != ${tagId}
         `;

         if (existing.length > 0) {
            return new Response(JSON.stringify({ error: 'Tag with this slug already exists' }), {
               status: 400,
               headers: { 'Content-Type': 'application/json' },
            });
         }

         updateData.slug = slug;
      }
      if (description !== undefined) updateData.description = description || null;

      // Update tag using PostgreSQL
      const tags = await sql`
         UPDATE tags
         SET ${sql(updateData)}
         WHERE id = ${tagId}
         RETURNING *
      `;

      const tag = tags[0];

      if (!tag) {
         return new Response(JSON.stringify({ error: 'Tag not found' }), {
            status: 404,
            headers: { 'Content-Type': 'application/json' },
         });
      }

      return new Response(JSON.stringify({ data: tag }), {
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

// DELETE /api/tags/[id] - Admin only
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
         return new Response(JSON.stringify({ error: 'Tag ID is required' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json' },
         });
      }

      const tagId = parseInt(id);

      // Check if tag is used in articles
      const articleTags = await sql`
         SELECT article_id FROM article_tags WHERE tag_id = ${tagId} LIMIT 1
      `;

      if (articleTags.length > 0) {
         return new Response(JSON.stringify({ error: 'Cannot delete tag because it is used in one or more articles' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json' },
         });
      }

      // Delete tag
      const result = await sql`
         DELETE FROM tags 
         WHERE id = ${tagId}
         RETURNING id
      `;

      if (result.length === 0) {
         return new Response(JSON.stringify({ error: 'Tag not found' }), {
            status: 404,
            headers: { 'Content-Type': 'application/json' },
         });
      }

      return new Response(JSON.stringify({ message: 'Tag deleted successfully' }), {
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
