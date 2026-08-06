import { cache } from './cache';
import sql from './db';

const PRICE_CACHE_TTL = 15 * 60 * 1000; // 15 menit
const HISTORY_CACHE_TTL = 30 * 60 * 1000; // 30 menit
const PROFILE_CACHE_TTL = 24 * 60 * 60 * 1000; // 24 jam

const DB_PRICE_STALE_HOURS = 24;
const DB_HISTORY_STALE_HOURS = 48;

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

// ─── Profile (metadata perusahaan dari DB / Stooq) ──────────────────────────

export async function getEmitenProfile(ticker: string): Promise<EmitenProfile | null> {
   const cleanTicker = ticker.toUpperCase().replace('.JK', '');
   const cacheKey = `emiten:profile:${cleanTicker}`;

   const cached = cache.get<EmitenProfile>(cacheKey);
   if (cached) return cached;

   // Ambil nama emiten dari database jika ada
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
      const fallbackProfile: EmitenProfile = {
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
      return fallbackProfile;
   }
}

// ─── Stooq & IDX Core Fetchers (Utama & Bebas Blokir VPS) ────────────────────

async function getEmitenPriceFromStooq(ticker: string): Promise<EmitenPrice | null> {
   const symbol = ticker.toUpperCase().replace('.JK', '');
   const stooqSymbol = `${symbol.toLowerCase()}.jk`;

   try {
      const url = `https://stooq.com/q/d/l/?s=${stooqSymbol}&i=d`;
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 6000);

      const res = await fetch(url, {
         headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/132.0.0.0 Safari/537.36',
            Accept: 'text/csv,text/plain,*/*',
         },
         signal: controller.signal,
      });
      clearTimeout(timeout);

      if (!res.ok) return null;

      const csvText = await res.text();
      const lines = csvText.trim().split('\n');
      if (lines.length < 2) return null;

      const lastLine = lines[lines.length - 1].split(',');
      if (lastLine.length < 5) return null;

      const closePrice = parseFloat(lastLine[4]);
      const openPrice = parseFloat(lastLine[1]) || 0;
      const highPrice = parseFloat(lastLine[2]) || 0;
      const lowPrice = parseFloat(lastLine[3]) || 0;
      const volume = parseInt(lastLine[5] || '0') || 0;

      if (isNaN(closePrice) || closePrice <= 0) return null;

      const prevLine = lines.length >= 3 ? lines[lines.length - 2].split(',') : null;
      const prevClose = prevLine && prevLine.length >= 5 ? parseFloat(prevLine[4]) : closePrice;
      const change = closePrice - prevClose;
      const changePercent = prevClose !== 0 ? (change / prevClose) * 100 : 0;

      return {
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
   } catch {
      return null;
   }
}

async function getEmitenPriceFromIDX(ticker: string): Promise<EmitenPrice | null> {
   const symbol = ticker.toUpperCase().replace('.JK', '');

   try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 6000);

      const res = await fetch(`https://idx.co.id/primary/StockData/GetStockSummary?stockCode=${symbol}`, {
         headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/132.0.0.0 Safari/537.36',
            Accept: 'application/json, text/plain, */*',
            Referer: 'https://idx.co.id/',
         },
         signal: controller.signal,
      });
      clearTimeout(timeout);

      if (!res.ok) return null;
      const json = await res.json();
      const d = json?.data ?? json;
      if (!d || !d.Close || d.Close <= 0) return null;

      const price = d.Close;
      const prevClose = d.Previous ?? price;
      const change = price - prevClose;
      const changePercent = prevClose !== 0 ? (change / prevClose) * 100 : 0;

      return {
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
   } catch {
      return null;
   }
}

// ─── Price (harga terkini) ───────────────────────────────────────────────────

export async function getEmitenPrice(ticker: string): Promise<EmitenPrice | null> {
   const cleanTicker = ticker.toUpperCase().replace('.JK', '');
   const cacheKey = `emiten:price:${cleanTicker}`;

   const cached = cache.get<EmitenPrice>(cacheKey);
   if (cached) return cached;

   // 1. Primary: Stooq CSV
   const stooqData = await getEmitenPriceFromStooq(cleanTicker);
   if (stooqData) {
      cache.set(cacheKey, stooqData, PRICE_CACHE_TTL);
      savePriceToDb(cleanTicker, stooqData).catch(() => {});
      return stooqData;
   }

   // 2. Secondary: IDX API
   const idxData = await getEmitenPriceFromIDX(cleanTicker);
   if (idxData) {
      cache.set(cacheKey, idxData, PRICE_CACHE_TTL);
      savePriceToDb(cleanTicker, idxData).catch(() => {});
      return idxData;
   }

   // 3. Fallback: Persistent DB Cache
   const staleFromDb = await getPriceFromDb(cleanTicker);
   if (staleFromDb) {
      cache.set(cacheKey, staleFromDb, 5 * 60 * 1000);
      return staleFromDb;
   }

   return null;
}

// ─── History (data grafik dari Stooq CSV) ───────────────────────────────────

export async function getEmitenHistory(ticker: string, range: '1mo' | '3mo' | '6mo' | '1y' | '2y' | '5y' = '1y'): Promise<EmitenHistory | null> {
   const cleanTicker = ticker.toUpperCase().replace('.JK', '');
   const cacheKey = `emiten:history:${cleanTicker}:${range}`;

   const cached = cache.get<EmitenHistory>(cacheKey);
   if (cached) return cached;

   // 1. Primary: Stooq CSV (100% Bebas Rate Limit/Blokir VPS)
   const stooqHistory = await getEmitenHistoryFromStooq(cleanTicker, range);
   if (stooqHistory && stooqHistory.data.length > 0) {
      cache.set(cacheKey, stooqHistory, HISTORY_CACHE_TTL);
      saveHistoryToDb(cacheKey, stooqHistory).catch(() => {});
      return stooqHistory;
   }

   // 2. Fallback: Persistent DB Cache
   const staleData = await getHistoryFromDb(cacheKey);
   if (staleData) {
      cache.set(cacheKey, staleData, 10 * 60 * 1000);
      return staleData;
   }

   return null;
}

async function getEmitenHistoryFromStooq(ticker: string, range: string): Promise<EmitenHistory | null> {
   const symbol = ticker.toUpperCase().replace('.JK', '');
   const stooqSymbol = `${symbol.toLowerCase()}.jk`;

   try {
      const url = `https://stooq.com/q/d/l/?s=${stooqSymbol}&i=d`;
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 6000);

      const res = await fetch(url, {
         headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/132.0.0.0 Safari/537.36',
            Accept: 'text/csv,text/plain,*/*',
         },
         signal: controller.signal,
      });
      clearTimeout(timeout);

      if (!res.ok) return null;
      const csvText = await res.text();
      const lines = csvText.trim().split('\n');
      if (lines.length < 2) return null;

      const header = lines[0].toLowerCase();
      if (!header.includes('date') || !header.includes('close')) return null;

      const dataLines = lines.slice(1);
      const now = new Date();
      let limitDays = 365;
      if (range === '1mo') limitDays = 30;
      else if (range === '3mo') limitDays = 90;
      else if (range === '6mo') limitDays = 180;
      else if (range === '1y') limitDays = 365;
      else if (range === '2y') limitDays = 730;
      else if (range === '5y') limitDays = 1825;

      const cutoff = new Date(now.getTime() - limitDays * 24 * 60 * 60 * 1000);

      const points: EmitenHistoryPoint[] = [];
      for (const line of dataLines) {
         const parts = line.split(',');
         if (parts.length < 5) continue;
         const dateStr = parts[0].trim();
         const open = parseFloat(parts[1]) || 0;
         const high = parseFloat(parts[2]) || 0;
         const low = parseFloat(parts[3]) || 0;
         const close = parseFloat(parts[4]) || 0;
         const volume = parseInt(parts[5] || '0') || 0;

         if (isNaN(close) || close <= 0) continue;
         const dt = new Date(dateStr);
         if (isNaN(dt.getTime()) || dt < cutoff) continue;

         points.push({
            timestamp: dt.getTime(),
            date: dateStr,
            open: open > 0 ? open : close,
            high: high > 0 ? high : close,
            low: low > 0 ? low : close,
            close,
            volume,
         });
      }

      if (points.length === 0) return null;
      points.sort((a, b) => a.timestamp - b.timestamp);

      return {
         ticker: symbol,
         range,
         interval: '1d',
         data: points,
      };
   } catch {
      return null;
   }
}

// ─── Batch price (untuk listing page) ────────────────────────────────────────

export async function getMultipleEmitenPrices(tickers: string[]): Promise<Record<string, EmitenPrice | null>> {
   const results = await Promise.all(
      tickers.map(async (ticker) => ({
         ticker,
         price: await getEmitenPrice(ticker),
      })),
   );
   return Object.fromEntries(results.map(({ ticker, price }) => [ticker, price]));
}
