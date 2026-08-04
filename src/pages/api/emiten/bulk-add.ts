// API: POST /api/emiten/bulk-add
// Tambah satu atau banyak emiten sekaligus ke DB
export const prerender = false;

import type { APIRoute } from 'astro';
import sql from '../../../lib/db';
import { validateAndRefreshSession } from '../../../lib/auth-session';

export const POST: APIRoute = async ({ request, cookies, redirect }) => {
   // Auth check
   const sessionResult = await validateAndRefreshSession({ cookies, redirect } as any);
   if (!sessionResult.isValid) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 });
   }

   let body: { tickers?: string[]; isActive?: boolean };
   try {
      body = await request.json();
   } catch {
      return new Response(JSON.stringify({ error: 'Invalid JSON body' }), { status: 400 });
   }

   const { tickers = [], isActive = true } = body;

   if (!Array.isArray(tickers) || tickers.length === 0) {
      return new Response(JSON.stringify({ error: 'tickers harus berupa array dan tidak boleh kosong' }), { status: 400 });
   }

   // Sanitize & deduplicate
   const cleanTickers = [
      ...new Set(
         tickers
            .map((t) =>
               String(t)
                  .trim()
                  .toUpperCase()
                  .replace('.JK', '')
                  .replace(/[^A-Z0-9]/g, ''),
            )
            .filter((t) => t.length >= 2 && t.length <= 10),
      ),
   ];

   if (cleanTickers.length === 0) {
      return new Response(JSON.stringify({ error: 'Tidak ada ticker valid' }), { status: 400 });
   }

   try {
      // Cek yang sudah ada
      const existing = await sql`SELECT ticker FROM emiten WHERE ticker = ANY(${cleanTickers})`;
      const existingSet = new Set(existing.map((r: any) => r.ticker));
      const newTickers = cleanTickers.filter((t) => !existingSet.has(t));

      // Dapatkan sort_order max saat ini
      const maxOrderResult = await sql`SELECT COALESCE(MAX(sort_order), 0) as max_order FROM emiten`;
      const maxOrder = parseInt(maxOrderResult[0]?.max_order || '0');

      let inserted = 0;
      if (newTickers.length > 0) {
         const rows = newTickers.map((ticker, idx) => ({
            ticker,
            tag_slug: ticker.toLowerCase(),
            is_active: isActive,
            sort_order: maxOrder + idx + 1,
         }));

         await sql`
				INSERT INTO emiten ${sql(rows, 'ticker', 'tag_slug', 'is_active', 'sort_order')}
				ON CONFLICT (ticker) DO NOTHING
			`;
         inserted = newTickers.length;
      }

      return new Response(
         JSON.stringify({
            success: true,
            inserted,
            skipped: existingSet.size,
            total: cleanTickers.length,
            newTickers,
         }),
         { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
   } catch (err: any) {
      console.error('[bulk-add emiten]', err);
      return new Response(JSON.stringify({ error: err.message || 'Database error' }), { status: 500 });
   }
};
