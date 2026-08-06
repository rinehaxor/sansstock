import React, { useEffect, useRef, useState, useCallback } from 'react';

interface HistoryPoint {
   timestamp: number;
   date: string;
   open: number;
   high: number;
   low: number;
   close: number;
   volume: number;
}

interface EmitenChartProps {
   ticker: string;
   initialData?: HistoryPoint[];
   height?: number;
}

const RANGES = [
   { label: '1B', value: '1mo' },
   { label: '3B', value: '3mo' },
   { label: '6B', value: '6mo' },
   { label: '1T', value: '1y' },
   { label: '2T', value: '2y' },
   { label: '5T', value: '5y' },
] as const;

type Range = (typeof RANGES)[number]['value'];

export default function EmitenChart({ ticker, initialData, height = 380 }: EmitenChartProps) {
   const chartContainerRef = useRef<HTMLDivElement>(null);
   const chartRef = useRef<any>(null);
   const seriesRef = useRef<any>(null);
   const volumeSeriesRef = useRef<any>(null);
   const currentDataRef = useRef<HistoryPoint[]>(initialData ?? []);

   const [selectedRange, setSelectedRange] = useState<Range>('1y');
   const [isLoading, setIsLoading] = useState(false);
   const [error, setError] = useState<string | null>(null);
   const [currentData, setCurrentData] = useState<HistoryPoint[]>(initialData ?? []);
   const [tooltip, setTooltip] = useState<{
      price: string;
      date: string;
      change: string;
      changeType: 'positive' | 'negative' | 'neutral';
      visible: boolean;
   }>({ price: '', date: '', change: '', changeType: 'neutral', visible: false });

   useEffect(() => {
      currentDataRef.current = currentData;
   }, [currentData]);

   /**
    * Parse Yahoo chart response into HistoryPoint array
    */
   const parseYahooChart = (json: any): HistoryPoint[] => {
      const result = json.chart?.result?.[0];
      if (!result) return [];

      const timestamps: number[] = result.timestamp ?? [];
      const quotes = result.indicators?.quote?.[0] ?? {};
      return timestamps
         .map((ts: number, i: number) => ({
            timestamp: ts * 1000,
            date: new Date(ts * 1000).toISOString().split('T')[0],
            open: quotes.open?.[i] ?? 0,
            high: quotes.high?.[i] ?? 0,
            low: quotes.low?.[i] ?? 0,
            close: quotes.close?.[i] ?? 0,
            volume: quotes.volume?.[i] ?? 0,
         }))
         .filter((p: HistoryPoint) => p.close !== null && p.close > 0);
   };

   const fetchHistory = useCallback(
      async (range: Range) => {
         setIsLoading(true);
         setError(null);
         const cleanTicker = ticker.toUpperCase().replace('.JK', '');
         const yahooSymbol = `${cleanTicker}.JK`;

         try {
            // 1. Coba dari API internal (server-side)
            const res = await fetch(`/api/emiten/${cleanTicker}/history?range=${range}`);
            if (res.ok) {
               const json = await res.json();
               if (json.data && json.data.length > 0 && !json.fallback) {
                  setCurrentData(json.data);
                  setIsLoading(false);
                  return;
               }
            }

            // 2. Fallback: fetch via Yahoo proxy endpoint
            const intervalMap: Record<string, string> = {
               '1mo': '1d',
               '3mo': '1d',
               '6mo': '1d',
               '1y': '1d',
               '2y': '1wk',
               '5y': '1mo',
            };
            const interval = intervalMap[range] ?? '1d';

            const proxyRes = await fetch(`/api/yahoo-proxy?symbol=${yahooSymbol}&interval=${interval}&range=${range}`);
            if (proxyRes.ok) {
               const proxyJson = await proxyRes.json();
               const points = parseYahooChart(proxyJson);
               if (points.length > 0) {
                  setCurrentData(points);
                  setIsLoading(false);
                  return;
               }
            }

            // 3. Fallback 3: Direct Client-side Fetch to Yahoo Finance (Browser user IP is never IP-blocked!)
            const directUrl = `https://query1.finance.yahoo.com/v8/finance/chart/${yahooSymbol}?interval=${interval}&range=${range}`;
            const directRes = await fetch(directUrl);
            if (directRes.ok) {
               const directJson = await directRes.json();
               const points = parseYahooChart(directJson);
               if (points.length > 0) {
                  setCurrentData(points);
                  setIsLoading(false);
                  return;
               }
            }

            throw new Error('Data tidak tersedia');
         } catch (e) {
            setError('Data histori tidak tersedia');
         } finally {
            setIsLoading(false);
         }
      },
      [ticker],
   );

   const applyDataToSeries = (data: HistoryPoint[], areaSeries: any, volumeSeries: any, chart: any) => {
      if (!areaSeries || !volumeSeries || !data || data.length === 0) return;

      const areaData = data.map((p) => ({
         time: Math.floor(p.timestamp / 1000) as any,
         value: p.close,
      }));

      const volumeData = data.map((p, i) => ({
         time: Math.floor(p.timestamp / 1000) as any,
         value: p.volume,
         color: i > 0 && p.close >= data[i - 1].close ? 'rgba(37,99,235,0.3)' : 'rgba(239,68,68,0.3)',
      }));

      areaSeries.setData(areaData);
      volumeSeries.setData(volumeData);
      chart?.timeScale().fitContent();

      const first = data[0]?.close ?? 0;
      const last = data[data.length - 1]?.close ?? 0;
      const isUp = last >= first;
      areaSeries.applyOptions({
         lineColor: isUp ? '#16A34A' : '#DC2626',
         topColor: isUp ? 'rgba(22,163,74,0.18)' : 'rgba(220,38,38,0.18)',
         bottomColor: 'rgba(0,0,0,0)',
      });
   };

   // Init chart (hanya sekali)
   useEffect(() => {
      if (!chartContainerRef.current) return;

      let chart: any;
      let areaSeries: any;
      let volumeSeries: any;
      let cleanup = false;

      (async () => {
         const { createChart, ColorType, CrosshairMode, AreaSeries, HistogramSeries } = await import('lightweight-charts');

         if (cleanup || !chartContainerRef.current) return;

         chart = createChart(chartContainerRef.current, {
            layout: {
               background: { type: ColorType.Solid, color: 'transparent' },
               textColor: '#6B7280',
               fontSize: 12,
               fontFamily: "'Inter', system-ui, sans-serif",
            },
            grid: {
               vertLines: { color: '#F3F4F6', style: 1 },
               horzLines: { color: '#F3F4F6', style: 1 },
            },
            crosshair: {
               mode: CrosshairMode.Normal,
               vertLine: { color: '#9CA3AF', width: 1, style: 1 },
               horzLine: { color: '#9CA3AF', width: 1, style: 1 },
            },
            rightPriceScale: {
               borderVisible: false,
               scaleMargins: { top: 0.1, bottom: 0.3 },
            },
            timeScale: {
               borderVisible: false,
               timeVisible: false,
            },
            handleScroll: true,
            handleScale: true,
         });

         chartRef.current = chart;

         areaSeries = chart.addSeries(AreaSeries, {
            lineColor: '#2563EB',
            topColor: 'rgba(37, 99, 235, 0.18)',
            bottomColor: 'rgba(37, 99, 235, 0.0)',
            lineWidth: 2,
            priceFormat: {
               type: 'custom',
               formatter: (price: number) => `Rp ${price.toLocaleString('id-ID')}`,
               minMove: 1,
            },
         });
         seriesRef.current = areaSeries;

         volumeSeries = chart.addSeries(HistogramSeries, {
            color: 'rgba(37, 99, 235, 0.25)',
            priceFormat: { type: 'volume' },
            priceScaleId: 'volume',
         });
         chart.priceScale('volume').applyOptions({
            scaleMargins: { top: 0.8, bottom: 0 },
         });
         volumeSeriesRef.current = volumeSeries;

         // Tooltip crosshair
         chart.subscribeCrosshairMove((param: any) => {
            if (!param.time || !param.seriesData?.size) {
               setTooltip((t) => ({ ...t, visible: false }));
               return;
            }
            const areaPoint = param.seriesData.get(areaSeries);
            if (!areaPoint) return;

            const price = areaPoint.value ?? areaPoint.close ?? 0;
            const date = new Date(param.time * 1000).toLocaleDateString('id-ID', {
               day: 'numeric',
               month: 'long',
               year: 'numeric',
            });

            const data = currentDataRef.current;
            const paramTimeMs = param.time * 1000;
            const idx = data.findIndex((p) => Math.abs(p.timestamp - paramTimeMs) < 12 * 3600 * 1000);

            let changePct = 0;
            if (idx > 0) {
               const prevClose = data[idx - 1]?.close ?? 0;
               changePct = prevClose > 0 ? ((price - prevClose) / prevClose) * 100 : 0;
            }

            setTooltip({
               price: `Rp ${price.toLocaleString('id-ID')}`,
               date,
               change: idx > 0 ? `${changePct >= 0 ? '+' : ''}${changePct.toFixed(2)}%` : '',
               changeType: changePct > 0 ? 'positive' : changePct < 0 ? 'negative' : 'neutral',
               visible: true,
            });
         });

         // Resize observer
         const resizeObserver = new ResizeObserver((entries) => {
            if (entries[0] && chartRef.current) {
               const { width } = entries[0].contentRect;
               chartRef.current.applyOptions({ width });
            }
         });
         resizeObserver.observe(chartContainerRef.current!);

         // Render data awal / fetch jika kosong
         const snapshot = currentDataRef.current;
         if (snapshot && snapshot.length > 0) {
            applyDataToSeries(snapshot, areaSeries, volumeSeries, chart);
         } else {
            fetchHistory('1y');
         }
      })();

      return () => {
         cleanup = true;
         if (chart) chart.remove();
         chartRef.current = null;
         seriesRef.current = null;
         volumeSeriesRef.current = null;
      };
   }, []);

   // Update data ke chart saat currentData berubah
   useEffect(() => {
      if (!seriesRef.current || !volumeSeriesRef.current || !currentData || currentData.length === 0) return;
      applyDataToSeries(currentData, seriesRef.current, volumeSeriesRef.current, chartRef.current);
   }, [currentData]);

   // Jika initialData berubah dari SSR
   useEffect(() => {
      if (initialData && initialData.length > 0) {
         setCurrentData(initialData);
      } else if (!currentData || currentData.length === 0) {
         fetchHistory('1y');
      }
   }, [initialData]);

   const handleRangeChange = (range: Range) => {
      setSelectedRange(range);
      fetchHistory(range);
   };

   return (
      <div className="relative w-full">
         {/* Range selector */}
         <div className="flex items-center gap-1 mb-3">
            {RANGES.map((r) => (
               <button
                  key={r.value}
                  onClick={() => handleRangeChange(r.value)}
                  className={`px-3 py-1 text-xs font-semibold rounded-md transition-all duration-150 ${selectedRange === r.value ? 'bg-blue-600 text-white shadow-sm' : 'text-gray-500 hover:bg-gray-100 hover:text-gray-700'}`}
               >
                  {r.label}
               </button>
            ))}

            {/* Tooltip crosshair info */}
            {tooltip.visible && (
               <div className="ml-auto flex items-center gap-2 text-sm">
                  <span className="font-semibold text-gray-900">{tooltip.price}</span>
                  {tooltip.change && (
                     <span
                        className={`font-medium text-xs px-1.5 py-0.5 rounded ${tooltip.changeType === 'positive' ? 'bg-green-100 text-green-700' : tooltip.changeType === 'negative' ? 'bg-red-100 text-red-700' : 'bg-gray-100 text-gray-600'}`}
                     >
                        {tooltip.change}
                     </span>
                  )}
                  <span className="text-gray-400 text-xs">{tooltip.date}</span>
               </div>
            )}
         </div>

         {/* Chart container */}
         <div className="relative" style={{ height }}>
            {isLoading && (
               <div className="absolute inset-0 flex items-center justify-center bg-white/70 z-10 rounded-lg">
                  <div className="flex flex-col items-center gap-2">
                     <div className="w-6 h-6 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" />
                     <span className="text-sm text-gray-500">Memuat data...</span>
                  </div>
               </div>
            )}
            {error && (
               <div className="absolute inset-0 flex items-center justify-center z-10">
                  <div className="text-center">
                     <p className="text-sm text-red-500">{error}</p>
                     <button onClick={() => fetchHistory(selectedRange)} className="mt-2 text-sm text-blue-600 hover:underline">
                        Coba lagi
                     </button>
                  </div>
               </div>
            )}
            <div ref={chartContainerRef} className="w-full h-full" />
         </div>
      </div>
   );
}
