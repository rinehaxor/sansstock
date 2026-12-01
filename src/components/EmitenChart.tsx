import { useEffect, useMemo, useRef, useState } from 'react';
import {
   CandlestickSeries, ColorType, CrosshairMode, HistogramSeries, LineSeries,
   createChart, createSeriesMarkers, isBusinessDay,
   type ISeriesApi, type SeriesMarker, type Time,
} from 'lightweight-charts';
import type { EmitenHistory } from '../lib/emiten';
import { chartPoints, dateMonthsBefore, ema, rsi, SHORT_RANGES, volumeRatio, type ChartMarker, type ChartRange } from '../lib/emiten-chart';

interface Props {
   ticker: string;
   initialHistory: EmitenHistory | null;
   dividendMarkers: ChartMarker[];
}

const RANGES = [
   { label: '1B', value: '1mo' },
   { label: '3B', value: '3mo' },
   { label: '6B', value: '6mo' },
   { label: '1T', value: '1y' },
   { label: '2T', value: '2y' },
   { label: '5T', value: '5y' },
] as const;

const DEFAULT_RANGE: ChartRange = '3mo';
const number = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 });
const whole = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 });
const compact = new Intl.NumberFormat('id-ID', { notation: 'compact', maximumFractionDigits: 1 });
const dateFormat = new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeZone: 'UTC' });
const upColor = '#0c8c70';
const downColor = '#d34e61';

function signed(value: number) {
   return (value > 0 ? '+' : '') + whole.format(value);
}

async function loadHistory(ticker: string, range: ChartRange, signal: AbortSignal): Promise<EmitenHistory> {
   const code = encodeURIComponent(ticker.toUpperCase().replace(/\.JK$/, ''));
   const response = await fetch('/api/emiten/' + code + '/history?range=' + range, { signal });
   if (response.ok) {
      const result = await response.json() as EmitenHistory | { data: null };
      if (result.data?.length) return result as EmitenHistory;
   }
   const interval = range === '5y' ? '1mo' : range === '2y' ? '1wk' : '1d';
   const proxy = await fetch('/api/yahoo-proxy?' + new URLSearchParams({ symbol: ticker + '.JK', range, interval }), { signal });
   if (proxy.ok) {
      const data = (await proxy.json()).chart?.result?.[0];
      const quote = data?.indicators?.quote?.[0];
      const points = (data?.timestamp ?? []).flatMap((ts: number, i: number) => {
         const close = quote?.close?.[i];
         if (typeof close !== 'number' || close <= 0) return [];
         return [{
            timestamp: ts * 1000,
            date: new Date(ts * 1000).toISOString().slice(0, 10),
            open: quote.open?.[i] ?? close, high: quote.high?.[i] ?? close,
            low: quote.low?.[i] ?? close, close, volume: quote.volume?.[i] ?? 0,
         }];
      });
      if (points.length) return { ticker, range, interval, data: points, source: 'yahoo' };
   }
   throw new Error('Data histori tidak tersedia');
}

export default function EmitenChart({ ticker, initialHistory, dividendMarkers }: Props) {
   const container = useRef<HTMLDivElement>(null);
   const [range, setRange] = useState<ChartRange>(DEFAULT_RANGE);
   const [remote, setRemote] = useState<EmitenHistory | null>(null);
   const [attempt, setAttempt] = useState(0);
   const [errorRange, setErrorRange] = useState<ChartRange | null>(null);
   const [activeDate, setActiveDate] = useState<string | null>(null);
   const [showEma, setShowEma] = useState(true);
   const [showDividends, setShowDividends] = useState(true);

   const shortMonths = range === '2y' || range === '5y' ? undefined : SHORT_RANGES[range];
   const useInitial = Boolean(shortMonths && initialHistory?.range === '1y' && initialHistory.data.length);
   const history = useInitial ? initialHistory : remote?.range === range ? remote : null;
   const base = useMemo(() => chartPoints(history?.data ?? []), [history]);
   const series = useMemo(() => {
      if (!useInitial || !shortMonths || !base.length) return base;
      const start = dateMonthsBefore(base[base.length - 1].date, shortMonths);
      return base.filter((point) => point.date >= start);
   }, [base, shortMonths, useInitial]);
   const dailyBase = useMemo(() => history?.interval === '1d' ? base : chartPoints(initialHistory?.interval === '1d' ? initialHistory.data : []), [base, history, initialHistory]);
   const ema20 = useMemo(() => ema(dailyBase, 20), [dailyBase]);
   const ema50 = useMemo(() => ema(dailyBase, 50), [dailyBase]);
   const byDate = useMemo(() => new Map(series.map((point) => [point.date, point])), [series]);
   const latest = series.at(-1);
   const active = (activeDate && byDate.get(activeDate)) || latest;
   const flowCount = series.filter((point) => Number.isFinite(point.netForeignShares)).length;
   const showError = !history && errorRange === range;
   const isLoading = !history && !showError;

   useEffect(() => {
      if (useInitial || remote?.range === range) return;
      const controller = new AbortController();
      loadHistory(ticker, range, controller.signal)
         .then((data) => { if (!controller.signal.aborted) setRemote(data); })
         .catch(() => { if (!controller.signal.aborted) setErrorRange(range); });
      return () => controller.abort();
   }, [attempt, range, remote, ticker, useInitial]);

   const chartRef = useRef<ReturnType<typeof createChart> | null>(null);
   const candlesRef = useRef<ISeriesApi<'Candlestick'> | null>(null);
   const volumeRef = useRef<ISeriesApi<'Histogram'> | null>(null);
   const flowRef = useRef<ISeriesApi<'Histogram'> | null>(null);
   const ema20Ref = useRef<ISeriesApi<'Line'> | null>(null);
   const ema50Ref = useRef<ISeriesApi<'Line'> | null>(null);
   const markersRef = useRef<ReturnType<typeof createSeriesMarkers<Time>> | null>(null);

   useEffect(() => {
      if (!container.current) return;
      const chart = createChart(container.current, {
         autoSize: true,
         layout: { background: { type: ColorType.Solid, color: '#ffffff' }, textColor: '#526176',
            fontFamily: 'Inter, system-ui, sans-serif', panes: { separatorColor: '#e2e8f0', separatorHoverColor: '#dbeafe' } },
         grid: { vertLines: { color: '#f1f5f9' }, horzLines: { color: '#edf2f7' } },
         crosshair: { mode: CrosshairMode.Normal },
         rightPriceScale: { borderColor: '#e2e8f0', scaleMargins: { top: 0.1, bottom: 0.24 }, minimumWidth: 65 },
         timeScale: { borderColor: '#e2e8f0', rightOffset: 2 },
      });
      chartRef.current = chart;
      const candles = chart.addSeries(CandlestickSeries, {
         upColor, downColor, wickUpColor: upColor, wickDownColor: downColor, borderVisible: false,
         priceFormat: { type: 'custom', formatter: (price: number) => whole.format(price), minMove: 1 },
      });
      candlesRef.current = candles;
      markersRef.current = createSeriesMarkers(candles);
      volumeRef.current = chart.addSeries(HistogramSeries, {
         priceScaleId: 'volume', priceFormat: { type: 'volume' }, priceLineVisible: false, lastValueVisible: false,
      });
      chart.priceScale('volume').applyOptions({ scaleMargins: { top: 0.78, bottom: 0 } });
      const lineOptions = { lineWidth: 1 as const, priceLineVisible: false, lastValueVisible: false };
      ema20Ref.current = chart.addSeries(LineSeries, { ...lineOptions, color: '#2563eb' });
      ema50Ref.current = chart.addSeries(LineSeries, { ...lineOptions, color: '#a36710' });
      chart.subscribeCrosshairMove(({ time }) => {
         const date = typeof time === 'string' ? time : time && isBusinessDay(time)
            ? [time.year, String(time.month).padStart(2, '0'), String(time.day).padStart(2, '0')].join('-')
            : null;
         setActiveDate(date);
      });
      return () => {
         chart.remove();
         chartRef.current = null;
         candlesRef.current = volumeRef.current = flowRef.current = ema20Ref.current = ema50Ref.current = markersRef.current = null;
      };
   }, []);

   useEffect(() => {
      const chart = chartRef.current;
      if (!chart || !candlesRef.current || !volumeRef.current) return;
      candlesRef.current.setData(series.map(({ date, open, high, low, close }) => ({ time: date, open, high, low, close })));
      volumeRef.current.setData(series.map(({ date, volume, close, open }) => ({
         time: date, value: volume, color: close >= open ? '#b6e4d9' : '#f3c5cc',
      })));
      if (flowCount) {
         flowRef.current ??= chart.addSeries(HistogramSeries, {
            base: 0, priceLineVisible: false, lastValueVisible: false,
            priceFormat: { type: 'custom', formatter: (value: number) => compact.format(value), minMove: 1 },
         }, 1);
         // Whitespace keeps sessions with no report visibly separate from zero net flow.
         flowRef.current.setData(series.map(({ date, netForeignShares }) => netForeignShares == null || !Number.isFinite(netForeignShares)
            ? { time: date }
            : { time: date, value: netForeignShares, color: netForeignShares >= 0 ? upColor : downColor }));
         const [pricePane, flowPane] = chart.panes();
         pricePane.setStretchFactor(3);
         flowPane.setStretchFactor(1);
         chart.priceScale('right', 1).applyOptions({ scaleMargins: { top: 0.14, bottom: 0.14 } });
      } else if (flowRef.current) {
         chart.removeSeries(flowRef.current);
         flowRef.current = null;
      }
      if (series.length) chart.timeScale().fitContent();
   }, [flowCount, series]);

   useEffect(() => {
      const daily = history?.interval === '1d';
      ema20Ref.current?.setData(daily ? ema20.filter((row) => byDate.has(row.time)) : []);
      ema50Ref.current?.setData(daily ? ema50.filter((row) => byDate.has(row.time)) : []);
      ema20Ref.current?.applyOptions({ visible: showEma });
      ema50Ref.current?.applyOptions({ visible: showEma });
      const markers: SeriesMarker<Time>[] = daily && showDividends ? dividendMarkers
         .filter((row) => byDate.has(row.date))
         .map((row) => ({
            time: row.date,
            position: row.type === 'cum' ? 'belowBar' : 'aboveBar',
            shape: row.type === 'cum' ? 'arrowUp' : 'arrowDown',
            color: row.type === 'cum' ? '#047857' : '#9a3412',
            text: row.label,
         })) : [];
      markersRef.current?.setMarkers(markers);
   }, [byDate, dividendMarkers, ema20, ema50, history?.interval, showDividends, showEma]);

   const emaShort = ema20.at(-1)?.value;
   const emaLong = ema50.at(-1)?.value;
   const rsiValue = useMemo(() => rsi(dailyBase), [dailyBase]);
   const volumeMetric = useMemo(() => volumeRatio(dailyBase), [dailyBase]);
   const trend = emaShort == null || emaLong == null ? null : emaShort > emaLong ? 'Naik' : emaShort < emaLong ? 'Turun' : 'Datar';
   const metrics = [
      ['RSI (14)', rsiValue == null ? '-' : number.format(rsiValue)],
      ['Tren EMA', trend ?? '-'],
      ['EMA 20 / 50', [emaShort, emaLong].map((value) => value == null ? '-' : whole.format(value)).join(' / ')],
      ['Rasio volume (20 sesi)', volumeMetric == null ? '-' : number.format(volumeMetric) + 'x'],
   ];
   const source = history?.source === 'idx' ? 'BEI' : history?.source === 'mixed' ? 'Yahoo Finance dan BEI' : 'Yahoo Finance';

   return (
      <div className="min-w-0">
         <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <div role="group" aria-label="Rentang grafik" className="flex flex-wrap gap-1 rounded-lg bg-slate-100 p-1">
               {RANGES.map((choice) => (
                  <button key={choice.value} type="button" aria-pressed={choice.value === range}
                     onClick={() => { setRange(choice.value); setActiveDate(null); setErrorRange(null); if (choice.value === range && showError) setAttempt(attempt + 1); }}
                     className={choice.value === range ? 'rounded-md bg-white px-2.5 py-1 text-xs font-semibold text-blue-700 shadow-sm' : 'rounded-md px-2.5 py-1 text-xs font-semibold text-slate-600 hover:text-blue-700'}>
                     {choice.label}
                  </button>
               ))}
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
               <label className="flex items-center gap-1.5"><input type="checkbox" checked={showEma} onChange={(event) => setShowEma(event.target.checked)} /> EMA 20/50</label>
               <label className="flex items-center gap-1.5"><input type="checkbox" checked={showDividends} onChange={(event) => setShowDividends(event.target.checked)} /> Penanda dividen</label>
            </div>
         </div>

         <div className="overflow-hidden rounded-xl border border-slate-200">
            <div className="flex min-h-12 flex-wrap items-center gap-x-3 gap-y-1 border-b border-slate-200 bg-slate-50 px-3 py-2 text-xs tabular-nums text-slate-600">
               {active && <>
                  <time dateTime={active.date} className="font-semibold text-slate-900">{dateFormat.format(new Date(active.date))}</time>
                  <span>O {whole.format(active.open)}</span><span>H {whole.format(active.high)}</span>
                  <span>L {whole.format(active.low)}</span><span>C {whole.format(active.close)}</span>
                  <span>Vol {compact.format(active.volume)}</span>
                  <span className="font-medium">Net asing {active.netForeignShares == null ? '-' : signed(active.netForeignShares) + ' lembar'}</span>
               </>}
            </div>
            <div className="relative h-[340px] sm:h-[430px]">
               <div ref={container} className="h-full w-full" aria-label={'Grafik candlestick volume dan arus asing ' + ticker} />
               {(isLoading || showError) && (
                  <div className="absolute inset-0 grid place-content-center gap-2 bg-white/90 text-center text-sm text-slate-600" role="status">
                     {isLoading ? 'Memuat grafik...' : <>
                        <p>Data histori tidak tersedia.</p>
                        <button type="button" onClick={() => { setErrorRange(null); setAttempt(attempt + 1); }} className="font-semibold text-blue-700 hover:underline">Coba lagi</button>
                     </>}
                  </div>
               )}
            </div>
         </div>
         <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
            {history && <span>Harga dan volume dari {source}</span>}
            {history && <span>{flowCount ? 'Arus asing BEI tersedia pada ' + flowCount + ' dari ' + series.length + ' sesi' : 'Arus asing BEI belum tersedia pada periode ini'}</span>}
            {history?.interval === '1d' && showEma && <span><span className="font-semibold text-blue-700">EMA 20</span> / <span className="font-semibold text-amber-700">EMA 50</span></span>}
         </div>
         {dailyBase.length > 0 && (
            <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:p-4">
               <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="text-sm font-semibold text-slate-900">Indikator teknikal harian</h3>
                  <time className="text-xs text-slate-600" dateTime={dailyBase.at(-1)!.date}>{dateFormat.format(new Date(dailyBase.at(-1)!.date))}</time>
               </div>
               <dl className="mt-3 grid grid-cols-2 gap-2 lg:grid-cols-4">
                  {metrics.map(([label, value]) => (
                     <div key={label} className="min-w-0 rounded-lg bg-white p-2.5 sm:p-3">
                        <dt className="text-xs leading-tight text-slate-600">{label}</dt>
                        <dd className="mt-1 text-sm font-semibold tabular-nums text-slate-900">{value}</dd>
                     </div>
                  ))}
               </dl>
            </div>
         )}
      </div>
   );
}
