import type { APIRoute } from 'astro';
import sql from '../../../lib/db';
import { getAuthenticatedUser } from '../../../lib/auth';

export const POST: APIRoute = async (context) => {
   try {
      // Verify authentication
      const user = await getAuthenticatedUser(context);
      if (!user) {
         return new Response(JSON.stringify({ error: 'Unauthorized' }), {
            status: 401,
            headers: { 'Content-Type': 'application/json' },
         });
      }

      const body = await context.request.json();

      // Validate required fields
      if (!body.name || !body.slug) {
         return new Response(JSON.stringify({ error: 'Name and slug are required' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json' },
         });
      }

      // Check if slug is unique
      const existing = await sql`
         SELECT id FROM authors WHERE slug = ${body.slug} LIMIT 1
      `;

      if (existing.length > 0) {
         return new Response(JSON.stringify({ error: 'Slug already exists' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json' },
         });
      }

      // Insert author
      const columns = ['name', 'slug', 'email', 'bio', 'job_title', 'photo_url', 'credentials', 'expertise_areas', 'social_links', 'is_active'];
      const insertData: any = {
         name: body.name,
         slug: body.slug,
         email: body.email || null,
         bio: body.bio || null,
         job_title: body.job_title || null,
         photo_url: body.photo_url || null,
         // credentials and expertise_areas are native Postgres text[] columns, not jsonb -- see
         // the PUT handler in [id].ts for why those two must stay raw arrays while social_links
         // (a keyed object) gets stringified.
         credentials: body.credentials || null,
         expertise_areas: body.expertise_areas || null,
         social_links: body.social_links ? JSON.stringify(body.social_links) : null,
         is_active: body.is_active !== false,
      };

      const result = await sql`
         INSERT INTO authors ${sql(insertData, columns as any)}
         RETURNING *
      `;

      return new Response(JSON.stringify(result[0]), {
         status: 201,
         headers: { 'Content-Type': 'application/json' },
      });
   } catch (error) {
      console.error('Error:', error);
      return new Response(JSON.stringify({ error: 'Internal server error' }), {
         status: 500,
         headers: { 'Content-Type': 'application/json' },
      });
   }
};

export const GET: APIRoute = async (context) => {
   try {
      // Verify authentication
      const user = await getAuthenticatedUser(context);
      if (!user) {
         return new Response(JSON.stringify({ error: 'Unauthorized' }), {
            status: 401,
            headers: { 'Content-Type': 'application/json' },
         });
      }

      const authors = await sql`
         SELECT * FROM authors ORDER BY name
      `;

      return new Response(JSON.stringify(authors), {
         status: 200,
         headers: { 'Content-Type': 'application/json' },
      });
   } catch (error) {
      console.error('Error:', error);
      return new Response(JSON.stringify({ error: 'Internal server error' }), {
         status: 500,
         headers: { 'Content-Type': 'application/json' },
      });
   }
};
