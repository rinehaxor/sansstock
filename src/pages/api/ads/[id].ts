import type { APIRoute } from 'astro';
import sql from '../../../lib/db';
import { isAdmin } from '../../../lib/auth';
import { csrfProtection } from '../../../lib/csrf';

// GET /api/ads/[id] - Public read
export const GET: APIRoute = async ({ params }) => {
   try {
      const { id } = params;
      if (!id) {
         return new Response(JSON.stringify({ error: 'Ad ID is required' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json' },
         });
      }

      const ads = await sql`
         SELECT * FROM ads WHERE id = ${parseInt(id)}
      `;

      const data = ads[0];

      if (!data) {
         return new Response(JSON.stringify({ error: 'Ad not found' }), {
            status: 404,
            headers: { 'Content-Type': 'application/json' },
         });
      }

      return new Response(JSON.stringify(data), {
         status: 200,
         headers: { 'Content-Type': 'application/json' },
      });
   } catch (error) {
      console.error('[GET /api/ads/[id]] Error:', error);
      return new Response(JSON.stringify({ error: 'Internal server error' }), {
         status: 500,
         headers: { 'Content-Type': 'application/json' },
      });
   }
};

// PUT /api/ads/[id] - Admin only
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
         return new Response(JSON.stringify({ error: 'Ad ID is required' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json' },
         });
      }

      const adId = parseInt(id);
      const body = await request.json();

      const updateData = {
         ...body,
         updated_at: new Date(),
      };

      const ads = await sql`
         UPDATE ads
         SET ${sql(updateData)}
         WHERE id = ${adId}
         RETURNING *
      `;

      const data = ads[0];

      if (!data) {
         return new Response(JSON.stringify({ error: 'Ad not found' }), {
            status: 404,
            headers: { 'Content-Type': 'application/json' },
         });
      }

      return new Response(JSON.stringify(data), {
         status: 200,
         headers: { 'Content-Type': 'application/json' },
      });
   } catch (error) {
      console.error('[PUT /api/ads/[id]] Error:', error);
      return new Response(JSON.stringify({ error: 'Failed to update ad' }), {
         status: 500,
         headers: { 'Content-Type': 'application/json' },
      });
   }
};

// DELETE /api/ads/[id] - Admin only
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
         return new Response(JSON.stringify({ error: 'Ad ID is required' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json' },
         });
      }

      const adId = parseInt(id);

      const result = await sql`
         DELETE FROM ads WHERE id = ${adId}
         RETURNING id
      `;

      if (result.length === 0) {
         return new Response(JSON.stringify({ error: 'Ad not found' }), {
            status: 404,
            headers: { 'Content-Type': 'application/json' },
         });
      }

      return new Response(JSON.stringify({ success: true }), {
         status: 200,
         headers: { 'Content-Type': 'application/json' },
      });
   } catch (error) {
      console.error('[DELETE /api/ads/[id]] Error:', error);
      return new Response(JSON.stringify({ error: 'Failed to delete ad' }), {
         status: 500,
         headers: { 'Content-Type': 'application/json' },
      });
   }
};
