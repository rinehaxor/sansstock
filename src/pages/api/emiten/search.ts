// API: GET /api/emiten/search?q=HEA
// Ticker autocomplete for the editor's "Chart Saham" dialog: active emiten whose ticker or
// cached company name matches, exact/prefix ticker matches first. Public, read-only data.
export const prerender = false;

import type { APIRoute } from 'astro';
import sql from '../../../lib/db';

export const GET: APIRoute = async ({ url }) => {
   const q = (url.searchParams.get('q') || '').trim().replace(/[%_\\]/g, '').slice(0, 40);
   if (q.length === 0) {
      return new Response(JSON.stringify({ data: [] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
   }

   const upper = q.toUpperCase();
   try {
      const rows = await sql<{ ticker: string; name: string | null }[]>`
         SELECT e.ticker, (epc.data->>'name') AS name
         FROM emiten e
         LEFT JOIN emiten_price_cache epc ON epc.ticker = e.ticker
         WHERE e.is_active = true
           AND (e.ticker ILIKE ${upper + '%'} OR (epc.data->>'name') ILIKE ${'%' + q + '%'})
         ORDER BY (e.ticker = ${upper}) DESC, (e.ticker ILIKE ${upper + '%'}) DESC, e.ticker ASC
         LIMIT 8
      `;
      return new Response(JSON.stringify({ data: rows }), {
         status: 200,
         headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=300' },
      });
   } catch (err) {
      console.error('[emiten search]', err);
      return new Response(JSON.stringify({ data: [], error: 'Database error' }), { status: 500, headers: { 'Content-Type': 'application/json' } });
   }
};
