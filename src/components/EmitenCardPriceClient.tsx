import React, { useEffect, useState } from 'react';

interface PriceData {
   price: number;
   priceFormatted: string;
   change: number;
   changePercent: number;
   changeFormatted: string;
   changeType: 'positive' | 'negative' | 'neutral';
   volumeFormatted: string;
   marketCapFormatted: string;
   name: string;
}

interface EmitenCardPriceClientProps {
   ticker: string;
}

export default function EmitenCardPriceClient({ ticker }: EmitenCardPriceClientProps) {
   const [data, setData] = useState<PriceData | null>(null);
   const [loading, setLoading] = useState(true);

   useEffect(() => {
      let cancelled = false;

      async function fetchPrice() {
         try {
            const res = await fetch(`/api/emiten/${ticker}/price`);
            if (res.ok) {
               const json = await res.json();
               if (!cancelled && json.price) {
                  setData(json);
                  setLoading(false);
                  return;
               }
            }
         } catch {
            // ignore & fallback
         }

         // Fallback via Yahoo proxy
         try {
            const symbol = ticker.endsWith('.JK') ? ticker : `${ticker}.JK`;
            const res = await fetch(`/api/yahoo-proxy?symbol=${symbol}&range=1d&interval=1d`);
            if (res.ok) {
               const json = await res.json();
               const result = json.chart?.result?.[0];
               if (!cancelled && result) {
                  const meta = result.meta;
                  const price = meta.regularMarketPrice ?? meta.previousClose ?? 0;
                  const prevClose = meta.chartPreviousClose ?? meta.previousClose ?? price;
                  const change = price - prevClose;
                  const changePercent = prevClose !== 0 ? (change / prevClose) * 100 : 0;

                  // Helper volume formatting
                  const vol = meta.regularMarketVolume ?? 0;
                  let volumeFormatted = '-';
                  if (vol >= 1_000_000_000) volumeFormatted = `${(vol / 1_000_000_000).toFixed(2)}M`;
                  else if (vol >= 1_000_000) volumeFormatted = `${(vol / 1_000_000).toFixed(2)}Jt`;
                  else if (vol >= 1_000) volumeFormatted = `${(vol / 1_000).toFixed(2)}Rb`;
                  else if (vol > 0) volumeFormatted = vol.toString();

                  // Helper market cap formatting
                  const mc = meta.marketCap ?? null;
                  let marketCapFormatted = '-';
                  if (mc >= 1_000_000_000_000) marketCapFormatted = `Rp ${(mc / 1_000_000_000_000).toFixed(2)}T`;
                  else if (mc >= 1_000_000_000) marketCapFormatted = `Rp ${(mc / 1_000_000_000).toFixed(2)}M`;
                  else if (mc >= 1_000_000) marketCapFormatted = `Rp ${(mc / 1_000_000).toFixed(2)}Jt`;
                  else if (mc > 0) marketCapFormatted = `Rp ${mc.toLocaleString('id-ID')}`;

                  setData({
                     name: meta.shortName || meta.longName || ticker,
                     price,
                     priceFormatted: `Rp ${price.toLocaleString('id-ID')}`,
                     change,
                     changePercent,
                     changeFormatted: `${change >= 0 ? '+' : ''}${changePercent.toFixed(2)}%`,
                     changeType: change > 0 ? 'positive' : change < 0 ? 'negative' : 'neutral',
                     volumeFormatted,
                     marketCapFormatted,
                  });
               }
            }
         } catch {
            // ignore
         }

         if (!cancelled) setLoading(false);
      }

      fetchPrice();
      return () => {
         cancelled = true;
      };
   }, [ticker]);

   // Loading state
   if (loading) {
      return (
         <div className="animate-pulse w-full">
            <div className="flex justify-between items-start mb-2">
               <div className="h-4 bg-gray-200 rounded w-24"></div>
               <div className="h-5 bg-gray-200 rounded-full w-14"></div>
            </div>
            <div className="h-8 bg-gray-200 rounded w-28 mb-2"></div>
            <div className="h-3 bg-gray-100 rounded w-36"></div>
         </div>
      );
   }

   // Fallback state jika data tidak bisa didapatkan
   if (!data) {
      return (
         <div>
            <div className="flex justify-between items-start mb-2">
               <span className="text-sm text-gray-500 font-medium leading-tight line-clamp-1">{ticker}</span>
               <span className="text-xs font-semibold px-2 py-1 rounded-full bg-gray-100 text-gray-400">-</span>
            </div>
            <p className="text-2xl font-bold text-gray-400">Rp -</p>
            <div className="mt-2 flex items-center gap-3 text-xs text-gray-400">
               <span>Vol: -</span>
               <span>Cap: -</span>
            </div>
         </div>
      );
   }

   return (
      <div>
         <div className="flex justify-between items-start mb-2">
            <p className="text-sm text-gray-600 font-medium leading-tight line-clamp-1">{data.name || ticker}</p>
            <span className={`text-xs font-semibold px-2 py-1 rounded-full ${data.changeType === 'positive' ? 'bg-green-100 text-green-700' : data.changeType === 'negative' ? 'bg-red-100 text-red-700' : 'bg-gray-100 text-gray-600'}`}>
               {data.changeFormatted}
            </span>
         </div>
         <p className="text-2xl font-bold text-gray-900">{data.priceFormatted}</p>
         <div className="mt-2 flex items-center gap-3 text-xs text-gray-500">
            <span>Vol: {data.volumeFormatted}</span>
            <span>Cap: {data.marketCapFormatted}</span>
         </div>
      </div>
   );
}
