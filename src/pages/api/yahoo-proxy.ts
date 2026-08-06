export const prerender = false;

import type { APIRoute } from 'astro';
import { isYahooBlocked, blockYahoo } from '../../lib/yahoo-circuit-breaker';
import { getEmitenHistory } from '../../lib/emiten';

/**
 * Yahoo Finance CORS Proxy dengan Stooq Fallback
 *
 * Proxy ini me-forward request ke Yahoo Finance, tetapi jika Yahoo 429 / Circuit Breaker aktif,
 * ia TIDAK akan gagal/error 429, melainkan mengambil data dari Stooq/DB via `getEmitenHistory`
 * dan menyusunya menjadi struktur JSON Yahoo Finance chart yang dimengerti client component!
 */

const ALLOWED_INTERVALS = ['1m', '2m', '5m', '15m', '30m', '60m', '90m', '1h', '1d', '1wk', '1mo'];
const ALLOWED_RANGES = ['1d', '5d', '1mo', '3mo', '6mo', '1y', '2y', '5y', 'max'];

const YAHOO_HEADERS = {
   'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/132.0.0.0 Safari/537.36',
   Accept: 'application/json, text/plain, */*',
   'Accept-Language': 'en-US,en;q=0.9',
   'Cache-Control': 'no-cache',
   Referer: 'https://finance.yahoo.com/',
};

// Rate limiter sederhana per IP
const rateLimitMap = new Map<string, { count: number; resetAt: number }>();
const RATE_LIMIT = 300;

function isRateLimited(ip: string): boolean {
   const now = Date.now();
   const entry = rateLimitMap.get(ip);
   if (!entry || now > entry.resetAt) {
      rateLimitMap.set(ip, { count: 1, resetAt: now + 60_000 });
      return false;
   }
   entry.count++;
   return entry.count > RATE_LIMIT;
}

setInterval(() => {
   const now = Date.now();
   for (const [key, val] of rateLimitMap) {
      if (now > val.resetAt) rateLimitMap.delete(key);
   }
}, 300_000);

export const GET: APIRoute = async ({ url, request }) => {
   const responseHeaders = {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*',
      'Cache-Control': 'public, max-age=60, s-maxage=300',
   };

   const clientIp = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || request.headers.get('cf-connecting-ip') || 'unknown';

   if (isRateLimited(clientIp)) {
      return new Response(JSON.stringify({ error: 'Rate limit exceeded' }), {
         status: 429,
         headers: responseHeaders,
      });
   }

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

   const yahooSymbol = cleanSymbol.endsWith('.JK') ? cleanSymbol : `${cleanSymbol}.JK`;
   const cleanTicker = cleanSymbol.replace('.JK', '');

   // Helper untuk buat respons format Yahoo Chart dari data Stooq/DB
   const returnFallbackHistory = async () => {
      const validRange = (['1mo', '3mo', '6mo', '1y', '2y', '5y'].includes(range) ? range : '1y') as any;
      const history = await getEmitenHistory(cleanTicker, validRange);
      if (!history || history.data.length === 0) {
         return new Response(JSON.stringify({ error: 'Data histori tidak tersedia', data: null }), { status: 404, headers: responseHeaders });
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
            'X-Data-Source': 'fallback-stooq-db',
         },
      });
   };

   // ─── Cek circuit breaker SEBELUM hit Yahoo ───────────────────────────────
   if (isYahooBlocked()) {
      console.warn(`[yahoo-proxy] Circuit breaker aktif — pakai Stooq/DB fallback untuk ${yahooSymbol}`);
      return returnFallbackHistory();
   }

   const yahooHosts = ['https://query1.finance.yahoo.com', 'https://query2.finance.yahoo.com'];

   for (const host of yahooHosts) {
      const yahooUrl = `${host}/v8/finance/chart/${yahooSymbol}?interval=${interval}&range=${range}`;

      try {
         const controller = new AbortController();
         const timeout = setTimeout(() => controller.abort(), 6000);

         const res = await fetch(yahooUrl, {
            headers: YAHOO_HEADERS,
            signal: controller.signal,
         });
         clearTimeout(timeout);

         if (res.status === 429) {
            console.warn(`[yahoo-proxy] ${host} returned 429 for ${yahooSymbol}`);
            blockYahoo('proxy 429');
            return returnFallbackHistory();
         }

         if (!res.ok) {
            console.warn(`[yahoo-proxy] ${host} returned ${res.status} for ${yahooSymbol}`);
            continue;
         }

         const json = await res.json();
         if (json?.chart?.result?.[0]) {
            return new Response(JSON.stringify(json), {
               status: 200,
               headers: {
                  ...responseHeaders,
                  'Cache-Control': range === '1d' ? 'public, max-age=60' : 'public, max-age=300, s-maxage=900',
                  'X-Data-Source': 'yahoo',
                  'X-Yahoo-Host': host.includes('query1') ? 'query1' : 'query2',
               },
            });
         }
      } catch (err: any) {
         if (err.name === 'AbortError') {
            console.warn(`[yahoo-proxy] Timeout dari ${host} untuk ${yahooSymbol}`);
         } else {
            console.warn(`[yahoo-proxy] Error dari ${host}:`, err?.message);
         }
      }
   }

   // Semua host Yahoo gagal — panggil Stooq fallback
   return returnFallbackHistory();
};
