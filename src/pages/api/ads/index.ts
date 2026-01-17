import type { APIRoute } from 'astro';
import sql from '../../../lib/db';
import { isAdmin } from '../../../lib/auth';
import { csrfProtection } from '../../../lib/csrf';

// GET /api/ads - Public read
export const GET: APIRoute = async () => {
   try {
      const data = await sql`
         SELECT * FROM ads 
         ORDER BY created_at DESC
      `;

      return new Response(JSON.stringify(data), {
         status: 200,
         headers: { 'Content-Type': 'application/json' },
      });
   } catch (error) {
      console.error('[GET /api/ads] Error:', error);
      return new Response(JSON.stringify({ error: 'Failed to fetch ads' }), {
         status: 500,
         headers: { 'Content-Type': 'application/json' },
      });
   }
};

// POST /api/ads - Admin only
export const POST: APIRoute = async (context) => {
   const { request } = context;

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
      const body = await request.json();
      const { name, position, location, ad_code } = body;

      if (!name || !position || !ad_code) {
         return new Response(JSON.stringify({ error: 'Missing required fields' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json' },
         });
      }

      const insertData = {
         name,
         position,
         location: location || 'all',
         ad_code,
         is_active: true,
         created_at: new Date(),
         updated_at: new Date(),
      };

      const ads = await sql`
         INSERT INTO ads ${sql(insertData)}
         RETURNING *
      `;

      const data = ads[0];

      return new Response(JSON.stringify(data), {
         status: 201,
         headers: { 'Content-Type': 'application/json' },
      });
   } catch (error) {
      console.error('[POST /api/ads] Error:', error);
      return new Response(JSON.stringify({ error: 'Failed to create ad' }), {
         status: 500,
         headers: { 'Content-Type': 'application/json' },
      });
   }
};
