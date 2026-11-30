export type TradeRecord = {
   id: string;
   code: string | null;
   date: string | null;
   data: { broker_code?: string; side?: string; volume?: unknown; value?: unknown };
};

export type BrokerActivityRow = {
   code: string;
   buyShares: number;
   sellShares: number;
   buyValue: number;
   sellValue: number;
};

function tradeAmount(value: unknown): number | null {
   if (typeof value !== 'number' && (typeof value !== 'string' || !value.trim())) return null;
   const parsed = Number(value);
   return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

export function brokerSessionDate(value: string | null): string | null {
   if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
   const date = new Date(value + 'T00:00:00Z');
   return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value ? value : null;
}

export function summarizeBrokerTrades(records: TradeRecord[], scope: { ticker: string } | { broker: string }, date: string) {
   const rows = new Map<string, BrokerActivityRow>();
   const seen = new Set<string>();

   for (const record of records) {
      if (record.date !== date || seen.has(record.id)) continue;
      const ticker = record.code?.toUpperCase();
      const broker = typeof record.data?.broker_code === 'string' ? record.data.broker_code.toUpperCase() : null;
      const side = typeof record.data?.side === 'string' ? record.data.side.toLowerCase() : null;
      if (!ticker || !broker || (side !== 'buy' && side !== 'sell')) continue;

      const code = 'ticker' in scope
         ? (ticker === scope.ticker ? broker : null)
         : (broker === scope.broker ? ticker : null);
      if (!code) continue;

      const shares = tradeAmount(record.data.volume);
      const value = tradeAmount(record.data.value);
      if (shares === null || value === null) continue;

      const row = rows.get(code) ?? { code, buyShares: 0, sellShares: 0, buyValue: 0, sellValue: 0 };
      if (side === 'buy') {
         row.buyShares += shares;
         row.buyValue += value;
      } else {
         row.sellShares += shares;
         row.sellValue += value;
      }

      seen.add(record.id);
      rows.set(code, row);
   }

   return [...rows.values()].sort((left, right) =>
      Math.abs(right.buyValue - right.sellValue) - Math.abs(left.buyValue - left.sellValue)
      || left.code.localeCompare(right.code),
   );
}
