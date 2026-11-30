import type { EmitenHistoryPoint } from './emiten';
import { issuerTimeline, type IssuerRecord } from './idx-issuer-events';

export type ChartMarker = { date: string; type: 'cum' | 'ex'; label: string };
export type ChartRange = '1mo' | '3mo' | '6mo' | '1y' | '2y' | '5y';

export const SHORT_RANGES = { '1mo': 1, '3mo': 3, '6mo': 6, '1y': 12 } as const;

export function chartPoints(records: EmitenHistoryPoint[]) {
   const points = new Map<string, EmitenHistoryPoint>();
   for (const record of records) {
      const date = Date.parse(record.date);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(record.date) || !Number.isFinite(date)
         || new Date(date).toISOString().slice(0, 10) !== record.date) continue;
      if (!Number.isFinite(record.close) || record.close <= 0) continue;
      const validPrice = (price: number) => Number.isFinite(price) && price > 0 ? price : record.close;
      const open = validPrice(record.open);
      points.set(record.date, {
         ...record,
         open,
         high: Math.max(validPrice(record.high), open, record.close),
         low: Math.min(validPrice(record.low), open, record.close),
         volume: Number.isFinite(record.volume) && record.volume >= 0 ? record.volume : 0,
      });
   }
   return [...points.values()].sort((a, b) => a.date.localeCompare(b.date));
}

export function dateMonthsBefore(iso: string, months: number) {
   const day = new Date(iso + 'T00:00:00Z');
   const dayOfMonth = day.getUTCDate();
   day.setUTCDate(1);
   day.setUTCMonth(day.getUTCMonth() - months);
   const endOfMonth = new Date(day);
   endOfMonth.setUTCMonth(endOfMonth.getUTCMonth() + 1, 0);
   day.setUTCDate(Math.min(dayOfMonth, endOfMonth.getUTCDate()));
   return day.toISOString().slice(0, 10);
}

export function ema(points: EmitenHistoryPoint[], period: number) {
   if (points.length < period) return [];
   const factor = 2 / (period + 1);
   let mean = points.slice(0, period).reduce((sum, point) => sum + point.close, 0) / period;
   return points.slice(period - 1).map((point, index) => {
      if (index > 0) mean += factor * (point.close - mean);
      return { time: point.date, value: mean };
   });
}

export function rsi(points: EmitenHistoryPoint[], period = 14) {
   if (points.length <= period) return null;
   let gain = 0;
   let loss = 0;
   for (let index = 1; index < points.length; index++) {
      const delta = points[index].close - points[index - 1].close;
      const up = Math.max(0, delta);
      const down = Math.max(0, -delta);
      if (index <= period) {
         gain += up / period;
         loss += down / period;
      } else {
         gain = (gain * (period - 1) + up) / period;
         loss = (loss * (period - 1) + down) / period;
      }
   }
   return loss ? 100 - 100 / (1 + gain / loss) : gain ? 100 : 50;
}

export function volumeRatio(points: EmitenHistoryPoint[], period = 20) {
   if (points.length <= period) return null;
   const previous = points.slice(-period - 1, -1);
   if (previous.some((point) => point.volume <= 0)) return null;
   const average = previous.reduce((sum, point) => sum + point.volume, 0) / period;
   const latest = points[points.length - 1].volume;
   return latest > 0 ? latest / average : null;
}

export function dividendChartMarkers(dividends: IssuerRecord[]) {
   const markers = new Map<string, ChartMarker>();
   for (const event of issuerTimeline(dividends, [])) {
      for (const field of event.fields) {
         if (!field.date) continue;
         const type = field.label === 'Cum date' ? 'cum' : field.label === 'Ex-date reguler dan negosiasi' ? 'ex' : null;
         if (!type) continue;
         const label = type === 'cum' ? 'Cum dividen' : 'Ex dividen';
         markers.set([field.date, type].join(':'), { date: field.date, type, label });
      }
   }
   return [...markers.values()].sort((a, b) => a.date.localeCompare(b.date));
}
