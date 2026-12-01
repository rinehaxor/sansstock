import { cache } from './cache';
import { toIdxSector } from './idx-sector';
import sql from './db';

const PRICE_CACHE_TTL = 15 * 60 * 1000; // 15 menit
const HISTORY_CACHE_TTL = 30 * 60 * 1000; // 30 menit
const PROFILE_CACHE_TTL = 24 * 60 * 60 * 1000; // 24 jam

const DB_PRICE_STALE_HOURS = 72; // simpan hingga 3 hari
const DB_HISTORY_STALE_HOURS = 168; // simpan hingga 7 hari

export interface EmitenProfile {
   ticker: string;
   name: string;
   shortName: string;
   sector: string;
   industry: string;
   description: string;
   website: string;
   employees: number | null;
   country: string;
   city: string;
   logoUrl: string | null;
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
   /** Upstream the quote came from; lastUpdated is when it was fetched from there. */
   source?: 'TradingView' | 'Yahoo Finance';
   peRatio: number | null;
   pbRatio: number | null;
   epsTtm: number | null;
   sector: string | null;
   industry: string | null;
}

export interface EmitenHistoryPoint {
   timestamp: number;
   date: string;
   open: number;
   high: number;
   low: number;
   close: number;
   volume: number;
   netForeignShares?: number;
}

export interface EmitenHistory {
   ticker: string;
   range: string;
   interval: string;
   source?: 'idx' | 'yahoo' | 'mixed';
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
   } catch {}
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
   } catch {}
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
   } catch {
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
   } catch {}
}

async function getHistoryFromDb(cacheKey: string, ignoreStaleness = false): Promise<EmitenHistory | null> {
   try {
      await ensureDbCacheTables();
      const rows = ignoreStaleness
         ? await sql<{ data: EmitenHistory }[]>`
              SELECT data FROM emiten_history_cache
              WHERE cache_key = ${cacheKey}
              LIMIT 1
           `
         : await sql<{ data: EmitenHistory }[]>`
              SELECT data FROM emiten_history_cache
              WHERE cache_key = ${cacheKey}
                AND fetched_at > NOW() - INTERVAL '1 hour' * ${DB_HISTORY_STALE_HOURS}
              LIMIT 1
           `;
      if (rows.length === 0) return null;
      return rows[0].data as EmitenHistory;
   } catch {
      return null;
   }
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

// ─── Profile ─────────────────────────────────────────────────────────────────

export async function getEmitenProfile(ticker: string): Promise<EmitenProfile | null> {
   const cleanTicker = ticker.toUpperCase().replace('.JK', '');
   const cacheKey = `emiten:profile:${cleanTicker}`;

   const cached = cache.get<EmitenProfile>(cacheKey);
   if (cached) return cached;

   try {
      const rows = await sql<{ name: string; sector: string }[]>`
         SELECT name, sector FROM emitens WHERE ticker = ${cleanTicker} LIMIT 1
      `;
      const emitenRow = rows[0];
      const data: EmitenProfile = {
         ticker: cleanTicker,
         name: emitenRow?.name || `PT ${cleanTicker} Tbk`,
         shortName: cleanTicker,
         sector: emitenRow?.sector || 'Pasar Modal Indonesia',
         industry: 'Keuangan & Investasi',
         description: `${emitenRow?.name || cleanTicker} adalah perusahaan terbuka yang terdaftar di Bursa Efek Indonesia (BEI).`,
         website: '',
         employees: null,
         country: 'Indonesia',
         city: 'Jakarta',
         logoUrl: null,
      };

      cache.set(cacheKey, data, PROFILE_CACHE_TTL);
      return data;
   } catch {
      return {
         ticker: cleanTicker,
         name: cleanTicker,
         shortName: cleanTicker,
         sector: 'Bursa Efek Indonesia',
         industry: 'Saham',
         description: '',
         website: '',
         employees: null,
         country: 'Indonesia',
         city: '',
         logoUrl: null,
      };
   }
}

// ─── TradingView Public Scanner API (Bebas Blokir 100%) ──────────────────────

async function fetchPriceFromTradingView(ticker: string): Promise<EmitenPrice | null> {
   const cleanTicker = ticker.toUpperCase().replace('.JK', '');
   try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 4000);

      const res = await fetch('https://scanner.tradingview.com/indonesia/scan', {
         method: 'POST',
         headers: {
            'Content-Type': 'application/json',
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/132.0.0.0 Safari/537.36',
         },
         body: JSON.stringify({
            symbols: { tickers: [`IDX:${cleanTicker}`] },
            columns: ['name', 'close', 'change', 'change_abs', 'volume', 'high', 'low', 'open', 'market_cap_basic', 'price_52_week_high', 'price_52_week_low', 'price_earnings_ttm', 'price_book_ratio', 'earnings_per_share_basic_ttm', 'description', 'sector', 'industry'],
         }),
         signal: controller.signal,
      });
      clearTimeout(timeout);

      if (!res.ok) return null;
      const json = await res.json();
      const item = json?.data?.[0];
      if (!item || !item.d) return null;

      const d = item.d;
      const price = d[1];
      if (typeof price !== 'number' || price <= 0) return null;

      const changePercent = d[2] ?? 0;
      const change = d[3] ?? 0;
      const volume = d[4] ?? 0;
      const high = d[5] ?? price;
      const low = d[6] ?? price;
      const open = d[7] ?? price;
      const marketCap = d[8] ?? null;
      const weekHigh52 = d[9] ?? 0;
      const weekLow52 = d[10] ?? 0;
      const peRatio = typeof d[11] === 'number' ? d[11] : null;
      const pbRatio = typeof d[12] === 'number' ? d[12] : null;
      const epsTtm = typeof d[13] === 'number' ? d[13] : null;
      const companyName = typeof d[14] === 'string' && d[14] ? d[14] : cleanTicker;
      const industry = typeof d[16] === 'string' ? d[16] : null;
      const sector = toIdxSector(typeof d[15] === 'string' ? d[15] : null, industry);
      const prevClose = price - change;

      return {
         ticker: cleanTicker,
         name: companyName,
         sector,
         industry,
         price,
         priceFormatted: `Rp ${price.toLocaleString('id-ID')}`,
         change,
         changePercent,
         changeFormatted: `${change >= 0 ? '+' : ''}${changePercent.toFixed(2)}%`,
         changeType: change > 0 ? 'positive' : change < 0 ? 'negative' : 'neutral',
         previousClose: prevClose,
         open,
         dayHigh: high,
         dayLow: low,
         volume,
         volumeFormatted: formatVolume(volume),
         marketCap,
         marketCapFormatted: formatMarketCap(marketCap),
         weekHigh52,
         weekLow52,
         currency: 'IDR',
         marketState: 'CLOSED',
         lastUpdated: new Date().toISOString(),
         source: 'TradingView',
         peRatio,
         pbRatio,
         epsTtm,
      };
   } catch {
      return null;
   }
}

// ─── Direct Yahoo Finance v8 Fetcher (Query1 primary, Query2 fallback) ─────

async function fetchYahooV8Chart(ticker: string, range = '1d', interval = '1d'): Promise<any | null> {
   const yahooTicker = ticker.endsWith('.JK') ? ticker : `${ticker}.JK`;
   const hosts = ['https://query1.finance.yahoo.com', 'https://query2.finance.yahoo.com'];

   for (const host of hosts) {
      const url = `${host}/v8/finance/chart/${yahooTicker}?interval=${interval}&range=${range}`;
      try {
         const controller = new AbortController();
         const timeout = setTimeout(() => controller.abort(), 3000);

         const res = await fetch(url, {
            headers: {
               'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/132.0.0.0 Safari/537.36',
               Accept: 'application/json, text/plain, */*',
            },
            signal: controller.signal,
         });
         clearTimeout(timeout);

         if (res.ok) {
            const json = await res.json();
            const result = json?.chart?.result?.[0];
            if (result && result.timestamp && result.timestamp.length > 0) {
               return result;
            }
         }
      } catch {}
   }
   return null;
}

// ─── Price (harga terkini) ───────────────────────────────────────────────────

export async function getEmitenPrice(ticker: string): Promise<EmitenPrice | null> {
   const cleanTicker = ticker.toUpperCase().replace('.JK', '');
   const cacheKey = `emiten:price:${cleanTicker}`;

   const cached = cache.get<EmitenPrice>(cacheKey);
   if (cached) return cached;

   // 1. Primary: TradingView Scanner API (100% Reliable di VPS)
   const tvPrice = await fetchPriceFromTradingView(cleanTicker);
   if (tvPrice) {
      cache.set(cacheKey, tvPrice, PRICE_CACHE_TTL);
      savePriceToDb(cleanTicker, tvPrice).catch(() => {});
      return tvPrice;
   }

   // 2. Secondary: Direct Yahoo Finance v8 Chart API
   const chartData = await fetchYahooV8Chart(cleanTicker, '1d', '1d');
   if (chartData && chartData.meta) {
      const meta = chartData.meta;
      const price = meta.regularMarketPrice ?? 0;

      if (price > 0) {
         const prevClose = meta.chartPreviousClose ?? meta.previousClose ?? price;
         const change = price - prevClose;
         const changePercent = prevClose !== 0 ? (change / prevClose) * 100 : 0;
         const open = meta.regularMarketDayLow ?? chartData.indicators?.quote?.[0]?.open?.[0] ?? price;
         const high = meta.regularMarketDayHigh ?? Math.max(...(chartData.indicators?.quote?.[0]?.high || [price]));
         const low = meta.regularMarketDayLow ?? Math.min(...(chartData.indicators?.quote?.[0]?.low || [price]));
         const volume = meta.regularMarketVolume ?? chartData.indicators?.quote?.[0]?.volume?.[0] ?? 0;

         const result: EmitenPrice = {
            ticker: cleanTicker,
            name: meta.longName || meta.shortName || cleanTicker,
            sector: null,
            industry: null,
            price,
            priceFormatted: `Rp ${price.toLocaleString('id-ID')}`,
            change,
            changePercent,
            changeFormatted: `${change >= 0 ? '+' : ''}${changePercent.toFixed(2)}%`,
            changeType: change > 0 ? 'positive' : change < 0 ? 'negative' : 'neutral',
            previousClose: prevClose,
            open,
            dayHigh: high,
            dayLow: low,
            volume,
            volumeFormatted: formatVolume(volume),
            marketCap: null,
            marketCapFormatted: '-',
            weekHigh52: meta.fiftyTwoWeekHigh ?? 0,
            weekLow52: meta.fiftyTwoWeekLow ?? 0,
            currency: 'IDR',
            marketState: 'CLOSED',
            lastUpdated: new Date().toISOString(),
            source: 'Yahoo Finance',
            // Yahoo's chart v8 endpoint doesn't expose fundamentals -- only the TradingView
            // scanner path above does. Left null rather than guessed.
            peRatio: null,
            pbRatio: null,
            epsTtm: null,
         };

         cache.set(cacheKey, result, PRICE_CACHE_TTL);
         savePriceToDb(cleanTicker, result).catch(() => {});
         return result;
      }
   }

   // 3. Fallback: Persistent DB Cache
   const staleFromDb = await getPriceFromDb(cleanTicker);
   if (staleFromDb) {
      cache.set(cacheKey, staleFromDb, 5 * 60 * 1000);
      return staleFromDb;
   }

   return null;
}

// ─── History (data grafik) ──────────────────────────────────────────────────

export async function getEmitenHistory(ticker: string, range: '1mo' | '3mo' | '6mo' | '1y' | '2y' | '5y' = '1y'): Promise<EmitenHistory | null> {
   const cleanTicker = ticker.toUpperCase().replace('.JK', '');
   const cacheKey = `emiten:history:${cleanTicker}:${range}`;

   // 1. Memory Cache (<1ms)
   const cached = cache.get<EmitenHistory>(cacheKey);
   if (cached) return cached;

   // 2. Fast DB Cache (~5-10ms)
   const dbData = await getHistoryFromDb(cacheKey);
   if (dbData && dbData.data && dbData.data.length > 0) {
      cache.set(cacheKey, dbData, HISTORY_CACHE_TTL);
      return dbData;
   }

   // 3. Network Fetch: Direct Yahoo Finance v8 Chart API
   const chartResult = await fetchYahooV8Chart(cleanTicker, range, '1d');
   if (chartResult && chartResult.timestamp && chartResult.indicators?.quote?.[0]) {
      const timestamps = chartResult.timestamp;
      const quote = chartResult.indicators.quote[0];

      const points: EmitenHistoryPoint[] = [];
      for (let i = 0; i < timestamps.length; i++) {
         const close = quote.close[i];
         if (close === null || close === undefined || isNaN(close) || close <= 0) continue;

         const ts = timestamps[i] * 1000;
         const dt = new Date(ts);
         const dateStr = dt.toISOString().split('T')[0];

         points.push({
            timestamp: ts,
            date: dateStr,
            open: quote.open[i] ?? close,
            high: quote.high[i] ?? close,
            low: quote.low[i] ?? close,
            close,
            volume: quote.volume[i] ?? 0,
         });
      }

      if (points.length > 0) {
         const historyResult: EmitenHistory = {
            ticker: cleanTicker,
            range,
            interval: '1d',
            source: 'yahoo',
            data: points,
         };

         cache.set(cacheKey, historyResult, HISTORY_CACHE_TTL);
         saveHistoryToDb(cacheKey, historyResult).catch(() => {});
         return historyResult;
      }
   }

   // 4. Last resort: serve whatever was cached before, even past the normal 7-day
   // staleness window, rather than showing no chart at all when Yahoo is down/rate-limited.
   const staleFromDb = await getHistoryFromDb(cacheKey, true);
   if (staleFromDb) {
      cache.set(cacheKey, staleFromDb, 5 * 60 * 1000);
      return staleFromDb;
   }

   return null;
}

// ─── Batch price (untuk listing page) ────────────────────────────────────────

export async function getMultipleEmitenPrices(tickers: string[]): Promise<Record<string, EmitenPrice | null>> {
   const cleanTickers = tickers.map((t) => t.toUpperCase().replace('.JK', ''));
   if (cleanTickers.length === 0) return {};

   // Coba fetch sekalian via TradingView Scanner (bisa batch banyak ticker sekaligus dalam 1 request HTTP!)
   try {
      const formattedTickers = cleanTickers.map((t) => `IDX:${t}`);
      const res = await fetch('https://scanner.tradingview.com/indonesia/scan', {
         method: 'POST',
         headers: {
            'Content-Type': 'application/json',
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/132.0.0.0 Safari/537.36',
         },
         body: JSON.stringify({
            symbols: { tickers: formattedTickers },
            columns: ['name', 'close', 'change', 'change_abs', 'volume', 'high', 'low', 'open', 'market_cap_basic', 'price_52_week_high', 'price_52_week_low', 'price_earnings_ttm', 'price_book_ratio', 'earnings_per_share_basic_ttm', 'description', 'sector', 'industry'],
         }),
      });

      if (res.ok) {
         const json = await res.json();
         const map: Record<string, EmitenPrice | null> = {};

         for (const item of json?.data || []) {
            const d = item.d;
            if (!d) continue;
            const ticker = d[0];
            const price = d[1];
            if (!ticker || !price) continue;

            const changePercent = d[2] ?? 0;
            const change = d[3] ?? 0;
            const volume = d[4] ?? 0;
            const high = d[5] ?? price;
            const low = d[6] ?? price;
            const open = d[7] ?? price;
            const marketCap = d[8] ?? null;
            const weekHigh52 = d[9] ?? 0;
            const weekLow52 = d[10] ?? 0;
            const peRatio = typeof d[11] === 'number' ? d[11] : null;
            const pbRatio = typeof d[12] === 'number' ? d[12] : null;
            const epsTtm = typeof d[13] === 'number' ? d[13] : null;
            const companyName = typeof d[14] === 'string' && d[14] ? d[14] : ticker;
            const industry = typeof d[16] === 'string' ? d[16] : null;
            const sector = toIdxSector(typeof d[15] === 'string' ? d[15] : null, industry);
            const prevClose = price - change;

            const priceObj: EmitenPrice = {
               ticker,
               name: companyName,
               sector,
               industry,
               price,
               priceFormatted: `Rp ${price.toLocaleString('id-ID')}`,
               change,
               changePercent,
               changeFormatted: `${change >= 0 ? '+' : ''}${changePercent.toFixed(2)}%`,
               changeType: change > 0 ? 'positive' : change < 0 ? 'negative' : 'neutral',
               previousClose: prevClose,
               open,
               dayHigh: high,
               dayLow: low,
               volume,
               volumeFormatted: formatVolume(volume),
               marketCap,
               marketCapFormatted: formatMarketCap(marketCap),
               weekHigh52,
               weekLow52,
               currency: 'IDR',
               marketState: 'CLOSED',
               lastUpdated: new Date().toISOString(),
               peRatio,
               pbRatio,
               epsTtm,
            };

            map[ticker] = priceObj;
            cache.set(`emiten:price:${ticker}`, priceObj, PRICE_CACHE_TTL);
            savePriceToDb(ticker, priceObj).catch(() => {});
         }

         // Lengkapi ticker yang belum ada dari single getEmitenPrice
         for (const t of cleanTickers) {
            if (!map[t]) {
               map[t] = await getEmitenPrice(t);
            }
         }
         return map;
      }
   } catch {}

   const results = await Promise.all(
      cleanTickers.map(async (ticker) => ({
         ticker,
         price: await getEmitenPrice(ticker),
      })),
   );
   return Object.fromEntries(results.map(({ ticker, price }) => [ticker, price]));
}
