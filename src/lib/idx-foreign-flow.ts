import type { AnalysisRecord } from './idx-analysis';

const dayMs = 86_400_000;
const integer = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 });
const shortDate = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const longDate = new Intl.DateTimeFormat('id-ID', { dateStyle: 'long', timeZone: 'UTC' });

export const flowPresets = { '1b': '1 bulan', '3b': '3 bulan', '6b': '6 bulan' } as const;
type Preset = keyof typeof flowPresets;
export type FlowSelection = { preset: Preset } | { preset: 'custom'; from: string; to: string };
type FlowSession = { code: string; date: string; buy: number; sell: number; net: number };
type FlowBucket = { date: string; label: string; shortLabel: string; buy: number; sell: number; net: number; sessions: number };

function timestamp(date: string) {
   return Date.parse(date + 'T00:00:00Z');
}

function isoDate(ms: number) {
   return new Date(ms).toISOString().slice(0, 10);
}

function validDate(value: string) {
   return /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(timestamp(value)) && isoDate(timestamp(value)) === value;
}

export function flowSelection(query: URLSearchParams): FlowSelection | null {
   const preset = query.get('periode');
   if (preset === 'custom') {
      const from = query.get('dari') ?? '';
      const to = query.get('sampai') ?? '';
      return validDate(from) && validDate(to) && from <= to ? { preset, from, to } : null;
   }
   if (preset === '3b' || preset === '6b') return { preset };
   return { preset: '1b' };
}

export function flowBounds(selection: FlowSelection, latest: string) {
   if (selection.preset === 'custom') return { from: selection.from, to: selection.to };
   const prior = new Date(timestamp(latest));
   const day = prior.getUTCDate();
   prior.setUTCDate(1);
   prior.setUTCMonth(prior.getUTCMonth() - Number(selection.preset[0]));
   const monthEnd = new Date(prior);
   monthEnd.setUTCMonth(monthEnd.getUTCMonth() + 1, 0);
   prior.setUTCDate(Math.min(day, monthEnd.getUTCDate()));
   return { from: isoDate(prior.getTime()), to: latest };
}

export function flowIntervalLabel(from: string, to: string) {
   if (from === to) return longDate.format(timestamp(to));
   return shortDate.format(timestamp(from)) + (from.slice(0, 4) !== to.slice(0, 4) ? ' ' + from.slice(0, 4) : '') + ' – ' + longDate.format(timestamp(to));
}

export function formatShares(value: number, showSign = false) {
   return (showSign && value > 0 ? '+' : '') + integer.format(value);
}

export function flowSessions(records: AnalysisRecord[]): FlowSession[] {
   return records.flatMap(({ code, date, data }) => {
      if (data.kind !== 'foreign_flow_session' || !code || !date || !validDate(date)) return [];
      const values = [data.foreign_buy, data.foreign_sell, data.net_foreign_shares].map((value) =>
         typeof value === 'number' || (typeof value === 'string' && value.trim()) ? Number(value) : NaN,
      );
      if (!values.every(Number.isFinite)) return [];
      const [buy, sell, net] = values;
      return [{ code, date, buy, sell, net }];
   });
}

export function summarizeFlow(sessions: FlowSession[]) {
   return sessions.reduce((sum, session) => ({
      net: sum.net + session.net,
      positive: sum.positive + Number(session.net > 0),
      negative: sum.negative + Number(session.net < 0),
      neutral: sum.neutral + Number(session.net === 0),
   }), { net: 0, positive: 0, negative: 0, neutral: 0 });
}

export function bucketFlow(sessions: FlowSession[], from: string, to: string, selection: FlowSelection) {
   const start = timestamp(from);
   const end = timestamp(to);
   const days = Math.round((end - start) / dayMs);
   const unit = selection.preset === '3b' || selection.preset === '6b' ? 'week'
      : days <= 45 ? 'day' : days <= 200 ? 'week' : days <= 730 ? 'month' : 'year';
   const yearStep = Math.max(1, Math.ceil(days / (365 * 40)));
   const label = { day: 'per sesi', week: 'per minggu', month: 'per bulan', year: yearStep === 1 ? 'per tahun' : 'per ' + yearStep + ' tahun' }[unit];

   function bucketStart(at: number) {
      const date = new Date(at);
      if (unit === 'week') date.setUTCDate(date.getUTCDate() - (date.getUTCDay() + 6) % 7);
      if (unit === 'month') date.setUTCDate(1);
      if (unit === 'year') date.setUTCFullYear(Math.floor(date.getUTCFullYear() / yearStep) * yearStep, 0, 1);
      return date.getTime();
   }

   function next(at: number) {
      if (unit === 'day') return at + dayMs;
      if (unit === 'week') return at + 7 * dayMs;
      const date = new Date(at);
      date.setUTCMonth(date.getUTCMonth() + (unit === 'month' ? 1 : 12 * yearStep));
      return date.getTime();
   }

   const grouped = new Map<number, Pick<FlowBucket, 'buy' | 'sell' | 'net' | 'sessions'>>();
   for (const session of sessions) {
      const key = bucketStart(timestamp(session.date));
      const bucket = grouped.get(key) ?? { buy: 0, sell: 0, net: 0, sessions: 0 };
      bucket.buy += session.buy;
      bucket.sell += session.sell;
      bucket.net += session.net;
      bucket.sessions += 1;
      grouped.set(key, bucket);
   }

   const buckets: FlowBucket[] = [];
   for (let key = bucketStart(start); key <= end; key = next(key)) {
      const opening = Math.max(start, key);
      const date = isoDate(opening);
      const weekday = new Date(opening).getUTCDay();
      if (unit === 'day' && (weekday === 0 || weekday === 6) && !grouped.has(key)) continue;
      const closing = isoDate(Math.min(end, next(key) - dayMs));
      buckets.push({
         ...(grouped.get(key) ?? { buy: 0, sell: 0, net: 0, sessions: 0 }),
         date,
         label: flowIntervalLabel(date, closing),
         shortLabel: unit === 'year' ? date.slice(0, 4) : shortDate.format(opening),
      });
   }
   return { buckets, label };
}
