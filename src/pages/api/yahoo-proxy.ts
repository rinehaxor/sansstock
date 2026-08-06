export const prerender = false;

import type { APIRoute } from 'astro';
import { getEmitenHistory } from '../../lib/emiten';

/**
 * Proxy Endpoint Histori Saham (Yahoo Chart v8 Compatible)
 *
 * Mengembalikan data histori saham dalam format JSON chart standar (dapat dikonsumsi oleh Lightweight Charts / EmitenChart).
 */

const ALLOWED_INTERVALS = ['1m', '2m', '5m', '15m', '30m', '60m', '90m', '1h', '1d', '1wk', '1mo'];
const ALLOWED_RANGES = ['1d', '5d', '1mo', '3mo', '6mo', '1y', '2y', '5y', 'max'];

export const GET: APIRoute = async ({ url }) => {
   const responseHeaders = {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*',
      'Cache-Control': 'public, max-age=300, s-maxage=900',
   };

   const symbol = url.searchParams.get('symbol');
   const range = url.searchParams.get('range') || '1y';
   const interval = url.searchParams.get('interval') || '1d';

   if (!symbol) {
      return new Response(JSON.stringify({ error: 'Parameter symbol wajib diisi' }), {
         status: 400,
         headers: responseHeaders,
      });
   }

   if (!ALLOWED_RANGES.includes(range)) {
      return new Response(JSON.stringify({ error: 'Range tidak valid' }), { status: 400, headers: responseHeaders });
   }
   if (!ALLOWED_INTERVALS.includes(interval)) {
      return new Response(JSON.stringify({ error: 'Interval tidak valid' }), { status: 400, headers: responseHeaders });
   }

   const cleanSymbol = symbol.replace(/[^a-zA-Z0-9.\-]/g, '').toUpperCase();
   if (!cleanSymbol) {
      return new Response(JSON.stringify({ error: 'Symbol tidak valid' }), { status: 400, headers: responseHeaders });
   }

   const cleanTicker = cleanSymbol.replace('.JK', '');
   const yahooSymbol = `${cleanTicker}.JK`;

   const validRange = (['1mo', '3mo', '6mo', '1y', '2y', '5y'].includes(range) ? range : '1y') as any;
   const history = await getEmitenHistory(cleanTicker, validRange);

   if (!history || history.data.length === 0) {
      return new Response(
         JSON.stringify({
            chart: {
               result: [
                  {
                     meta: {
                        currency: 'IDR',
                        symbol: yahooSymbol,
                        exchangeName: 'JKT',
                        instrumentType: 'EQUITY',
                        regularMarketPrice: 0,
                        chartPreviousClose: 0,
                        previousClose: 0,
                     },
                     timestamp: [],
                     indicators: {
                        quote: [
                           {
                              open: [],
                              high: [],
                              low: [],
                              close: [],
                              volume: [],
                           },
                        ],
                     },
                  },
               ],
               error: null,
            },
         }),
         { status: 200, headers: responseHeaders },
      );
   }

   const timestamps = history.data.map((p) => Math.floor(p.timestamp / 1000));
   const opens = history.data.map((p) => p.open);
   const highs = history.data.map((p) => p.high);
   const lows = history.data.map((p) => p.low);
   const closes = history.data.map((p) => p.close);
   const volumes = history.data.map((p) => p.volume);

   const lastClose = closes[closes.length - 1] ?? 0;
   const prevClose = closes.length >= 2 ? closes[closes.length - 2] : lastClose;

   const formattedJson = {
      chart: {
         result: [
            {
               meta: {
                  currency: 'IDR',
                  symbol: yahooSymbol,
                  exchangeName: 'JKT',
                  instrumentType: 'EQUITY',
                  regularMarketPrice: lastClose,
                  chartPreviousClose: prevClose,
                  previousClose: prevClose,
               },
               timestamp: timestamps,
               indicators: {
                  quote: [
                     {
                        open: opens,
                        high: highs,
                        low: lows,
                        close: closes,
                        volume: volumes,
                     },
                  ],
               },
            },
         ],
         error: null,
      },
   };

   return new Response(JSON.stringify(formattedJson), {
      status: 200,
      headers: {
         ...responseHeaders,
         'X-Data-Source': 'tradingview-yahoo-db',
      },
   });
};
