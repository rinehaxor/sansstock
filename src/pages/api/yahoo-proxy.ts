export const prerender = false;

import type { APIRoute } from 'astro';
import { isYahooBlocked, blockYahoo } from '../../lib/yahoo-circuit-breaker';

/**
 * Yahoo Finance CORS Proxy
 *
 * Browser tidak bisa langsung fetch Yahoo Finance karena CORS.
 * Endpoint ini menjadi proxy: client fetch ke /api/yahoo-proxy?symbol=BBCA.JK&range=1y
 * lalu server forward ke Yahoo dan return hasilnya dengan CORS headers.
 *
 * Pakai shared circuit breaker — kalau emiten.ts sudah kena 429,
 * proxy ini TIDAK akan coba lagi ke Yahoo, langsung return error graceful.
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

// Simple in-memory rate limiter (resets per process restart)
const rateLimitMap = new Map<string, { count: number; resetAt: number }>();
const RATE_LIMIT = 300; // requests per minute per IP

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
   const responseHeaders = {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*',
      'Cache-Control': 'public, max-age=60, s-maxage=300',
   };

   // Rate limit check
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

   // Validate range dan interval
   if (!ALLOWED_RANGES.includes(range)) {
      return new Response(JSON.stringify({ error: 'Range tidak valid' }), { status: 400, headers: responseHeaders });
   }
   if (!ALLOWED_INTERVALS.includes(interval)) {
      return new Response(JSON.stringify({ error: 'Interval tidak valid' }), { status: 400, headers: responseHeaders });
   }

   // Sanitize symbol: hanya alphanumeric, dot, dash
   const cleanSymbol = symbol.replace(/[^a-zA-Z0-9.\-]/g, '').toUpperCase();
   if (!cleanSymbol) {
      return new Response(JSON.stringify({ error: 'Symbol tidak valid' }), { status: 400, headers: responseHeaders });
   }

   // Pastikan symbol .JK untuk saham Indonesia
   const yahooSymbol = cleanSymbol.endsWith('.JK') ? cleanSymbol : `${cleanSymbol}.JK`;

   // ─── Cek circuit breaker SEBELUM hit Yahoo ───────────────────────────────
   // Circuit breaker di-share dengan emiten.ts — jika Yahoo sudah kena 429
   // dari request lain, proxy ini langsung return tanpa coba ke Yahoo lagi.
   if (isYahooBlocked()) {
      console.warn(`[yahoo-proxy] Circuit breaker aktif — skip Yahoo untuk ${yahooSymbol}`);
      return new Response(JSON.stringify({ error: 'Yahoo Finance sedang dibatasi (rate limit), coba beberapa menit lagi', data: null, circuitOpen: true }), { status: 200, headers: responseHeaders });
   }

   // Coba query1 dulu, lalu fallback ke query2
   const yahooHosts = ['https://query1.finance.yahoo.com', 'https://query2.finance.yahoo.com'];

   for (const host of yahooHosts) {
      const yahooUrl = `${host}/v8/finance/chart/${yahooSymbol}?interval=${interval}&range=${range}`;

      try {
         const controller = new AbortController();
         const timeout = setTimeout(() => controller.abort(), 8000);

         const res = await fetch(yahooUrl, {
            headers: YAHOO_HEADERS,
            signal: controller.signal,
         });
         clearTimeout(timeout);

         if (res.status === 429) {
            console.warn(`[yahoo-proxy] ${host} returned 429 for ${yahooSymbol}`);
            blockYahoo('proxy 429'); // aktifkan shared circuit breaker
            return new Response(JSON.stringify({ error: 'Yahoo Finance rate limit (429), coba beberapa menit lagi', data: null, circuitOpen: true }), { status: 200, headers: responseHeaders });
         }

         if (!res.ok) {
            console.warn(`[yahoo-proxy] ${host} returned ${res.status} for ${yahooSymbol}`);
            continue; // coba host berikutnya
         }

         const json = await res.json();

         return new Response(JSON.stringify(json), {
            status: 200,
            headers: {
               ...responseHeaders,
               'Cache-Control': range === '1d' ? 'public, max-age=60' : 'public, max-age=300, s-maxage=900',
               'X-Data-Source': 'yahoo',
               'X-Yahoo-Host': host.includes('query1') ? 'query1' : 'query2',
            },
         });
      } catch (err: any) {
         if (err.name === 'AbortError') {
            console.warn(`[yahoo-proxy] Timeout dari ${host} untuk ${yahooSymbol}`);
         } else {
            console.warn(`[yahoo-proxy] Error dari ${host}:`, err?.message);
         }
         // lanjut ke host berikutnya
      }
   }

   // Semua host Yahoo gagal — return graceful error
   return new Response(JSON.stringify({ error: 'Yahoo Finance tidak tersedia saat ini', data: null }), { status: 200, headers: responseHeaders });
};
