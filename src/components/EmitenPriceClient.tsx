import React, { useEffect, useState } from 'react';

/**
 * Client-side price fetcher & display.
 *
 * Flow:
 *   1. Coba fetch dari API internal (/api/emiten/TICKER/price)
 *   2. Jika server gagal (fallback: true), fetch via Yahoo proxy (/api/yahoo-proxy)
 *      Proxy ini mengatasi masalah CORS dan VPS yang diblokir Yahoo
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
}

interface EmitenPriceClientProps {
   ticker: string;
   /** If server already has data, pass it to avoid double fetch */
   serverData?: PriceData | null;
}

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

function formatNum(n: number): string {
   return n.toLocaleString('id-ID');
}

function parseYahooResult(ticker: string, result: any): PriceData | null {
   if (!result) return null;
   const meta = result.meta;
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
   };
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
      return parseYahooResult(ticker, json.chart?.result?.[0]);
   } catch {
      return null;
   }
}

export default function EmitenPriceClient({ ticker, serverData }: EmitenPriceClientProps) {
   const [data, setData] = useState<PriceData | null>(serverData ?? null);
   const [loading, setLoading] = useState(!serverData);
   const [source, setSource] = useState<'server' | 'proxy' | 'client' | 'none'>(serverData ? 'server' : 'none');

   useEffect(() => {
      if (serverData) return; // Sudah ada data dari server

      let cancelled = false;

      async function fetchPrice() {
         setLoading(true);
         const symbol = ticker.endsWith('.JK') ? ticker : `${ticker}.JK`;

         // 1. Coba fetch langsung dari client browser ke Yahoo Finance query1/query2
         // (User's browser IP is NOT rate-limited like VPS server IP)
         const directUrls = [`https://query1.finance.yahoo.com/v8/finance/chart/${symbol}?interval=1d&range=1d`, `https://query2.finance.yahoo.com/v8/finance/chart/${symbol}?interval=1d&range=1d`];

         for (const url of directUrls) {
            try {
               const res = await fetch(url);
               if (res.ok) {
                  const json = await res.json();
                  const result = json.chart?.result?.[0];
                  const parsed = parseYahooResult(ticker, result);
                  if (!cancelled && parsed) {
                     setData(parsed);
                     setSource('client');
                     setLoading(false);
                     return;
                  }
               }
            } catch {
               // CORS atau network restriction, lanjut fallback
            }
         }

         // 2. Coba dari API internal (emiten price endpoint)
         try {
            const res = await fetch(`/api/emiten/${ticker}/price`);
            if (res.ok) {
               const json = await res.json();
               // Cek apakah server berhasil atau fallback
               if (!cancelled && json.price && !json.fallback) {
                  setData(json);
                  setSource('server');
                  setLoading(false);
                  return;
               }
            }
         } catch {
            // lanjut ke fallback
         }

         // 3. Fallback: fetch via Yahoo proxy (server-side proxy, no CORS issue)
         try {
            const proxyData = await fetchViaYahooProxy(ticker);
            if (!cancelled && proxyData) {
               setData(proxyData);
               setSource('proxy');
            }
         } catch {
            // gagal total
         }

         if (!cancelled) setLoading(false);
      }

      fetchPrice();
      return () => {
         cancelled = true;
      };
   }, [ticker, serverData]);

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
               {[...Array(8)].map((_, i) => (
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
      <>
         <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
            <div>{/* Ticker badge & name handled by parent Astro component */}</div>
            <div className="text-right">
               <p className="text-3xl font-bold text-gray-900">{data.priceFormatted}</p>
               <span
                  className={`inline-flex items-center gap-1 text-sm font-semibold px-2.5 py-1 rounded-full mt-1 ${
                     data.changeType === 'positive' ? 'bg-green-100 text-green-700' : data.changeType === 'negative' ? 'bg-red-100 text-red-700' : 'bg-gray-100 text-gray-600'
                  }`}
               >
                  {data.changeType === 'positive' ? '▲' : data.changeType === 'negative' ? '▼' : '–'}
                  {data.changeFormatted}
               </span>
               <p className="text-xs text-gray-400 mt-1">
                  {data.marketState === 'REGULAR' ? 'Pasar buka' : 'Pasar tutup'} · IDR
                  {source === 'proxy' && (
                     <span className="ml-1 text-blue-400" title="Data diambil via proxy">
                        ⚡
                     </span>
                  )}
               </p>
            </div>
         </div>

         <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mt-6 pt-5 border-t border-gray-100">
            <div>
               <p className="text-xs text-gray-500 mb-0.5">Open</p>
               <p className="text-sm font-semibold text-gray-800">Rp {formatNum(data.open)}</p>
            </div>
            <div>
               <p className="text-xs text-gray-500 mb-0.5">Prev Close</p>
               <p className="text-sm font-semibold text-gray-800">Rp {formatNum(data.previousClose)}</p>
            </div>
            <div>
               <p className="text-xs text-gray-500 mb-0.5">Day High</p>
               <p className="text-sm font-semibold text-green-700">Rp {formatNum(data.dayHigh)}</p>
            </div>
            <div>
               <p className="text-xs text-gray-500 mb-0.5">Day Low</p>
               <p className="text-sm font-semibold text-red-600">Rp {formatNum(data.dayLow)}</p>
            </div>
            <div>
               <p className="text-xs text-gray-500 mb-0.5">Volume</p>
               <p className="text-sm font-semibold text-gray-800">{data.volumeFormatted}</p>
            </div>
            <div>
               <p className="text-xs text-gray-500 mb-0.5">Market Cap</p>
               <p className="text-sm font-semibold text-gray-800">{data.marketCapFormatted}</p>
            </div>
            <div>
               <p className="text-xs text-gray-500 mb-0.5">52W High</p>
               <p className="text-sm font-semibold text-gray-800">Rp {formatNum(data.weekHigh52)}</p>
            </div>
            <div>
               <p className="text-xs text-gray-500 mb-0.5">52W Low</p>
               <p className="text-sm font-semibold text-gray-800">Rp {formatNum(data.weekLow52)}</p>
            </div>
         </div>
      </>
   );
}
