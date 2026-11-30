export const prerender = false;

import type { APIRoute } from 'astro';
import { getEmitenHistory } from '../../../../lib/emiten';
import { getIdxEmitenHistory } from '../../../../lib/server/idx-api';

const VALID_RANGES = ['1mo', '3mo', '6mo', '1y', '2y', '5y'] as const;
type Range = (typeof VALID_RANGES)[number];

export const GET: APIRoute = async ({ params, url }) => {
   const { ticker } = params;
   const range = (url.searchParams.get('range') ?? '1y') as Range;

   if (!ticker) {
      return new Response(JSON.stringify({ error: 'Ticker is required' }), {
         status: 400,
         headers: { 'Content-Type': 'application/json' },
      });
   }

   if (!VALID_RANGES.includes(range)) {
      return new Response(JSON.stringify({ error: `Range tidak valid. Gunakan: ${VALID_RANGES.join(', ')}` }), {
         status: 400,
         headers: { 'Content-Type': 'application/json' },
      });
   }

   const code = ticker.toUpperCase();
   const data = await getIdxEmitenHistory(code, range) ?? await getEmitenHistory(code, range);

   // Jika gagal, return 200 dengan data null agar client bisa fallback
   if (!data) {
      return new Response(JSON.stringify({ data: null, fallback: true, ticker: ticker.toUpperCase(), range }), {
         status: 200,
         headers: {
            'Content-Type': 'application/json',
            'Cache-Control': 'public, max-age=30',
         },
      });
   }

   return new Response(JSON.stringify(data), {
      status: 200,
      headers: {
         'Content-Type': 'application/json',
         'Cache-Control': 'public, max-age=900, s-maxage=900',
      },
   });
};
