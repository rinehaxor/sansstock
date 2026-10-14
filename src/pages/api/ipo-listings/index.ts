export const prerender = false;

import type { APIRoute } from 'astro';
import sql from '../../../lib/db';
import { isAdmin } from '../../../lib/auth';
import { csrfProtection } from '../../../lib/csrf';
import { apiRateLimit, publicRateLimit } from '../../../lib/ratelimit';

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

// GET /api/ipo-listings - Public
// Upper bound on rows a single GET can return (see articles endpoint)
const MAX_PAGE_SIZE = 50;

export const GET: APIRoute = async (context) => {
   const rateLimitError = publicRateLimit(context);
   if (rateLimitError) {
      return rateLimitError;
   }

   const { url } = context;

   try {
      const searchParams = url.searchParams;
      const page = Math.max(parseInt(searchParams.get('page') || '1') || 1, 1);
      const limit = Math.min(Math.max(parseInt(searchParams.get('limit') || '10') || 10, 1), MAX_PAGE_SIZE);
      const tickerSymbol = searchParams.get('ticker_symbol');
      const search = searchParams.get('search');
      const ids = searchParams.get('ids');

      const offset = (page - 1) * limit;

      let whereClause = sql``;

      if (ids) {
         const idArray = ids
            .split(',')
            .map((id) => parseInt(id.trim()))
            .filter((id) => !isNaN(id));
         if (idArray.length > 0) {
            whereClause = sql`WHERE id IN (${idArray})`;
         }
      } else if (tickerSymbol) {
         whereClause = sql`WHERE ticker_symbol = ${tickerSymbol}`;
      } else if (search) {
         whereClause = sql`WHERE ticker_symbol ILIKE ${'%' + search + '%'} OR company_name ILIKE ${'%' + search + '%'} OR general_sector ILIKE ${'%' + search + '%'} OR specific_sector ILIKE ${'%' + search + '%'}`;
      }

      const totalResult = await sql`
         SELECT count(*) as count FROM ipo_listings ${whereClause}
      `;
      const count = parseInt(totalResult[0].count);

      const data = await sql`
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
         ${whereClause}
         ORDER BY il.ipo_date DESC
         LIMIT ${limit} OFFSET ${offset}
      `;

      return new Response(
         JSON.stringify({
            data: (data || []).map(normalizeIpoListing),
            total: count || 0,
            page,
            limit,
            totalPages: Math.ceil((count || 0) / limit),
         }),
         {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
         }
      );
   } catch (error) {
      console.error('[GET /api/ipo-listings] Error:', error);
      return new Response(JSON.stringify({ error: 'Internal server error' }), {
         status: 500,
         headers: { 'Content-Type': 'application/json' },
      });
   }
};

// POST /api/ipo-listings - Admin only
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
      return new Response(JSON.stringify({ error: 'Forbidden - Admin access required' }), {
         status: 403,
         headers: { 'Content-Type': 'application/json' },
      });
   }

   try {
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
         underwriter_ids = [],
         performance_metrics = [],
         assets_growth_1y,
         liabilities_growth_1y,
         revenue_growth_1y,
         net_income_growth_1y,
         lead_underwriter,
         accounting_firm,
         legal_consultant,
      } = body;

      if (!ticker_symbol || !company_name || !ipo_date) {
         return new Response(JSON.stringify({ error: 'Missing required fields' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json' },
         });
      }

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

      // 1. Create IPO listing
      const listings = await sql`
         INSERT INTO ipo_listings (
            ticker_symbol, company_name, ipo_date, general_sector, specific_sector,
            shares_offered, total_value, ipo_price, assets_growth_1y, liabilities_growth_1y,
            revenue_growth_1y, net_income_growth_1y, lead_underwriter, accounting_firm, legal_consultant
         ) VALUES (
            ${ticker_symbol}, ${company_name}, ${ipo_date}, ${general_sector || null}, ${specific_sector || null},
            ${toSafeBigInt(shares_offered) as any}, 
            ${toSafeBigInt(total_value) as any}, 
            ${toSafeNumber(ipo_price) as any},
            ${toSafeNumber(assets_growth_1y) as any}, ${toSafeNumber(liabilities_growth_1y) as any},
            ${toSafeNumber(revenue_growth_1y) as any}, ${toSafeNumber(net_income_growth_1y) as any},
            ${(lead_underwriter || null) as any}, ${(accounting_firm || null) as any}, ${(legal_consultant || null) as any}
         )
         RETURNING *
      `;

      const ipoListing = listings[0];

      // 2. Add underwriters
      if (underwriter_ids.length > 0) {
         for (const uid of underwriter_ids) {
            const underwriterId = typeof uid === 'string' ? parseInt(uid, 10) : Number(uid);
            if (isNaN(underwriterId) || underwriterId <= 0) continue;
            await sql`
               INSERT INTO ipo_underwriters (ipo_listing_id, underwriter_id)
               VALUES (${ipoListing.id}, ${underwriterId})
            `;
         }
      }

      // 3. Add performance metrics
      if (performance_metrics.length > 0) {
         for (const metric of performance_metrics) {
            await sql`
               INSERT INTO ipo_performance_metrics (ipo_listing_id, metric_name, metric_value, period_days)
               VALUES (${ipoListing.id}, ${metric.metric_name || 'return'}, ${toSafeNumber(metric.metric_value) as any}, ${toSafeNumber(metric.period_days) as any})
            `;
         }
      }

      // 4. Return complete data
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
         WHERE il.id = ${ipoListing.id}
      `;

      return new Response(JSON.stringify({ data: normalizeIpoListing(completeListings[0]) }), {
         status: 201,
         headers: { 'Content-Type': 'application/json' },
      });
   } catch (error: any) {
      console.error('[POST /api/ipo-listings] Error:', error);
      const errorMessage = error?.message || 'Internal server error';
      return new Response(JSON.stringify({ error: errorMessage }), {
         status: 500,
         headers: { 'Content-Type': 'application/json' },
      });
   }
};
