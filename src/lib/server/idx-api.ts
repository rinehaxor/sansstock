import { getSecret } from 'astro:env/server';
import { cache } from '../cache';
import { AnalysisSnapshotCache } from './idx-analysis-cache';
import { summarizeBrokerTrades, type TradeRecord } from '../idx-broker';
import type { IssuerRecord } from '../idx-issuer-events';
import { isAnalysisKind, screenCompounder, type AnalysisKind, type AnalysisRecord, type CompounderFilters } from '../idx-analysis';
import { flowBounds, flowSessions, type FlowSelection } from '../idx-foreign-flow';
import { getEmitenHistory, type EmitenHistory, type EmitenHistoryPoint } from '../emiten';

type Query = Record<string, string | number>;

type IdxPage<T> = {
   data: T[];
   meta: { as_of: string | null; last_page: number; total: number; broker?: string; last_imported_at?: string | null };
};

type Company = { code: string; name: string; sector: string | null; industry: string | null };
type Broker = { code: string; name: string; license: string | null };
type BrokerSummary = {
   date: string;
   code: string;
   name: string;
   volume: string | null;
   value: string | null;
   frequency: string | null;
};
type StockSession = {
   date: string;
   open: string | null;
   high: string | null;
   low: string | null;
   close: string;
   volume: string | null;
   foreign_buy?: string | number | null;
   foreign_sell?: string | number | null;
};

const PAGE_SIZE = 500;
const ANALYSIS_PATH = 'datasets/analysis';
const DAY_MS = 86_400_000;
const HISTORY_MONTHS = { '1mo': 1, '3mo': 3, '6mo': 6, '1y': 12, '2y': 24, '5y': 60 } as const;
export type HistoryRange = keyof typeof HISTORY_MONTHS;

async function idxGet<T>(path: string, query: Query = {}, timeoutMs = 7500): Promise<T> {
   const base = getSecret('IDX_API_BASE_URL')?.trim();
   const key = getSecret('IDX_API_KEY')?.trim();
   if (!base || !key) throw new Error('IDX API belum dikonfigurasi');

   const url = new URL(base.replace(/\/+$/, '') + '/' + path);
   for (const [name, value] of Object.entries(query)) url.searchParams.set(name, String(value));

   const response = await fetch(url, {
      headers: { Accept: 'application/json', 'X-API-Key': key },
      redirect: 'error',
      signal: AbortSignal.timeout(timeoutMs),
   });
   if (!response.ok) throw new Error('IDX API HTTP ' + response.status);

   return await response.json() as T;
}

async function remainingRows<T>(path: string, query: Query, first: IdxPage<T>): Promise<T[]> {
   const pages = await Promise.all(
      Array.from({ length: first.meta.last_page - 1 }, (_, index) =>
         idxGet<IdxPage<T>>(path, { ...query, page: index + 2 }),
      ),
   );
   if (path === ANALYSIS_PATH) {
      for (const page of pages) assertSameAnalysisSnapshot(first, page);
   }
   return first.data.concat(...pages.map((page) => page.data));
}

export async function getIdxCompany(ticker: string): Promise<Company | null> {
   try {
      return await cache.getOrSet('idx:company:' + ticker, async () => {
         const result = await idxGet<{ data: Company }>('companies/' + encodeURIComponent(ticker));
         return result.data;
      });
   } catch {
      return null;
   }
}

export async function getIdxBrokers(): Promise<Broker[]> {
   return cache.getOrSet('idx:brokers', async () => {
      const query = { per_page: PAGE_SIZE };
      const first = await idxGet<IdxPage<Broker>>('brokers', query);
      return remainingRows('brokers', query, first);
   });
}

export async function getLatestIdxBrokerSummaries() {
   return cache.getOrSet('idx:broker-summaries', async () => {
      const path = 'broker-summaries';
      const { meta } = await idxGet<IdxPage<BrokerSummary>>(path, { per_page: 1 });
      if (!meta.as_of) return { date: null, rows: [] };
      const query = { date: meta.as_of, per_page: PAGE_SIZE };
      const first = await idxGet<IdxPage<BrokerSummary>>(path, query);
      return { date: meta.as_of, rows: await remainingRows(path, query, first) };
   });
}

function historyDates(range: HistoryRange) {
   const to = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Jakarta' }).format(new Date());
   const end = new Date(to + 'T00:00:00Z');
   const start = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth() - HISTORY_MONTHS[range], 1));
   const lastDay = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 0)).getUTCDate();
   start.setUTCDate(Math.min(end.getUTCDate(), lastDay));
   return { from: start.toISOString().slice(0, 10), to, start: start.getTime(), end: end.getTime() };
}

function stockPoint(row: StockSession): EmitenHistoryPoint[] {
   const timestamp = Date.parse(row.date + 'T00:00:00Z');
   const close = Number(row.close);
   if (!Number.isFinite(timestamp) || !Number.isFinite(close) || close <= 0) return [];

   const buy = row.foreign_buy == null || row.foreign_buy === '' ? NaN : Number(row.foreign_buy);
   const sell = row.foreign_sell == null || row.foreign_sell === '' ? NaN : Number(row.foreign_sell);
   const netForeignShares = Number.isFinite(buy) && Number.isFinite(sell) ? buy - sell : undefined;
   return [{
      timestamp,
      date: row.date,
      netForeignShares,
      open: row.open === null ? close : Number(row.open),
      high: row.high === null ? close : Number(row.high),
      low: row.low === null ? close : Number(row.low),
      close,
      volume: row.volume === null ? 0 : Number(row.volume),
   }];
}

async function getIdxEmitenHistory(ticker: string, range: HistoryRange) {
   const code = ticker.trim().toUpperCase().replace(/\.JK$/, '');
   const { from, to, start, end } = historyDates(range);
   try {
      const result = await cache.getOrSet('idx:history:' + code + ':' + range + ':' + to, async () => {
         const path = 'stocks/' + encodeURIComponent(code) + '/history';
         const query = { from, to, per_page: PAGE_SIZE };
         const first = await idxGet<IdxPage<StockSession>>(path, query);
         const rows = await remainingRows(path, query, first);
         const data = rows.flatMap(stockPoint).sort((left, right) => left.timestamp - right.timestamp);
         if (!data.length) return { coverage: null };
         const minimumSessions = Math.ceil((end - start) / DAY_MS / 2);
         const complete = data.length >= minimumSessions && data[0].timestamp - start <= 10 * DAY_MS
            && end - data[data.length - 1].timestamp <= 10 * DAY_MS;
         const history: EmitenHistory = { ticker: code, range, interval: '1d', source: 'idx', data };
         return { coverage: { history, complete } };
      });
      return result.coverage;
   } catch {
      return null;
   }
}

export async function getEmitenChartHistory(ticker: string, range: HistoryRange): Promise<EmitenHistory | null> {
   const code = ticker.trim().toUpperCase().replace(/\.JK$/, '');
   const [history, analysisRows] = await Promise.all([
      getIdxEmitenHistory(code, range).then(async (coverage) => {
         if (coverage?.complete) return coverage.history;
         const fallback = await getEmitenHistory(code, range);
         if (!fallback) return coverage?.history ?? null;
         const newest = fallback.data.reduce((date, point) => point.date > date ? point.date : date, '');
         const closing = fallback.interval === '1d'
            ? coverage?.history.data.filter((point) => point.date > newest) ?? []
            : [];
         return { ...fallback, source: closing.length ? 'mixed' as const : 'yahoo' as const, data: [...fallback.data, ...closing] };
      }),
      getIdxCompanyAnalysisRows(code).catch((): (AnalysisRecord | BandarmologyRecord)[] => []),
   ]);
   if (!history || history.interval !== '1d') return history;

   const flows = new Map(flowSessions(analysisRows.filter((row): row is AnalysisRecord => row.data?.kind === 'foreign_flow_session'))
      .map(({ date, net }) => [date, net]));
   return {
      ...history,
      data: history.data.map((point) => ({
         ...point,
         netForeignShares: point.netForeignShares ?? flows.get(point.date),
      })),
   };
}

const analysisCache = new AnalysisSnapshotCache(async () => {
   // This date has no analysis records, so Laravel only returns metadata.
   const { meta } = await idxGet<IdxPage<AnalysisRecord>>(ANALYSIS_PATH, { date: '1900-01-01', per_page: 1 }, 4000);
   if (meta.last_imported_at !== null && typeof meta.last_imported_at !== 'string') {
      throw new Error('IDX analysis snapshot version is missing');
   }
   return JSON.stringify([meta.last_imported_at, meta.as_of]);
});

function assertSameAnalysisSnapshot(first: IdxPage<unknown>, next: IdxPage<unknown>) {
   if (first.meta.last_imported_at !== next.meta.last_imported_at) {
      throw new Error('IDX analysis snapshot changed during pagination');
   }
}

async function loadForeignFlow(code: string, selection: FlowSelection) {
   const path = ANALYSIS_PATH;
   const query = { kind: 'foreign_flow_session', ...(code ? { code } : {}) };

   if (code && selection.preset === 'custom') {
      const bounds = { from: selection.from, to: selection.to };
      const request = { ...query, ...bounds, per_page: PAGE_SIZE };
      const first = await idxGet<IdxPage<AnalysisRecord>>(path, request);
      const sessions = flowSessions(await remainingRows(path, request, first)).sort(newestFlowFirst);
      return { latest: sessions[0]?.date ?? null, bounds, sessions };
   }

   // Read both ends only when needed. The deployed API can order dates either way.
   const probe = { ...query, per_page: code ? 100 : 25 };
   const first = await idxGet<IdxPage<AnalysisRecord>>(path, probe);
   const last = first.meta.last_page > 1
      ? await idxGet<IdxPage<AnalysisRecord>>(path, { ...probe, page: first.meta.last_page })
      : first;
   assertSameAnalysisSnapshot(first, last);
   const latest = [...first.data, ...last.data].reduce<string | null>(
      (date, row) => row.date && (!date || row.date > date) ? row.date : date,
      null,
   );
   if (!latest) return { latest: null, bounds: null, sessions: [] };

   const bounds = code ? flowBounds(selection, latest) : { from: latest, to: latest };
   if (code && first.meta.last_page === 1) {
      const sessions = flowSessions(first.data)
         .filter(({ date }) => date >= bounds.from && date <= bounds.to)
         .sort(newestFlowFirst);
      return { latest, bounds, sessions };
   }

   const request = { ...query, ...(code ? bounds : { date: latest }), per_page: PAGE_SIZE };
   const page = await idxGet<IdxPage<AnalysisRecord>>(path, request);
   assertSameAnalysisSnapshot(first, page);
   const sessions = flowSessions(await remainingRows(path, request, page)).sort(newestFlowFirst);
   return { latest, bounds, sessions };
}

function newestFlowFirst(left: { date: string; code: string }, right: { date: string; code: string }) {
   return right.date.localeCompare(left.date) || left.code.localeCompare(right.code);
}

export async function getIdxForeignFlow(code: string, selection: FlowSelection) {
   const key = code ? JSON.stringify(['foreign-flow', code, selection]) : 'foreign-flow:market';
   return analysisCache.get(key, () => loadForeignFlow(code, selection));
}

export async function getIdxAnalysisPage(kind: AnalysisKind, page: number, code: string, filters: CompounderFilters) {
   const path = ANALYSIS_PATH;
   const perPage = 24;
   const query: Query = code ? { kind, code } : { kind };
   if (kind === 'compounder' && (filters.score || filters.excludeTraps || filters.order)) {
      const load = async () => {
         const request = { ...query, per_page: PAGE_SIZE };
         const first = await idxGet<IdxPage<AnalysisRecord>>(path, request);
         return remainingRows(path, request, first);
      };
      const records = await analysisCache.get(JSON.stringify(['compounder', code]), load);
      const filtered = screenCompounder(records.filter((record) => record.data?.kind === kind), filters);
      const start = (page - 1) * perPage;
      return {
         data: filtered.slice(start, start + perPage),
         meta: { total: filtered.length, last_page: Math.max(1, Math.ceil(filtered.length / perPage)) },
      };
   }

   const loadPage = async () => {
      const result = await idxGet<IdxPage<AnalysisRecord>>(path, { ...query, page, per_page: perPage });
      return { ...result, data: result.data.filter((record) => record.data?.kind === kind) };
   };
   return analysisCache.get(JSON.stringify(['page', kind, page, code]), loadPage);
}

export type BandarmologyRecord = Omit<AnalysisRecord, 'data'> & {
   data: {
      kind: 'bandarmology_signal';
      signal: 'STEALTH_ACCUMULATION' | 'MARKUP_CONFIRMATION' | 'DISTRIBUTION' | 'RETAIL_TRAP' | 'NEUTRAL';
      score: number;
      price_change_pct: number | string;
      foreign_flow_estimate_rp_b: number | string;
      lookback_sessions: number;
   };
};

async function getIdxCompanyAnalysisRows(ticker: string) {
   return analysisCache.get(JSON.stringify(['company', ticker]), async () => {
      const query = { code: ticker, per_page: PAGE_SIZE };
      const first = await idxGet<IdxPage<AnalysisRecord | BandarmologyRecord>>(ANALYSIS_PATH, query);
      return remainingRows(ANALYSIS_PATH, query, first);
   });
}

export async function getIdxBandarmologySignal(ticker: string, date: string | null): Promise<BandarmologyRecord | null> {
   const rows = await getIdxCompanyAnalysisRows(ticker);
   let latest: BandarmologyRecord | null = null;
   for (const row of rows) {
      if (isBandarmologySignal(row) && row.date && (!date || row.date === date) && (!latest?.date || row.date > latest.date)) {
         latest = row;
      }
   }
   return latest;
}

function isBandarmologySignal(row: AnalysisRecord | BandarmologyRecord): row is BandarmologyRecord {
   return row.data?.kind === 'bandarmology_signal';
}

export async function getIdxCompanyAnalysis(ticker: string): Promise<AnalysisRecord[]> {
   const rows = await getIdxCompanyAnalysisRows(ticker);
   const latest = new Map<AnalysisKind, AnalysisRecord>();
   for (const row of rows) {
      if (isBandarmologySignal(row)) continue;
      const kind = row.data?.kind;
      if (!isAnalysisKind(kind) || kind === 'dividend_simulation') continue;
      const previous = latest.get(kind);
      if (!previous || (row.date ?? '') >= (previous.date ?? '')) latest.set(kind, row);
   }
   return [...latest.values()];
}

export async function getIdxBrokerActivity(scope: { ticker: string } | { broker: string }, date: string | null) {
   const broker = 'broker' in scope ? scope.broker : undefined;
   const filter: Query = 'ticker' in scope ? { code: scope.ticker } : { broker: scope.broker };
   const path = 'datasets/broker_trades';
   const lookup: Query = date ? { ...filter, date, per_page: PAGE_SIZE } : { ...filter, per_page: PAGE_SIZE };
   const first = await idxGet<IdxPage<TradeRecord>>(path, lookup);
   if (!first.meta.total) return { date, rows: [] };

   if (broker && first.meta.broker !== broker) throw new Error('IDX API does not support the broker filter');

   const latest = !date && first.meta.last_page > 1
      ? await idxGet<IdxPage<TradeRecord>>(path, { ...lookup, page: first.meta.last_page })
      : first;
   const session = date ?? latest.data[latest.data.length - 1]?.date ?? null;
   if (!session) return { date: null, rows: [] };

   const query = { ...filter, date: session, per_page: PAGE_SIZE };
   const full = date ? first : await idxGet<IdxPage<TradeRecord>>(path, query);
   if (broker && full.meta.broker !== broker) throw new Error('IDX API did not apply the broker filter');

   const records = await remainingRows(path, query, full);
   return { date: session, rows: summarizeBrokerTrades(records, scope, session) };
}

export async function getLatestIssuerFinancials(ticker: string): Promise<IssuerRecord | null> {
   const result = await cache.getOrSet('idx:issuer:financial_ratios:' + ticker, async () => {
      const path = 'datasets/financial_ratios';
      const query = { code: ticker, per_page: 1 };
      const first = await idxGet<IdxPage<IssuerRecord>>(path, query);
      const latest = first.meta.last_page > 1
         ? await idxGet<IdxPage<IssuerRecord>>(path, { ...query, page: first.meta.last_page })
         : first;
      return { record: latest.data[0] ?? null };
   });
   return result.record;
}

export async function getIssuerEvents(dataset: 'dividends' | 'corporate_actions', ticker: string): Promise<IssuerRecord[]> {
   return cache.getOrSet('idx:issuer:events:' + dataset + ':' + ticker, async () => {
      const path = 'datasets/' + dataset;
      const query = { code: ticker, per_page: PAGE_SIZE };
      const first = await idxGet<IdxPage<IssuerRecord>>(path, query);
      return remainingRows(path, query, first);
   });
}
