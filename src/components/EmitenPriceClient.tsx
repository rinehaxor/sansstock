import React, { useEffect, useRef, useState } from 'react';

/**
 * Client-side price fetcher & display.
 *
 * Flow:
 *   1. Jika serverData tersedia (dari SSR), langsung pakai — selesai
 *   2. Fetch via API internal /api/emiten/[ticker]/price (server-side, pakai cache 15 menit)
 *   3. Fallback via /api/yahoo-proxy jika API internal gagal
 *
 * NOTE: fetchDirectYahoo (browser → Yahoo) dihapus karena:
 *   - Browser juga kena 429 rate limit dari IP yang sama
 *   - Yahoo block CORS untuk browser langsung
 *   - Memperlambat UX karena timeout sebelum fallback ke internal API
 */

interface PriceData {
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
   marketState: string;
   name: string;
   peRatio: number | null;
   pbRatio: number | null;
   epsTtm: number | null;
   /** ISO time the quote was actually fetched from the upstream source (not page render time). */
   lastUpdated: string | null;
   dataSource: string | null;
}

interface EmitenPriceClientProps {
   ticker: string;
   companyName?: string;
   sector?: string;
   industry?: string;
   /** If server already has data, pass it to avoid double fetch */
   serverData?: PriceData | null;
}

function formatVolume(vol: number | null | undefined): string {
   if (!vol || vol === 0) return '-';
   if (vol >= 1_000_000_000) return `${(vol / 1_000_000_000).toFixed(2)}M`;
   if (vol >= 1_000_000) return `${(vol / 1_000_000).toFixed(2)}Jt`;
   if (vol >= 1_000) return `${(vol / 1_000).toFixed(2)}Rb`;
   return vol.toString();
}

function formatMarketCap(mc: number | null | undefined): string {
   if (!mc || mc <= 0) return '-';
   if (mc >= 1_000_000_000_000) return `Rp ${(mc / 1_000_000_000_000).toFixed(2)}T`;
   if (mc >= 1_000_000_000) return `Rp ${(mc / 1_000_000_000).toFixed(2)}M`;
   if (mc >= 1_000_000) return `Rp ${(mc / 1_000_000).toFixed(2)}Jt`;
   return `Rp ${mc.toLocaleString('id-ID')}`;
}

function formatNum(n: number | null | undefined): string {
   if (n === null || n === undefined || isNaN(n)) return '-';
   return n.toLocaleString('id-ID');
}

function formatUpdatedAt(iso: string | null): string | null {
   if (!iso) return null;
   const d = new Date(iso);
   if (isNaN(d.getTime())) return null;
   return `${d.toLocaleString('id-ID', {
      timeZone: 'Asia/Jakarta',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
   })} WIB`;
}

function normalizePriceData(ticker: string, raw: any): PriceData | null {
   if (!raw) return null;

   // Jika data sudah diformat (dari API internal / server), ambil langsung
   if (typeof raw.priceFormatted === 'string' && raw.price > 0) {
      return {
         price: raw.price ?? 0,
         priceFormatted: raw.priceFormatted || `Rp ${(raw.price ?? 0).toLocaleString('id-ID')}`,
         change: raw.change ?? 0,
         changePercent: raw.changePercent ?? 0,
         changeFormatted: raw.changeFormatted || `${(raw.changePercent ?? 0) >= 0 ? '+' : ''}${(raw.changePercent ?? 0).toFixed(2)}%`,
         changeType: raw.changeType || (raw.change > 0 ? 'positive' : raw.change < 0 ? 'negative' : 'neutral'),
         previousClose: raw.previousClose ?? 0,
         open: raw.open ?? 0,
         dayHigh: raw.dayHigh ?? 0,
         dayLow: raw.dayLow ?? 0,
         volume: raw.volume ?? 0,
         volumeFormatted: raw.volumeFormatted || formatVolume(raw.volume ?? 0),
         marketCap: raw.marketCap ?? null,
         marketCapFormatted: raw.marketCapFormatted || formatMarketCap(raw.marketCap ?? null),
         weekHigh52: raw.weekHigh52 ?? 0,
         weekLow52: raw.weekLow52 ?? 0,
         marketState: raw.marketState ?? 'CLOSED',
         name: raw.name || ticker,
         peRatio: raw.peRatio ?? null,
         pbRatio: raw.pbRatio ?? null,
         epsTtm: raw.epsTtm ?? null,
         lastUpdated: raw.lastUpdated ?? null,
         dataSource: raw.source ?? null,
      };
   }

   // Jika data mentah dari Yahoo Finance (chart result), parse dulu
   if (raw.meta) {
      const meta = raw.meta;
      const price = meta.regularMarketPrice ?? meta.previousClose ?? 0;
      const prevClose = meta.chartPreviousClose ?? meta.previousClose ?? price;
      const change = price - prevClose;
      const changePercent = prevClose !== 0 ? (change / prevClose) * 100 : 0;

      return {
         name: meta.shortName || meta.longName || ticker,
         price,
         priceFormatted: `Rp ${price.toLocaleString('id-ID')}`,
         change,
         changePercent,
         changeFormatted: `${change >= 0 ? '+' : ''}${changePercent.toFixed(2)}%`,
         changeType: change > 0 ? 'positive' : change < 0 ? 'negative' : 'neutral',
         previousClose: prevClose,
         open: meta.regularMarketOpen ?? 0,
         dayHigh: meta.regularMarketDayHigh ?? 0,
         dayLow: meta.regularMarketDayLow ?? 0,
         volume: meta.regularMarketVolume ?? 0,
         volumeFormatted: formatVolume(meta.regularMarketVolume ?? 0),
         marketCap: meta.marketCap ?? null,
         marketCapFormatted: formatMarketCap(meta.marketCap ?? null),
         weekHigh52: meta.fiftyTwoWeekHigh ?? 0,
         weekLow52: meta.fiftyTwoWeekLow ?? 0,
         marketState: meta.marketState ?? 'CLOSED',
         peRatio: null,
         pbRatio: null,
         epsTtm: null,
         lastUpdated: typeof meta.regularMarketTime === 'number' ? new Date(meta.regularMarketTime * 1000).toISOString() : null,
         dataSource: 'Yahoo Finance',
      };
   }

   return null;
}

/**
 * Fetch via our internal API endpoint
 */
async function fetchViaInternalApi(ticker: string): Promise<PriceData | null> {
   try {
      const res = await fetch(`/api/emiten/${ticker}/price`);
      if (!res.ok) return null;
      const json = await res.json();
      // Terima data apapun selama ada price — termasuk dari Stooq fallback
      if (!json.price || json.price <= 0) return null;
      return normalizePriceData(ticker, json);
   } catch {
      return null;
   }
}

/**
 * Fetch via our Yahoo proxy endpoint (server-side proxy, no CORS issues)
 */
async function fetchViaYahooProxy(ticker: string): Promise<PriceData | null> {
   const symbol = ticker.endsWith('.JK') ? ticker : `${ticker}.JK`;
   try {
      const res = await fetch(`/api/yahoo-proxy?symbol=${symbol}&range=1d&interval=1d`);
      if (!res.ok) return null;
      const json = await res.json();
      if (json.error && !json.chart) return null;
      const result = json.chart?.result?.[0];
      if (!result) return null;
      return normalizePriceData(ticker, result);
   } catch {
      return null;
   }
}

export default function EmitenPriceClient({ ticker, companyName, sector, industry, serverData }: EmitenPriceClientProps) {
   // Normalize serverData sekali saja saat mount (bukan tiap render)
   const initialData = useRef<PriceData | null>(serverData ? normalizePriceData(ticker, serverData) : null);

   const [data, setData] = useState<PriceData | null>(initialData.current);
   const [loading, setLoading] = useState(!initialData.current);
   const [source, setSource] = useState<'server' | 'proxy' | 'client' | 'api' | 'none'>(initialData.current ? 'server' : 'none');

   useEffect(() => {
      // Jika sudah punya data dari server, tidak perlu fetch lagi
      if (initialData.current) return;

      let cancelled = false;

      async function fetchPrice() {
         setLoading(true);

         // 1. Coba API internal (server-side, pakai cache 15 menit + stooq/yahoo fallback)
         const internal = await fetchViaInternalApi(ticker);
         if (!cancelled && internal) {
            setData(internal);
            setSource('api');
            setLoading(false);
            return;
         }

         if (cancelled) return;

         // 2. Fallback via server-side Yahoo proxy (jika /api/price gagal total)
         const proxy = await fetchViaYahooProxy(ticker);
         if (!cancelled && proxy) {
            setData(proxy);
            setSource('proxy');
         }

         if (!cancelled) setLoading(false);
      }

      fetchPrice();
      return () => {
         cancelled = true;
      };
   }, [ticker]);

   if (loading) {
      return (
         <div className="animate-pulse">
            <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
               <div>
                  <div className="h-8 bg-gray-200 rounded w-24 mb-2" />
                  <div className="h-6 bg-gray-100 rounded w-48" />
               </div>
               <div className="text-right">
                  <div className="h-9 bg-gray-200 rounded w-36 ml-auto mb-2" />
                  <div className="h-6 bg-gray-100 rounded w-24 ml-auto" />
               </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mt-6 pt-5 border-t border-gray-100">
               {[...Array(11)].map((_, i) => (
                  <div key={i}>
                     <div className="h-3 bg-gray-100 rounded w-16 mb-1" />
                     <div className="h-4 bg-gray-200 rounded w-24" />
                  </div>
               ))}
            </div>
         </div>
      );
   }

   if (!data) {
      return (
         <div className="text-center py-8">
            <p className="text-gray-500 text-sm">Data harga tidak tersedia saat ini.</p>
            <button
               onClick={() => {
                  setLoading(true);
                  fetchViaYahooProxy(ticker).then((d) => {
                     setData(d);
                     setSource(d ? 'proxy' : 'none');
                     setLoading(false);
                  });
               }}
               className="mt-2 text-sm text-blue-600 hover:underline"
            >
               Coba lagi
            </button>
         </div>
      );
   }

   return (
      <div className="w-full">
         <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
               <div className="flex flex-wrap items-center gap-2 mb-1.5">
                  <span className="inline-block bg-blue-600 text-white text-sm font-bold px-3 py-1 rounded-lg">{ticker}</span>
                  {sector && sector !== '-' && <span className="text-xs font-medium text-gray-600 bg-gray-100 px-2.5 py-1 rounded-full">{sector}</span>}
               </div>
               {companyName && <h1 className="text-xl sm:text-2xl font-bold text-gray-900 leading-tight">{companyName}</h1>}
               {industry && industry !== '-' && <p className="text-sm text-gray-500 mt-0.5">{industry}</p>}
            </div>

            <div className="flex sm:flex-col items-baseline sm:items-end justify-between sm:justify-start gap-2 sm:gap-1 bg-gray-50 sm:bg-transparent p-3 sm:p-0 rounded-xl">
               <div className="flex items-baseline gap-2">
                  <span className="text-2xl sm:text-3xl font-extrabold text-gray-900 tracking-tight">{data.priceFormatted}</span>
               </div>
               <div className="flex items-center gap-2">
                  <span
                     className={`inline-flex items-center gap-1 text-xs sm:text-sm font-semibold px-2.5 py-0.5 rounded-full ${
                        data.changeType === 'positive' ? 'bg-green-100 text-green-700' : data.changeType === 'negative' ? 'bg-red-100 text-red-700' : 'bg-gray-100 text-gray-600'
                     }`}
                  >
                     {data.changeType === 'positive' ? '▲' : data.changeType === 'negative' ? '▼' : '–'}
                     {data.changeFormatted}
                  </span>
                  <span className="text-xs text-gray-400">
                     {data.marketState === 'REGULAR' ? 'Pasar buka' : 'Pasar tutup'}
                     {source === 'proxy' && (
                        <span className="ml-1 text-blue-400" title="Data diambil via proxy">
                           ⚡
                        </span>
                     )}
                  </span>
               </div>
            </div>
         </div>

         <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4 mt-5 pt-5 border-t border-gray-100">
            <div className="bg-gray-50/70 p-2.5 sm:p-3 rounded-lg">
               <p className="text-xs text-gray-500 font-medium mb-0.5">Open</p>
               <p className="text-sm sm:text-base font-semibold text-gray-900">{data.open > 0 ? `Rp ${formatNum(data.open)}` : '-'}</p>
            </div>
            <div className="bg-gray-50/70 p-2.5 sm:p-3 rounded-lg">
               <p className="text-xs text-gray-500 font-medium mb-0.5 font-medium">Prev Close</p>
               <p className="text-sm sm:text-base font-semibold text-gray-900">{data.previousClose > 0 ? `Rp ${formatNum(data.previousClose)}` : '-'}</p>
            </div>
            <div className="bg-gray-50/70 p-2.5 sm:p-3 rounded-lg">
               <p className="text-xs text-gray-500 font-medium mb-0.5">Day High</p>
               <p className="text-sm sm:text-base font-semibold text-green-600">{data.dayHigh > 0 ? `Rp ${formatNum(data.dayHigh)}` : '-'}</p>
            </div>
            <div className="bg-gray-50/70 p-2.5 sm:p-3 rounded-lg">
               <p className="text-xs text-gray-500 font-medium mb-0.5">Day Low</p>
               <p className="text-sm sm:text-base font-semibold text-red-600">{data.dayLow > 0 ? `Rp ${formatNum(data.dayLow)}` : '-'}</p>
            </div>
            <div className="bg-gray-50/70 p-2.5 sm:p-3 rounded-lg">
               <p className="text-xs text-gray-500 font-medium mb-0.5">Volume</p>
               <p className="text-sm sm:text-base font-semibold text-gray-900">{data.volumeFormatted}</p>
            </div>
            <div className="bg-gray-50/70 p-2.5 sm:p-3 rounded-lg">
               <p className="text-xs text-gray-500 font-medium mb-0.5">Market Cap</p>
               <p className="text-sm sm:text-base font-semibold text-gray-900">{data.marketCapFormatted}</p>
            </div>
            <div className="bg-gray-50/70 p-2.5 sm:p-3 rounded-lg">
               <p className="text-xs text-gray-500 font-medium mb-0.5">52W High</p>
               <p className="text-sm sm:text-base font-semibold text-gray-900">{data.weekHigh52 > 0 ? `Rp ${formatNum(data.weekHigh52)}` : '-'}</p>
            </div>
            <div className="bg-gray-50/70 p-2.5 sm:p-3 rounded-lg">
               <p className="text-xs text-gray-500 font-medium mb-0.5">52W Low</p>
               <p className="text-sm sm:text-base font-semibold text-gray-900">{data.weekLow52 > 0 ? `Rp ${formatNum(data.weekLow52)}` : '-'}</p>
            </div>
            <div className="bg-gray-50/70 p-2.5 sm:p-3 rounded-lg">
               <p className="text-xs text-gray-500 font-medium mb-0.5">PER (P/E)</p>
               <p className="text-sm sm:text-base font-semibold text-gray-900">{data.peRatio !== null && data.peRatio > 0 ? `${data.peRatio.toFixed(2)}x` : '-'}</p>
            </div>
            <div className="bg-gray-50/70 p-2.5 sm:p-3 rounded-lg">
               <p className="text-xs text-gray-500 font-medium mb-0.5">PBV (P/B)</p>
               <p className="text-sm sm:text-base font-semibold text-gray-900">{data.pbRatio !== null && data.pbRatio > 0 ? `${data.pbRatio.toFixed(2)}x` : '-'}</p>
            </div>
            <div className="bg-gray-50/70 p-2.5 sm:p-3 rounded-lg">
               <p className="text-xs text-gray-500 font-medium mb-0.5">EPS (TTM)</p>
               <p className="text-sm sm:text-base font-semibold text-gray-900">{data.epsTtm !== null ? `Rp ${formatNum(data.epsTtm)}` : '-'}</p>
            </div>
         </div>

         {(data.lastUpdated || data.dataSource) && (
            <p className="text-xs text-gray-400 mt-4">
               {formatUpdatedAt(data.lastUpdated) && <>Data harga terakhir berhasil diambil: {formatUpdatedAt(data.lastUpdated)}</>}
               {data.dataSource && <> · Sumber: {data.dataSource}</>}
            </p>
         )}
      </div>
   );
}
