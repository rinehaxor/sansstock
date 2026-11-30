export const ANALYSIS_KINDS = {
   compounder: 'Compounder',
   foreign_flow_session: 'Arus asing',
   sharia_value: 'Penyaringan syariah',
   audit_risk: 'Risiko audit',
   dividend_simulation: 'Simulasi dividen',
} as const;

export type AnalysisKind = keyof typeof ANALYSIS_KINDS;
export type AnalysisRecord = {
   id: string;
   code: string | null;
   date: string | null;
   data: { kind: AnalysisKind } & Record<string, unknown>;
};

export function isAnalysisKind(value: unknown): value is AnalysisKind {
   return typeof value === 'string' && Object.hasOwn(ANALYSIS_KINDS, value);
}

const number = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 });
const rupiah = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 });
const dateFormat = new Intl.DateTimeFormat('id-ID', { dateStyle: 'long', timeZone: 'Asia/Jakarta' });

function amount(value: unknown): number | null {
   if (typeof value !== 'number' && (typeof value !== 'string' || !value.trim())) return null;
   const parsed = Number(value);
   return Number.isFinite(parsed) ? parsed : null;
}

function text(value: unknown): string | null {
   return typeof value === 'string' && value.trim() ? value.trim() : null;
}

function object(value: unknown): Record<string, unknown> {
   return value !== null && typeof value === 'object' && !Array.isArray(value)
      ? value as Record<string, unknown> : {};
}

function metric(value: unknown, suffix = ''): string | null {
   const parsed = amount(value);
   return parsed === null ? null : number.format(parsed) + suffix;
}

function money(value: unknown): string | null {
   const parsed = amount(value);
   return parsed === null ? null : rupiah.format(parsed);
}

export function analysisDate(value: unknown): string | null {
   const iso = text(value);
   if (!iso || !/^\d{4}-\d\d-\d\d$/.test(iso)) return null;
   const date = new Date(iso + 'T00:00:00Z');
   return Number.isFinite(date.getTime()) ? dateFormat.format(date) : null;
}

type MetricTone = 'positive' | 'caution' | 'negative';

function scoreTone(value: unknown): MetricTone | undefined {
   const score = amount(value);
   if (score === null) return undefined;
   if (score >= 70) return 'positive';
   return score >= 45 ? 'caution' : 'negative';
}

function flowTone(value: unknown): MetricTone | undefined {
   const flow = amount(value);
   if (flow === null || flow === 0) return undefined;
   return flow > 0 ? 'positive' : 'negative';
}

export type CompounderFilters = {
   score?: 'high' | 'medium' | 'low';
   excludeTraps: boolean;
   order?: 'score_desc' | 'score_asc';
};

export function screenCompounder(records: AnalysisRecord[], filters: CompounderFilters): AnalysisRecord[] {
   const tones = { high: 'positive', medium: 'caution', low: 'negative' } as const;
   const tone = filters.score ? tones[filters.score] : undefined;
   const rows = records.filter(({ data }) =>
      (!filters.excludeTraps || data.is_value_trap !== true)
      && (!tone || scoreTone(data.compounder_score) === tone),
   );

   if (filters.order) {
      const direction = filters.order === 'score_asc' ? 1 : -1;
      rows.sort((left, right) => {
         const a = amount(left.data.compounder_score);
         const b = amount(right.data.compounder_score);
         if (a === null) return b === null ? 0 : 1;
         if (b === null) return -1;
         return (a - b) * direction;
      });
   }

   return rows;
}

export function analysisMetrics(record: AnalysisRecord): [string, string | null, MetricTone?][] {
   const data = record.data;
   switch (data.kind) {
      case 'compounder':
         return [
            ['Skor model', metric(data.compounder_score, ' / 100'), scoreTone(data.compounder_score)],
            ['PBV wajar (model)', metric(data.justified_pbv, '×')],
            ['Periode laporan', analysisDate(data.fs_date)],
            ['Indikasi value trap', typeof data.is_value_trap === 'boolean' ? (data.is_value_trap ? 'Terdeteksi' : 'Tidak terdeteksi') : null],
         ];
      case 'foreign_flow_session':
         return [
            ['Beli asing', metric(data.foreign_buy, ' lembar')],
            ['Jual asing', metric(data.foreign_sell, ' lembar')],
            ['Netto asing', metric(data.net_foreign_shares, ' lembar'), flowTone(data.net_foreign_shares)],
         ];
      case 'audit_risk':
         return [['Kode opini audit', text(data.opini)], ['ROE', metric(data.roe, '%')], ['PER', metric(data.per, '×')]];
      case 'sharia_value':
         return [['PER', metric(data.per, '×')], ['ROE', metric(data.roe, '%')], ['DER', metric(data.deRatio, '×')], ['PBV', metric(data.priceBV, '×')]];
      case 'dividend_simulation': {
         const params = object(data.parameters);
         return [
            ['Modal awal', money(params.starting_capital)],
            ['Pengeluaran bulanan', money(params.monthly_living_expense)],
            ['Inflasi pengeluaran', metric(params.expense_inflation_pct, '%')],
            ['Horizon model', metric(params.projection_years, ' tahun')],
         ];
      }
      default:
         return [];
   }
}

export function dividendScenarios(record: AnalysisRecord) {
   if (record.data.kind !== 'dividend_simulation') return [];
   const regimes = object(object(record.data.result).regimes);
   return Object.values(regimes).flatMap((value) => {
      const scenario = object(value);
      const tax = metric(scenario.tax_rate_pct, '%');
      if (!tax) return [];
      return [{
         tax,
         portfolio: money(scenario.final_portfolio_value_idr),
         annualDividend: money(scenario.final_annual_net_dividend_idr),
      }];
   });
}
