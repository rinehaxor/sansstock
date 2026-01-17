export const prerender = false;

import type { APIRoute } from 'astro';
import sql from '../../../lib/db';
import { isAdmin } from '../../../lib/auth';
import { csrfProtection } from '../../../lib/csrf';
import { publicRateLimit, apiRateLimit } from '../../../lib/ratelimit';
import { createErrorResponse, createValidationErrorResponse } from '../../../lib/error-handler';
import { safeValidateAndSanitize, underwriterSchema } from '../../../lib/validation';

// GET /api/underwriters - Public
export const GET: APIRoute = async (context) => {
   const rateLimitError = publicRateLimit(context);
   if (rateLimitError) {
      return rateLimitError;
   }

   try {
      const searchParams = context.url.searchParams;
      const search = searchParams.get('search');
      const includeStats = searchParams.get('include_stats') === 'true';

      let data;
      if (includeStats) {
         // Get underwriters with their IPO performance stats
         data = await sql`
            SELECT 
               u.*,
               (
                  SELECT COALESCE(json_agg(item), '[]'::json)
                  FROM (
                     SELECT 
                        il.id, il.ticker_symbol, il.company_name, il.ipo_date,
                        (
                           SELECT COALESCE(json_agg(m), '[]'::json)
                           FROM ipo_performance_metrics m
                           WHERE m.ipo_listing_id = il.id
                        ) as ipo_performance_metrics
                     FROM ipo_underwriters iu
                     JOIN ipo_listings il ON iu.ipo_listing_id = il.id
                     WHERE iu.underwriter_id = u.id
                  ) item
               ) as ipo_underwriters
            FROM underwriters u
            ${search ? sql`WHERE u.name ILIKE ${'%' + search + '%'}` : sql``}
            ORDER BY u.name ASC
         `;
      } else {
         data = await sql`
            SELECT * FROM underwriters
            ${search ? sql`WHERE name ILIKE ${'%' + search + '%'}` : sql``}
            ORDER BY name ASC
         `;
      }

      // If includeStats is true, post-process stats like in original
      let dataWithStats: any[] = data;
      if (includeStats && data && data.length > 0) {
         dataWithStats = data.map((underwriter: any) => {
            const ipoListings = underwriter.ipo_underwriters || [];
            const allMetrics: any[] = [];

            ipoListings.forEach((ipo: any) => {
               const metrics = ipo.ipo_performance_metrics || [];
               allMetrics.push(...metrics);
            });

            const metricsByPeriod: Record<number, number[]> = {};
            allMetrics.forEach((metric: any) => {
               const period = parseInt(metric.period_days);
               const value = parseFloat(metric.metric_value);
               if (period && !isNaN(value)) {
                  if (!metricsByPeriod[period]) {
                     metricsByPeriod[period] = [];
                  }
                  metricsByPeriod[period].push(value);
               }
            });

            const avgPerformance: Record<number, number> = {};
            Object.keys(metricsByPeriod).forEach((period) => {
               const p = parseInt(period);
               const values = metricsByPeriod[p];
               const avg = values.reduce((a, b) => a + b, 0) / values.length;
               avgPerformance[p] = parseFloat(avg.toFixed(2));
            });

            return {
               ...underwriter,
               total_ipos: ipoListings.length,
               avg_performance: avgPerformance,
               ipo_listings: ipoListings,
            };
         });
      }

      return new Response(
         JSON.stringify({
            data: dataWithStats || [],
            total: data?.length || 0,
         }),
         {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
         }
      );
   } catch (error) {
      console.error('[GET /api/underwriters] Error:', error);
      return createErrorResponse(error, 500, 'GET /api/underwriters');
   }
};

// POST /api/underwriters - Admin only
export const POST: APIRoute = async (context) => {
   const rateLimitError = apiRateLimit(context);
   if (rateLimitError) {
      return rateLimitError;
   }

   const csrfError = csrfProtection(context);
   if (csrfError) {
      return csrfError;
   }

   const admin = await isAdmin(context);
   if (!admin) {
      return createErrorResponse('FORBIDDEN', 403, 'POST /api/underwriters');
   }

   try {
      const body = await context.request.json();
      const validationResult = safeValidateAndSanitize(underwriterSchema, body);

      if (!validationResult.success) {
         return createValidationErrorResponse(validationResult.error.errors);
      }

      const { name } = validationResult.data;

      // Upsert logic using PostgreSQL
      const underwriters = await sql`
         INSERT INTO underwriters (name)
         VALUES (${name})
         ON CONFLICT (name) DO UPDATE 
         SET updated_at = NOW()
         RETURNING *
      `;

      const data = underwriters[0];

      return new Response(JSON.stringify({ data }), {
         status: 201,
         headers: { 'Content-Type': 'application/json' },
      });
   } catch (error) {
      console.error('[POST /api/underwriters] Error:', error);
      return createErrorResponse(error, 500, 'POST /api/underwriters');
   }
};
