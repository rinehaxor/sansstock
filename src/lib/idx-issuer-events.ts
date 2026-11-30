export type IssuerRecord = { id: string; date: string | null; data: Record<string, unknown> };

type TimelineField = { label: string; value: string; date?: string };
export type IssuerTimelineEvent = {
   id: string;
   kind: 'dividend' | 'action';
   title: string;
   date: string | null;
   fields: TimelineField[];
};

const number = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 8 });

function text(value: unknown): string | null {
   return typeof value === 'string' && value.trim() ? value.trim() : null;
}

function eventDate(value: unknown): string | null {
   const candidate = text(value)?.slice(0, 10);
   if (!candidate || !/^\d{4}-\d{2}-\d{2}$/.test(candidate)) return null;
   const parsed = new Date(candidate + 'T00:00:00Z');
   return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === candidate ? candidate : null;
}

function numericField(label: string, raw: unknown, currency?: string | null): TimelineField[] {
   if (typeof raw !== 'number' && !text(raw)) return [];
   const value = Number(raw);
   if (!Number.isFinite(value) || value < 0) return [];
   const formatted = number.format(value);
   return [{ label, value: currency ? currency + ' ' + formatted : formatted }];
}

function dateField(label: string, raw: unknown): TimelineField[] {
   const date = eventDate(raw);
   return date ? [{ label, date, value: date }] : [];
}

export function issuerTimeline(dividends: IssuerRecord[], actions: IssuerRecord[]): IssuerTimelineEvent[] {
   const dividendEvents = dividends.map(({ id, date, data }): IssuerTimelineEvent => ({
      id: 'dividend:' + id,
      kind: 'dividend',
      title: 'Dividen',
      date: eventDate(data.TanggalCum) ?? eventDate(data.TanggalPembayaran) ?? eventDate(date),
      fields: [
         ...numericField('Dividen tunai per saham', data.CashDividenPerSaham, text(data.CashDividenPerSahamMU)),
         ...(Number(data.TotalSahamBonus) > 0 ? numericField('Saham bonus', data.TotalSahamBonus) : []),
         ...dateField('Cum date', data.TanggalCum),
         ...dateField('Ex-date reguler dan negosiasi', data.TanggalExRegulerDanNegosiasi),
         ...dateField('Tanggal pencatatan pemegang saham', data.TanggalDPS),
         ...dateField('Tanggal pembayaran', data.TanggalPembayaran),
      ],
   }));

   const actionEvents = actions.map(({ id, date, data }): IssuerTimelineEvent => ({
      id: 'action:' + id,
      kind: 'action',
      title: text(data.JenisTindakan) ?? 'Aksi korporasi',
      date: eventDate(data.TanggalPencatatan) ?? eventDate(date),
      fields: [
         ...dateField('Tanggal pencatatan aksi', data.TanggalPencatatan ?? date),
         ...numericField('Jumlah saham tercatat pada aksi', data.JumlahSaham),
         ...numericField('Jumlah saham setelah tindakan', data.JumlahSahamSetelahTindakan),
      ],
   }));

   return dividendEvents.concat(actionEvents).sort((left, right) =>
      (right.date ?? '').localeCompare(left.date ?? '') || left.id.localeCompare(right.id),
   );
}
