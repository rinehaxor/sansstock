import type { APIRoute } from 'astro';
import sql from '../../../lib/db';
import { isAdmin } from '../../../lib/auth';
import { csrfProtection } from '../../../lib/csrf';

// GET /api/authors/[id] - Public read
export const GET: APIRoute = async ({ params }) => {
   try {
      const { id } = params;
      if (!id) {
         return new Response(JSON.stringify({ error: 'Author ID is required' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json' },
         });
      }

      const authors = await sql`
         SELECT * FROM authors WHERE id = ${parseInt(id)}
      `;

      const data = authors[0];

      if (!data) {
         return new Response(JSON.stringify({ error: 'Author not found' }), {
            status: 404,
            headers: { 'Content-Type': 'application/json' },
         });
      }

      return new Response(JSON.stringify(data), {
         status: 200,
         headers: { 'Content-Type': 'application/json' },
      });
   } catch (error) {
      return new Response(JSON.stringify({ error: 'Internal server error' }), {
         status: 500,
         headers: { 'Content-Type': 'application/json' },
      });
   }
};

// PUT /api/authors/[id] - Admin only
export const PUT: APIRoute = async (context) => {
   const { params, request } = context;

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
      const { id } = params;
      if (!id) {
         return new Response(JSON.stringify({ error: 'Author ID is required' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json' },
         });
      }

      const authorId = parseInt(id);
      const body = await request.json();

      // Check if slug is unique (excluding current author)
      if (body.slug) {
         const existing = await sql`
            SELECT id FROM authors WHERE slug = ${body.slug} AND id != ${authorId}
         `;

         if (existing.length > 0) {
            return new Response(JSON.stringify({ error: 'Slug already exists' }), {
               status: 400,
               headers: { 'Content-Type': 'application/json' },
            });
         }
      }

      const updateData: any = {
         name: body.name,
         slug: body.slug,
         email: body.email || null,
         bio: body.bio || null,
         job_title: body.job_title || null,
         photo_url: body.photo_url || null,
         // credentials and expertise_areas are native Postgres text[] columns (flat string
         // lists) -- postgres.js encodes a plain JS array into the correct {"a","b"} array
         // literal automatically. JSON.stringify()-ing them instead produces a "[...]" string,
         // which Postgres's array_in() rejects (error 22P02, "must introduce
         // explicitly-specified array dimensions") since that's JSON syntax, not Postgres
         // array-literal syntax. social_links IS jsonb (it's a keyed object, not a flat list),
         // so that one still needs the explicit stringify.
         credentials: body.credentials || null,
         expertise_areas: body.expertise_areas || null,
         social_links: body.social_links ? JSON.stringify(body.social_links) : null,
         is_active: body.is_active !== false,
         updated_at: new Date(),
      };

      const authors = await sql`
         UPDATE authors
         SET ${sql(updateData)}
         WHERE id = ${authorId}
         RETURNING *
      `;

      const data = authors[0];

      if (!data) {
         return new Response(JSON.stringify({ error: 'Author not found' }), {
            status: 404,
            headers: { 'Content-Type': 'application/json' },
         });
      }

      return new Response(JSON.stringify(data), {
         status: 200,
         headers: { 'Content-Type': 'application/json' },
      });
   } catch (error) {
      console.error('[PUT /api/authors/[id]] Error:', error);
      return new Response(JSON.stringify({ error: 'Internal server error' }), {
         status: 500,
         headers: { 'Content-Type': 'application/json' },
      });
   }
};

// DELETE /api/authors/[id] - Admin only (Soft Delete)
export const DELETE: APIRoute = async (context) => {
   const { params } = context;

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
      const { id } = params;
      if (!id) {
         return new Response(JSON.stringify({ error: 'Author ID is required' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json' },
         });
      }

      const authorId = parseInt(id);

      // Soft delete by setting is_active to false
      const result = await sql`
         UPDATE authors 
         SET is_active = false, updated_at = NOW() 
         WHERE id = ${authorId}
         RETURNING id
      `;

      if (result.length === 0) {
         return new Response(JSON.stringify({ error: 'Author not found' }), {
            status: 404,
            headers: { 'Content-Type': 'application/json' },
         });
      }

      return new Response(JSON.stringify({ success: true }), {
         status: 200,
         headers: { 'Content-Type': 'application/json' },
      });
   } catch (error) {
      console.error('[DELETE /api/authors/[id]] Error:', error);
      return new Response(JSON.stringify({ error: 'Internal server error' }), {
         status: 500,
         headers: { 'Content-Type': 'application/json' },
      });
   }
};
