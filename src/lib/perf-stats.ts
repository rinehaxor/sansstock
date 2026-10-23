// Per-period IPO return statistics. The mean alone is easily inflated by a few extreme
// ARA-streak listings, so median, share of positive IPOs and the sample size are reported too.

export interface PeriodStats {
   avg: number;
   median: number;
   min: number;
   max: number;
   count: number;
   /** Share of IPOs with a return > 0 in this period, 0-100. */
   positivePct: number;
}

function round2(n: number): number {
   return parseFloat(n.toFixed(2));
}

export function computePeriodStats(values: number[]): PeriodStats {
   const nums = values.map(Number).filter((v) => Number.isFinite(v));
   if (nums.length === 0) {
      return { avg: 0, median: 0, min: 0, max: 0, count: 0, positivePct: 0 };
   }
   const sorted = [...nums].sort((a, b) => a - b);
   const mid = Math.floor(sorted.length / 2);
   const median = sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
   return {
      avg: round2(nums.reduce((a, b) => a + b, 0) / nums.length),
      median: round2(median),
      min: sorted[0],
      max: sorted[sorted.length - 1],
      count: nums.length,
      positivePct: round2((nums.filter((v) => v > 0).length / nums.length) * 100),
   };
}

/** Stats for every period in a { period_days: values[] } map. */
export function computeStatsByPeriod(metricsByPeriod: Record<number, number[]>): Record<number, PeriodStats> {
   const out: Record<number, PeriodStats> = {};
   for (const period of Object.keys(metricsByPeriod)) {
      const values = metricsByPeriod[Number(period)];
      if (values && values.length > 0) out[Number(period)] = computePeriodStats(values);
   }
   return out;
}
