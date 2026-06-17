export const prerender = false;

import type { APIRoute } from 'astro';
import { getAuthenticatedUser, isAdmin } from '../../../lib/auth';
import { csrfProtection } from '../../../lib/csrf';
import sql from '../../../lib/db';

// POST /api/ipo-listings/import - Admin only
// Accepts JSON array of IPO listings with the following structure:
// [
//   {
//     ticker_symbol: "FAPA",
//     company_name: "PT FAP Agri Tbk",
//     ipo_date: "2021-01-04",
//     general_sector: "Consumer Non-Cyclicals",
//     specific_sector: "Agricultural Products",
//     shares_offered: 1001718,
//     total_value: 3629411800,
//     ipo_price: 1840,
//     underwriters: "PT BCA Sekuritas",
//     performance_metrics: [
//       { metric_name: "return", metric_value: 25, period_days: 1 },
//       { metric_name: "return", metric_value: 42, period_days: 7 },
//       ...
//     ]
//   }
// ]
export const POST: APIRoute = async (context) => {
   // CSRF Protection
   const csrfError = csrfProtection(context);
   if (csrfError) {
      return csrfError;
   }

   const user = await getAuthenticatedUser(context);
   if (!user) {
      return new Response(JSON.stringify({ error: 'Unauthorized - Please login' }), {
         status: 401,
         headers: { 'Content-Type': 'application/json' },
      });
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
      const { data: ipoDataArray } = body;

      if (!Array.isArray(ipoDataArray) || ipoDataArray.length === 0) {
         return new Response(JSON.stringify({ error: 'Invalid data: Expected an array of IPO listings' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json' },
         });
      }

      const results = {
         success: 0,
         failed: 0,
         errors: [] as string[],
         imported: [] as any[],
      };

      // Process each IPO listing
      for (const ipoData of ipoDataArray) {
         try {
            const {
               ticker_symbol,
               company_name,
               ipo_date,
               general_sector,
               specific_sector,
               shares_offered,
               total_value,
               ipo_price,
               underwriters,
               performance_metrics = [],
               assets_growth_1y,
               liabilities_growth_1y,
               revenue_growth_1y,
               net_income_growth_1y,
               lead_underwriter,
               accounting_firm,
               legal_consultant,
            } = ipoData;

            // Validation
            if (!ticker_symbol || !company_name || !ipo_date) {
               results.failed++;
               results.errors.push(`Missing required fields for ${ticker_symbol || 'unknown'}: ticker_symbol, company_name, ipo_date`);
               continue;
            }

            // Parse underwriters (can be string or array)
            let underwriterNames: string[] = [];
            if (typeof underwriters === 'string') {
               // Split by semicolon or comma
               underwriterNames = underwriters
                  .split(/[;,]/)
                  .map((name) => name.trim())
                  .filter((name) => name.length > 0);
            } else if (Array.isArray(underwriters)) {
               underwriterNames = underwriters.map((name) => String(name).trim()).filter((name) => name.length > 0);
            }

            // Get or create underwriters
            const underwriterIds: number[] = [];
            for (const underwriterName of underwriterNames) {
               const existingRows = await sql`
                  SELECT id FROM underwriters WHERE name = ${underwriterName} LIMIT 1
               `;

               if (existingRows.length > 0) {
                  underwriterIds.push(existingRows[0].id);
               } else {
                  // Create new underwriter
                  const newRows = await sql`
                     INSERT INTO underwriters (name) VALUES (${underwriterName}) RETURNING id
                  `;
                  if (newRows.length > 0) {
                     underwriterIds.push(newRows[0].id);
                  }
               }
            }

            // Upsert IPO listing (update if exists, insert if not)
            const existingRows = await sql`
               SELECT id FROM ipo_listings WHERE ticker_symbol = ${ticker_symbol} LIMIT 1
            `;

            let ipoListingId: number;

            if (existingRows.length > 0) {
               // Update existing listing
               const updatedRows = await sql`
                  UPDATE ipo_listings SET
                     company_name = ${company_name},
                     ipo_date = ${ipo_date},
                     general_sector = ${general_sector || null},
                     specific_sector = ${specific_sector || null},
                     shares_offered = ${shares_offered ? BigInt(shares_offered) : null},
                     total_value = ${total_value || null},
                     ipo_price = ${ipo_price || null},
                     assets_growth_1y = ${assets_growth_1y ?? null},
                     liabilities_growth_1y = ${liabilities_growth_1y ?? null},
                     revenue_growth_1y = ${revenue_growth_1y ?? null},
                     net_income_growth_1y = ${net_income_growth_1y ?? null},
                     lead_underwriter = ${lead_underwriter || null},
                     accounting_firm = ${accounting_firm || null},
                     legal_consultant = ${legal_consultant || null}
                  WHERE ticker_symbol = ${ticker_symbol}
                  RETURNING id
               `;

               if (updatedRows.length === 0) {
                  results.failed++;
                  results.errors.push(`Error updating ${ticker_symbol}: no rows returned`);
                  continue;
               }

               ipoListingId = updatedRows[0].id;
            } else {
               // Insert new listing
               const insertedRows = await sql`
                  INSERT INTO ipo_listings (
                     ticker_symbol, company_name, ipo_date, general_sector, specific_sector,
                     shares_offered, total_value, ipo_price,
                     assets_growth_1y, liabilities_growth_1y, revenue_growth_1y, net_income_growth_1y,
                     lead_underwriter, accounting_firm, legal_consultant
                  ) VALUES (
                     ${ticker_symbol}, ${company_name}, ${ipo_date},
                     ${general_sector || null}, ${specific_sector || null},
                     ${shares_offered ? BigInt(shares_offered) : null},
                     ${total_value || null}, ${ipo_price || null},
                     ${assets_growth_1y ?? null}, ${liabilities_growth_1y ?? null},
                     ${revenue_growth_1y ?? null}, ${net_income_growth_1y ?? null},
                     ${lead_underwriter || null}, ${accounting_firm || null}, ${legal_consultant || null}
                  )
                  RETURNING id
               `;

               if (insertedRows.length === 0) {
                  results.failed++;
                  results.errors.push(`Error inserting ${ticker_symbol}: no rows returned`);
                  continue;
               }

               ipoListingId = insertedRows[0].id;
            }

            // Update underwriters for this IPO
            // Delete existing underwriters
            await sql`DELETE FROM ipo_underwriters WHERE ipo_listing_id = ${ipoListingId}`;

            // Add new underwriters
            if (underwriterIds.length > 0) {
               for (const underwriterId of underwriterIds) {
                  await sql`
                     INSERT INTO ipo_underwriters (ipo_listing_id, underwriter_id)
                     VALUES (${ipoListingId}, ${underwriterId})
                  `;
               }
            }

            // Update performance metrics
            // Delete existing metrics
            await sql`DELETE FROM ipo_performance_metrics WHERE ipo_listing_id = ${ipoListingId}`;

            // Add new metrics
            if (performance_metrics.length > 0) {
               const metrics = performance_metrics
                  .filter((metric: any) => metric.metric_value !== null && metric.metric_value !== undefined);

               for (const metric of metrics) {
                  await sql`
                     INSERT INTO ipo_performance_metrics (ipo_listing_id, metric_name, metric_value, period_days)
                     VALUES (
                        ${ipoListingId},
                        ${metric.metric_name || 'return'},
                        ${metric.metric_value},
                        ${metric.period_days || null}
                     )
                  `;
               }
            }

            results.success++;
            results.imported.push({
               ticker_symbol,
               id: ipoListingId,
            });
         } catch (error) {
            results.failed++;
            results.errors.push(`Error processing ${ipoData.ticker_symbol || 'unknown'}: ${error instanceof Error ? error.message : 'Unknown error'}`);
         }
      }

      return new Response(
         JSON.stringify({
            message: `Import completed: ${results.success} successful, ${results.failed} failed`,
            results,
         }),
         {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
         }
      );
   } catch (error) {
      return new Response(JSON.stringify({ error: error instanceof Error ? error.message : 'Internal server error' }), {
         status: 500,
         headers: { 'Content-Type': 'application/json' },
      });
   }
};
