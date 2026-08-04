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

   // Jika gagal (misalnya VPS diblokir Yahoo), return 200 dengan data null
   // agar client-side fallback bisa mendeteksi dan fetch sendiri
   if (!data) {
      return new Response(JSON.stringify({ data: null, fallback: true, ticker: ticker.toUpperCase() }), {
         status: 200,
         headers: {
            'Content-Type': 'application/json',
            'Cache-Control': 'public, max-age=30', // cache pendek karena gagal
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
