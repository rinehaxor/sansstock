export const prerender = false;

import type { APIRoute } from 'astro';

/**
 * Yahoo Finance CORS Proxy
 *
 * Browser tidak bisa langsung fetch Yahoo Finance karena CORS.
 * Endpoint ini menjadi proxy: client fetch ke /api/yahoo-proxy?symbol=BBCA.JK&range=1y
 * lalu server forward ke Yahoo dan return hasilnya dengan CORS headers.
 *
 * Rate-limited: max 30 request per menit per IP (via simple in-memory counter)
 */

const ALLOWED_INTERVALS = ['1m', '2m', '5m', '15m', '30m', '60m', '90m', '1h', '1d', '1wk', '1mo'];
const ALLOWED_RANGES = ['1d', '5d', '1mo', '3mo', '6mo', '1y', '2y', '5y', 'max'];

// Simple rate limiter
const rateLimitMap = new Map<string, { count: number; resetAt: number }>();
const RATE_LIMIT = 300; // requests per minute (24+ cards per page)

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

// Clean up rate limit map every 5 minutes
setInterval(() => {
   const now = Date.now();
   for (const [key, val] of rateLimitMap) {
      if (now > val.resetAt) rateLimitMap.delete(key);
   }
}, 300_000);

export const GET: APIRoute = async ({ url, request }) => {
   const headers = {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*',
      'Cache-Control': 'public, max-age=60, s-maxage=300',
   };

   // Rate limit check
   const clientIp = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || request.headers.get('cf-connecting-ip') || 'unknown';

   if (isRateLimited(clientIp)) {
      return new Response(JSON.stringify({ error: 'Rate limit exceeded' }), {
         status: 429,
         headers,
      });
   }

   const symbol = url.searchParams.get('symbol');
   const range = url.searchParams.get('range') || '1y';
   const interval = url.searchParams.get('interval') || '1d';

   if (!symbol) {
      return new Response(JSON.stringify({ error: 'Parameter symbol wajib diisi' }), {
         status: 400,
         headers,
      });
   }

   // Validate
   if (!ALLOWED_RANGES.includes(range)) {
      return new Response(JSON.stringify({ error: 'Range tidak valid' }), { status: 400, headers });
   }
   if (!ALLOWED_INTERVALS.includes(interval)) {
      return new Response(JSON.stringify({ error: 'Interval tidak valid' }), { status: 400, headers });
   }

   // Sanitize symbol: hanya alphanumeric, dot, dash
   const cleanSymbol = symbol.replace(/[^a-zA-Z0-9.\-]/g, '').toUpperCase();
   if (!cleanSymbol) {
      return new Response(JSON.stringify({ error: 'Symbol tidak valid' }), { status: 400, headers });
   }

   // Pastikan symbol .JK untuk saham Indonesia
   const yahooSymbol = cleanSymbol.endsWith('.JK') ? cleanSymbol : `${cleanSymbol}.JK`;

   try {
      // Try query1 first, then fallback to query2
      const hosts = ['https://query1.finance.yahoo.com', 'https://query2.finance.yahoo.com'];

      let res: Response | null = null;

      for (const host of hosts) {
         const yahooUrl = `${host}/v8/finance/chart/${yahooSymbol}?interval=${interval}&range=${range}`;
         const controller = new AbortController();
         const timeout = setTimeout(() => controller.abort(), 5000);

         try {
            const fetchRes = await fetch(yahooUrl, {
               headers: {
                  'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
                  Accept: 'application/json, text/plain, */*',
                  'Accept-Language': 'en-US,en;q=0.9,id;q=0.8',
                  'Cache-Control': 'no-cache',
               },
               signal: controller.signal,
            });
            clearTimeout(timeout);

            if (fetchRes.ok) {
               res = fetchRes;
               break;
            }
         } catch {
            clearTimeout(timeout);
         }
      }

      if (!res || !res.ok) {
         return new Response(JSON.stringify({ error: `Yahoo Finance error: ${res?.status || 500}`, data: null }), {
            status: 200, // Return 200 agar client bisa handle gracefully
            headers,
         });
      }

      const json = await res.json();

      return new Response(JSON.stringify(json), {
         status: 200,
         headers: {
            ...headers,
            'Cache-Control': range === '1d' ? 'public, max-age=60' : 'public, max-age=300, s-maxage=900',
         },
      });
   } catch (err: any) {
      return new Response(
         JSON.stringify({
            error: 'Gagal menghubungi Yahoo Finance',
            message: err?.message || 'Unknown error',
            data: null,
         }),
         {
            status: 200,
            headers,
         },
      );
   }
};
