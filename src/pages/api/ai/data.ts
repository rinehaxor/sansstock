import type { APIRoute } from 'astro';
import sql from '../../../lib/db';
import { publicRateLimit } from '../../../lib/ratelimit';

// GET /api/ai/data - Get list underwriter dan sektor untuk dropdown
export const GET: APIRoute = async (context) => {
   const rateLimitError = publicRateLimit(context);
   if (rateLimitError) {
      return rateLimitError;
   }

   try {
      const type = context.url.searchParams.get('type'); // 'underwriters' atau 'sectors'

      if (type === 'underwriters') {
         // Fetch all underwriters using PostgreSQL
         const underwriters = await sql`
        SELECT id, name FROM underwriters ORDER BY name ASC
      `;

         return new Response(
            JSON.stringify({
               success: true,
               data: underwriters || [],
            }),
            {
               status: 200,
               headers: { 'Content-Type': 'application/json' },
            }
         );
      } else if (type === 'sectors') {
         // Fetch unique sectors from IPO listings using SQL UNION for efficiency
         const sectors = await sql`
        SELECT DISTINCT general_sector as name FROM ipo_listings WHERE general_sector IS NOT NULL
        UNION
        SELECT DISTINCT specific_sector as name FROM ipo_listings WHERE specific_sector IS NOT NULL
        ORDER BY name ASC
      `;

         return new Response(
            JSON.stringify({
               success: true,
               data: sectors || [],
            }),
            {
               status: 200,
               headers: { 'Content-Type': 'application/json' },
            }
         );
      } else {
         return new Response(JSON.stringify({ error: 'Invalid type. Use "underwriters" or "sectors"' }), { status: 400, headers: { 'Content-Type': 'application/json' } });
      }
   } catch (error: any) {
      console.error('Error in AI data API:', error);
      return new Response(
         JSON.stringify({
            error: error.message || 'Internal server error',
         }),
         { status: 500, headers: { 'Content-Type': 'application/json' } }
      );
   }
};
