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

   const cleanTicker = ticker.toUpperCase();
   const data = await getEmitenPrice(cleanTicker);

   if (!data) {
      return new Response(
         JSON.stringify({
            error: 'Data harga tidak tersedia',
            ticker: cleanTicker,
            price: 0,
            priceFormatted: 'Rp -',
            change: 0,
            changePercent: 0,
            changeFormatted: '0.00%',
            changeType: 'neutral',
            previousClose: 0,
            open: 0,
            dayHigh: 0,
            dayLow: 0,
            volume: 0,
            volumeFormatted: '-',
            marketCap: null,
            marketCapFormatted: '-',
            weekHigh52: 0,
            weekLow52: 0,
            currency: 'IDR',
            marketState: 'CLOSED',
            lastUpdated: new Date().toISOString(),
         }),
         {
            status: 200,
            headers: {
               'Content-Type': 'application/json',
               'Cache-Control': 'no-store',
            },
         },
      );
   }

   return new Response(JSON.stringify(data), {
      status: 200,
      headers: {
         'Content-Type': 'application/json',
         'Cache-Control': 'public, max-age=60, s-maxage=60',
      },
   });
};
