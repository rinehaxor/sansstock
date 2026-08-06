import { cache } from './cache';
import sql from './db';
import { isYahooBlocked, blockYahoo } from './yahoo-circuit-breaker';
import yahooFinance from 'yahoo-finance2';

const yf = new yahooFinance();

const PRICE_CACHE_TTL = 15 * 60 * 1000; // 15 menit
const HISTORY_CACHE_TTL = 30 * 60 * 1000; // 30 menit
const PROFILE_CACHE_TTL = 24 * 60 * 60 * 1000; // 24 jam — metadata jarang berubah

// Stale DB cache — dipakai saat semua sumber live gagal
const DB_PRICE_STALE_HOURS = 8; // pakai data lama sampai 8 jam
const DB_HISTORY_STALE_HOURS = 24; // pakai history lama sampai 24 jam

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

// ─── Persistent DB Cache ─────────────────────────────────────────────────────

let dbCacheInitialized = false;

async function ensureDbCacheTables(): Promise<void> {
   if (dbCacheInitialized) return;
   try {
      await sql`
         CREATE TABLE IF NOT EXISTS emiten_price_cache (
            ticker TEXT PRIMARY KEY,
            data JSONB NOT NULL,
            fetched_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
         )
      `;
      await sql`
         CREATE TABLE IF NOT EXISTS emiten_history_cache (
            cache_key TEXT PRIMARY KEY,
            data JSONB NOT NULL,
            fetched_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
         )
      `;
      dbCacheInitialized = true;
   } catch (err: any) {
      console.warn('[emiten] Gagal init DB cache tables:', err?.message);
   }
}

async function savePriceToDb(ticker: string, data: EmitenPrice): Promise<void> {
   try {
      await ensureDbCacheTables();
      await sql`
         INSERT INTO emiten_price_cache (ticker, data, fetched_at)
         VALUES (${ticker}, ${sql.json(data as any)}, NOW())
         ON CONFLICT (ticker) DO UPDATE
         SET data = EXCLUDED.data, fetched_at = NOW()
      `;
   } catch (err: any) {
      console.warn('[emiten] Gagal simpan price ke DB:', err?.message);
   }
}

async function getPriceFromDb(ticker: string): Promise<EmitenPrice | null> {
   try {
      await ensureDbCacheTables();
      const rows = await sql<{ data: EmitenPrice }[]>`
         SELECT data FROM emiten_price_cache
         WHERE ticker = ${ticker}
           AND fetched_at > NOW() - INTERVAL '1 hour' * ${DB_PRICE_STALE_HOURS}
         LIMIT 1
      `;
      if (rows.length === 0) return null;
      return rows[0].data as EmitenPrice;
   } catch (err: any) {
      console.warn('[emiten] Gagal baca price dari DB:', err?.message);
      return null;
   }
}

async function saveHistoryToDb(cacheKey: string, data: EmitenHistory): Promise<void> {
   try {
      await ensureDbCacheTables();
      await sql`
         INSERT INTO emiten_history_cache (cache_key, data, fetched_at)
         VALUES (${cacheKey}, ${sql.json(data as any)}, NOW())
         ON CONFLICT (cache_key) DO UPDATE
         SET data = EXCLUDED.data, fetched_at = NOW()
      `;
   } catch (err: any) {
      console.warn('[emiten] Gagal simpan history ke DB:', err?.message);
   }
}

async function getHistoryFromDb(cacheKey: string): Promise<EmitenHistory | null> {
   try {
      await ensureDbCacheTables();
      const rows = await sql<{ data: EmitenHistory }[]>`
         SELECT data FROM emiten_history_cache
         WHERE cache_key = ${cacheKey}
           AND fetched_at > NOW() - INTERVAL '1 hour' * ${DB_HISTORY_STALE_HOURS}
         LIMIT 1
      `;
      if (rows.length === 0) return null;
      return rows[0].data as EmitenHistory;
   } catch (err: any) {
      console.warn('[emiten] Gagal baca history dari DB:', err?.message);
      return null;
   }
}

// ─── Yahoo Finance Fetch ─────────────────────────────────────────────────────

/**
 * Yahoo Finance v8 chart API bisa diakses TANPA crumb/cookie
 * selama pakai User-Agent yang tepat (browser-like).
 *
 * Crumb+cookie hanya diperlukan untuk v10/quoteSummary.
 * Untuk v8/chart dan v7/quote, header browser cukup.
 *
 * Rotate antara query1 dan query2 untuk load balancing + fallback.
 */
const YAHOO_HEADERS = {
   'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/132.0.0.0 Safari/537.36',
   Accept: 'application/json, text/plain, */*',
   'Accept-Language': 'en-US,en;q=0.9',
   'Cache-Control': 'no-cache',
   Referer: 'https://finance.yahoo.com/',
};

/**
 * Fetch dari Yahoo Finance API. Tidak perlu crumb untuk v8/chart.
 * Retry dengan host berbeda jika gagal.
 * Aktifkan circuit breaker jika dapat 429.
 */
async function yahooFetch(url: string, timeoutMs: number = 8000): Promise<any | null> {
   // Skip jika circuit breaker aktif
   if (isYahooBlocked()) {
      console.warn(`[Yahoo] Circuit breaker aktif — skip request`);
      return null;
   }

   const isQuery1 = url.includes('query1.');
   const altUrl = isQuery1 ? url.replace('query1.', 'query2.') : url.replace('query2.', 'query1.');

   const urls = [url, altUrl];

   for (const fetchUrl of urls) {
      try {
         const controller = new AbortController();
         const timeout = setTimeout(() => controller.abort(), timeoutMs);

         const response = await fetch(fetchUrl, {
            headers: YAHOO_HEADERS,
            signal: controller.signal,
         });
         clearTimeout(timeout);

         if (response.status === 429) {
            console.warn(`[Yahoo] HTTP 429 pada ${fetchUrl}`);
            blockYahoo(); // aktifkan circuit breaker
            return null; // langsung berhenti, jangan coba URL lain
         }

         if (response.status === 401 || response.status === 403) {
            console.warn(`[Yahoo] HTTP ${response.status} pada ${fetchUrl}`);
            continue;
         }

         if (!response.ok) {
            console.warn(`[Yahoo] HTTP ${response.status} pada ${fetchUrl}`);
            continue;
         }

         return await response.json();
      } catch (err: any) {
         if (err.name === 'AbortError') {
            console.warn(`[Yahoo] Timeout pada ${fetchUrl}`);
         } else {
            console.warn(`[Yahoo] Fetch error pada ${fetchUrl}:`, err.message);
         }
      }
   }

   return null;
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

// ─── IDX (Bursa Efek Indonesia) Fallback ─────────────────────────────────────

/**
 * Fetch harga terkini dari API publik IDX (idx.co.id).
 * Sumber resmi BEI, gratis, tidak memblokir VPS.
 * Dipakai sebagai fallback ke-2 setelah Stooq.
 */
async function getEmitenPriceFromIDX(ticker: string): Promise<EmitenPrice | null> {
   const symbol = ticker.toUpperCase().replace('.JK', '');

   try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10000);

      // IDX API publik untuk ringkasan saham
      const res = await fetch(`https://idx.co.id/primary/StockData/GetStockSummary?stockCode=${symbol}`, {
         headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/132.0.0.0 Safari/537.36',
            Accept: 'application/json, text/plain, */*',
            'Accept-Language': 'id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7',
            Referer: 'https://idx.co.id/',
            Origin: 'https://idx.co.id',
         },
         signal: controller.signal,
      });
      clearTimeout(timeout);

      if (!res.ok) return null;

      const json = await res.json();
      // Respons IDX: { StockCode, StockName, Remarks, Previous, OpenPrice, High, Low, Close, Volume, ... }
      const d = json?.data ?? json;
      if (!d || !d.Close || d.Close <= 0) return null;

      const price = d.Close;
      const prevClose = d.Previous ?? price;
      const change = price - prevClose;
      const changePercent = prevClose !== 0 ? (change / prevClose) * 100 : 0;

      const data: EmitenPrice = {
         ticker: symbol,
         name: d.StockName || symbol,
         price,
         priceFormatted: `Rp ${price.toLocaleString('id-ID')}`,
         change,
         changePercent,
         changeFormatted: `${change >= 0 ? '+' : ''}${changePercent.toFixed(2)}%`,
         changeType: change > 0 ? 'positive' : change < 0 ? 'negative' : 'neutral',
         previousClose: prevClose,
         open: d.OpenPrice ?? 0,
         dayHigh: d.High ?? 0,
         dayLow: d.Low ?? 0,
         volume: d.Volume ?? 0,
         volumeFormatted: formatVolume(d.Volume ?? 0),
         marketCap: null,
         marketCapFormatted: '-',
         weekHigh52: 0,
         weekLow52: 0,
         currency: 'IDR',
         marketState: 'CLOSED',
         lastUpdated: new Date().toISOString(),
      };

      return data;
   } catch {
      return null;
   }
}

// ─── Stooq Fallback ──────────────────────────────────────────────────────────

/**
 * Fetch harga terkini dari stooq.com (CSV format) sebagai fallback.
 * stooq.com gratis, tidak perlu API key, tidak blokir VPS.
 * Format symbol: bbca.jk (lowercase)
 */
async function getEmitenPriceFromStooq(ticker: string): Promise<EmitenPrice | null> {
   const symbol = ticker.toUpperCase().replace('.JK', '');
   const stooqSymbol = `${symbol.toLowerCase()}.jk`;

   try {
      // Ambil 5 hari data untuk dapat prevClose
      const url = `https://stooq.com/q/d/l/?s=${stooqSymbol}&i=d`;
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 8000);

      const res = await fetch(url, {
         headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
            Accept: 'text/csv,text/plain,*/*',
         },
         signal: controller.signal,
      });
      clearTimeout(timeout);

      if (!res.ok) return null;

      const csvText = await res.text();
      const lines = csvText.trim().split('\n');

      // Header: Date,Open,High,Low,Close,Volume
      if (lines.length < 2) return null;

      const lastLine = lines[lines.length - 1].split(',');
      if (lastLine.length < 5) return null;

      const closePrice = parseFloat(lastLine[4]);
      const openPrice = parseFloat(lastLine[1]) || 0;
      const highPrice = parseFloat(lastLine[2]) || 0;
      const lowPrice = parseFloat(lastLine[3]) || 0;
      const volume = parseInt(lastLine[5] || '0') || 0;

      if (isNaN(closePrice) || closePrice <= 0) return null;

      // Hitung change dari hari sebelumnya
      const prevLine = lines.length >= 3 ? lines[lines.length - 2].split(',') : null;
      const prevClose = prevLine && prevLine.length >= 5 ? parseFloat(prevLine[4]) : closePrice;
      const change = closePrice - prevClose;
      const changePercent = prevClose !== 0 ? (change / prevClose) * 100 : 0;

      const data: EmitenPrice = {
         ticker: symbol,
         name: symbol,
         price: closePrice,
         priceFormatted: `Rp ${closePrice.toLocaleString('id-ID')}`,
         change,
         changePercent,
         changeFormatted: `${change >= 0 ? '+' : ''}${changePercent.toFixed(2)}%`,
         changeType: change > 0 ? 'positive' : change < 0 ? 'negative' : 'neutral',
         previousClose: prevClose,
         open: openPrice,
         dayHigh: highPrice,
         dayLow: lowPrice,
         volume,
         volumeFormatted: formatVolume(volume),
         marketCap: null,
         marketCapFormatted: '-',
         weekHigh52: 0,
         weekLow52: 0,
         currency: 'IDR',
         marketState: 'CLOSED',
         lastUpdated: new Date().toISOString(),
      };

      return data;
   } catch {
      return null;
   }
}

// ─── Price (harga terkini) ───────────────────────────────────────────────────

/**
 * Ambil harga terkini dari Yahoo Finance.
 * Cache 15 menit per ticker.
 * Jika Yahoo gagal (VPS diblokir), fallback ke stooq.com.
 */
export async function getEmitenPrice(ticker: string): Promise<EmitenPrice | null> {
   const symbol = normalizeSymbol(ticker);
   const cacheKey = `emiten:price:${symbol}`;

   const cached = cache.get<EmitenPrice>(cacheKey);
   if (cached) return cached;

   try {
      const url = `https://query2.finance.yahoo.com/v8/finance/chart/${symbol}?interval=1d&range=1d`;
      const json = await yahooFetch(url, 8000);
      if (!json) {
         // Yahoo gagal — coba stooq fallback
         console.warn(`[emiten] Yahoo gagal untuk ${symbol}, coba stooq fallback`);
         const stooqData = await getEmitenPriceFromStooq(ticker);
         if (stooqData) {
            cache.set(cacheKey, stooqData, PRICE_CACHE_TTL);
            savePriceToDb(symbol, stooqData).catch(() => {});
            console.log(`[emiten] ✅ Stooq fallback berhasil untuk ${symbol}: ${stooqData.price}`);
            return stooqData;
         }
         // Stooq juga gagal — coba IDX BEI
         console.warn(`[emiten] Stooq gagal untuk ${symbol}, coba IDX fallback`);
         const idxData = await getEmitenPriceFromIDX(ticker);
         if (idxData) {
            cache.set(cacheKey, idxData, PRICE_CACHE_TTL);
            savePriceToDb(symbol, idxData).catch(() => {});
            console.log(`[emiten] ✅ IDX fallback berhasil untuk ${symbol}: ${idxData.price}`);
            return idxData;
         }
         // IDX juga gagal — pakai DB stale cache
         console.warn(`[emiten] IDX gagal untuk ${symbol}, coba DB stale cache`);
         const staleFromDb = await getPriceFromDb(symbol);
         if (staleFromDb) {
            console.log(`[emiten] ℹ️ DB stale cache dipakai untuk ${symbol}`);
            cache.set(cacheKey, staleFromDb, 2 * 60 * 1000);
            return staleFromDb;
         }
         return null;
      }

      const result = json.chart?.result?.[0];
      if (!result) {
         const stooqData = await getEmitenPriceFromStooq(ticker);
         if (stooqData) {
            cache.set(cacheKey, stooqData, PRICE_CACHE_TTL);
            savePriceToDb(symbol, stooqData).catch(() => {});
            return stooqData;
         }
         const idxData2 = await getEmitenPriceFromIDX(ticker);
         if (idxData2) {
            cache.set(cacheKey, idxData2, PRICE_CACHE_TTL);
            savePriceToDb(symbol, idxData2).catch(() => {});
            return idxData2;
         }
         const staleFromDb = await getPriceFromDb(symbol);
         if (staleFromDb) {
            cache.set(cacheKey, staleFromDb, 2 * 60 * 1000);
            return staleFromDb;
         }
         return null;
      }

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
      savePriceToDb(symbol, data).catch(() => {}); // async, jangan blocking
      return data;
   } catch {
      // Yahoo error — coba stooq
      try {
         const stooqData = await getEmitenPriceFromStooq(ticker);
         if (stooqData) {
            cache.set(cacheKey, stooqData, PRICE_CACHE_TTL);
            savePriceToDb(symbol, stooqData).catch(() => {});
         } else {
            // Stooq juga gagal — pakai DB stale cache
            console.warn(`[emiten] Semua sumber gagal untuk ${symbol}, pakai DB stale`);
            const staleData = await getPriceFromDb(symbol);
            if (staleData) {
               console.log(`[emiten] ℹ️ DB stale cache dipakai untuk ${symbol}`);
               cache.set(cacheKey, staleData, 2 * 60 * 1000); // retry lebih cepat
               return staleData;
            }
         }
         return stooqData;
      } catch {
         // Last resort: DB stale cache
         const staleData = await getPriceFromDb(symbol);
         if (staleData) cache.set(cacheKey, staleData, 2 * 60 * 1000);
         return staleData;
      }
   }
}

// ─── History (data historis untuk grafik) ────────────────────────────────────

/**
 * Ambil histori harga dari Yahoo Finance.
 * Cache 30 menit. Range: 1mo, 3mo, 6mo, 1y, 2y, 5y
 */
export async function getEmitenHistory(ticker: string, range: '1mo' | '3mo' | '6mo' | '1y' | '2y' | '5y' = '1y'): Promise<EmitenHistory | null> {
   const symbol = normalizeSymbol(ticker);
   const cleanTicker = ticker.toUpperCase().replace('.JK', '');
   const cacheKey = `emiten:history:${symbol}:${range}`;

   const cached = cache.get<EmitenHistory>(cacheKey);
   if (cached) return cached;

   const intervalMap: Record<string, '1d' | '1wk' | '1mo'> = {
      '1mo': '1d',
      '3mo': '1d',
      '6mo': '1d',
      '1y': '1d',
      '2y': '1wk',
      '5y': '1mo',
   };
   const interval = intervalMap[range] ?? '1d';

   // 1. Coba via yahoo-finance2 chart
   try {
      // Hitung period1 berdasarkan range
      const now = new Date();
      const startDate = new Date();
      if (range === '1mo') startDate.setMonth(now.getMonth() - 1);
      else if (range === '3mo') startDate.setMonth(now.getMonth() - 3);
      else if (range === '6mo') startDate.setMonth(now.getMonth() - 6);
      else if (range === '1y') startDate.setFullYear(now.getFullYear() - 1);
      else if (range === '2y') startDate.setFullYear(now.getFullYear() - 2);
      else if (range === '5y') startDate.setFullYear(now.getFullYear() - 5);

      const period1 = startDate.toISOString().split('T')[0];
      const chartResult = await yf.chart(symbol, { period1, interval });

      if (chartResult?.quotes && chartResult.quotes.length > 0) {
         const points: EmitenHistoryPoint[] = chartResult.quotes
            .filter((q: any) => typeof q.close === 'number' && q.close > 0)
            .map((q: any) => {
               const dateObj = new Date(q.date);
               return {
                  timestamp: dateObj.getTime(),
                  date: dateObj.toISOString().split('T')[0],
                  open: q.open ?? q.close ?? 0,
                  high: q.high ?? q.close ?? 0,
                  low: q.low ?? q.close ?? 0,
                  close: q.close ?? 0,
                  volume: q.volume ?? 0,
               };
            });

         if (points.length > 0) {
            const data: EmitenHistory = {
               ticker: cleanTicker,
               range,
               interval,
               data: points,
            };
            cache.set(cacheKey, data, HISTORY_CACHE_TTL);
            saveHistoryToDb(cacheKey, data).catch(() => {});
            return data;
         }
      }
   } catch (err: any) {
      console.warn(`[emiten] yahoo-finance2 history error untuk ${symbol}:${range}:`, err?.message);
   }

   // 2. Fallback: Direct Yahoo Fetch
   try {
      const url = `https://query2.finance.yahoo.com/v8/finance/chart/${symbol}?interval=${interval}&range=${range}`;
      const json = await yahooFetch(url, 10000);
      if (json?.chart?.result?.[0]) {
         const result = json.chart.result[0];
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
            ticker: cleanTicker,
            range,
            interval,
            data: points,
         };

         cache.set(cacheKey, data, HISTORY_CACHE_TTL);
         saveHistoryToDb(cacheKey, data).catch(() => {});
         return data;
      }
   } catch {}

   // 3. Fallback: DB Stale Cache
   const staleData = await getHistoryFromDb(cacheKey);
   if (staleData) {
      cache.set(cacheKey, staleData, 5 * 60 * 1000);
      return staleData;
   }

   return null;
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
