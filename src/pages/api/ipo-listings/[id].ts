export const prerender = false;

import type { APIRoute } from 'astro';
import sql from '../../../lib/db';
import { isAdmin } from '../../../lib/auth';
import { csrfProtection } from '../../../lib/csrf';

const normalizeIpoListing = (record: any) => {
   if (!record) {
      return record;
   }

   const toNumber = (value: unknown) => (value === null || value === undefined ? null : Number(value));

   const normalizeUnderwriterLink = (entry: any) => {
      if (!entry) {
         return entry;
      }

      return {
         ...entry,
         id: toNumber(entry.id),
         ipo_listing_id: toNumber(entry.ipo_listing_id),
         underwriter_id: toNumber(entry.underwriter_id),
         underwriter: entry.underwriter
            ? {
                 ...entry.underwriter,
                 id: toNumber(entry.underwriter.id),
              }
            : null,
      };
   };

   const normalizePerformanceMetric = (entry: any) => {
      if (!entry) {
         return entry;
      }

      return {
         ...entry,
         id: toNumber(entry.id),
         ipo_listing_id: toNumber(entry.ipo_listing_id),
         metric_value: toNumber(entry.metric_value),
         period_days: toNumber(entry.period_days),
      };
   };

   return {
      ...record,
      shares_offered: toNumber(record.shares_offered),
      total_value: toNumber(record.total_value),
      ipo_price: toNumber(record.ipo_price),
      assets_growth_1y: toNumber(record.assets_growth_1y),
      liabilities_growth_1y: toNumber(record.liabilities_growth_1y),
      revenue_growth_1y: toNumber(record.revenue_growth_1y),
      net_income_growth_1y: toNumber(record.net_income_growth_1y),
      ipo_underwriters: (record.ipo_underwriters || []).map(normalizeUnderwriterLink),
      ipo_performance_metrics: (record.ipo_performance_metrics || []).map(normalizePerformanceMetric),
   };
};

// GET /api/ipo-listings/[id] - Public
export const GET: APIRoute = async ({ params }) => {
   try {
      const id = params.id;
      if (!id) {
         return new Response(JSON.stringify({ error: 'ID is required' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json' },
         });
      }

      const listings = await sql`
         SELECT 
            il.*,
            (
               SELECT COALESCE(json_agg(item), '[]'::json)
               FROM (
                  SELECT 
                     iu.id, iu.ipo_listing_id, iu.underwriter_id,
                     (
                        SELECT json_build_object('id', u.id, 'name', u.name)
                        FROM underwriters u WHERE u.id = iu.underwriter_id
                     ) as underwriter
                  FROM ipo_underwriters iu
                  WHERE iu.ipo_listing_id = il.id
               ) item
            ) as ipo_underwriters,
            (
               SELECT COALESCE(json_agg(m), '[]'::json)
               FROM ipo_performance_metrics m
               WHERE m.ipo_listing_id = il.id
            ) as ipo_performance_metrics
         FROM ipo_listings il
         WHERE il.id = ${parseInt(id)}
      `;

      const data = listings[0];

      if (!data) {
         return new Response(JSON.stringify({ error: 'IPO listing not found' }), {
            status: 404,
            headers: { 'Content-Type': 'application/json' },
         });
      }

      return new Response(JSON.stringify({ data: normalizeIpoListing(data) }), {
         status: 200,
         headers: { 'Content-Type': 'application/json' },
      });
   } catch (error) {
      console.error('[GET /api/ipo-listings/[id]] Error:', error);
      return new Response(JSON.stringify({ error: 'Internal server error' }), {
         status: 500,
         headers: { 'Content-Type': 'application/json' },
      });
   }
};

// PUT /api/ipo-listings/[id] - Admin only
export const PUT: APIRoute = async (context) => {
   // CSRF Protection
   const csrfError = csrfProtection(context);
   if (csrfError) {
      return csrfError;
   }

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
         return new Response(JSON.stringify({ error: 'ID is required' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json' },
         });
      }

      const ipoId = parseInt(id);
      const body = await context.request.json();
      const {
         ticker_symbol,
         company_name,
         ipo_date,
         general_sector,
         specific_sector,
         shares_offered,
         total_value,
         ipo_price,
         underwriter_ids,
         performance_metrics,
         assets_growth_1y,
         liabilities_growth_1y,
         revenue_growth_1y,
         net_income_growth_1y,
         lead_underwriter,
         accounting_firm,
         legal_consultant,
      } = body;

      // Helper: safe number conversion
      const toSafeNumber = (val: unknown): number | null => {
         if (val === null || val === undefined || val === '') return null;
         const num = Number(val);
         return isNaN(num) ? null : num;
      };

      const toSafeBigInt = (val: unknown): bigint | null => {
         if (val === null || val === undefined || val === '') return null;
         try {
            return BigInt(Math.round(Number(val)));
         } catch {
            return null;
         }
      };

      // Update IPO listing
      const updateData: any = {};
      if (ticker_symbol) updateData.ticker_symbol = ticker_symbol;
      if (company_name) updateData.company_name = company_name;
      if (ipo_date) updateData.ipo_date = ipo_date;
      if (general_sector !== undefined) updateData.general_sector = general_sector || null;
      if (specific_sector !== undefined) updateData.specific_sector = specific_sector || null;
      if (shares_offered !== undefined) updateData.shares_offered = toSafeBigInt(shares_offered);
      if (total_value !== undefined) updateData.total_value = toSafeBigInt(total_value);
      if (ipo_price !== undefined) updateData.ipo_price = toSafeNumber(ipo_price);
      if (assets_growth_1y !== undefined) updateData.assets_growth_1y = toSafeNumber(assets_growth_1y);
      if (liabilities_growth_1y !== undefined) updateData.liabilities_growth_1y = toSafeNumber(liabilities_growth_1y);
      if (revenue_growth_1y !== undefined) updateData.revenue_growth_1y = toSafeNumber(revenue_growth_1y);
      if (net_income_growth_1y !== undefined) updateData.net_income_growth_1y = toSafeNumber(net_income_growth_1y);
      if (lead_underwriter !== undefined) updateData.lead_underwriter = lead_underwriter || null;
      if (accounting_firm !== undefined) updateData.accounting_firm = accounting_firm || null;
      if (legal_consultant !== undefined) updateData.legal_consultant = legal_consultant || null;

      await sql`
         UPDATE ipo_listings
         SET ${sql(updateData)}, updated_at = NOW()
         WHERE id = ${ipoId}
      `;

      // Update underwriters if provided
      if (underwriter_ids !== undefined) {
         await sql`DELETE FROM ipo_underwriters WHERE ipo_listing_id = ${ipoId}`;
         if (underwriter_ids.length > 0) {
            for (const uid of underwriter_ids) {
               const underwriterId = typeof uid === 'string' ? parseInt(uid, 10) : Number(uid);
               if (isNaN(underwriterId) || underwriterId <= 0) continue;
               await sql`INSERT INTO ipo_underwriters (ipo_listing_id, underwriter_id) VALUES (${ipoId}, ${underwriterId})`;
            }
         }
      }

      // Update performance metrics if provided
      if (performance_metrics !== undefined) {
         await sql`DELETE FROM ipo_performance_metrics WHERE ipo_listing_id = ${ipoId}`;
         if (performance_metrics.length > 0) {
            for (const metric of performance_metrics) {
               await sql`
                  INSERT INTO ipo_performance_metrics (ipo_listing_id, metric_name, metric_value, period_days)
                  VALUES (${ipoId}, ${metric.metric_name || 'return'}, ${toSafeNumber(metric.metric_value) as any}, ${toSafeNumber(metric.period_days) as any})
               `;
            }
         }
      }

      // Fetch the complete IPO listing
      const completeListings = await sql`
         SELECT 
            il.*,
            (
               SELECT COALESCE(json_agg(item), '[]'::json)
               FROM (
                  SELECT 
                     iu.id, iu.ipo_listing_id, iu.underwriter_id,
                     (
                        SELECT json_build_object('id', u.id, 'name', u.name)
                        FROM underwriters u WHERE u.id = iu.underwriter_id
                     ) as underwriter
                  FROM ipo_underwriters iu
                  WHERE iu.ipo_listing_id = il.id
               ) item
            ) as ipo_underwriters,
            (
               SELECT COALESCE(json_agg(m), '[]'::json)
               FROM ipo_performance_metrics m
               WHERE m.ipo_listing_id = il.id
            ) as ipo_performance_metrics
         FROM ipo_listings il
         WHERE il.id = ${ipoId}
      `;

      return new Response(JSON.stringify({ data: normalizeIpoListing(completeListings[0]) }), {
         status: 200,
         headers: { 'Content-Type': 'application/json' },
      });
   } catch (error: any) {
      console.error('[PUT /api/ipo-listings/[id]] Error:', error);
      const errorMessage = error?.message || 'Internal server error';
      return new Response(JSON.stringify({ error: errorMessage }), {
         status: 500,
         headers: { 'Content-Type': 'application/json' },
      });
   }
};

// DELETE /api/ipo-listings/[id] - Admin only
export const DELETE: APIRoute = async (context) => {
   // CSRF Protection
   const csrfError = csrfProtection(context);
   if (csrfError) {
      return csrfError;
   }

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
         return new Response(JSON.stringify({ error: 'ID is required' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json' },
         });
      }

      const result = await sql`
         DELETE FROM ipo_listings WHERE id = ${parseInt(id)}
         RETURNING id
      `;

      if (result.length === 0) {
         return new Response(JSON.stringify({ error: 'IPO listing not found' }), {
            status: 404,
            headers: { 'Content-Type': 'application/json' },
         });
      }

      return new Response(JSON.stringify({ message: 'IPO listing deleted successfully' }), {
         status: 200,
         headers: { 'Content-Type': 'application/json' },
      });
   } catch (error) {
      console.error('[DELETE /api/ipo-listings/[id]] Error:', error);
      return new Response(JSON.stringify({ error: 'Internal server error' }), {
         status: 500,
         headers: { 'Content-Type': 'application/json' },
      });
   }
};
