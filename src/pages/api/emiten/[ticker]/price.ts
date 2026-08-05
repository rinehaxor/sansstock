export const prerender = false;

import type { APIRoute } from 'astro';
import { getEmitenPrice } from '../../../../lib/emiten';

export const GET: APIRoute = async ({ params }) => {
   const { ticker } = params;

   if (!ticker) {
      return new Response(JSON.stringify({ error: 'Ticker is required' }), {
         status: 400,
         headers: { 'Content-Type': 'application/json' },
      });
   }

   const data = await getEmitenPrice(ticker.toUpperCase());

   // Jika gagal semua sumber (Yahoo + Stooq + DB stale), return 404
   if (!data) {
      return new Response(JSON.stringify({ error: 'Data harga tidak tersedia', ticker: ticker.toUpperCase() }), {
         status: 404,
         headers: {
            'Content-Type': 'application/json',
            'Cache-Control': 'no-store', // jangan cache kegagalan
         },
      });
   }

   return new Response(JSON.stringify(data), {
      status: 200,
      headers: {
         'Content-Type': 'application/json',
         'Cache-Control': 'public, max-age=60, s-maxage=60',
      },
   });
};
