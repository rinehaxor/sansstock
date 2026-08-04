import { cache } from './cache';

const PRICE_CACHE_TTL = 15 * 60 * 1000; // 15 menit
const HISTORY_CACHE_TTL = 30 * 60 * 1000; // 30 menit
const PROFILE_CACHE_TTL = 24 * 60 * 60 * 1000; // 24 jam — metadata jarang berubah
const CRUMB_CACHE_TTL = 60 * 60 * 1000; // 1 jam — crumb biasanya valid lama

export interface EmitenProfile {
   ticker: string;
   name: string; // longName dari Yahoo
   shortName: string; // shortName dari Yahoo
   sector: string;
   industry: string;
   description: string;
   website: string;
   employees: number | null;
   country: string;
   city: string;
   logoUrl: string | null; // Yahoo tidak provide logo, bisa pakai Clearbit fallback
}

export interface EmitenPrice {
   ticker: string;
   name: string;
   price: number;
   priceFormatted: string;
   change: number;
   changePercent: number;
   changeFormatted: string;
   changeType: 'positive' | 'negative' | 'neutral';
   previousClose: number;
   open: number;
   dayHigh: number;
   dayLow: number;
   volume: number;
   volumeFormatted: string;
   marketCap: number | null;
   marketCapFormatted: string;
   weekHigh52: number;
   weekLow52: number;
   currency: string;
   marketState: string;
   lastUpdated: string;
}

export interface EmitenHistoryPoint {
   timestamp: number;
   date: string;
   open: number;
   high: number;
   low: number;
   close: number;
   volume: number;
}

export interface EmitenHistory {
   ticker: string;
   range: string;
   interval: string;
   data: EmitenHistoryPoint[];
}

// ─── Yahoo Finance Headers ───────────────────────────────────────────────────

// Yahoo Finance memerlukan crumb+cookie authentication sejak 2023.
// Headers browser-like untuk menghindari blokir.
const YAHOO_USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36';

// ─── Crumb + Cookie Auth ─────────────────────────────────────────────────────

interface YahooAuth {
   crumb: string;
   cookie: string;
}

/**
 * Yahoo Finance v7/v8/v10 API sekarang memerlukan crumb + cookie.
 * Flow:
 *   1. GET https://fc.yahoo.com/  → ambil Set-Cookie header (bisa 404, tidak masalah)
 *   2. GET https://query2.finance.yahoo.com/v1/test/getcrumb  → return crumb string
 *   3. Gunakan cookie + crumb di setiap request selanjutnya
 *
 * Crumb di-cache 1 jam, akan di-refresh otomatis jika expired atau gagal.
 */
async function getYahooAuth(): Promise<YahooAuth | null> {
   const cacheKey = 'yahoo:auth';
   const cached = cache.get<YahooAuth>(cacheKey);
   if (cached) return cached;

   try {
      // Step 1: Get cookie from Yahoo
      const cookieResponse = await fetch('https://fc.yahoo.com/', {
         headers: { 'User-Agent': YAHOO_USER_AGENT },
         redirect: 'manual', // Don't follow redirect, just get the cookies
      });

      // Extract Set-Cookie headers
      const setCookieHeaders = cookieResponse.headers.getSetCookie?.() ?? [];
      // Fallback: some runtimes use 'set-cookie' (lowercase)
      let cookieStr = '';
      if (setCookieHeaders.length > 0) {
         cookieStr = setCookieHeaders
            .map((c: string) => c.split(';')[0]) // ambil bagian key=value saja
            .join('; ');
      } else {
         // Fallback: try raw header
         const rawCookie = cookieResponse.headers.get('set-cookie');
         if (rawCookie) {
            cookieStr = rawCookie
               .split(',')
               .map((c: string) => c.split(';')[0].trim())
               .join('; ');
         }
      }

      if (!cookieStr) {
         console.warn('[Yahoo Auth] Tidak bisa mendapatkan cookie dari fc.yahoo.com');
         return null;
      }

      // Step 2: Get crumb
      const crumbResponse = await fetch('https://query2.finance.yahoo.com/v1/test/getcrumb', {
         headers: {
            'User-Agent': YAHOO_USER_AGENT,
            Cookie: cookieStr,
         },
      });

      if (!crumbResponse.ok) {
         console.warn(`[Yahoo Auth] Gagal get crumb: ${crumbResponse.status}`);
         return null;
      }

      const crumb = await crumbResponse.text();
      if (!crumb || crumb.length < 5) {
         console.warn('[Yahoo Auth] Crumb tidak valid:', crumb);
         return null;
      }

      const auth: YahooAuth = { crumb: crumb.trim(), cookie: cookieStr };
      cache.set(cacheKey, auth, CRUMB_CACHE_TTL);

      console.log('[Yahoo Auth] ✅ Berhasil mendapatkan crumb + cookie');
      return auth;
   } catch (err: any) {
      console.error('[Yahoo Auth] Error:', err.message);
      return null;
   }
}

/**
 * Invalidate crumb cache — dipanggil jika request gagal 401/403
 * supaya request berikutnya akan fetch crumb baru.
 */
function invalidateYahooAuth(): void {
   cache.delete('yahoo:auth');
}

/**
 * Fetch dari Yahoo Finance API dengan crumb+cookie authentication.
 * Otomatis retry 1x dengan crumb baru jika gagal 401/403.
 */
async function yahooFetch(url: string, timeoutMs: number = 8000): Promise<any | null> {
   for (let attempt = 0; attempt < 2; attempt++) {
      const auth = await getYahooAuth();

      // Build URL dengan crumb
      const separator = url.includes('?') ? '&' : '?';
      const fullUrl = auth ? `${url}${separator}crumb=${encodeURIComponent(auth.crumb)}` : url;

      try {
         const controller = new AbortController();
         const timeout = setTimeout(() => controller.abort(), timeoutMs);

         const response = await fetch(fullUrl, {
            headers: {
               'User-Agent': YAHOO_USER_AGENT,
               Accept: 'application/json',
               ...(auth ? { Cookie: auth.cookie } : {}),
            },
            signal: controller.signal,
         });
         clearTimeout(timeout);

         if (response.status === 401 || response.status === 403) {
            console.warn(`[Yahoo] ${response.status} pada ${url} — invalidate crumb (attempt ${attempt + 1})`);
            invalidateYahooAuth();
            continue; // retry with new crumb
         }

         if (!response.ok) {
            console.warn(`[Yahoo] HTTP ${response.status} pada ${url}`);
            return null;
         }

         return await response.json();
      } catch (err: any) {
         if (err.name === 'AbortError') {
            console.warn(`[Yahoo] Timeout pada ${url}`);
         } else {
            console.error(`[Yahoo] Fetch error:`, err.message);
         }
         return null;
      }
   }

   return null; // Kedua attempt gagal
}

// ─── Helpers ────────────────────────────────────────────────────────────────

function formatVolume(vol: number): string {
   if (!vol || vol === 0) return '-';
   if (vol >= 1_000_000_000) return `${(vol / 1_000_000_000).toFixed(2)}M`;
   if (vol >= 1_000_000) return `${(vol / 1_000_000).toFixed(2)}Jt`;
   if (vol >= 1_000) return `${(vol / 1_000).toFixed(2)}Rb`;
   return vol.toString();
}

function formatMarketCap(mc: number | null): string {
   if (!mc) return '-';
   if (mc >= 1_000_000_000_000) return `Rp ${(mc / 1_000_000_000_000).toFixed(2)}T`;
   if (mc >= 1_000_000_000) return `Rp ${(mc / 1_000_000_000).toFixed(2)}M`;
   if (mc >= 1_000_000) return `Rp ${(mc / 1_000_000).toFixed(2)}Jt`;
   return `Rp ${mc.toLocaleString('id-ID')}`;
}

function normalizeSymbol(ticker: string): string {
   return ticker.endsWith('.JK') ? ticker : `${ticker.toUpperCase()}.JK`;
}

// ─── Profile (metadata perusahaan) ──────────────────────────────────────────

/**
 * Ambil profil/metadata perusahaan dari Yahoo Finance quoteSummary.
 * Cache 24 jam — data ini jarang berubah.
 * Endpoint: /v10/finance/quoteSummary/TICKER.JK?modules=assetProfile,price
 */
export async function getEmitenProfile(ticker: string): Promise<EmitenProfile | null> {
   const symbol = normalizeSymbol(ticker);
   const cacheKey = `emiten:profile:${symbol}`;

   const cached = cache.get<EmitenProfile>(cacheKey);
   if (cached) return cached;

   try {
      const url = `https://query2.finance.yahoo.com/v10/finance/quoteSummary/${symbol}?modules=assetProfile,price`;
      const json = await yahooFetch(url, 10000);
      if (!json) return null;

      const result = json.quoteSummary?.result?.[0];
      if (!result) return null;

      const profile = result.assetProfile ?? {};
      const priceData = result.price ?? {};

      const data: EmitenProfile = {
         ticker: ticker.toUpperCase().replace('.JK', ''),
         name: priceData.longName || priceData.shortName || profile.longName || ticker,
         shortName: priceData.shortName || ticker,
         sector: profile.sector || '-',
         industry: profile.industry || '-',
         description: profile.longBusinessSummary || '',
         website: profile.website || '',
         employees: profile.fullTimeEmployees ?? null,
         country: profile.country || 'Indonesia',
         city: profile.city || '',
         // Logo: Yahoo tidak sediakan, pakai Clearbit logo API sebagai fallback gratis
         // Format: https://logo.clearbit.com/{domain}
         logoUrl: profile.website ? `https://logo.clearbit.com/${new URL(profile.website).hostname}` : null,
      };

      cache.set(cacheKey, data, PROFILE_CACHE_TTL);
      return data;
   } catch {
      return null;
   }
}

// ─── Price (harga terkini) ───────────────────────────────────────────────────

/**
 * Ambil harga terkini dari Yahoo Finance.
 * Cache 15 menit per ticker.
 */
export async function getEmitenPrice(ticker: string): Promise<EmitenPrice | null> {
   const symbol = normalizeSymbol(ticker);
   const cacheKey = `emiten:price:${symbol}`;

   const cached = cache.get<EmitenPrice>(cacheKey);
   if (cached) return cached;

   try {
      const url = `https://query2.finance.yahoo.com/v8/finance/chart/${symbol}?interval=1d&range=1d`;
      const json = await yahooFetch(url, 8000);
      if (!json) return null;

      const result = json.chart?.result?.[0];
      if (!result) return null;

      const meta = result.meta;
      // indicators.quote[0] berisi data OHLCV intraday — lebih lengkap dari meta saja
      const quote = result.indicators?.quote?.[0] ?? {};

      const price = meta.regularMarketPrice ?? meta.previousClose ?? 0;
      // chartPreviousClose lebih akurat dari previousClose untuk menghitung change hari ini
      const prevClose = meta.chartPreviousClose ?? meta.previousClose ?? price;
      const change = price - prevClose;
      const changePercent = prevClose !== 0 ? (change / prevClose) * 100 : 0;

      // open: meta.regularMarketOpen sering null di luar jam bursa
      // fallback ke open pertama yang valid dari quote[].open
      const openFromMeta = typeof meta.regularMarketOpen === 'number' ? meta.regularMarketOpen : 0;
      const openFromQuote: number = Array.isArray(quote.open) ? (quote.open.find((v: number | null) => typeof v === 'number' && v > 0) ?? 0) : 0;
      const openPrice = openFromMeta > 0 ? openFromMeta : openFromQuote;

      // dayHigh / dayLow: ambil dari meta, fallback ke max/min dari quote
      const dayHighArr: number[] = Array.isArray(quote.high) ? quote.high.filter((v: any) => typeof v === 'number' && v > 0) : [];
      const dayLowArr: number[] = Array.isArray(quote.low) ? quote.low.filter((v: any) => typeof v === 'number' && v > 0) : [];
      const dayHigh = (meta.regularMarketDayHigh ?? 0) > 0 ? meta.regularMarketDayHigh : dayHighArr.length > 0 ? Math.max(...dayHighArr) : 0;
      const dayLow = (meta.regularMarketDayLow ?? 0) > 0 ? meta.regularMarketDayLow : dayLowArr.length > 0 ? Math.min(...dayLowArr) : 0;

      const data: EmitenPrice = {
         ticker: ticker.toUpperCase().replace('.JK', ''),
         name: meta.shortName || meta.longName || ticker,
         price,
         priceFormatted: `Rp ${price.toLocaleString('id-ID')}`,
         change,
         changePercent,
         changeFormatted: `${change >= 0 ? '+' : ''}${changePercent.toFixed(2)}%`,
         changeType: change > 0 ? 'positive' : change < 0 ? 'negative' : 'neutral',
         previousClose: prevClose,
         open: openPrice,
         dayHigh,
         dayLow,
         volume: meta.regularMarketVolume ?? 0,
         volumeFormatted: formatVolume(meta.regularMarketVolume ?? 0),
         marketCap: meta.marketCap ?? null,
         marketCapFormatted: formatMarketCap(meta.marketCap ?? null),
         weekHigh52: meta.fiftyTwoWeekHigh ?? 0,
         weekLow52: meta.fiftyTwoWeekLow ?? 0,
         currency: meta.currency ?? 'IDR',
         marketState: meta.marketState ?? 'CLOSED',
         lastUpdated: new Date().toISOString(),
      };

      cache.set(cacheKey, data, PRICE_CACHE_TTL);
      return data;
   } catch {
      return null;
   }
}

// ─── History (data historis untuk grafik) ────────────────────────────────────

/**
 * Ambil histori harga dari Yahoo Finance.
 * Cache 30 menit. Range: 1mo, 3mo, 6mo, 1y, 2y, 5y
 */
export async function getEmitenHistory(ticker: string, range: '1mo' | '3mo' | '6mo' | '1y' | '2y' | '5y' = '1y'): Promise<EmitenHistory | null> {
   const symbol = normalizeSymbol(ticker);
   const cacheKey = `emiten:history:${symbol}:${range}`;

   const cached = cache.get<EmitenHistory>(cacheKey);
   if (cached) return cached;

   const intervalMap: Record<string, string> = {
      '1mo': '1d',
      '3mo': '1d',
      '6mo': '1d',
      '1y': '1d',
      '2y': '1wk',
      '5y': '1mo',
   };
   const interval = intervalMap[range] ?? '1d';

   try {
      const url = `https://query2.finance.yahoo.com/v8/finance/chart/${symbol}?interval=${interval}&range=${range}`;
      const json = await yahooFetch(url, 10000);
      if (!json) return null;

      const result = json.chart?.result?.[0];
      if (!result) return null;

      const timestamps: number[] = result.timestamp ?? [];
      const quotes = result.indicators?.quote?.[0] ?? {};

      const points: EmitenHistoryPoint[] = timestamps
         .map((ts, i) => ({
            timestamp: ts * 1000,
            date: new Date(ts * 1000).toISOString().split('T')[0],
            open: quotes.open?.[i] ?? 0,
            high: quotes.high?.[i] ?? 0,
            low: quotes.low?.[i] ?? 0,
            close: quotes.close?.[i] ?? 0,
            volume: quotes.volume?.[i] ?? 0,
         }))
         .filter((p) => p.close !== null && p.close > 0);

      const data: EmitenHistory = {
         ticker: ticker.toUpperCase().replace('.JK', ''),
         range,
         interval,
         data: points,
      };

      cache.set(cacheKey, data, HISTORY_CACHE_TTL);
      return data;
   } catch {
      return null;
   }
}

// ─── Batch price (untuk listing page) ────────────────────────────────────────

/**
 * Fetch harga multiple emiten secara parallel.
 * Dipakai di halaman listing /emiten.
 */
export async function getMultipleEmitenPrices(tickers: string[]): Promise<Record<string, EmitenPrice | null>> {
   const results = await Promise.all(
      tickers.map(async (ticker) => ({
         ticker,
         price: await getEmitenPrice(ticker),
      })),
   );
   return Object.fromEntries(results.map(({ ticker, price }) => [ticker, price]));
}
